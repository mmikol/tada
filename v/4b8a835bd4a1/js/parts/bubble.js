/* The bubble over what is selected (the page in the side list, the list shown in Lists, the choice of a switch) can be picked up, as in Apple's
   apps: pressed anywhere on them and slid, it lifts off as a clear lens, comes under the finger or the mouse, follows it over the others, stretching
   as it goes, and let go it settles on the nearest, which is then chosen as if pressed. A press on another sends the bubble there the same way. The
   lens is drawn over the page and moved by a spring; the item's own bubble is out of sight meanwhile (.lens-out, app.css).
   A finger also scrolls. Along a switch, and from the item that is selected, it slides the bubble at once (app.css gives those the touch-action for
   it); on another page of the side list it scrolls, unless it rests there a moment first. The side list scrolls by itself when the bubble is held at
   its top or foot. */
import { $ } from '../base/html.js';
import { STILL } from '../draw/motion.js';
import { hold, release } from '../draw/render.js';

/* Where bubbles are: the group, what can be chosen in it, and the one that is. */
const GROUPS = [
  { group: '.nav', item: 'a[href]:not(.back)', on: '[aria-current="page"]' },
  { group: '.lseg', item: 'a', on: '[aria-current]' },
  { group: '.seg', item: '[aria-pressed]', on: '[aria-pressed="true"]' },
];
const START = 5, EDGE = 48, REST = 180;      // how far, in px, before a press is a drag; how near the top or foot of the side list scrolls it; how long, in ms, a finger rests on another page to pick the bubble up
let lens = null;      // the bubble off its place: the node, its group, where it is and how fast it goes, and what it heads for
let grab = null;      // the press that may become a drag: the pointer, where it went down, the group's items, and the timer of a finger that has to rest first
let quiet = 0;        // a click until then is the drag's own

const plain = () => !!document.documentElement.dataset.plain;
const drawn = n => n.getClientRects().length > 0;
/* What a press is on: { g, box, n, now }, the group's kind and node, the item, and the one chosen now. */
function found(target) {
  for (const g of GROUPS) {
    const n = target.closest(g.group + ' ' + g.item), box = n && n.closest(g.group);
    if (box) return { g, box, n, now: [...box.querySelectorAll(g.item)].find(x => x.matches(g.on)) };
  }
  return null;
}
const at = n => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };

/* ---------- the lens ---------- */
function lift(box, from) {
  if (lens) drop();
  const node = document.createElement('div');
  node.className = 'lens'; node.setAttribute('aria-hidden', 'true'); node.innerHTML = '<i></i>';
  node.style.borderRadius = getComputedStyle(from).borderRadius;
  document.body.append(node);
  box.classList.add('lens-out');
  lens = { node, box, ...at(from), vx: 0, vy: 0, vw: 0, vh: 0, big: 0, vb: 0, to: from, held: false, t: performance.now(), end: 0 };
  paint();
  requestAnimationFrame(frame);
}
function drop() {
  if (!lens) return;
  lens.node.remove(); lens.box.classList.remove('lens-out');
  lens = null;
}
/* Faster along one way, longer that way and thinner the other, as a drop of water is; lifted, a little bigger than its place. */
function paint() {
  const l = lens, sx = Math.min(Math.abs(l.vx) / 9000, 0.14), sy = Math.min(Math.abs(l.vy) / 9000, 0.22), up = 1 + l.big * 0.06;
  const s = l.node.style;
  s.width = l.w + 'px'; s.height = l.h + 'px';
  s.transform = 'translate(' + (l.x - l.w / 2) + 'px,' + (l.y - l.h / 2) + 'px) scale(' + up * (1 + sx - sy * 0.35) + ',' + up * (1 + sy - sx * 0.6) + ')';
  s.setProperty('--up', String(Math.max(0, Math.min(1, l.big))));
}
/* One step of a spring: k for one key of the lens, its speed under v, towards a value. */
function spring(k, v, to, dt, stiff, damp) { lens[v] += ((to - lens[k]) * stiff - lens[v] * damp) * dt; lens[k] += lens[v] * dt; }
function frame(now) {
  const l = lens;
  if (!l) return;
  const dt = Math.min(0.032, Math.max(0.001, (now - l.t) / 1000)), n = 4;
  l.t = now;
  if (l.held) scrollBox();
  if (!l.to.isConnected || !drawn(l.to)) { if (!l.held) { drop(); return; } } else {
    const t = at(l.to), p = l.held && grab ? aim() : t, stiff = l.held ? 1400 : 420, damp = l.held ? 62 : 30;
    for (let i = 0; i < n; i++) {      // small steps, so a slow frame does not throw it
      spring('x', 'vx', p.x, dt / n, stiff, damp); spring('y', 'vy', p.y, dt / n, stiff, damp);
      spring('w', 'vw', t.w, dt / n, 420, 34); spring('h', 'vh', t.h, dt / n, 420, 34); spring('big', 'vb', l.held ? 1 : 0, dt / n, 420, 30);
    }
    const still = Math.abs(l.x - t.x) + Math.abs(l.y - t.y) < 0.6 && Math.abs(l.vx) + Math.abs(l.vy) < 24 && Math.abs(l.big) < 0.04;
    if (!l.held && (still || now > l.end)) { drop(); return; }
  }
  paint();
  requestAnimationFrame(frame);
}
const settle = n => { lens.to = n; lens.held = false; lens.end = performance.now() + 900; };

