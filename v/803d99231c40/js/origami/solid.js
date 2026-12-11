/* A folded model as a solid: its layers (folding.js) made one sheet of small triangles (mesh.js) and let go, to open as paper does (relax.js). */
import { inside } from './folding.js';
import { back, meshOf } from './mesh.js';
import { relaxed } from './relax.js';

const LAYER = 0.0022, THICK = 24;      // how far apart the layers lie, in sheets; more of them than this lie closer together, the stack no thicker
const AJAR = 38;      // how far each fold of a blank sheet springs open, in degrees
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* { mesh, size: how long a sheet is in the model's own lengths, to(k): it opens as far as k, 0 to 1, and no way back, box(): how far it reaches now, two
   corners, at(k): where its corner k is, both in the model's lengths }. */
export function solidOf(model, facets) {
  const mesh = meshOf(facets, LAYER * Math.min(1, THICK / facets.length)), { size, n } = mesh;
  const sheet = relaxed(mesh, facets, model.steps.length ? model.shape : { spring: AJAR }), { x } = sheet;
  return {
    mesh, size, to: sheet.to,
    box() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < 3 * n; i++) { const v = x[i] * size, d = i % 3; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; } return [lo, hi]; },
    at: k => [x[3 * k] * size, x[3 * k + 1] * size, x[3 * k + 2] * size],
  };
}
/* The paper at a point of the flat model, on its front or its back: { side: which side of the sheet shows there, 0 the first, at: a function that takes a
   point of the flat model near it to its place on the sheet (in sheets) }. Null where there is no paper. */
export const paperAt = (facets, size, [x, y], behind) => {
  const here = facets.filter(f => inside(f.pts, [x, y + 0.02]));      // a hair down, as finishOf looks
  if (!here.length) return null;
  const f = here.reduce((a, b) => (b.z > a.z) === !behind ? b : a);
  return { side: (f.over.length % 2 === 1) !== !!behind ? 1 : 0, at: q => back(f, q).map(c => c / size) };
};
