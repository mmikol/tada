/* The paper: flat facets, each a convex polygon in the paper's folded state, which side is up, how high it lies (z), which steps folded it (tags), the
   lines it was turned over, in order (over), and the creases left on it, each its ends and its step. A fold cuts every facet it takes along the crease and turns the part on the moving side over the line. A step's fold is known by
   its number, 0 on; a free one, made anywhere, by a number between the steps it came between (after step 2 and before step 3: 2.5). No drawing here. */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const lineOf = ([a, b]) => { const d = sub(b, a), n = Math.hypot(d[0], d[1]); return { p: a, d: [d[0] / n, d[1] / n] }; };
export const side = (L, q) => L.d[0] * (q[1] - L.p[1]) - L.d[1] * (q[0] - L.p[0]);      // + on one side, − on the other, and the distance
export const reflect = (L, q) => { const t = dot(sub(q, L.p), L.d), f = [L.p[0] + L.d[0] * t, L.p[1] + L.d[1] * t]; return [2 * f[0] - q[0], 2 * f[1] - q[1]]; };
/* An outline's area, its sign the way round it goes. */
export const signed = pts => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const areaOf = facets => facets.reduce((s, f) => s + Math.abs(signed(f.pts)), 0);
export const inside = (pts, [x, y]) => { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) on = !on; } return on; };
export const isFree = i => i % 1 !== 0;      // a fold known by this number is a free one
const EPS = 1e-9;

/* The part of a convex polygon on one side of a line (sign 1 or −1). */
export function clip(pts, L, sign) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], sa = sign * side(L, a), sb = sign * side(L, b);
    if (sa >= -EPS) out.push(a);
    if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.length >= 3 && Math.abs(signed(out)) > 1e-7 ? out : null;
}
const clipSeg = ([a, b, i], L, sign) => {      // of a crease, which keeps the number of its step
  const sa = sign * side(L, a), sb = sign * side(L, b);
  if (sa < -EPS && sb < -EPS) return null;
  if (sa >= -EPS && sb >= -EPS) return [a, b, i];
  const t = sa / (sa - sb), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return sa >= -EPS ? [a, m, i] : [m, b, i];
};
/* Where a line crosses a convex polygon, as a segment, or null. */
export function cross(pts, L) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], sa = side(L, a), sb = side(L, b);
    const at = q => { const t = dot(sub(q, L.p), L.d); lo = Math.min(lo, t); hi = Math.max(hi, t); };
    if (Math.abs(sa) <= 1e-7) at(a);
    if ((sa > 1e-7 && sb < -1e-7) || (sa < -1e-7 && sb > 1e-7)) { const t = sa / (sa - sb); at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return hi - lo > 1e-6 ? [[L.p[0] + L.d[0] * lo, L.p[1] + L.d[1] * lo], [L.p[0] + L.d[0] * hi, L.p[1] + L.d[1] * hi]] : null;
}
/* Where a line crosses the whole paper: from the first facet it meets to the last, or null. */
export const crossAll = (facets, L) => {
  const along = q => dot(sub(q, L.p), L.d), ends = facets.flatMap(f => cross(f.pts, L) || []).sort((p, q) => along(p) - along(q));
  return ends.length ? [ends[0], ends[ends.length - 1]] : null;
};

export const sheet = (pts, up = true) => [{ pts: pts.map(p => p.slice()), up, z: 0, tags: [], over: [], creases: [] }];      // up: the coloured side toward the eye
const any = (f, v) => [].concat(v).some(t => f.tags.includes(t));
const takes = (f, only) => !only || ((!('has' in only) || any(f, only.has)) && (!('not' in only) || !any(f, only.not)));      // has: any of these folds; not: none of them

/* Where the facets are joined: each edge two of them share on the flat sheet, { a, b: the two, by number, ends: where it begins and ends }, each end a
   place on a's outline and on b's: [k, t], t of the way from corner k to the next. along() is that place, the outline lying anywhere, flat or not. */
export const along = (pts, [k, t]) => { const p = pts[k], q = pts[(k + 1) % pts.length]; return p.map((v, d) => v + (q[d] - v) * t); };
const sharedEdge = (A, B) => {
  for (let i = 0; i < A.length; i++) {
    const p = A[i], q = A[(i + 1) % A.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 1e-5) continue;
    const L = lineOf([p, q]), at = r => dot(sub(r, p), L.d);
    for (let j = 0; j < B.length; j++) {
      const r = B[j], s = B[(j + 1) % B.length];
      if (Math.abs(side(L, r)) > 1e-6 || Math.abs(side(L, s)) > 1e-6) continue;
      const u = at(r), v = at(s), lo = Math.max(0, Math.min(u, v)), hi = Math.min(long, Math.max(u, v));
      if (hi - lo > 1e-4) return [lo, hi].map(t => ({ a: [i, t / long], b: [j, (t - u) / (v - u)] }));
    }
  }
  return null;
};
export function joins(facets) {
  const flat = facets.map(f => f.over.reduceRight((pts, L) => pts.map(q => reflect(L, q)), f.pts)), out = [];
  for (let a = 0; a < flat.length; a++) for (let b = a + 1; b < flat.length; b++) { const ends = sharedEdge(flat[a], flat[b]); if (ends) out.push({ a, b, ends }); }
  return out;
}
/* The facets a step folds: the layers it names, and those that must come with them, as paper does not tear: joined to one of them on the side that
   moves. A model folded as its steps say has none of those; free folds can make some. */
