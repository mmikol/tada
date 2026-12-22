/* The Sheets pages and the lists. A sheet works like a spreadsheet: one table, every cell changed where it stands, rows and columns added where
   they go. A list is lines of text, each with a tick box and a photo if wanted. Both keep their rows as sheet rows, with their photos and CSV. */
import { data, esc } from '../base/html.js';
import { findBox } from '../parts/find.js';
import { CW, S, X, acts, changes, submits, views } from '../base/state.js';
import { tableDef } from '../base/rows.js';
import { isList } from '../base/model.js';
import { tableGroups, columns } from '../base/sheets.js';
import { addForm, askDel, count, delBtn, editBtn, formEnd, head, line, moneyEye, unblurs } from '../parts/ui.js';
import { titleField } from '../base/indexing.js';
import { printBtn } from '../parts/paper.js';
import { create, remove } from '../edit/write.js';
import { swipes } from '../parts/swipe.js';
import { blankRow } from '../edit/structure.js';
import { titleIn, cellEdit, cellClass, hid, columnClass, photoCell, comingIn } from '../parts/cells.js';
import { asViewed, viewShown, viewTabs, filterBar } from './sheetviews.js';
import './sheetpaper.js';      // what this page's Print and Download .csv do
import { sheetEditor, sortPick } from './columns.js';
import { freeLine, backFree } from './bank.js';
import { filters, sortedNow, filterFill, shownRows } from './sheetorder.js';
import { asKept } from '../base/calc.js';
/* ---------- a sheet ----------
   One table: the row's name first, then every other field in order, whether or not anything is in it yet. A cell shows its value plainly; its control
   shows when the row is pointed at or the cell is in use. A column's name sorts the sheet by it; + at the end of the names adds a column. The
   blank row at the top of each group adds a row there as soon as a name is typed in it. On a narrow page each row is a card. */
/* A column's name: pressed, it sorts the sheet by it, A to Z, then Z to A. Beside it, a menu to sort, filter or edit it; its right edge is dragged to change its width. */
const colHead = (t, f, on) => !f ? '' : '<span class="thw">' + (!CW() ? '<span class="colh">' + esc(f.label) + '</span>' : '<button type="button" class="colh"' + data({ act: 'col-sort', id: t.id, k: f.key }) + ' title="' + esc('Sort by ' + f.label + (on && on.dir > 0 ? ', Z to A' : ', A to Z')) + '">' + esc(f.label) + (on ? '<span class="srt" aria-hidden="true">' + (on.dir > 0 ? '▲' : '▼') + '</span>' : '') + '</button>') +
  (comingIn(f) ? moneyEye() : '') + '<button type="button" class="cfb' + (filters(t)[f.key] ? ' on' : '') + '"' + data({ act: 'col-menu', id: t.id, k: f.key }) + ' aria-label="' + esc('Sort, filter or edit ' + f.label) + '" title="Sort, filter or edit"></button></span>' +
  (CW() ? '<span class="rz" aria-hidden="true" title="Drag to change the width; double-click to fit"></span>' : '');
const ariaSort = (f, on) => on && f && on.k === f.key ? ' aria-sort="' + (on.dir > 0 ? 'ascending' : 'descending') + '"' : '';
const wide = f => f && f.w ? ' style="width:' + f.w + 'rem;min-width:' + f.w + 'rem;max-width:' + f.w + 'rem"' : '';      // a width set by dragging the column's edge
/* The handle a row is dragged by, or moved with the arrow keys (drag.js). */
const grip = (t, r) => !CW() ? '' : '<button type="button" class="grip" id="' + esc('g-' + r.id) + '" aria-label="' + esc('Move ' + titleIn(t, r) + ': drag, or press the up and down arrows') + '" title="Drag to move"></button>';
const delRow = (t, r, title = 'Delete row') => !CW() ? '' : '<button type="button" class="lx"' + data({ act: 'row-del', id: r.id }) + ' aria-label="' + esc('Delete ' + titleIn(t, r)) + '" title="' + title + '">×</button>';
/* A row: its name, with the grip before it and × after it, so both stay in sight however far the sheet is scrolled; then a cell for each column.
   Swiped right as a card (swipe.js) it is open: every column shows, the empty ones too, with Delete and Done over the stack of controls;
   swiped left it asks there before it is deleted. */
