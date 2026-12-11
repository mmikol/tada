/* The folded paper as one sheet of small triangles, to open in 3D (relax.js). Every piece is laid back where it was on the flat sheet, and the pieces
   are knotted together there: two that share an edge share the corners along it, so the sheet stays whole however it is bent. It is the folded paper
   too: where each corner lies in the stack, which folds and creases hold it, and which piece lies over which.
   Lengths are in sheets: the sheet's area is 1. The first side is the one toward the eye before any fold. */
import { clip, isFree, lineOf, reflect, side, signed } from './folding.js';

const GRAIN = 0.082;      // how long a triangle's side is
const NEAR = 1e-5;      // corners nearer than this are one

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const back = (f, q) => f.over.reduceRight((p, L) => reflect(L, p), q);      // from the stack to the flat sheet
const onto = (f, q) => f.over.reduce((p, L) => reflect(L, p), q);      // and from the sheet to the stack

/* The pieces of the sheet, each a convex outline on it: the facets, cut along the creases that cross them. */
const piecesOf = (facets, size) => facets.flatMap((f, facet) => {
  const cuts = f.creases.map(c => ({ L: lineOf([back(f, c[0]), back(f, c[1])]), step: c[2] }));
  let list = [f.pts.map(q => back(f, q))];
  for (const { L } of cuts) list = list.flatMap(pts => { const two = [1, -1].map(s => clip(pts, L, s)).filter(Boolean); return two.length ? two : [pts]; });
  return list.map(pts => ({ facet, cuts, pts: (signed(pts) < 0 ? pts.slice().reverse() : pts).map(q => [q[0] / size, q[1] / size]) }));
});

/* The corners, knotted: near(q) is the number of the one at q, a new one when there is none. */
const knots = () => {
  const at = [], grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663, cell = 16 * NEAR;
  return {
    at,
    near(q) {
      const i = Math.floor(q[0] / cell), j = Math.floor(q[1] / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get(key(i + a, j + b)) || []) if (gap(at[k], q) < NEAR) return k;
      const k = at.push(q) - 1, home = key(i, j);
      if (grid.has(home)) grid.get(home).push(k); else grid.set(home, [k]);
      return k;
    },
  };
};

/* Triangles between points that lie in and round a convex outline (Delaunay's, a point at a time), each three numbers into pts, the way round the outline
   goes. */
export const triangles = pts => {
  const far = 1e3, all = pts.concat([[-far, -far], [far, -far], [0, far]]), n = pts.length;
  const ball = (a, b, c) => {
    const [ax, ay] = all[a], bx = all[b][0] - ax, by = all[b][1] - ay, cx = all[c][0] - ax, cy = all[c][1] - ay, d = 2 * (bx * cy - by * cx), bb = bx * bx + by * by, cc = cx * cx + cy * cy;
    const x = (cy * bb - by * cc) / d, y = (bx * cc - cx * bb) / d;
    return { v: [a, b, c], x: ax + x, y: ay + y, r: x * x + y * y };
  };
  let tris = [ball(n, n + 1, n + 2)];
  for (let p = 0; p < n; p++) {
    const [x, y] = all[p], keep = [], rim = new Map();
    for (const t of tris) {
      if ((x - t.x) ** 2 + (y - t.y) ** 2 > t.r * (1 + 1e-10)) { keep.push(t); continue; }
      for (let i = 0; i < 3; i++) { const a = t.v[i], b = t.v[(i + 1) % 3], twin = b * all.length + a; if (rim.has(twin)) rim.delete(twin); else rim.set(a * all.length + b, [a, b]); }
    }
    for (const [a, b] of rim.values()) if (Math.abs((all[b][0] - all[a][0]) * (y - all[a][1]) - (all[b][1] - all[a][1]) * (x - all[a][0])) > 1e-12) keep.push(ball(a, b, p));
    tris = keep;
  }
  return tris.map(t => t.v).filter(v => v.every(i => i < n)).map(([a, b, c]) => signed([all[a], all[b], all[c]]) > 0 ? [a, b, c] : [a, c, b]).filter(([a, b, c]) => signed([all[a], all[b], all[c]]) > 1e-9);
};

