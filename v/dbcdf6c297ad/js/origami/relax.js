/* The folded paper let go, as a sheet that bends and does not stretch (mesh.js): its folds spring open a little, the ones its pose names as far as they
   are told, the hands of the pose pull where they hold, and no layer goes through another. Worked out in small steps of time, each corner moving and
   then being put right by what holds it (position-based dynamics, with a give for each kind of hold), until it lies still. */
const DT = 1 / 60, DRAG = 0.88;      // how much of its speed a corner keeps from one step to the next
const STRETCH = 1e-7, BEND = 2.2, CREASE = 0.5, FOLD = 0.12, POSED = 0.06, HELD = 2e-4;      // the give of each hold: none along the paper, more the softer it is
const SPRING = 9;      // degrees a fold opens by itself when the paper is let go of
const CLOSE = 0.06, LOOK = 4, SHOVE = 0.02, GRIP = 0.3;      // layers further apart than this have let go of one another; steps between looking for what touches what; the most one layer is put back at a time; how far off a layer of the same wall is still found
const RAD = Math.PI / 180;

const wrap = a => a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;

/* The bend along an edge a–b between the triangles that end in c and d: 0 flat, −π when their first faces are folded together, π apart. With its
   gradient for each of the four corners, in G. */
const G = new Float64Array(12);
export const bendAt = (x, a, b, c, d) => {
  a *= 3; b *= 3; c *= 3; d *= 3;
  const ex = x[b] - x[a], ey = x[b + 1] - x[a + 1], ez = x[b + 2] - x[a + 2], l2 = ex * ex + ey * ey + ez * ez, l = Math.sqrt(l2);
  const px = x[c] - x[a], py = x[c + 1] - x[a + 1], pz = x[c + 2] - x[a + 2], qx = x[d] - x[a], qy = x[d + 1] - x[a + 1], qz = x[d + 2] - x[a + 2];
  const nx = ey * pz - ez * py, ny = ez * px - ex * pz, nz = ex * py - ey * px, mx = qy * ez - qz * ey, my = qz * ex - qx * ez, mz = qx * ey - qy * ex;
  const n2 = nx * nx + ny * ny + nz * nz, m2 = mx * mx + my * my + mz * mz;
  if (n2 < 1e-16 || m2 < 1e-16 || l2 < 1e-16) { G.fill(0); return 0; }
  const sin = ((ny * mz - nz * my) * ex + (nz * mx - nx * mz) * ey + (nx * my - ny * mx) * ez) / l, cos = nx * mx + ny * my + nz * mz;
  const u = -l / n2, v = -l / m2, s = (px * ex + py * ey + pz * ez) / l2, t = (qx * ex + qy * ey + qz * ez) / l2;
  G[6] = u * nx; G[7] = u * ny; G[8] = u * nz; G[9] = v * mx; G[10] = v * my; G[11] = v * mz;
  for (let k = 0; k < 3; k++) { G[k] = -(1 - s) * G[6 + k] - (1 - t) * G[9 + k]; G[3 + k] = -s * G[6 + k] - t * G[9 + k]; }
  return Math.atan2(sin, cos);
};

/* The corner of the mesh nearest a point of the folded model, on the layer toward the eye ('top'), the furthest ('under'), or one an earlier step
   folded ({ has, not }, as in a step). */
const among = (f, { has, not }) => { const any = v => [].concat(v).some(t => f.tags.includes(t)); return (has == null || any(has)) && (not == null || !any(not)); };
const cornerAt = (mesh, facets, [px, py], layer = 'top') => {
  const q = [px / mesh.size, py / mesh.size];
  let best = -1, score = Infinity;
  facets.forEach((f, i) => {
    if (typeof layer === 'object' && !among(f, layer)) return;
    const rank = layer === 'under' ? f.z : -f.z;
    for (const k of mesh.corners[i]) { const far = Math.hypot(mesh.x[3 * k] - q[0], mesh.x[3 * k + 1] - q[1]), s = Math.round(far / 0.03) * 1000 + rank + far; if (s < score) { score = s; best = k; } }
  });
  return best;
};

/* A model opening: { x: where its corners are, to(t): it opens as far as t of the way, 0 to 1, and no way back }. pose, all of it optional:
     open: [{ step, to, of }]: the fold that step made stands to degrees from shut; or the crease it left is bent that far, its sides toward the eye (below
       0, away from it); of: in these layers only ({ has, not })
     curl: { by, up }: the whole model bent as round a post, by radians for each sheet's length, its sides away from the eye; up: the way the post
       stands, in degrees from upright
     pull: [{ from, to, gap, at }]: two points of the folded model, each [x, y, layer], held gap apart (in the model's lengths); at: or one point, held there
     hold: the walls that stay whole while the model is opened, each a list of which layers are in it ({ has, not }): those lie on each other
     spring: how far the other folds open; steps: how long it takes */