function sheetRow(t, r, cs) {
  const tf = titleField(t), k = 'rows/' + r.id, open = CW() && S.edit === k, ask = rowAsk(r.id, titleIn(t, r)), flash = S.flash === r.id;
  const foot = open ? formEnd(k, delBtn(data({ act: 'row-ask', id: r.id }), 'Delete row'), ask) : ask;
  return '<tr' + (flash || open ? ' class="' + (flash ? 'flash' : '') + (flash && open ? ' ' : '') + (open ? 'open' : '') + '"' : '') + ' id="r-row-' + esc(r.id) + '"' + swipes('edit', 'row-ask', { k, id: r.id }) + '><th scope="row" class="c-t"' + data({ r: r.id, k: tf ? tf.key : '' }) + wide(tf) + '>' + grip(t, r) + (tf ? cellEdit(t, r, tf) : '') + delRow(t, r) + '</th>' +
    cs.map(f => '<td class="' + cellClass(t, r, f) + '"' + data({ r: r.id, k: f.key, label: f.label }) + unblurs(comingIn(f)) + wide(f) + '>' + cellEdit(t, r, f) + '</td>').join('') + '<td class="c-e"></td></tr>' +
    (foot ? '<tr class="rft" id="rft-' + esc(r.id) + '"><td colspan="' + (cs.length + 2) + '">' + foot + '</td></tr>' : '');
}
/* Swiped left (swipe.js), a row or a list's line asks first, in place, then goes as its × deletes it, so Undo brings it back. l: the list the
   line asking is on, as a row shopped is on Shop and on Pack. */
const delKey = (id, l) => 'del:' + (l ? l + ':' : '') + id;
export const rowAsk = (id, name, l) => S.confirm !== delKey(id, l) ? '' : '<div class="swask">' + askDel('Delete “' + name + '”?', data({ act: 'row-del-yes', id })) + '</div>';
acts['row-ask'] = d => { S.confirm = delKey(d.id, d.l); };
acts['row-del-yes'] = d => { S.confirm = null; if (S.edit === 'rows/' + d.id) S.edit = null; if (String(S.ui.lineOpen || '').endsWith(':' + d.id)) S.ui.lineOpen = ''; return acts['row-del'](d); };
/* The blank row at the top of a group, under its name: a name typed in it adds a row to that group, at its top, and the cursor stays there for
   the next one, which goes under it, so rows typed one after another keep their order. */
const addRow = (t, cs, g, gi, name) => !CW() ? '' : '<tr class="add-row"><th scope="row" class="c-t">' + addForm('add-' + t.id + '-' + gi, 'row-add', data({ t: t.id, g, gk: t.group || '' }),
  name ? 'Add to ' + name : 'Add a row', 'New row' + (g ? ' in ' + g : '')) + '</th><td colspan="' + (cs.length + 1) + '"></td></tr>';
