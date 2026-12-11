/* The flat paper, drawn, and the one fold on its way over. Each function is given the canvas's context (ctx) and points on the screen, or the view that
   puts the paper there; a model's paper is { front, back }, its two colours. */
import { lineOf, reflect, side } from './folding.js';
import { back } from './frames.js';
import { TAU, middleOf, toScreen } from './view.js';

export const COLORS = { edge: 'rgba(60,40,20,.35)', crease: 'rgba(60,40,20,.28)', guide: '#0f9aa0', ready: '#1f9d55', ink: '#2b2118' };
const PAPER = { front: '#ef8a3c', back: '#fdf5e8' };      // a model's paper when it names none
export const paperOf = model => (model && model.color) || PAPER;

export const outline = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); };
export const stroke = (ctx, a, b) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
export const dot = (ctx, p, r) => { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fill(); };

/* An offset shade under the paper, each [how far down, how dark]; a blurred shadow costs a great deal more, the larger the paper is drawn. */
export const shadow = (ctx, outlines, shades = [[6, 0.07], [3, 0.08]]) => {
  for (const [dy, a] of shades) {
    ctx.fillStyle = 'rgba(0,0,0,' + a + ')';
    for (const pts of outlines) { outline(ctx, pts.map(p => [p[0], p[1] + dy])); ctx.fill(); }
  }
};
const facet = (ctx, f, map, paper, up = f.up) => {
  outline(ctx, f.pts.map(map)); ctx.fillStyle = up ? paper.front : paper.back; ctx.fill();
  ctx.strokeStyle = COLORS.edge; ctx.lineWidth = 1; ctx.stroke();
  if (!f.creases.length) return;
  ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = COLORS.crease;
  for (const [a, b] of f.creases) stroke(ctx, map(a), map(b));
  ctx.restore();
};
export const drawFlat = (ctx, facets, view, paper) => {
  const map = q => toScreen(view, q);
  shadow(ctx, facets.map(f => f.pts.map(map)));
  for (const f of facets) facet(ctx, f, map, paper);
};

/* Seen from above, a flap turning over its crease: each point swings across the line, rising toward the eye as it goes (so it grows a little, and its
   shadow falls further off), and shows its other side past halfway. Behind, it sinks away instead; pushed in between, it hardly rises. */
export const swinger = ({ res, t, kind }, view, { W, H }) => {
  const L = res.line, n = [-L.d[1], L.d[0]], th = Math.PI * t, k = Math.cos(th), up = Math.sin(th) * (res.mid != null ? 0.25 : kind === 'mountain' ? -1 : 1);
  const c = [W / 2, H / 2], D = 2.4 * Math.max(W, H, 1);
  return q => {
    const s = side(L, q), f = [q[0] - n[0] * s, q[1] - n[1] * s], p = toScreen(view, [f[0] + n[0] * s * k, f[1] + n[1] * s * k]), g = D / Math.max(D * 0.4, D - Math.abs(s) * up * view.s);
    return [c[0] + (p[0] - c[0]) * g, c[1] + (p[1] - c[1]) * g];
  };
};
export const drawFold = (ctx, anim, view, screen, paper) => {
  const { res, t, kind } = anim, map = q => toScreen(view, q), sw = swinger(anim, view, screen), front = Math.cos(Math.PI * t) > 0, lift = Math.sin(Math.PI * t);
  shadow(ctx, [...res.stay.map(f => f.pts.map(map)), ...res.go.map(f => f.pts.map(sw))]);
  const lands = new Map(res.go.map((f, i) => [f, res.moved[i].z]));
  const go = res.go.slice().sort((a, b) => front ? a.z - b.z : lands.get(a) - lands.get(b));      // before halfway its front faces the eye, after it its back
  const at = res.mid != null ? res.mid : kind === 'mountain' ? -Infinity : Infinity;      // where the turning part lies in the stack
  const stay = res.stay.slice().sort((a, b) => a.z - b.z);
  for (const f of stay) if (f.z < at) facet(ctx, f, map, paper);
  if (at === Infinity && lift > 0.02) {      // the lifted flap's shadow, on the paper under it
    const off = 3 + 16 * lift; ctx.fillStyle = 'rgba(40,25,10,' + (0.1 * lift).toFixed(3) + ')';
    for (const f of go) { outline(ctx, f.pts.map(q => { const p = sw(q); return [p[0] + off * 0.35, p[1] + off]; })); ctx.fill(); }
  }
  for (const f of go) facet(ctx, f, sw, paper, front ? f.up : !f.up);
  for (const f of stay) if (f.z >= at) facet(ctx, f, map, paper);
};

/* The line down the middle, where the crease goes. */
export const drawHinge = (ctx, x, H) => { ctx.save(); ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(128,128,128,.35)'; stroke(ctx, [x, 0], [x, H]); ctx.restore(); };
/* From the part that moves to where it lands: solid over the front, dashed behind (or pushed in between). */
const arrow = (ctx, a, b, behind) => {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(d[0], d[1]) || 1, bend = Math.min(60, n * 0.35);
  const c = [m[0] - d[1] / n * bend, m[1] + d[0] / n * bend], ang = Math.atan2(b[1] - c[1], b[0] - c[0]), barb = by => [b[0] - 11 * Math.cos(ang + by), b[1] - 11 * Math.sin(ang + by)];
  ctx.save(); ctx.strokeStyle = COLORS.guide; ctx.fillStyle = COLORS.guide; ctx.lineWidth = 2; if (behind) ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  outline(ctx, [b, barb(-0.45), barb(0.45)]); ctx.fill();
  ctx.restore();
};
/* The step's crease, at what creaseAt gave: dashed, and green once it lies on the hinge; and the arrow of what moves. */
export const drawCrease = (ctx, at, step, view) => {
  ctx.save(); ctx.setLineDash(at.ok ? [] : [9, 7]);
  if (at.ok) { ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(31,157,85,.22)'; stroke(ctx, at.a, at.b); }      // a glow, without the cost of a blur
  ctx.lineWidth = at.ok ? 3 : 2.5; ctx.strokeStyle = at.ok ? COLORS.ready : COLORS.guide; stroke(ctx, at.a, at.b);
  ctx.restore();
  arrow(ctx, toScreen(view, step.move), toScreen(view, reflect(lineOf(step.line), step.move)), step.kind === 'mountain' || !!step.reverse);
};
/* A fold to crease, from a to b: a dashed line along it, and solid as far as a finger has slid (pressed). */
export const drawUncreased = (ctx, [a, b], pressed) => {
  ctx.save(); ctx.lineCap = 'round';
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(15,154,160,.16)'; stroke(ctx, a, b);
  ctx.lineWidth = 2.5; ctx.strokeStyle = COLORS.guide; ctx.setLineDash([9, 7]); stroke(ctx, a, b);
  if (pressed && pressed.hi > pressed.lo) {
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    ctx.setLineDash([]); ctx.lineWidth = 4; ctx.strokeStyle = COLORS.ready; stroke(ctx, at(pressed.lo), at(pressed.hi));
  }
  ctx.restore();
};
/* A new sheet dropping onto the table, k of the way down (0 to 1): what is drawn next turns a little, and settles with a bounce. */
export const dropping = (ctx, facets, view, k) => {
  const c = middleOf(view, facets), e = back(k), s = 0.8 + 0.2 * e;
  ctx.globalAlpha = Math.min(1, k * 2.5); ctx.translate(c[0], c[1] - 46 * (1 - e)); ctx.rotate(-0.14 * (1 - e)); ctx.scale(s, s); ctx.translate(-c[0], -c[1]);
};
