/* Moving rows by dragging. A sheet's row or a list's line goes anywhere among the rows of its sheet: into another group, where the sheet is
   grouped, and then it takes that group's value (a person dragged under another household joins it). Drag by the grip with a mouse, a finger
   or a pen, or press the up and down arrow keys on the grip (those stay in the group).
   Things keep their order in seq, so a move writes one of them: a seq between its new neighbours, or, when there is no room between them, the
   ones beside it numbered again. One move is one History entry. */
import { view } from '../base/html.js';
import { rowName, tableDef } from '../base/rows.js';
import { hold, release, render } from '../draw/render.js';
import { action, curOf, write } from '../edit/write.js';
import { holdsMany, without, asKept } from '../base/calc.js';

const ROW = '[id^="r-row-"]';
/* What a grip holds: the row (el), the places on the page it can be put (zones: a group of rows), and the rows in one of them. */
function held(g) {
  const el = g.closest(ROW), box = el && el.closest('table.sh, ul.ll');
  return !box ? null : { el, zones: () => box.tagName === 'UL' ? [box] : [...box.tBodies], inZone: z => [...z.children].filter(n => n.matches(ROW)) };
}
const idOf = n => n.id.slice(6);      // r-row-<id>
const homeOf = h => h.el.parentElement;
const within = (z, y) => { const r = z.getBoundingClientRect(); return r.height > 0 && y >= r.top && y <= r.bottom; };
/* The zone the pointer is over; between zones, the nearest one. */
function zoneAt(h, y) {
  const lists = h.zones();
  let z = lists.find(n => within(n, y));
  if (!z) { let best = Infinity; for (const n of lists) { const r = n.getBoundingClientRect(), far = r.height > 0 ? Math.min(Math.abs(y - r.top), Math.abs(y - r.bottom)) : Infinity; if (far < best) { best = far; z = n; } } }
  return z || homeOf(h);
}
/* What changes besides its place when a row (cur, drawn as el) lands in another zone: it takes the value its new group shares. say: the group it went to, for History. */
function landing(cur, el, z) {
  if (z === el.parentElement) return { p: {}, say: '' };
  const t = tableDef(cur.t), g = t && z.dataset.gk ? t.fields.find(f => f.key === z.dataset.gk) : null, v = z.dataset.g || '';
  if (!g || g.title) return { p: {}, say: '' };
  const rest = holdsMany(g) && v ? without(g, [].concat(cur[g.key] || []).slice(1), v) : [];      // of several, the first is the one it is grouped by
  return { p: { [g.key]: holdsMany(g) && v ? [v].concat(rest) : asKept(g, v) }, say: z.dataset.gn || '' };
}
/* The row held, put at place `at` among the others of zone z (ids, in their order): between its new neighbours, or, with no room between those, the
   zone numbered again. Alone where it lands, it keeps its seq. */
function moveTo(h, z, ids, at) {
  const id = idOf(h.el), cur = curOf('rows', id);
  if (!cur) return;
  const { p, say } = landing(cur, h.el, z), all = ids.slice(0, at).concat(id, ids.slice(at));
  if (!Object.keys(p).length && all.join('\n') === h.inZone(z).map(idOf).join('\n')) return;      // dropped where it was
  const seqOf = k => Number((curOf('rows', k) || {}).seq) || 0, a = at > 0 ? seqOf(ids[at - 1]) : null, b = at < ids.length ? seqOf(ids[at]) : null;
  const name = rowName('rows', cur), tight = a != null && b != null && b - a <= 2e-6;
  action('Moved “' + name + '”' + (say ? ' to “' + say + '”' : ''), () => {
    if (tight) { const base = Math.min(...ids.map(seqOf)); all.forEach((k, i) => write('rows', k, Object.assign({}, k === id ? p : {}, { seq: base + i * 10 }))); return; }
    const seq = a == null ? b == null ? {} : { seq: b - 10 } : { seq: b == null ? a + 10 : (a + b) / 2 };
    write('rows', id, Object.assign({}, p, seq));
  }, { row: name, rc: 'rows', rid: id });
  render();
}
let drag = null;      // what is being dragged: its grip, what it holds, where the pointer went down and is now, the zone and place it would land in
/* What scrolls under the thing held: a sheet's own box, when it has one, and the page. */
export const scroller = el => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n; } return null; };
const scrolled = box => window.scrollY + (box ? box.scrollTop : 0);
/* Held near the top or the foot of what scrolls, that follows, for as long as it is held there: the sheet's box first, then the page. Only the way
   it is being dragged (from0: where it was taken hold of): a drag down from a row at the top of the window never scrolls up. The top bar stays put
   over the page, so the page's top is the bar's foot. Whether anything scrolled. */
