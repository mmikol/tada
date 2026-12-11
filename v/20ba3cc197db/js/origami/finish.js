/* The finished model. It turns the right way up in the middle of the screen (a plane flies off first, and comes back), and opens in 3D as paper let go of
   does (solid.js), lit (light.js), and turns to show itself with a bounce. Then it spins slowly until touched, moves by itself as its finish says (models.js), and jumps
   when tapped. The hands turn it any way and size it. With reduced motion asked for it opens and spins, and nothing else of that plays. */
import { bounds, crossAll, inside, lineOf } from './folding.js';
import { clamp, paperAt, solidOf } from './solid.js';
import { outline, paperOf } from './drawing.js';
import { IDLE_MS, back, ease } from './frames.js';
import { stage } from './hinge.js';
import { lamp } from './light.js';
import { paperMarks, steam, stem, water } from './marks.js';
import { TAU, carried, doneView } from './view.js';

const FLY_MS = 1600, UPRIGHT_MS = 700, OPEN_MS = 1100, SPIN = 0.00035;      // SPIN: radians a millisecond
const INK = 1024;      // how many pixels across the picture of what is drawn on the sheet
const MOVES = ['steam', 'swim', 'float', 'beat', 'sway', 'cat', 'fox', 'helmet', 'hop'], STEADY = ['steam', 'swim'];      // the kinds that go on moving; STEADY: only steam and water do, reduced motion or not
const LEAPS = { hop: { kind: 'hop', ms: 820 }, fortune: { kind: 'count', ms: 1500 } }, BOING = { kind: 'boing', ms: 650 };      // what a tap does

/* What the model does now it is done: its finish, less the eyes, dots and steam that free folds left no paper under. An eye or a dot keeps its number in
   the list: [x, y, i]. whisk: how far whiskers can reach from the nose, left and right. */
export const finishOf = ({ finish: f }, facets) => {
  const on = q => facets.some(t => inside(t.pts, [q[0], q[1] + 0.02])), one = q => q && on(q) ? q : null, all = (list = []) => list.map((q, i) => [...q, i]).filter(on);      // a hair down: a cup's steam is at its very rim
  return { ...f, eyes: all(f.eyes), dots: all(f.dots), nose: one(f.nose), eye: one(f.eye), at: one(f.at),
    whisk: f.nose && [-1, 1].map(s => [0.36, 0.3, 0.24, 0.18].find(d => on([f.nose[0] + s * d, f.nose[1]])) || 0) };
};

/* What the model does by itself: stretched (sx, sy), turned in its own plane about a pivot, tipped (pitch), lifted on water (heave), moved up the screen
   (dy; up: how high in its jump, 0 to 1). T: seconds since it was done; a: how much of it, fading to 0; b: the flat model's box. */
