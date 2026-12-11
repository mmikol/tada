/* Where the paper lies on the screen, and moving it about. A view { x, y, r, s } sizes the paper by s, turns it by r and puts its origin at x, y; each
   function here but the last is plain arithmetic, and gives back a new view. */
import { bounds, crossAll, inside, lineOf, stepOn } from './folding.js';
import { clamp } from './solid.js';
import { ease } from './frames.js';
import { hingeX, stage } from './hinge.js';

export const TAU = Math.PI * 2;
const ALIGN_DEG = 9, SNAP_MS = 180, TIDY_MS = 280;      // lined up: a crease leaning less than this
const wrapDeg = a => { a = ((a % 180) + 180) % 180; return a > 90 ? a - 180 : a; };      // a line's lean from upright, −90…90

export const toScreen = (v, q) => { const c = Math.cos(v.r), s = Math.sin(v.r); return [v.x + v.s * (c * q[0] - s * q[1]), v.y + v.s * (s * q[0] + c * q[1])]; };
export const toPaper = (v, p) => { const c = Math.cos(v.r), s = Math.sin(v.r), dx = (p[0] - v.x) / v.s, dy = (p[1] - v.y) / v.s; return [c * dx + s * dy, -s * dx + c * dy]; };
export const middleOf = (v, facets) => { const b = bounds(facets); return toScreen(v, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); };
/* The paper's box on the screen. */
export const extent = (v, facets) => {
  const ps = facets.flatMap(f => f.pts.map(q => toScreen(v, q))), xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
};
/* Turned by dr about a point on the screen, and sized to s about it. */
export const turned = (v, c, dr, s = v.s) => {
  const q = s / v.s, co = Math.cos(dr), si = Math.sin(dr), tx = v.x - c[0], ty = v.y - c[1];
  return { x: c[0] + q * (co * tx - si * ty), y: c[1] + q * (si * tx + co * ty), r: v.r + dr, s };
};
/* Part of the way, k, from one view to another. */
export const between = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + (b.r - a.r) * k, s: a.s + (b.s - a.s) * k });
/* The same with the paper's middle going straight there as it turns. */
export const carried = (a, b, facets, k) => {
  const o = { ...between(a, b, k), x: 0, y: 0 }, p = middleOf(a, facets), q = middleOf(b, facets), m = middleOf(o, facets);
  return { ...o, x: p[0] + (q[0] - p[0]) * k - m[0], y: p[1] + (q[1] - p[1]) * k - m[1] };
};
/* The paper centred on the hinge (or at cx, in room as wide), about two thirds of the screen's height. */
export const fitView = (facets, screen, cx = hingeX(screen), room = screen.W) => {
  const b = bounds(facets), w = b.x1 - b.x0, h = b.y1 - b.y0, s = Math.min(room * 0.8 / w, screen.H * 0.62 / h);
  return { r: 0, s, x: cx - s * (b.x0 + w / 2), y: screen.H * 0.54 - s * (b.y0 + h / 2) };
};
/* The finished model: beside the gap, where there is one. */
export const doneView = (facets, screen) => screen.seam ? fitView(facets, screen, stage(screen), screen.W - (screen.seam.r - screen.left)) : fitView(facets, screen);
/* Moved no further than it must be for some of the paper to stay in sight, or the whole of it where it fits. */
export const inSight = (v, facets, { W, H }, whole) => {
  if (!facets.length || !W) return v;
  const [x0, x1, y0, y1] = extent(v, facets), by = (lo, hi, size) => {
    if (whole && hi - lo <= size - 15.5) return Math.max(0, 8 - lo) - Math.max(0, hi - (size - 8));
    const m = Math.min(56, (hi - lo) / 2); return Math.max(0, m - hi) - Math.max(0, lo - (size - m));
  };
  return { ...v, x: v.x + by(x0, x1, W), y: v.y + by(y0, y1, H) };
};
/* All of it in sight, made smaller about its middle if it must be. */
export const wholeInSight = (v, facets, screen) => {
  const [x0, x1, y0, y1] = extent(v, facets), q = Math.min(1, (screen.W - 16) / (x1 - x0), (screen.H - 16) / (y1 - y0));
  return inSight(turned(v, middleOf(v, facets), 0, v.s * q), facets, screen, true);
};
/* Where a step's crease is against the hinge: its ends (a, b) and its middle on the screen, how far it leans from upright in degrees (turning the paper
   by this stands it up), how far off the hinge it is, and whether that is close enough to fold (ok). */
export const creaseAt = (v, facets, step, screen) => {
  const [a, b] = crossAll(facets, lineOf(step.line)).map(q => toScreen(v, q)), lean = wrapDeg(Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI);
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off = mid[0] - hingeX(screen), tol = Math.max(22, screen.W * 0.035);
  return { a, b, mid, lean, off, ok: Math.abs(lean) < ALIGN_DEG && Math.abs(off) < tol };
};

/* The paper on the table. By hand it turns and sizes about a point on the screen (its middle, or the pointer), from a third of its first size to four
   times it, and some of it always stays in sight. After a fold, and when the screen changes, all of it comes into sight. */
export function paperOnTable({ g, screen, loop, calm }) {
  const go = (ms, to, then, folds) => { const from = { ...g.view }; loop.run(ms, t => { g.view = between(from, to, ease(t)); }, then, { views: [from, to], folds }); };
  let known = {};      // the step as the paper lies, worked out once for each fold
  const step = () => {      // the one to fold next; none on a sheet with no steps, nor when free folds have left it nothing to fold
    const st = g.model && !g.done && g.model.steps[g.step];
    if (!st) return null;
    if (known.st !== st || known.facets !== g.facets) known = { st, facets: g.facets, now: stepOn(g.facets, st) };
    return known.now;
  };
  const crease = () => step() && creaseAt(g.view, g.facets, step(), screen);
  return {
    step, crease,
    middle: () => middleOf(g.view, g.facets),
    onPaper: p => { const q = toPaper(g.view, p); return g.facets.some(f => inside(f.pts, q)); },
    fit() { g.view = fitView(g.facets, screen); },
    move({ by = [0, 0], about = [0, 0], turn = 0, size = 1 }) {      // along, then turned and sized about a point
      const v = { ...g.view, x: g.view.x + by[0], y: g.view.y + by[1] }, first = fitView(g.facets, screen).s;
      const s = size === 1 ? v.s : clamp(v.s * size, Math.min(first / 3, v.s), Math.max(first * 4, v.s));
      g.view = inSight(turned(v, about, turn, s), g.facets, screen);
    },
    tidy(now) {      // all of it in sight, at once or sliding there
      if (!g.facets.length || !screen.W || g.done) return;
      const from = g.view, to = wholeInSight(from, g.facets, screen);
      if (Math.abs(to.x - from.x) < 0.5 && Math.abs(to.y - from.y) < 0.5 && to.s / from.s > 0.999) return;
      if (now || calm()) g.view = to; else go(TIDY_MS, to);
    },
    snap(then, folds) {      // lined up closely enough, the paper turns and slides so the crease sits exactly on the hinge; folds: to fold it there
      const l = crease();
      if (!l || !l.ok || (Math.abs(l.lean) < 0.01 && Math.abs(l.off) < 0.1)) { then(); return; }
      const to = turned(g.view, l.mid, l.lean * Math.PI / 180);
      go(SNAP_MS, { ...to, x: to.x - l.off }, then, folds);
    },
  };
}