/* What two convex outlines have in common, or null when that is no more than a touch. */
const common = (P, Q) => {
  let rest = P;
  for (let i = 0; rest && i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if (gap(a, b) > 1e-9) rest = clip(rest, lineOf([a, b]), Math.sign(signed(Q))); }
  return rest && Math.abs(signed(rest)) > 1e-4 ? rest : null;
};

/* The step that parted two pieces: up to it they were folded as one. */
const partedBy = (a, b) => { const k = a.findIndex((t, i) => t !== b[i]), at = k < 0 ? a.length : k; return Math.min(...[a[at], b[at]].filter(t => t !== undefined)); };

/* { n, size, uv: each corner on the sheet, x: where it lies in the stack (x, y, z, one after another, the layers thick apart), tris, pieceOf: the piece of
   each triangle, facetOf: its facet, edges, over, thick, middle }.
   An edge { a, b, c, d, long, kind, step, way }: its ends; the corners of the triangles either side of it (d is −1 on the sheet's rim); fold, crease,
   flat or rim; the step that made it; way: which way it bends when its sides come toward the eye, or a fold when it is shut (+1 or −1, as
   relax.js measures it).
   over: for each facet, the others it lies against in the stack, with no one layer between them, { facet, way }: way is the side of the other's first
   face that it stays on. */