const REST = { dy: 0, sx: 1, sy: 1, turn: 0, pivot: null, pitch: 0, heave: 0, blink: false, up: 0 };
export const motion = (f, T, a, b) => {
  const sway = (by, pace, foot = 0) => ({ turn: by * Math.sin(T * pace) * a, pivot: [(b.x0 + b.x1) / 2, b.y1 + foot] });      // about its foot
  const blinks = (every, at) => ({ blink: a > 0 && T % every > at });
  if (f.kind === 'float') return { ...REST, ...sway(0.07, 1.3), heave: 0.03 * Math.sin(T * 1.9) * a };
  if (f.kind === 'sway') return { ...REST, ...sway(0.1, 1.25, f.stem) };
  if (f.kind === 'cat') return { ...REST, ...sway(0.05, 0.9), ...blinks(3.7, 3.55) };
  if (f.kind === 'fox') return { ...REST, ...sway(0.1, 0.75), ...blinks(4.3, 4.15) };      // a curious tilt
  if (f.kind === 'beat') { const ph = T % 1.15, p = Math.exp(-Math.pow((ph - 0.12) / 0.06, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.36) / 0.06, 2)), s = 1 + 0.09 * p * a; return { ...REST, sx: s, sy: s }; }      // lub-dub
  if (f.kind === 'helmet') return { ...REST, pitch: -0.2 * Math.sin(clamp(T % 3.2 / 0.9, 0, 1) * Math.PI) * a };      // a proud nod
  if (f.kind === 'hop') return { ...REST, sy: 1 + 0.025 * Math.sin(T * 3.4) * a };      // breathing
  return { ...REST };
};
/* And a tap's jump on top of it, u of the way through (0 to 1), on a screen H high. */
export const leaping = (m, kind, u, H) => {
  const squash = (x, y) => ({ ...m, sx: m.sx * x, sy: m.sy * y });
  if (kind === 'hop') {      // crouch, jump with a flip of the nose, land with a squash
    if (u < 0.2) { const v = Math.sin(u / 0.2 * Math.PI); return squash(1 + 0.08 * v, 1 - 0.16 * v); }
    if (u >= 0.84) { const v = Math.sin((u - 0.84) / 0.16 * Math.PI); return squash(1 + 0.07 * v, 1 - 0.12 * v); }
    const v = (u - 0.2) / 0.64, up = Math.sin(v * Math.PI);
    return { ...squash(1, 1 + 0.08 * up), up, dy: m.dy - H * 0.28 * up, pitch: m.pitch + 0.35 * Math.sin(v * TAU) };
  }
  if (kind === 'count') {      // in and out, side to side, as fingers count on a fortune teller
    const n = Math.floor(u * 4), v = Math.sin((u * 4 - n) * Math.PI) * 0.16;
    return n % 2 ? squash(1 + v, 1 - v) : squash(1 - v, 1 + v);
  }
  const v = Math.sin(u * Math.PI * 3) * (1 - u) * 0.16;
  return { ...squash(1 + v, 1 - v), dy: m.dy - 14 * Math.sin(u * Math.PI) };
};

/* A lens: how the solid is seen, held as it is (yaw, pitch, roll) about its middle c and moved as m has it, S pixels to one of its own, at (x, y) on the
   screen, from d away. rolled turns a point in the model's own plane; spun turns that about the upright (yaw) and tips it toward or away (pitch); projR
   sees it in perspective: where it is on the screen, and how near. */
export const lens = ({ yaw, pitch, roll, c, d }, m, S, [x, y]) => {
  const tip = pitch + m.pitch, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(tip), sp = Math.sin(tip), cr = Math.cos(roll), sr = Math.sin(roll);
  const ct = Math.cos(m.turn), st = Math.sin(m.turn), pv = m.pivot || c;
  const rolled = ([x0, y0, z0]) => {      // its sway first, then the way it is meant to stand
    y0 += m.heave;
    if (m.turn) { const ux = x0 - pv[0], uy = y0 - pv[1]; x0 = pv[0] + ux * ct - uy * st; y0 = pv[1] + ux * st + uy * ct; }
    return [(x0 - c[0]) * cr - (y0 - c[1]) * sr, (x0 - c[0]) * sr + (y0 - c[1]) * cr, z0 - c[2]];
  };
  const spun = ([x0, y0, z0]) => { const z1 = -x0 * sy + z0 * cy; return [x0 * cy + z0 * sy, y0 * cp - z1 * sp, y0 * sp + z1 * cp]; };
  const projR = p => { const [x1, y2, z2] = spun(p), k = d / Math.max(d * 0.2, d - z2); return [x + S * m.sx * k * x1, y + m.dy + S * m.sy * k * y2, z2]; };
  return { rolled, spun, projR, proj: p => projR(rolled(p)), S, sp };
};

