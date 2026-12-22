/* The fill handle, as in Excel: a small square on the corner of a cell, dragged down or up over more cells to give them what it holds.
   - In a sheet it is on the selected block (grid.js): the block is copied into the rows dragged over, and then covers them.
   - On Master it is on the cell under the pointer: that cell is copied down its column, into every row whose sheet has that column.
   - On a row it is on its lead: dragged over other rows, they get the same lead.
   The cells that would be filled are outlined while it is dragged, the page follows near its top and foot, Escape lets go without filling,
   and one fill is one History entry, which Undo takes back. A mouse or a pen does it; a finger scrolls the page. */
import { view } from '../base/html.js';
import { CW, X } from '../base/state.js';
import { lead, leadNames, rowName, tableDef } from '../base/rows.js';
import { ownersOf } from '../base/indexing.js';
import { cellCopy, readCell } from '../base/calc.js';
import { hold, release } from '../draw/render.js';
import { action, curOf, write } from '../edit/write.js';
import { edgeScroll, scroller } from './drag.js';
import { fillFrom } from './grid.js';
import { alike } from '../base/sheets.js';
import { copy } from '../shared/rules.js';

const SHEET = 'table.sh [data-r][data-k]', MASTER = 'table.ms [data-r][data-k]', WHO = '.pick.who', NEAR = 12;
/* Master: one cell down its column. A row of another sheet takes it in that sheet's column of the same name; a row whose sheet has no such
   column, or whose column cannot hold it, is left alone. */