/* ---------- picked up ---------- */
const items = () => [...grab.box.querySelectorAll(grab.g.item)].filter(n => drawn(n) && !n.disabled);
/* Where the hand wants the lens: under it as it was picked up, kept to the group (the side list's goes up and down only), with some give at the ends. */
function aim() {
  const all = items().map(at), x0 = Math.min(...all.map(r => r.x)), x1 = Math.max(...all.map(r => r.x)), y0 = Math.min(...all.map(r => r.y)), y1 = Math.max(...all.map(r => r.y));
  const give = (v, a, b) => v < a ? a - Math.min(10, (a - v) / 5) : v > b ? b + Math.min(10, (v - b) / 5) : v;
  return { x: give(grab.x - grab.dx, x0, x1), y: give(grab.y - grab.dy, y0, y1) };
}
function nearest() {
  const p = aim();
  let best = null, least = Infinity;
  for (const n of items()) { const r = at(n), d = Math.max(0, Math.abs(p.x - r.x) - r.w / 4) + Math.abs(p.y - r.y) * 1.5; if (d < least) { least = d; best = n; } }
  return best;
}
const over = n => { lens.to = n || lens.to; };
/* The side list longer than the window: held at its top or foot, the bubble brings on the rest. */
function scrollBox() {
  const s = grab && grab.box.closest('.side');
  if (!s) return;
  const r = s.getBoundingClientRect(), up = r.top + EDGE - grab.y, down = grab.y - (r.bottom - EDGE), by = up > 0 ? -up : down > 0 ? down : 0, was = s.scrollTop;
  if (by) s.scrollTop += Math.max(-14, Math.min(14, by / 4));
  if (s.scrollTop !== was) over(nearest());
}
function down(ev) {
  quiet = 0;      // a new press: its click is its own
  if (grab) { stop(false); return; }      // a second finger
  if (ev.button || !ev.isPrimary || plain() || !(ev.target instanceof Element)) return;
  const f = found(ev.target);
  if (!f) return;
  const r = at(f.n), from = f.now && drawn(f.now) ? f.now : f.n;
  grab = { ...f, from, id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, dx: ev.clientX - r.x, dy: ev.clientY - r.y, on: false };
  if (ev.pointerType === 'touch' && f.box.matches('.nav') && f.n !== f.now) grab.rest = setTimeout(() => { pickUp(); over(nearest()); }, REST);
}
function pickUp() {
  grab.rest = 0; grab.on = true; hold();      // the page is not drawn again under the hand
  try { grab.n.setPointerCapture(grab.id); } catch (e) { /* the finger already lifted */ }
  lift(grab.box, grab.from); lens.held = true;
  document.body.classList.add('lensing');
}
function letGo() { if (grab) clearTimeout(grab.rest); grab = null; }
function move(ev) {
  if (!grab || ev.pointerId !== grab.id) return;
  grab.x = ev.clientX; grab.y = ev.clientY;
  if (!grab.on) {
    if (Math.hypot(grab.x - grab.x0, grab.y - grab.y0) < START) return;
    if (grab.rest) { letGo(); return; }      // it did not rest: it scrolls
    pickUp();
  }
  over(nearest());
}
function stop(go) {
  const g = grab, n = g && g.on && lens ? go ? nearest() || g.from : g.from : null;
  letGo();
  if (!n) return;
  quiet = performance.now() + 400;
  document.body.classList.remove('lensing');
  settle(n); release(false);
  if (STILL.matches) drop();
  if (n !== g.now) n.click();
}
/* A press on another: the bubble goes there from where it is. */
function pressed(ev) {
  if (ev.isTrusted && performance.now() < quiet) { ev.stopImmediatePropagation(); ev.preventDefault(); return; }      // the end of a drag is not also a press
  if (!ev.isTrusted || STILL.matches || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || !(ev.target instanceof Element)) return;
  const f = found(ev.target);
  if (f && f.now && f.now !== f.n && drawn(f.now)) { lift(f.box, f.now); settle(f.n); }
}
/* Wired once, at start (shell.js), before what answers a press. */
export function mountBubble() {
  document.addEventListener('pointerdown', down);
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', ev => { if (grab && ev.pointerId === grab.id) stop(true); });
  document.addEventListener('pointercancel', ev => { if (grab && ev.pointerId === grab.id) stop(false); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && grab && grab.on) { ev.stopPropagation(); stop(false); } }, true);
  document.addEventListener('dragstart', ev => { if (grab) ev.preventDefault(); });      // a link would be dragged off the page
  document.addEventListener('contextmenu', ev => { if (grab && grab.on) ev.preventDefault(); });      // nor does a finger that stays open a menu
  $('#nav').addEventListener('touchmove', ev => { if (grab && grab.on) ev.preventDefault(); }, { passive: false });      // the finger that rested slides the bubble, and no longer scrolls
  document.addEventListener('click', pressed, true);
}
