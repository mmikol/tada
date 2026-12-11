/* The open paper, drawn: each side in its own colour, lit from above and in front, throwing its shadow on itself, with a hairline along every fold and
   edge. It is drawn by WebGL on a canvas of its own, and that is laid on the game's. A browser without WebGL gets the same paper, drawn
   a pixel at a time, with no shadows on it.
   Points come turned as they are seen (x to the right, y down, z toward the eye, about the middle), in sheets. */

const unit = v => { const l = Math.hypot(...v); return v.map(c => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SUN = unit([-0.3, -0.66, 0.78]), EAST = unit(cross([0, 1, 0], SUN)), SOUTH = cross(SUN, EAST);      // where the light comes from, and the two ways across it
const REACH = 1.6, SHADE = 1024;      // the shadow's picture: how far from the middle it goes, and its size
const LAYER = 0.012;      // how much nearer the eye a layer is taken to be than the one under it, in sheets, where they lie together
const FAR = 9;      // an edge of a triangle with no line on it

const VERT = `#version 300 es
#define LAYER ${LAYER}
in vec3 p, n, e, uv; uniform vec4 view, lens; uniform vec3 sun, east, south; uniform float reach; out vec3 vn, ve, vl; out vec2 vuv;
void main() {
  float w = 1.0 - p.z / lens.z; vec2 at = view.xy + lens.xy * p.xy / w;
  float near = p.z + uv.z * clamp(n.z * 6.0, -1.0, 1.0) * LAYER;      // of layers that lie together, the one on top is seen
  gl_Position = vec4((at / view.zw * 2.0 - 1.0) * vec2(1, -1) * w, -near / reach * 0.5 * w, w);
  vn = n; ve = e; vuv = uv.xy; vl = vec3(dot(p, east), dot(p, south), dot(p, sun)) / reach;
}`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vn, ve, vl; in vec2 vuv; uniform vec3 sun, first, second; uniform vec4 box; uniform float line, art; uniform sampler2DShadow shade; uniform sampler2D marks, marks2; out vec4 color;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float grain(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
void main() {
  vec3 n = normalize(vn); bool top = gl_FrontFacing; if (n.z < 0.0) n = -n;
  vec3 paper = top ? first : second;
  if (art > 0.5) { vec2 at = (vuv - box.xy) / box.zw; vec4 m = top ? texture(marks, at) : texture(marks2, at); paper = mix(paper, m.rgb / max(m.a, 0.001), m.a); }
  paper *= 0.985 + 0.03 * grain(vuv * 170.0) * grain(vuv * 61.0 + 7.0);
  float facing = dot(n, sun), lit = 0.0;
  if (facing > 0.0) {
    vec3 at = vl * 0.5 + 0.5; float bias = 0.004 + 0.010 * (1.0 - facing), turn = hash(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 12; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + 0.5) / 12.0) * 0.011; lit += texture(shade, vec3(at.xy + r * vec2(cos(a), sin(a)), 1.0 - at.z - bias)); }
    lit /= 12.0;
  }
  float sky = 0.5 - 0.5 * n.y, light = 0.64 + 0.10 * sky + 0.10 * n.z + 0.27 * facing * lit + 0.05 * max(0.0, -facing);
  vec3 c = paper * mix(vec3(0.97, 0.965, 1.01), vec3(1.02, 1.0, 0.97), clamp(light * 1.6 - 0.8, 0.0, 1.0)) * light;
  vec3 px = ve / max(fwidth(ve), 1e-6); float ink = 1.0 - smoothstep(line * 0.4, line * 1.1, min(px.x, min(px.y, px.z)));
  color = vec4(mix(c, c * 0.42, ink * 0.75), 1.0);
}`;
const DARK_VERT = `#version 300 es
in vec3 p; uniform vec3 sun, east, south; uniform float reach;
void main() { vec3 q = vec3(dot(p, east), dot(p, south), dot(p, sun)) / reach; gl_Position = vec4(q.xy, -q.z, 1); }`;
const DARK_FRAG = `#version 300 es
precision mediump float; void main() {}`;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

function studio() {      // the canvas and what it draws with, or null where there is no WebGL
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
  if (!gl) return null;
  const program = (vert, frag) => {
    const pr = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const sh = gl.createShader(kind); gl.shaderSource(sh, text); gl.compileShader(sh); gl.attachShader(pr, sh); }
    ['p', 'n', 'e', 'uv'].forEach((name, i) => gl.bindAttribLocation(pr, i, name));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'the paper could not be lit');
    return { pr, at: new Proxy({}, { get: (memo, name) => name in memo ? memo[name] : memo[name] = gl.getUniformLocation(pr, name) }) };
  };
  const paint = program(VERT, FRAG), dark = program(DARK_VERT, DARK_FRAG), moving = gl.createBuffer(), still = gl.createBuffer(), all = gl.createVertexArray();
  gl.bindVertexArray(all);
  gl.bindBuffer(gl.ARRAY_BUFFER, moving); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, still); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 24, 12);
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  const texture = (unitNo, kind) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, kind); return t; };
  const shade = texture(0, gl.LINEAR), under = gl.createFramebuffer();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADE, SHADE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, under); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const marks = [texture(1, gl.LINEAR_MIPMAP_LINEAR), texture(2, gl.LINEAR_MIPMAP_LINEAR)];
  gl.enable(gl.DEPTH_TEST);
  return { cv, gl, paint, dark, moving, still, under, marks };
}

/* The way a triangle's first face looks, its corners seen where they are. */
const facing = (seen, t) => { const [a, b, c] = t.map(k => [seen[3 * k], seen[3 * k + 1], seen[3 * k + 2]]); return unit(cross(b.map((v, i) => v - a[i]), c.map((v, i) => v - a[i]))); };

/* A mesh made ready to draw (mesh.js): sheet(x, turn) works out where every corner is seen, and how each piece of paper leans there. */
function cut(mesh) {
  const { tris, edges, pieceOf, facetOf, lift, uv, n } = mesh, still = new Float32Array(tris.length * 18), moving = new Float32Array(tris.length * 18), lined = new Map();
  for (const e of edges) if (e.kind !== 'flat') { lined.set(e.a * n + e.b, e); lined.set(e.b * n + e.a, e); }
  const slots = new Map(), slot = tris.flatMap((t, i) => t.map(k => { const key = pieceOf[i] * n + k; if (!slots.has(key)) slots.set(key, slots.size); return slots.get(key); }));      // a corner of two pieces leans two ways
  tris.forEach((t, i) => t.forEach((k, j) => {
    for (let s = 0; s < 3; s++) {      // how far the corner is from each side that has a line on it: the side across from corner s
      const a = t[(s + 1) % 3], b = t[(s + 2) % 3], A = uv[a], B = uv[b];
      still[(i * 3 + j) * 6 + s] = lined.has(a * n + b) ? (j === s ? Math.abs((B[0] - A[0]) * (uv[k][1] - A[1]) - (B[1] - A[1]) * (uv[k][0] - A[0])) / Math.hypot(B[0] - A[0], B[1] - A[1]) : 0) : FAR;
    }
    still.set([uv[k][0], uv[k][1], lift[facetOf[i]]], (i * 3 + j) * 6 + 3);
  }));
  const lean = new Float64Array(slots.size * 3), seen = new Float64Array(n * 3), us = uv.map(q => q[0]), vs = uv.map(q => q[1]);
  const box = [Math.min(...us), Math.min(...vs), Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)];
  const sheet = turn => {
    for (let k = 0; k < n; k++) turn(k, seen);
    lean.fill(0);
    tris.forEach(([a, b, c], i) => {
      a *= 3; b *= 3; c *= 3;
      const ux = seen[b] - seen[a], uy = seen[b + 1] - seen[a + 1], uz = seen[b + 2] - seen[a + 2], wx = seen[c] - seen[a], wy = seen[c + 1] - seen[a + 1], wz = seen[c + 2] - seen[a + 2], m = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (let j = 0; j < 3; j++) for (let d = 0; d < 3; d++) lean[3 * slot[3 * i + j] + d] += m[d];
    });
    tris.forEach((t, i) => t.forEach((k, j) => { const o = (3 * i + j) * 6, s = 3 * slot[3 * i + j], l = Math.hypot(lean[s], lean[s + 1], lean[s + 2]) || 1; for (let d = 0; d < 3; d++) { moving[o + d] = seen[3 * k + d]; moving[o + 3 + d] = lean[s + d] / l; } }));
    return moving;
  };
  return { still, sheet, seen, box, count: tris.length * 3 };
}

/* The same without WebGL, a pixel at a time: no shadows on the paper, and all else as above. plain() gives what draws a mesh made ready so. */
function plain() {
  const cv = document.createElement('canvas'), on = cv.getContext('2d');
  let marks = null, no = 0;
  return (r, { ctx, colors, at, scale, depth, screen: { W, H, dpr }, art }) => {
    const { mesh: { tris, lift, facetOf }, seen, still, box } = r, fine = Math.min(2, dpr), w = Math.round(W * fine), h = Math.round(H * fine), paint = colors.map(rgb), nearest = new Float32Array(w * h).fill(-Infinity);
    cv.width = w; cv.height = h;
    const out = on.createImageData(w, h), into = out.data;
    if (art && no !== art.no) { no = art.no; marks = art.sides.map(side => side.getContext('2d').getImageData(0, 0, side.width, side.height)); }
    tris.forEach((t, i) => {
      const n = facing(seen, t), up = lift[facetOf[i]] * Math.max(-1, Math.min(1, n[2] * 6)) * LAYER, lit = 0.74 + 0.27 * Math.max(0, Math.sign(n[2]) * n.reduce((sum, v, d) => sum + v * SUN[d], 0));
      const [a, b, c] = t.map(k => { const far = 1 - seen[3 * k + 2] / depth; return [(at[0] + scale[0] * seen[3 * k] / far) * fine, (at[1] + scale[1] * seen[3 * k + 1] / far) * fine, seen[3 * k + 2] + up]; });
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), side = area > 0 ? 0 : 1, paper = paint[side], ink = marks && marks[side];
      if (!area) return;
      const high = [0, 1, 2].map(s => { const q = [a, b, c], e = q[(s + 1) % 3], f = q[(s + 2) % 3]; return still[(i * 3 + s) * 6 + s] === FAR ? Infinity : Math.abs(area) / Math.hypot(f[0] - e[0], f[1] - e[1]); });      // in pixels, from a side with a line on it to the corner across
      const uv = [3, 4].map(d => [0, 1, 2].map(s => still[(i * 3 + s) * 6 + d]));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= x1; x++) {
        const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, q = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area, u = 1 - v - q, z = u * a[2] + v * b[2] + q * c[2], px = y * w + x;
        if (u < -1e-6 || v < -1e-6 || q < -1e-6 || z <= nearest[px]) continue;
        nearest[px] = z;
        let dim = lit, color = paper;
        if (ink) {
          const mx = Math.floor((u * uv[0][0] + v * uv[0][1] + q * uv[0][2] - box[0]) / box[2] * ink.width), my = Math.floor((u * uv[1][0] + v * uv[1][1] + q * uv[1][2] - box[1]) / box[3] * ink.height), o = 4 * (my * ink.width + mx), m = ink.data[o + 3] / 255;
          if (m > 0) color = paper.map((p, d) => p + (ink.data[o + d] / 255 - p) * m);
        }
        if (Math.min(u * high[0], v * high[1], q * high[2]) < fine * 0.6) dim *= 0.55;
        for (let d = 0; d < 3; d++) into[4 * px + d] = color[d] * dim * 255;
        into[4 * px + 3] = 255;
      }
    });
    on.putImageData(out, 0, 0); ctx.drawImage(cv, 0, 0, W, H);
  };
}

/* What draws the open paper: ready(mesh, turn) puts every corner where it is seen (turn(k, out) does that for corner k), and gives what draws them:
   ({ ctx, colors: [first side, second side], at, scale: [across, down], depth, screen, art }). art: a canvas for either side of the sheet, with what is
   drawn on it, and a number that changes when it does. */
export function lamp() {
  let s, slow = null, ready = null, inked = null;      // s: undefined until it is first drawn, null where there is no WebGL
  const make = mesh => { if (!ready || ready.mesh !== mesh) { ready = { mesh, ...cut(mesh), fresh: true }; inked = null; } return ready; };
  const draw = (r, points, o) => {
    if (s === undefined || (s && s.gl.isContextLost())) { try { s = studio(); } catch { s = null; } r.fresh = true; inked = null; }      // a phone takes it away from a page long out of sight
    if (!s) { slow = slow || plain(); slow(r, o); return; }
    const { cv, gl, paint, dark } = s, { W, H, dpr } = o.screen, w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.bindBuffer(gl.ARRAY_BUFFER, s.moving); gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
    if (r.fresh) { gl.bindBuffer(gl.ARRAY_BUFFER, s.still); gl.bufferData(gl.ARRAY_BUFFER, r.still, gl.STATIC_DRAW); r.fresh = false; }
    if (o.art && inked !== o.art.no) {
      inked = o.art.no; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      o.art.sides.forEach((side, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, s.marks[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, side); gl.generateMipmap(gl.TEXTURE_2D); });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.under); gl.viewport(0, 0, SHADE, SHADE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(dark.pr);
    const sun = at => { gl.uniform3fv(at.sun, SUN); gl.uniform3fv(at.east, EAST); gl.uniform3fv(at.south, SOUTH); gl.uniform1f(at.reach, REACH); };
    sun(dark.at); gl.drawArrays(gl.TRIANGLES, 0, r.count);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(paint.pr);
    sun(paint.at); gl.frontFace(gl.CW);      // down is down on the screen, and up in WebGL
    gl.uniform4f(paint.at.view, o.at[0], o.at[1], W, H); gl.uniform4f(paint.at.lens, o.scale[0], o.scale[1], o.depth, 0); gl.uniform4fv(paint.at.box, r.box);
    gl.uniform3fv(paint.at.first, rgb(o.colors[0])); gl.uniform3fv(paint.at.second, rgb(o.colors[1])); gl.uniform1f(paint.at.line, dpr); gl.uniform1f(paint.at.art, o.art ? 1 : 0);
    gl.uniform1i(paint.at.shade, 0); gl.uniform1i(paint.at.marks, 1); gl.uniform1i(paint.at.marks2, 2);
    gl.drawArrays(gl.TRIANGLES, 0, r.count);
    o.ctx.drawImage(cv, 0, 0, W, H);
  };
  return {
    ready: (mesh, turn) => { const r = make(mesh), points = r.sheet(turn); return o => draw(r, points, o); },
    box: mesh => make(mesh).box,
    end() { const lost = s && s.gl.getExtension('WEBGL_lose_context'); if (lost) lost.loseContext(); s = null; },
  };
}