/* The outline round a set of points on the screen. */
const around = pts => {
  const list = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = ps => ps.reduce((h, p) => { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) <= (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0])) h.pop(); h.push(p); return h; }, []).slice(0, -1);
  return half(list).concat(half(list.reverse()));
};
/* Its shadow on the table, straight down, soft at the edge, smaller and fainter while it is in the air (up). under: where its corners would lie on the table. */
const groundShadow = (ctx, under, up) => {
  const ring = around(under), x = ring.reduce((s, p) => s + p[0], 0) / ring.length, y = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  ctx.fillStyle = 'rgba(40,30,20,' + (0.021 * (1 - 0.5 * up)).toFixed(4) + ')';
  for (const by of [1.16, 1.11, 1.06, 1.01, 0.96, 0.9, 0.84]) { outline(ctx, ring.map(p => [x + (p[0] - x) * by * (1 - 0.35 * up), y + (p[1] - y) * by * (1 - 0.35 * up) + (by - 1) * 8])); ctx.fill(); }
};
/* What is drawn on the sheet, a picture for either side of it, over the sheet's box (in sheets: its corner, its width and height): draw(blink) is the
   pictures, drawn again only when the eyes open or close, under a number of their own. */
let drawings = 0;
const artist = (f, facets, size, [u0, v0, w, h]) => {
  const sides = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: INK, height: Math.round(INK * h / w) })), k = INK / w;
  let shut = null, no = 0;
  return blink => {
    if (shut === blink) return { sides, no };
    shut = blink; no = ++drawings;
    sides.forEach((cv, side) => {
      const ctx = cv.getContext('2d'), on = (q, behind) => { const p = paperAt(facets, size, q, behind); return p && p.side === side ? (dx, dy) => { const [u, v] = p.at([q[0] + dx, q[1] + dy]); return [(u - u0) * k, (v - v0) * k]; } : null; };
      ctx.clearRect(0, 0, cv.width, cv.height); paperMarks(ctx, f, on, k / size, blink);
    });
    return { sides, no };
  };
};