/* One table for the whole sheet, in a box of its own that scrolls both ways, so the column names stay at its top and the row names at its left. */
function sheetTable(t, groups, cs) {
  const tf = titleField(t), n = cs.length + 2, on = sortedNow(t), mine = f => on && f && on.k === f.key ? on : null;
  return '<div class="sh-x"><table class="sh' + (CW() ? ' mv' : '') + hid(cs) + '" data-t="' + esc(t.id) + '"><thead><tr><th scope="col" class="c-t" data-k="' + esc(tf ? tf.key : '') + '"' + wide(tf) + ariaSort(tf, on) + '>' + colHead(t, tf, mine(tf)) + '</th>' + cs.map(f => '<th scope="col" data-k="' + esc(f.key) + '"' + (columnClass(f) ? ' class="' + columnClass(f) + '"' : '') + wide(f) + ariaSort(f, on) + '>' + colHead(t, f, mine(f)) + '</th>').join('') +
    '<th scope="col" class="c-e">' + (CW() ? '<button type="button" class="nplus"' + data({ act: 'col-add', id: t.id }) + ' aria-label="Add a column" title="Add a column">+</button>' : '') + '</th></tr></thead>' +
    groups.map(([name, list, g], gi) => '<tbody' + data({ g, gk: t.group || '', gn: name }) + '>' + (name ? '<tr class="gr"><th scope="rowgroup" colspan="' + n + '"><span class="grn">' + esc(name) + count(list.length) + '</span></th></tr>' : '') + addRow(t, cs, g, gi, name) + list.map(r => sheetRow(t, r, cs)).join('') + '</tbody>').join('') + '</table></div>';
}
let lastTop = null;                                     // the row last typed at a sheet's top, and where: the next one typed there goes under it
const topSeq = (tb, g) => {
  const seqs = X.byTable.get(tb.id).map(r => Number(r.seq) || 0), was = lastTop && lastTop.t === tb.id && lastTop.g === g && Date.now() - lastTop.ms < 300000 && X.rows.get(lastTop.id);
  if (!was) return seqs.length ? Math.min(...seqs) - 10 : 10;
  const s = Number(was.seq) || 0, after = seqs.filter(x => x > s);
  return after.length ? (s + Math.min(...after)) / 2 : s + 10;
};
/* A new row put at its sheet's top, or under the one typed there just before. g: the group, or the schedule row, it was typed for. */
export function addAtTop(tb, g, row) {
  row.seq = topSeq(tb, g);
  lastTop = { t: tb.id, g, id: create('rows', row), ms: Date.now() };
}
/* A row (or a list's line) is added with its name, in the group whose blank row it was typed in; one is deleted at once, and Undo brings it back. */
changes['row-add'] = (d, t) => {
  const tb = tableDef(d.t), tf = tb && titleField(tb), v = t.value.trim();
  if (!tf || !v) return false;
  t.value = '';
  const row = blankRow(tb, v), g = tb.fields.find(f => f.key === (d.gk == null ? tb.group : d.gk));
  if (g && g !== tf && d.g) row[g.key] = asKept(g, d.g);
  addAtTop(tb, d.g || '', filterFill(tb, row));
};
submits['row-add'] = (d, form) => { const i = form.querySelector('input'); return i ? changes['row-add'](i.dataset, i) : false; };
acts['row-del'] = d => { remove('rows', d.id); };
/* ---------- a list ---------- */
function lineRow(t, r) {
  const tf = titleField(t), df = t.fields.find(f => f.type === 'check'), pf = t.fields.find(f => f.type === 'photo'), cw = CW(), what = titleIn(t, r);
  return '<li class="' + (df && r[df.key] ? 'done' : '') + '" id="r-row-' + esc(r.id) + '"' + swipes('line-type', 'row-ask', { id: r.id }) + '>' + grip(t, r) +
    (df ? '<input type="checkbox" id="' + esc('ln-' + r.id + '-' + df.key) + '"' + data({ c: 'rows', id: r.id, f: df.key }) + ' aria-label="' + esc('Done: ' + what) + '"' + (r[df.key] ? ' checked' : '') + (cw ? '' : ' disabled') + '>' : '') +
    (cw ? line(' id="' + esc('ln-' + r.id) + '"' + data({ c: 'rows', id: r.id, f: tf.key }) + ' aria-label="Line"', r[tf.key]) : '<span class="lt">' + esc(r[tf.key] || '') + '</span>') +
    (pf ? photoCell(t, r, pf) : '') + delRow(t, r, 'Delete') + rowAsk(r.id, what) + '</li>';
}
/* A list's line swiped right (swipe.js): its text, ready to type in, the caret at its end. */
acts['line-type'] = d => { const n = document.getElementById('ln-' + d.id); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } return false; };
function listView(t, more) {
  const rows = X.byTable.get(t.id), cw = CW() && titleField(t);
  const h = head(esc(t.name), { more });
  if (!rows.length && !cw) return h + '<p class="empty">Nothing here yet.</p>';
  return h + '<div class="llb box"><ul class="ll' + (CW() ? ' mv' : '') + '">' + (cw ? '<li class="ln-add">' + addForm('add-' + t.id, 'row-add', data({ t: t.id, g: '' }), 'Add a line', 'Add a line to ' + t.name) + '</li>' : '') + rows.map(r => lineRow(t, r)).join('') + '</ul></div>';
}
views.t = id => sheetPage(id);
export function sheetPage(id, under) {      // under: what goes between its name and the sheet (the People page's own tabs)
  const t = tableDef(id);
  if (!t) return '<p class="empty">No such sheet.</p>';
  const out = printBtn() + '<button type="button" class="btn"' + data({ act: 'table-csv', id }) + '>Download .csv</button>';
  if (isList(t)) return listView(t, out);
  const all = X.byTable.get(id), rows = shownRows(t, all), v = viewShown(t), tv = asViewed(t);
  return head(esc(t.name), { shown: columns(t).some(comingIn) ? moneyEye('eye-h') : '', edit: editBtn('table/' + id, t.name, 'Edit sheet'), more: (CW() ? '<button type="button" class="btn"' + data({ act: 'col-add', id }) + '>Add column</button>' : '') + out }) +
    (under || '') + (S.edit === 'table/' + id ? sheetEditor(t) : '') + viewTabs(t, v, all) + freeLine(t) + backFree(t) + filterBar(t, v) +
    '<div class="pgtools">' + findBox(t.name) + sortPick(t) + '</div><div class="shb box">' + sheetTable(tv, rows.length ? tableGroups(tv, rows) : [['', [], '']], columns(t)) + '</div>';
}
