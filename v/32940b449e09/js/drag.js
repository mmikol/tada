/* Moving a list's line or a sheet's row to another place among the rows beside it (in its group, on a sheet): drag it by its grip with a mouse, a
   finger or a pen, or press the up and down arrow keys on the grip. Rows keep their order in seq, so a move writes one row: a seq between its new
   neighbours, or, when there is no room between them, the rows beside it numbered again. One move is one History entry. */
import { view } from './html.js';
import { S } from './state.js';
import { rowName } from './rows.js';
import { render } from './render.js';
import { action, curOf, write } from './write.js';

const ROW = '[id^="r-row-"]';
const rowsBeside = row => [...row.parentElement.children].filter(n => n.matches(ROW));
const idOf = n => n.id.slice(6);
const seqOf = id => Number((curOf('rows', id) || {}).seq) || 0;
/* Row `id` put at place `at` among `ids`, the rows beside it in their order, without it. */
function moveTo(id, ids, at) {
  const cur = curOf('rows', id), prev = ids[at - 1], next = ids[at];
  if (!cur || (!prev && !next)) return;
  const a = prev ? seqOf(prev) : null, b = next ? seqOf(next) : null, name = rowName('rows', cur);
  action('Moved “' + name + '”', () => {
    if (a == null) write('rows', id, { seq: b - 10 });
    else if (b == null) write('rows', id, { seq: a + 10 });
    else if (b - a > 1e-6) write('rows', id, { seq: (a + b) / 2 });
    else { const all = ids.slice(0, at).concat([id], ids.slice(at)), base = Math.min(...all.map(seqOf)); all.forEach((k, i) => write('rows', k, { seq: base + i * 10 })); }
  }, { row: name, rc: 'rows', rid: id });
  render();
}
let drag = null;      // the row being dragged: its grip, where the pointer went down (on the page), where it would land
const pageY = ev => ev.clientY + window.scrollY;
function start(ev) {
  const g = ev.target.closest && ev.target.closest('.grip'), row = g && g.closest(ROW);
  if (!row || ev.button > 0) return;
  ev.preventDefault();
  g.setPointerCapture(ev.pointerId);
  drag = { g, row, y0: pageY(ev), pid: ev.pointerId, on: false, at: -1, line: null };
}
function move(ev) {
  if (!drag || ev.pointerId !== drag.pid) return;
  const dy = pageY(ev) - drag.y0;
  if (!drag.on) {
    if (Math.abs(dy) < 4) return;                      // a press that does not move is not a drag
    drag.on = true; S.dragging = true;
    drag.row.classList.add('lifted'); document.body.classList.add('dragging');
    drag.line = document.body.appendChild(document.createElement('div')); drag.line.className = 'drop-line';
  }
  drag.row.style.transform = 'translateY(' + dy + 'px)';
  const others = rowsBeside(drag.row).filter(n => n !== drag.row), rects = others.map(n => n.getBoundingClientRect());
  let at = rects.findIndex(r => ev.clientY < r.top + r.height / 2);
  if (at < 0) at = others.length;
  drag.at = at;
  const box = drag.row.parentElement.getBoundingClientRect(), y = at < rects.length ? rects[at].top : rects.length ? rects[rects.length - 1].bottom : box.top;
  Object.assign(drag.line.style, { top: (y - 1) + 'px', left: box.left + 'px', width: box.width + 'px' });
  if (ev.clientY < 56) window.scrollBy(0, -12); else if (ev.clientY > window.innerHeight - 56) window.scrollBy(0, 12);      // near an edge, the page follows
}
function end(ev) {
  if (!drag || ev.pointerId !== drag.pid) return;
  const d = drag;
  drag = null; S.dragging = false;
  document.body.classList.remove('dragging');
  if (d.line) d.line.remove();
  d.row.classList.remove('lifted'); d.row.style.transform = '';
  const all = rowsBeside(d.row), from = all.indexOf(d.row);
  if (d.on && ev.type === 'pointerup' && d.at !== from) moveTo(idOf(d.row), all.filter(n => n !== d.row).map(idOf), d.at);
  else if (S.stale) { S.stale = false; render(); }      // what arrived from elsewhere while it was held
}
function key(ev) {
  const g = ev.target.closest && ev.target.closest('.grip'), row = g && g.closest(ROW);
  if (!row || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
  ev.preventDefault();
  const all = rowsBeside(row), to = all.indexOf(row) + (ev.key === 'ArrowUp' ? -1 : 1);
  if (to >= 0 && to < all.length) moveTo(idOf(row), all.filter(n => n !== row).map(idOf), to);
}
export function mountDrag() {
  const v = view();
  v.addEventListener('pointerdown', start);
  v.addEventListener('pointermove', move);
  v.addEventListener('pointerup', end);
  v.addEventListener('pointercancel', end);
  v.addEventListener('keydown', key);
}