const takenBy = (facets, step, L, sign) => {
  const taken = new Set(facets.filter(f => takes(f, step.only))), named = taken.size;
  if (!step.only || !named) return { taken, more: false };
  const tied = joins(facets).filter(j => j.ends.some(e => sign * side(L, along(facets[j.a].pts, e.a)) > 1e-5)).map(j => [facets[j.a], facets[j.b]]);
  for (let was = 0; was < taken.size;) { was = taken.size; for (const two of tied) if (two.some(f => taken.has(f))) two.forEach(f => taken.add(f)); }
  return { taken, more: taken.size > named };
};

/* One fold: the facets that stay, and the ones that turn over, with where they come to lie; more: it took layers the step does not name. A reverse fold turns the layers on both sides of a
   spine (the fold that made it) at once: inside, the point is pushed in between them; outside, it wraps around them. */
export function fold(facets, step, i) {
  const L = lineOf(step.line), sign = Math.sign(side(L, step.move)) || 1;
  const stay = [], go = [], { taken, more } = takenBy(facets, step, L, sign);
  for (const f of facets) {
    if (!taken.has(f)) { stay.push(f); continue; }
    const a = clip(f.pts, L, sign), b = clip(f.pts, L, -sign);
    const cut = (pts, s) => f.creases.map(c => clipSeg(c, L, s)).filter(Boolean);
    if (b) stay.push({ ...f, pts: b, creases: cut(b, -sign) });
    if (a) go.push({ ...f, pts: a, creases: cut(a, sign) });
  }
  const zs = facets.map(f => f.z), top = Math.max(...zs), low = Math.min(...zs);
  const gz = go.map(f => f.z), gTop = Math.max(...gz), gLow = Math.min(...gz);
  const zOf = new Map(go.map(f => [f, step.kind === 'mountain' ? low - 1 - (f.z - gLow) : top + 1 + (gTop - f.z)]));      // a flap turned over the front lies with its top layer nearest; behind, the reverse
  let mid = null;
  if (step.reverse) {
    const a = go.filter(f => f.tags.includes(step.spine)), b = go.filter(f => !f.tags.includes(step.spine));
    if (a.length && b.length) {
      const hi = g => Math.max(...g.map(f => f.z)), lo = g => Math.min(...g.map(f => f.z));
      const [front, back] = hi(a) > hi(b) ? [a, b] : [b, a], fLow = lo(front), bTop = hi(back);
      if (step.reverse === 'outside') {      // the front half over the front, the back half behind: the point wraps around the outside
        for (const f of front) zOf.set(f, top + 1 + (hi(front) - f.z));
        for (const f of back) zOf.set(f, low - 1 - (f.z - lo(back)));
      } else {      // inside: between the halves (mid), each half's outer layer nearest the spine
        const span = (fLow - bTop) / 2; mid = (fLow + bTop) / 2;
        front.slice().sort((p, q) => p.z - q.z).forEach((f, k) => zOf.set(f, fLow - span * (k + 1) / (front.length + 1)));
        back.slice().sort((p, q) => q.z - p.z).forEach((f, k) => zOf.set(f, bTop + span * (k + 1) / (back.length + 1)));
      }
    }
  }
  const moved = go.map(f => ({
    ...f, pts: f.pts.map(q => reflect(L, q)).reverse(), up: !f.up, tags: f.tags.concat(i), over: f.over.concat(L), creases: f.creases.map(([a, b, i]) => [reflect(L, a), reflect(L, b), i]), z: zOf.get(f),
  }));
  return { stay, go, moved, more, line: L, sign, mid, all: rank(stay.concat(moved)) };
}
const rank = fs => { const order = fs.slice().sort((a, b) => a.z - b.z); return order.map((f, k) => ({ ...f, z: k })); };
/* A fold anywhere, along a line and through every layer: the smaller part of the paper turns over the larger, as a hand would do it; of two alike, the
   part toward a point. Null when the line misses the paper. */
export const freeFold = (facets, line, toward, i) => {
  const over = move => fold(facets, { line, move, kind: 'valley' }, i), res = over(toward);
  if (!res.go.length || !res.stay.length) return null;
  return areaOf(res.go) - areaOf(res.stay) > 1e-6 ? over(reflect(res.line, toward)) : res;
};
/* A step as the paper lies now, which free folds may have changed: null when its line no longer crosses the layers it folds, with paper left on the other
   side; and the point it moves, when no paper is there any more, the middle of the largest part that moves. */
export const stepOn = (facets, step) => {
  const { go, stay, line } = fold(facets, step);
  if (!stay.length || !go.some(f => cross(f.pts, line))) return null;
  if (go.some(f => inside(f.pts, step.move))) return step;
  const { pts } = go.reduce((a, b) => areaOf([b]) > areaOf([a]) ? b : a);
  return { ...step, move: [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length) };
};

/* A crease and no fold: the line, drawn on every facet the step would take. */
function crease(facets, step, i) {
  const L = lineOf(step.line);
  return facets.map(f => { if (!takes(f, step.only)) return f; const c = cross(f.pts, L); return c ? { ...f, creases: f.creases.concat([[...c, i]]) } : f; });
}
export const apply = (facets, step, i) => step.unfold ? crease(facets, step, i) : fold(facets, step, i).all;
export const unfolded = model => sheet(model.paper, model.start !== 'white');      // 'white': the paper begins white side up, as so many models do
export const play = (model, upto = model.steps.length) => model.steps.slice(0, upto).reduce((fs, s, i) => apply(fs, s, i), unfolded(model));
export const bounds = facets => {
  const xs = facets.flatMap(f => f.pts.map(p => p[0])), ys = facets.flatMap(f => f.pts.map(p => p[1]));
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
