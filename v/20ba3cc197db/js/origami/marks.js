/* What is drawn on and around a finished model, as its finish says (models.js): eyes, a nose, whiskers, stickers, a cup's steam, the water a boat is on, a
   flower's stem. On the flat model, while it turns upright, and then on the solid one, in 3D (finish.js). */
import { COLORS, dot, outline, stroke } from './drawing.js';
import { TAU, toScreen } from './view.js';

const STICKERS = ['#e23b5a', '#3d8fd6', '#3fa34d', '#9b6dd6'];      // a fortune teller's four colours

const oval = (ctx, p, rx, ry, turn = 0) => { ctx.beginPath(); ctx.ellipse(p[0], p[1], rx, ry, turn, 0, TAU); ctx.fill(); };
export const steam = (ctx, p, s, now) => {
  const t = now / 600;
  ctx.save(); ctx.strokeStyle = 'rgba(140,140,140,.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); for (let y = 0; y < 60; y += 4) { const x = p[0] + i * s * 0.22 + Math.sin(y / 9 + t + i) * 6; if (y) ctx.lineTo(x, p[1] - 14 - y); else ctx.moveTo(x, p[1] - 14); } ctx.stroke(); }
  ctx.restore();
};

export const flatMarks = (ctx, f, view, now) => {
  const at = q => toScreen(view, q), s = view.s;
  ctx.fillStyle = COLORS.ink;
  if (f.kind === 'face' || f.kind === 'fox') { for (const e of f.eyes) dot(ctx, at(e), s * 0.045); if (f.nose) oval(ctx, at(f.nose), s * 0.06, s * 0.042, view.r); }
  if (f.kind === 'cat') { ctx.fillStyle = '#cde86a'; for (const e of f.eyes) dot(ctx, at(e), s * 0.05); }
  for (const d of f.dots) { ctx.fillStyle = STICKERS[d[2] % STICKERS.length]; dot(ctx, at(d), s * 0.07); }
  if (f.eye) dot(ctx, at(f.eye), Math.max(2, s * 0.014));
  if (f.at) steam(ctx, at(f.at), s, now);
};

/* Ripples on the water the model sits on, front to back: at y0 in the paper, from xa to xb across it, about z deep. */
export const water = (ctx, proj, now, y0, xa, xb, z) => {
  const t = now / 500;
  ctx.save(); ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let r = -3; r <= 3; r++) {
    ctx.strokeStyle = 'rgba(15,154,160,' + (0.5 - Math.abs(r) * 0.1).toFixed(2) + ')'; ctx.beginPath();
    for (let i = 0, x = xa; x <= xb; i++, x += 0.05) { const p = proj([x, y0 + Math.sin(x * 9 + t + r) * 0.01, z + r * 0.12]); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
    ctx.stroke();
  }
  ctx.restore();
};
/* A flower's stem, as long as given, down to its foot, and a leaf: behind the flower, from its edge at [x, y], swaying with it. */
export const stem = (ctx, { proj, S }, [x, y], foot, long, z) => {
  const top = y - 0.06, p = (dx, y) => proj([x + dx, y, z]);
  const a = p(0, top), c = p(0.04, (top + foot) / 2), e = p(0, foot);
  ctx.save(); ctx.strokeStyle = '#3f9a4a'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, S * 0.035);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], e[0], e[1]); ctx.stroke();
  const l0 = p(0.01, foot - long * 0.3), l1 = p(0.32, foot - long * 0.62), la = p(0.3, foot - long * 0.3), lb = p(0.05, foot - long * 0.62);
  ctx.fillStyle = '#4fae5a'; ctx.beginPath(); ctx.moveTo(l0[0], l0[1]); ctx.quadraticCurveTo(la[0], la[1], l1[0], l1[1]); ctx.quadraticCurveTo(lb[0], lb[1], l0[0], l0[1]); ctx.fill();
  ctx.restore();
};

/* On the solid model the marks are on the paper itself: drawn on a picture of each side of the sheet (finish.js). on(q, behind) is where the paper at a
   point, front or back, is on the picture, a function of how far along it and down it; null when it is on the other side's. S: the picture's pixels to one
   of the paper's own lengths, which sizes are given in. blink: its eyes are closed. */
const disc = (ctx, at, rx, ry = rx, tilt = 0, x = 0, y = 0) => {      // an oval rx by ry about (x, y), tilted
  const c = Math.cos(tilt), s = Math.sin(tilt);
  outline(ctx, Array.from({ length: 24 }, (_, i) => { const u = Math.cos(i * TAU / 24) * rx, v = Math.sin(i * TAU / 24) * ry; return at(x + u * c - v * s, y + u * s + v * c); })); ctx.fill();
};
const almond = (ctx, at, blink, [rx, ry, tilt, fill, pupil]) => {      // an almond eye, closed to a line for a blink; pupil: its half width and height
  if (blink) { const a = at(-rx, 0), b = at(0, ry * 0.5), c = at(rx, 0); ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.stroke(); return; }
  ctx.fillStyle = fill; disc(ctx, at, rx, ry, tilt);
  if (pupil) { ctx.fillStyle = COLORS.ink; disc(ctx, at, ...pupil, tilt); }
};
export const paperMarks = (ctx, f, on, S, blink) => {
  const back = f.side === 'back', nose = f.nose && on(f.nose), least = 2 / S, mark = (q, draw) => { const at = on(q, back); if (at) draw(at, q[2]); };      // least: two pixels
  const eyes = draw => f.eyes.forEach(e => mark(e, draw)), ink = () => { ctx.fillStyle = COLORS.ink; };
  if (f.kind === 'face') { ink(); eyes(at => disc(ctx, at, 0.045)); if (nose) disc(ctx, nose, 0.055); }
  if (f.eye) for (const at of [on(f.eye), on(f.eye, true)]) { ink(); if (at) disc(ctx, at, Math.max(least, 0.014)); }      // a head seen from either side
  if (f.kind === 'cat') {
    eyes((at, i) => almond(ctx, at, blink, [0.065, 0.045, (i ? -1 : 1) * 0.12, '#cde86a', [0.013, 0.038]]));
    if (nose) {
      ctx.fillStyle = '#f29bb0'; outline(ctx, [nose(-0.035, -0.02), nose(0.035, -0.02), nose(0, 0.022)]); ctx.fill();
      ctx.strokeStyle = 'rgba(240,236,250,.85)'; ctx.lineWidth = Math.max(1, S * 0.006); ctx.lineCap = 'round';
      f.whisk.forEach((far, i) => { if (far) for (const dy of [-1, 0, 1]) stroke(ctx, nose((i ? 1 : -1) * 0.08, dy * 0.018), nose((i ? 1 : -1) * far, dy * 0.066)); });
    }
  }
  if (f.kind === 'fox') { eyes((at, i) => almond(ctx, at, blink, [0.055, 0.026, (i ? -1 : 1) * 0.35, COLORS.ink])); ink(); if (nose) disc(ctx, nose, 0.045); }
  if (f.kind === 'hop') eyes(at => { ctx.fillStyle = '#fff'; disc(ctx, at, 0.06, 0.09); ink(); if (!blink) disc(ctx, at, 0.028, 0.045, 0, 0, 0.015); });      // tall, as it is seen lying down
  for (const d of f.dots) mark(d, at => { ctx.fillStyle = STICKERS[d[2] % STICKERS.length]; disc(ctx, at, 0.075); });
};