const NEAR = 52, STEP = 12;
export function edgeScroll(box, y, from0) {
  const bar = document.querySelector('header.bar'), top = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0, r = box ? box.getBoundingClientRect() : null, was = scrolled(box);
  const by = (a, z) => y < from0 && y < a + NEAR ? -STEP : y > from0 && y > z - NEAR ? STEP : 0;
  if (r) box.scrollBy(0, by(Math.max(r.top, top), Math.min(r.bottom, window.innerHeight)));
  if (scrolled(box) === was) window.scrollBy(0, by(top, window.innerHeight));
  return scrolled(box) !== was;
}
function start(ev) {
  const g = ev.target.closest && ev.target.closest('.grip'), h = g && held(g);
  if (!h || ev.button > 0) return;
  ev.preventDefault();
  g.setPointerCapture(ev.pointerId);
  drag = { g, h, box: scroller(h.el), y: ev.clientY, from: ev.clientY, y0: 0, pid: ev.pointerId, on: false, zone: null, at: -1, line: null, timer: 0 };
  drag.y0 = ev.clientY + scrolled(drag.box);
}
/* Where it would land now, worked out again whenever the pointer moves or the page moves under it. */
function place() {
  const d = drag, h = d.h, y = d.y;
  h.el.style.transform = 'translateY(' + (y + scrolled(d.box) - d.y0) + 'px)';
  const z = zoneAt(h, y), others = h.inZone(z).filter(n => n !== h.el), rects = others.map(n => n.getBoundingClientRect());
  let at = rects.findIndex(r => y < r.top + r.height / 2);
  if (at < 0) at = others.length;
  d.zone = z; d.at = at;
  const box = z.getBoundingClientRect();
  const top = at < rects.length ? rects[at].top : rects.length ? rects[rects.length - 1].bottom : box.top;
  Object.assign(d.line.style, { top: (top - 1) + 'px', left: box.left + 'px', width: box.width + 'px' });
}
function edge() { if (drag && drag.on && edgeScroll(drag.box, drag.y, drag.from)) place(); }
function move(ev) {
  if (!drag || ev.pointerId !== drag.pid) return;
  const d = drag;
  d.y = ev.clientY;
  if (!d.on) {
    if (Math.abs(d.y + scrolled(d.box) - d.y0) < 4) return;      // a press that does not move is not a drag
    d.on = true; hold();
    d.h.el.classList.add('lifted'); document.body.classList.add('dragging');
    d.line = document.body.appendChild(document.createElement('div')); d.line.className = 'drop-line';
    d.timer = setInterval(edge, 16);
  }
  place();
}
function end(ev) {
  if (!drag || ev.pointerId !== drag.pid) return;
  const d = drag, h = d.h;
  drag = null;
  clearInterval(d.timer);
  document.body.classList.remove('dragging');
  if (d.line) d.line.remove();
  h.el.classList.remove('lifted'); h.el.style.transform = '';
  if (d.on && ev.type === 'pointerup' && d.zone) moveTo(h, d.zone, h.inZone(d.zone).filter(n => n !== h.el).map(idOf), d.at);
  if (d.on) release();
}
function key(ev) {
  const g = ev.target.closest && ev.target.closest('.grip'), h = g && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') ? held(g) : null;
  if (!h) return;
  ev.preventDefault();
  const all = h.inZone(homeOf(h)), to = all.indexOf(h.el) + (ev.key === 'ArrowUp' ? -1 : 1);
  if (to >= 0 && to < all.length) moveTo(h, homeOf(h), all.filter(n => n !== h.el).map(idOf), to);
}
export function mountDrag() {
  const v = view();
  v.addEventListener('pointerdown', start);
  v.addEventListener('pointermove', move);
  v.addEventListener('pointerup', end);
  v.addEventListener('pointercancel', end);
  v.addEventListener('keydown', key);
}
