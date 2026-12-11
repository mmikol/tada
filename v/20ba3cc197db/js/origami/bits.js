/* Paper bits: a burst of them from a finished model, in its colours and a few more, fluttering down. */
import { clamp } from './solid.js';
import { TAU } from './view.js';

const FALL_MS = 2600, BITS = 46, DRAG = 0.045, WEIGHT = 0.32;
const COLOURS = ['#ef8a3c', '#e23b5a', '#3d8fd6', '#3fa34d', '#ffcd3c', '#9b6dd6', '#f0609a'];

/* One bit thrown from a place, up and to either side. */
const thrown = (from, color, tri) => {
  const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 6 + Math.random() * 9;
  return { x: from[0], y: from[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.3, size: 5 + Math.random() * 6, color, tri, ph: Math.random() * TAU };
};
/* Where a bit has come to t frames of a 60 a second screen after it was thrown, worked out afresh each time. */
export const bitAt = (p, t) => {
  const e = 1 - Math.exp(-DRAG * t);
  return [p.x + p.vx * e / DRAG + Math.sin(t * 0.09 + p.ph) * 10 * e, p.y + (p.vy - WEIGHT / DRAG) * e / DRAG + WEIGHT * t / DRAG];
};

export function paperBits(ctx) {
  let bits = [], at = 0;      // at: when they were thrown
  const falling = now => bits.length > 0 && now - at < FALL_MS;
  return {
    falling,
    clear() { bits = []; },
    burst(from, paper, now) {
      const colors = [paper.front, paper.front, paper.back, ...COLOURS];
      bits = Array.from({ length: BITS }, (_, i) => thrown(from, colors[i % colors.length], i % 3 === 0));
      at = now;
    },
    draw(now, dpr) {
      if (!falling(now)) return;
      const t = (now - at) / 16.67;
      ctx.save(); ctx.globalAlpha = clamp((FALL_MS - (now - at)) / 600, 0, 1);
      for (const p of bits) {
        const [x, y] = bitAt(p, t), s = p.size;
        ctx.setTransform(dpr, 0, 0, dpr, dpr * x, dpr * y); ctx.rotate(p.r + p.vr * t); ctx.scale(1, Math.cos(t * 0.16 + p.ph));      // a bit of paper turning over as it falls
        ctx.fillStyle = p.color; ctx.beginPath();
        if (p.tri) { ctx.moveTo(-s / 2, s / 2); ctx.lineTo(s / 2, s / 2); ctx.lineTo(0, -s / 2); } else ctx.rect(-s / 2, -s * 0.35, s, s * 0.7);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