function masterFrom(cell) {
  const tr = cell.closest('tr'), table = cell.closest('table'), col = cell.cellIndex, rows = [...table.querySelectorAll('tbody tr[id^="m-row-"]')];
  const at = rows.indexOf(tr), fieldAt = c => { const r = c && X.rows.get(c.dataset.r), t = r && tableDef(r.t), f = t && t.fields.find(x => x.key === c.dataset.k); return f ? { r, t, f } : null; };
  const src = fieldAt(cell);
  if (at < 0 || !src) return null;
  const cellIn = i => { const c = rows[i].cells[col]; return c && c.matches('[data-r][data-k]') ? c : null; };
  return { n: rows.length, a: at, z: at, els: i => [cellIn(i)].filter(Boolean),
    apply: idx => {
      const patches = [];
      for (const i of idx) {
        const to = fieldAt(cellIn(i));
        if (!to || to.f.type === 'formula' || to.f.type === 'photo') continue;
        const v = to.f.type === src.f.type && !!to.f.many === !!src.f.many ? copy(src.r[src.f.key]) : readCell(to.f, cellCopy(src.t, src.r, src.f));
        if (v !== undefined && !alike(to.r[to.f.key], v)) patches.push([to.r.id, { [to.f.key]: v }]);
      }
      if (patches.length) action('Master: filled ' + (patches.length === 1 ? 'a cell' : patches.length + ' cells'), () => { for (const [id, p] of patches) write('rows', id, p); }, { row: 'Master', rc: 'rows' });
      return patches.length;
    } };
}
/* A lead, over the other rows on the page: each gets who this one has, and keeps its own helpers, less anyone who is now its lead. */
function whoFrom(pick) {
  const sel = pick.querySelector('select[data-act="who-pick"]'), c = sel && sel.dataset.c;
  if (!sel || sel.disabled || c !== 'entries') return null;
  const picks = [...view().querySelectorAll(WHO)].filter(p => { const s = p.querySelector('select[data-act="who-pick"]'); return s && s.dataset.c === c && !s.disabled; });
  const at = picks.indexOf(pick), idOf = p => p.querySelector('select').dataset.id, src = curOf(c, idOf(pick));
  if (at < 0 || !src) return null;
  return { n: picks.length, a: at, z: at, els: i => [picks[i]],
    apply: idx => {
      const own = copy(src.owner == null ? '' : src.owner), names = ownersOf(src), seen = new Set([src.id]), patches = [];
      for (const i of idx) {
        const id = idOf(picks[i]), r = curOf(c, id);
        if (!r || seen.has(id)) continue;
        seen.add(id);
        const p = {}, helpers = (r.helpers || []).filter(x => !names.includes(x));
        if (!alike(r.owner == null ? '' : r.owner, own)) p.owner = own;
        if (!alike(r.helpers || [], helpers)) p.helpers = helpers;
        if (Object.keys(p).length) patches.push([r, p]);
      }
      if (!patches.length) return 0;
      const who = leadNames(lead(src));
      const what = patches.length === 1 ? '“' + rowName(c, patches[0][0]) + '”' : patches.length + ' rows';
      action(who ? 'Gave ' + what + ' to ' + who : 'Took ' + what + ' from whoever had ' + (patches.length === 1 ? 'it' : 'them'), () => { for (const [r, p] of patches) write(c, r.id, p); }, patches.length === 1 ? { row: rowName(c, patches[0][0]), rc: c, rid: patches[0][0].id } : {});
      return patches.length;
    } };
}
/* The handle the pointer is on, if it is on one: the corner of a sheet's block, of a Master cell, or of a lead. */
function handleAt(ev) {
  const t = ev.target.closest ? ev.target : null;
  const el = t && !t.closest('button, a, label, .grip, .hp, input[type=checkbox], input[type=file]') && (t.closest(SHEET) || t.closest(MASTER) || t.closest(WHO));      // a button in the cell's corner is still a button
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (ev.clientX < r.right - NEAR || ev.clientX > r.right + 2 || ev.clientY < r.bottom - NEAR || ev.clientY > r.bottom + 2) return null;
  const from = el.matches(SHEET) ? fillFrom(el) : el.matches(MASTER) ? masterFrom(el) : whoFrom(el);
  return from && { el, from };
}
let fill = null;      // a fill being dragged out: what it is from, the rows it would fill, the pointer, what scrolls under it
function paint(idx) {
  for (const n of document.querySelectorAll('.fillto')) n.classList.remove('fillto', 'ft-a', 'ft-z');
  idx.forEach((i, at) => { for (const n of fill.from.els(i)) { n.classList.add('fillto'); if (!at) n.classList.add('ft-a'); if (at === idx.length - 1) n.classList.add('ft-z'); } });
}
/* The rows the pointer has been dragged over, away from where the fill starts: below it, nearest first, or above it, nearest first. */
function reach() {
  const f = fill.from, y = fill.y;
  let best = -1, far = Infinity;
  for (let i = 0; i < f.n; i++) {
    const el = (i >= f.a && i <= f.z ? fill.home(i) : f.els(i))[0], r = el && el.getBoundingClientRect();
    if (!r || !r.height) continue;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < far) { far = d; best = i; }
  }
  const idx = [];
  if (best > f.z) for (let i = f.z + 1; i <= best; i++) idx.push(i);
  else if (best >= 0 && best < f.a) for (let i = f.a - 1; i >= best; i--) idx.push(i);
  fill.up = best >= 0 && best < f.a;
  fill.idx = idx.filter(i => f.els(i).length);
  paint(fill.idx);
}
function edge() { if (fill && edgeScroll(fill.box, fill.y, fill.y0)) reach(); }
function stop(apply) {
  const d = fill;
  if (!d) return;
  fill = null;
  clearInterval(d.timer);
  document.removeEventListener('pointermove', move, true);
  document.removeEventListener('pointerup', up, true);
  document.removeEventListener('pointercancel', cancel, true);
  document.removeEventListener('keydown', key, true);
  document.body.classList.remove('filling');
  for (const n of document.querySelectorAll('.fillto, .fillfrom')) n.classList.remove('fillto', 'ft-a', 'ft-z', 'fillfrom');
  if (apply && d.idx.length) d.from.apply(d.idx, d.up);
  release(apply && d.idx.length > 0);
}
function move(ev) { if (fill && ev.pointerId === fill.pid) { fill.y = ev.clientY; reach(); } }
function up(ev) { if (fill && ev.pointerId === fill.pid) stop(true); }
function cancel(ev) { if (fill && ev.pointerId === fill.pid) stop(false); }
function key(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stop(false); } }
function down(ev) {
  if (fill || ev.button !== 0 || ev.pointerType === 'touch' || !CW()) return;
  const h = handleAt(ev);
  if (!h) return;
  ev.preventDefault(); ev.stopPropagation();           // not a click in the cell: nothing opens, nothing else is dragged
  const f = h.from, home = new Map();
  for (let i = f.a; i <= f.z; i++) home.set(i, f.els(i));
  fill = { from: f, pid: ev.pointerId, y: ev.clientY, y0: ev.clientY, idx: [], up: false, box: scroller(h.el), home: i => home.get(i) || [], timer: setInterval(edge, 16) };
  for (const l of home.values()) for (const n of l) n.classList.add('fillfrom');
  hold();
  document.body.classList.add('filling');
  document.addEventListener('pointermove', move, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('keydown', key, true);
}
export function mountFill() {
  view().addEventListener('pointerdown', down, true);
  view().addEventListener('mousedown', ev => { if (fill) ev.preventDefault(); }, true);      // and no caret, no open drop-down, under it
}