export function meshOf(facets, thick) {
  const size = Math.sqrt(facets.reduce((s, f) => s + Math.abs(signed(f.pts)), 0)), pieces = piecesOf(facets, size), { at, near } = knots();
  for (const p of pieces) p.ring = p.pts.map(near).filter((k, i, ring) => k !== ring[(i + 1) % ring.length]);
  const corners = at.length;      // a corner of one piece may lie along the edge of another
  const between = (a, b) => {
    const L = lineOf([at[a], at[b]]), long = gap(at[a], at[b]), on = [];
    for (let k = 0; k < corners; k++) { if (k === a || k === b || Math.abs(side(L, at[k])) > NEAR) continue; const t = ((at[k][0] - at[a][0]) * L.d[0] + (at[k][1] - at[a][1]) * L.d[1]) / long; if (t > 0 && t < 1) on.push([t, k]); }
    return on.sort((p, q) => p[0] - q[0]).map(([, k]) => k);
  };
  const parts = new Map(), split = (a, b) => {      // an edge in lengths of a grain, the same from either side
    if (a > b) return split(b, a).slice().reverse();
    const key = a + ' ' + b;
    if (!parts.has(key)) { const n = Math.max(1, Math.round(gap(at[a], at[b]) / GRAIN)); parts.set(key, Array.from({ length: n - 1 }, (_, i) => near(lerp(at[a], at[b], (i + 1) / n)))); }
    return parts.get(key);
  };
  for (const p of pieces) {
    p.ring = p.ring.flatMap((a, i) => { const b = p.ring[(i + 1) % p.ring.length]; return [a, ...between(a, b)]; });
    p.ring = p.ring.flatMap((a, i) => [a, ...split(a, p.ring[(i + 1) % p.ring.length])]);
  }
  const tris = [], pieceOf = [];
  pieces.forEach((p, piece) => {
    const walls = p.pts.map((a, i) => [a, p.pts[(i + 1) % p.pts.length]]).filter(([a, b]) => gap(a, b) > NEAR).map(lineOf), xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]), inner = [];
    const row = GRAIN * Math.sqrt(3) / 2;
    for (let j = Math.ceil(Math.min(...ys) / row); j * row < Math.max(...ys); j++) for (let i = Math.ceil(Math.min(...xs) / GRAIN) - 1; i * GRAIN < Math.max(...xs); i++) {
      const q = [(i + (j % 2 ? 0.5 : 0)) * GRAIN, j * row];
      if (walls.every(L => side(L, q) > GRAIN * 0.5)) inner.push(q);
    }
    p.all = p.ring.concat(inner.map(q => at.push(q) - 1));
    for (const t of triangles(p.all.map(k => at[k]))) { tris.push(t.map(i => p.all[i])); pieceOf.push(piece); }
  });

  const n = at.length, x = new Float64Array(3 * n), lies = new Array(n).fill(0);
  for (const p of pieces) {
    const f = facets[p.facet];
    for (const k of p.all) { const q = onto(f, [at[k][0] * size, at[k][1] * size]); x[3 * k] += q[0] / size; x[3 * k + 1] += q[1] / size; x[3 * k + 2] += f.z * thick; lies[k]++; }
  }
  for (let k = 0; k < n; k++) for (let d = 0; d < 3; d++) x[3 * k + d] /= lies[k] || 1;      // a corner on a fold lies between the layers it joins

  const turned = f => f.over.length % 2 === 1, facetOf = pieceOf.map(p => pieces[p].facet), edges = [], seen = new Map();
  tris.forEach((t, i) => t.forEach((a, j) => {
    const b = t[(j + 1) % 3], c = t[(j + 2) % 3], twin = seen.get(b * n + a);
    if (!twin) { const e = { a, b, c, d: -1, long: gap(at[a], at[b]), kind: 'rim', step: null, way: 0, one: i, two: -1 }; seen.set(a * n + b, e); edges.push(e); return; }
    const P = pieces[pieceOf[twin.one]], Q = pieces[pieceOf[i]], A = facets[P.facet], B = facets[Q.facet];
    twin.d = c; twin.two = i; twin.kind = 'flat'; twin.way = turned(A) ? 1 : -1;
    if (P === Q) return;
    if (P.facet !== Q.facet) {
      twin.step = partedBy(A.tags, B.tags);
      if (turned(A) === turned(B)) { twin.kind = 'crease'; twin.way = turned(A) ? 1 : -1; return; }
      const [up, down] = turned(A) ? [B, A] : [A, B];
      twin.kind = 'fold'; twin.way = down.z > up.z ? -1 : 1;
      return;
    }
    const cut = P.cuts.find(({ L }) => [a, b].every(k => Math.abs(side(L, [at[k][0] * size, at[k][1] * size])) < 1e-4));
    twin.kind = 'crease'; twin.step = cut ? cut.step : null; twin.way = turned(A) ? 1 : -1;
  }));
  const order = facets.map((_, i) => i).sort((a, b) => facets[a].z - facets[b].z), over = facets.map(() => []);
  order.forEach((i, at) => {
    const onIt = [];      // what lies on it so far, from it up
    for (const j of order.slice(at + 1)) {
      const both = common(facets[i].pts, facets[j].pts);
      if (!both) continue;
      const whole = Math.abs(signed(both)) * (1 - 1e-6);
      if (!onIt.some(k => { const part = common(both, facets[k].pts); return part && Math.abs(signed(part)) >= whole; })) for (const [a, b, up] of [[i, j, -1], [j, i, 1]]) over[a].push({ facet: b, way: up * (turned(facets[b]) ? -1 : 1) });
      onIt.push(j);
    }
  });
  const xs = facets.flatMap(f => f.pts.map(q => q[0])), ys = facets.flatMap(f => f.pts.map(q => q[1]));
  const lift = facets.map(f => (f.z - (facets.length - 1) / 2) * (turned(f) ? -1 : 1));      // how many layers up it is, on the side its first face looks to
  return { n, size, uv: at, x, lift, tris, pieceOf, facetOf, edges, over, thick, middle: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], corners: facets.map((f, i) => [...new Set(pieces.filter(p => p.facet === i).flatMap(p => p.all))]) };
}
export { isFree };