export function relaxed(mesh, facets, pose = {}) {
  const { n, tris, edges, uv, thick } = mesh, x = Float64Array.from(mesh.x), was = new Float64Array(3 * n), v = new Float64Array(3 * n), steps = pose.steps || 360, spring = pose.spring ?? SPRING;
  for (let k = 0; k < n; k++) x[3 * k + 2] += 1e-4 * Math.sin(12.9898 * uv[k][0] + 78.233 * uv[k][1]);      // no sheet is quite flat: it must not balance on an edge

  const links = [];      // along the paper: every side of every triangle
  for (const e of edges) links.push(e.a, e.b);
  const round = ({ a, b, c, d, way }) => {      // how far an edge bends when the paper goes round a post
    if (!pose.curl) return 0;
    const lean = (pose.curl.up || 0) * RAD, at = k => [x[3 * k], x[3 * k + 1]], [A, B, C, D] = [a, b, c, d].map(at), ex = B[0] - A[0], ey = B[1] - A[1], l = Math.hypot(ex, ey) || 1, nx = -ey / l, ny = ex / l;
    const apart = Math.abs((C[0] - D[0]) * nx + (C[1] - D[1]) * ny) / 2, along = nx * Math.cos(lean) + ny * Math.sin(lean);
    return -way * pose.curl.by * apart * along * along;
  };
  const long = edges.map(e => e.long), bends = edges.filter(e => e.d >= 0).map(e => {
    const named = e.step != null && (pose.open || []).find(o => o.step === e.step && (!o.of || among(facets[mesh.facetOf[e.one]], o.of)));
    if (e.kind === 'fold') return { ...e, shut: e.way * Math.PI, rest: e.way * (Math.PI - (named ? named.to : spring) * RAD), give: named ? POSED : FOLD };
    return { ...e, shut: 0, rest: named ? e.way * named.to * RAD : round(e), give: named ? POSED : e.kind === 'crease' ? CREASE : pose.curl ? BEND / 4 : BEND };
  });
  const pulls = (pose.pull || []).flatMap(p => {
    const a = cornerAt(mesh, facets, p.from, p.from[2]), b = p.to ? cornerAt(mesh, facets, p.to, p.to[2]) : -1;
    if (a < 0 || (p.to && b < 0)) return [];      // folded otherwise than the model asks, it has no such layer to take hold of
    const d = b < 0 ? 0 : Math.hypot(...[0, 1, 2].map(k => x[3 * a + k] - x[3 * b + k]));
    return { a, b, d, gap: (p.gap || 0) / mesh.size, at: p.at && p.at.map(c => c / mesh.size), from: [0, 1, 2].map(k => x[3 * a + k]), give: p.give || HELD };
  });

  const byFacet = facets.map(() => []);
  tris.forEach((t, i) => byFacet[mesh.facetOf[i]].push(i));
  const own = facets.map((_, i) => new Set(mesh.corners[i]));
  const wall = facets.map(f => (pose.hold || []).findIndex(list => [].concat(list).some(which => among(f, which))));
  let touching = [];      // { k: a corner, t: the triangle it lies against, way: the side it stays on, held: how far from it at most, in one wall with it }
  const look = () => {
    touching = [];
    mesh.over.forEach((list, facet) => list.forEach(({ facet: other, way }) => {
      const held = wall[facet] >= 0 && wall[facet] === wall[other] ? thick * Math.abs(facets[facet].z - facets[other].z) : Infinity, reach = held < GRIP ? GRIP : CLOSE;
      for (const k of mesh.corners[facet]) {
        if (own[other].has(k)) continue;
        const px = x[3 * k], py = x[3 * k + 1], pz = x[3 * k + 2];
        let best = null, near = reach;
        for (const i of byFacet[other]) {
          const [a, b, c] = tris[i], ax = x[3 * a], ay = x[3 * a + 1], az = x[3 * a + 2], dx = px - ax, dy = py - ay, dz = pz - az;
          if (dx * dx + dy * dy + dz * dz > 0.04) continue;
          const ux = x[3 * b] - ax, uy = x[3 * b + 1] - ay, uz = x[3 * b + 2] - az, wx = x[3 * c] - ax, wy = x[3 * c + 1] - ay, wz = x[3 * c + 2] - az;
          const uu = ux * ux + uy * uy + uz * uz, uw = ux * wx + uy * wy + uz * wz, ww = wx * wx + wy * wy + wz * wz, du = dx * ux + dy * uy + dz * uz, dw = dx * wx + dy * wy + dz * wz, det = uu * ww - uw * uw;
          const s = (ww * du - uw * dw) / det, t = (uu * dw - uw * du) / det;
          if (s < -0.02 || t < -0.02 || s + t > 1.02) continue;
          const far = Math.hypot(dx - s * ux - t * wx, dy - s * uy - t * wy, dz - s * uz - t * wz);
          if (far < near) { near = far; best = i; }
        }
        if (best != null) touching.push({ k, t: tris[best], way, held });
      }
    }));
  };

  const A = DT * DT; let done = 0;
  const push = (k, dx, dy, dz) => { x[3 * k] += dx; x[3 * k + 1] += dy; x[3 * k + 2] += dz; };
  const set = (k, dx, dy, dz) => { push(k, dx, dy, dz); was[3 * k] += dx; was[3 * k + 1] += dy; was[3 * k + 2] += dz; };
  const apart = () => {      // what went through another layer is put back on its own side of it, and gains no speed by that, or a deep stack would burst
    for (const { k: c, t: [p, q, r], way, held: most } of touching) {
      const ax = x[3 * p], ay = x[3 * p + 1], az = x[3 * p + 2], ux = x[3 * q] - ax, uy = x[3 * q + 1] - ay, uz = x[3 * q + 2] - az, wx = x[3 * r] - ax, wy = x[3 * r + 1] - ay, wz = x[3 * r + 2] - az;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = way * (Math.hypot(nx, ny, nz) || 1e-9); nx /= l; ny /= l; nz /= l;
      const d = (x[3 * c] - ax) * nx + (x[3 * c + 1] - ay) * ny + (x[3 * c + 2] - az) * nz;
      if ((d >= thick && d <= most) || (most > GRIP && d < -CLOSE)) continue;
      const s = Math.max(-SHOVE, Math.min(SHOVE, (d < thick ? thick : most) - d)) * 0.3;
      set(c, s * nx, s * ny, s * nz); for (const o of [p, q, r]) set(o, -s * nx / 3, -s * ny / 3, -s * nz / 3);
    }
  };
  const firm = () => {      // every side of every triangle as long as it is on the sheet
    for (let i = 0, j = 0; i < long.length; i++, j += 2) {
      const a = 3 * links[j], b = 3 * links[j + 1], dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, s = -(l - long[i]) / (2 + STRETCH / A) / l;
      x[a] += s * dx; x[a + 1] += s * dy; x[a + 2] += s * dz; x[b] -= s * dx; x[b + 1] -= s * dy; x[b + 2] -= s * dz;
    }
  };
  const step = () => {
    const k = Math.min(1, done / (steps * 0.6)), go = k * k * (3 - 2 * k);      // how far it has been let go of
    if (done % LOOK === 0) look();
    was.set(x);
    for (let i = 0; i < 3 * n; i++) { v[i] *= DRAG; x[i] += v[i] * DT; }
    for (const p of pulls) {
      if (p.b < 0) { const s = 1 / (1 + p.give / A); for (let c = 0; c < 3; c++) x[3 * p.a + c] += s * (p.from[c] + (p.at[c] - p.from[c]) * go - x[3 * p.a + c]); continue; }
      const dx = x[3 * p.a] - x[3 * p.b], dy = x[3 * p.a + 1] - x[3 * p.b + 1], dz = x[3 * p.a + 2] - x[3 * p.b + 2], l = Math.hypot(dx, dy, dz) || 1e-9, s = -(l - (p.d + (p.gap - p.d) * go)) / (2 + p.give / A) / l;
      push(p.a, s * dx, s * dy, s * dz); push(p.b, -s * dx, -s * dy, -s * dz);
    }
    for (const e of bends) {
      const rest = e.shut + (e.rest - e.shut) * go, off = Math.max(-0.4, Math.min(0.4, wrap(bendAt(x, e.a, e.b, e.c, e.d) - rest)));
      let w = e.give / A;
      for (let i = 0; i < 12; i++) w += G[i] * G[i];
      const s = -off / w;
      push(e.a, s * G[0], s * G[1], s * G[2]); push(e.b, s * G[3], s * G[4], s * G[5]); push(e.c, s * G[6], s * G[7], s * G[8]); push(e.d, s * G[9], s * G[10], s * G[11]);
    }
    for (let round = 0; round < 4; round++) { if (round % 2) apart(); firm(); }
    for (let i = 0; i < 3 * n; i++) v[i] = (x[i] - was[i]) / DT;
    done++;
  };
  return { x, to(t) { const till = Math.round(steps * Math.min(1, t)); while (done < till) step(); } };
}