export function solidModel({ ctx, g, screen, loop, calm, touched }) {
  let v3 = null;      // the solid: how it is held (yaw, pitch, roll, zoom), how far it has opened (open) and grown (pop), and what never changes: its flat box, d how far off the eye is, k how much of the flat model's size it has
  let paper = null, art = null;      // its sheet as it opens, and what is drawn on it
  const light = lamp();
  let spinning = false, leap = null;      // leap: a tap's jump, { kind, ms, t0 }
  const inLeap = now => !!leap && now - leap.t0 < leap.ms;

  const open = () => {
    const f = g.finish, flat = bounds(g.facets), foot = flat.y1 + (f.stem || 0), w = flat.x1 - flat.x0, h = foot - flat.y0;      // a flower's stem counts in its size
    const to = { yaw: f.yaw != null ? f.yaw : 0.55, pitch: f.pitch != null ? f.pitch : -0.3, roll: f.roll || 0 };      // a plane is folded nose up, and flies level
    const x = (flat.x0 + flat.x1) / 2, edge = f.stem && crossAll(g.facets, lineOf([[x, 0], [x, 1]]))[1];      // the flower's lowest point in the middle, where its stem comes out
    v3 = { yaw: 0, pitch: 0, roll: 0, zoom: 1, open: 0, pop: 1, flat, foot, edge, d: 3.2 * Math.max(w, h), k: 0.82 * (flat.y1 - flat.y0) / h };
    paper = solidOf(g.model, g.facets); art = artist(f, g.facets, paper.size, light.box(paper.mesh));
    loop.run(OPEN_MS, t => { const k = ease(t); Object.assign(v3, { open: k, yaw: to.yaw * k, pitch: to.pitch * k, roll: to.roll * k, pop: calm() ? 1 : 0.86 + 0.14 * back(Math.min(1, t * 1.25)) }); }, () => { v3.pop = 1; spinning = true; touched(); loop.redraw(); });
  };
  /* Done: the flat model goes where it is meant to be seen, then opens. */
  const show = () => {
    const from = { ...g.view };
    if (g.finish.kind === 'fly') {      // across the hinge and out, then back where it was
      loop.run(FLY_MS, t => { const k = ease(t); g.view = { ...from, x: from.x + screen.W * 1.2 * k, y: from.y - screen.H * 0.35 * Math.sin(k * Math.PI), r: from.r + 0.25 * Math.sin(k * TAU) }; }, () => { g.view = doneView(g.facets, screen); open(); }, { views: [from] });
      return;
    }
    const to = { ...doneView(g.facets, screen), r: Math.round(from.r / TAU) * TAU };      // the shorter way round
    loop.run(UPRIGHT_MS, t => { g.view = carried(from, to, g.facets, ease(t)); }, () => { g.view = { ...to, r: 0 }; open(); }, { views: [from, to] });
  };
  const moved = now => {
    if (calm()) return { ...REST };
    const m = motion(g.finish, (now - g.doneAt) / 1000, clamp((IDLE_MS - (now - g.touchedAt)) / 1500, 0, 1), v3.flat);      // fading out before the half minute is up
    return inLeap(now) ? leaping(m, leap.kind, (now - leap.t0) / leap.ms, screen.H) : m;
  };
  const draw = now => {
    const f = g.finish, S = doneView(g.facets, screen).s * v3.k * v3.zoom * v3.pop, at = [stage(screen), screen.H * 0.54], { mesh, size } = paper;
    paper.to(v3.open);
    const [lo, hi] = paper.box(), foot = f.stem ? v3.foot : hi[1], held = { ...v3, c: [(lo[0] + hi[0]) / 2, (lo[1] + foot) / 2, (lo[2] + hi[2]) / 2] };
    const m = moved(now), V = lens(held, m, S, at), still = lens(held, REST, S, at), wet = f.kind === 'swim' || f.kind === 'float';
    const turn = (k, out) => { const q = V.spun(V.rolled(paper.at(k))); for (let d = 0; d < 3; d++) out[3 * k + d] = q[d] / size; };
    const colors = paperOf(g.model), lit = light.ready(mesh, turn);
    if (!wet) {
      const lies = Array.from({ length: mesh.n }, (_, k) => still.rolled(paper.at(k))), floor = f.stem ? foot - held.c[1] : Math.max(...lies.map(p => p[1]));      // a stem stands on the table
      groundShadow(ctx, lies.map(([x, , z]) => still.projR([x, floor + 0.04, z])), m.up);
    }
    if (wet) water(ctx, still.proj, now, foot + (f.kind === 'swim' ? 0.03 : -0.05), lo[0] - 0.35, hi[0] + 0.35, held.c[2]);      // a boat sits a little in it
    if (f.stem) stem(ctx, V, v3.edge, v3.foot, f.stem, held.c[2]);
    lit({ ctx, colors: g.model.start === 'white' ? [colors.back, colors.front] : [colors.front, colors.back], at: [at[0], at[1] + m.dy], scale: [S * m.sx * size, S * m.sy * size], depth: v3.d / size, screen, art: art(m.blink) });
    if (f.at) steam(ctx, V.proj([f.at[0], f.at[1], held.c[2]]), S, now);
  };
  return {
    show, draw,
    up: () => !!v3,
    clear() { v3 = paper = art = null; spinning = false; leap = null; },
    end: light.end,
    turn(yaw, pitch = 0, size = 1) { v3.yaw += yaw; v3.pitch = clamp(v3.pitch + pitch, -1.5, 1.5); v3.zoom = clamp(v3.zoom * size, 0.4, 5); },
    hold() { spinning = false; },      // a hand on it, or a key: it stops turning by itself
    spin(ms) { if (spinning) v3.yaw += Math.min(64, ms) * SPIN; },
    spinning: () => spinning,
    lively: () => spinning || (calm() ? STEADY : MOVES).includes(g.finish.kind),      // it keeps going by itself
    leap(now) { if (!calm()) leap = { ...(LEAPS[g.finish.kind] || BOING), t0: now }; },
    leaping: inLeap,
  };
}
