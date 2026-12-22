/* The Edit sheet form: a sheet's name, its grouping, its columns (what each is called, holds and does), its views, and Delete. */
import { X, S, CW, acts, changes, submits } from '../base/state.js';
import { esc, $, data } from '../base/html.js';
import { titleField } from '../base/indexing.js';
import { rowFields, TYPE_NAMES } from '../parts/editors.js';
import { addForm, options, line, askDel, formEnd, delBtn, openForm, closeForm } from '../parts/ui.js';
import { KINDS } from '../base/model.js';
import { plural } from '../base/format.js';
import { SCHEDULE, formulaProblem, ERRORS } from '../base/calc.js';
import { groupBy, viewLines } from './sheetviews.js';
import { blankVal, columns, columnOf } from '../base/sheets.js';
import { render } from '../draw/render.js';
import { tableDef } from '../base/rows.js';
import { listOf, hasColumn, addColumn, renameSheet, moveColumn, removeColumn, removeSheet } from '../edit/structure.js';
import { toast, okOrSay } from '../draw/notice.js';
import { saveCfg } from '../edit/write.js';
import { openMenu, sortToggle, sortBy, sortedNow } from './sheetorder.js';
import { setView } from '../parts/navigate.js';
/* Its name, then its columns, one line each: the name, the kind, a way up and down, and ×. A choice column lists its choices under it; what few
   columns need (a total, a flag, the answers that leave a row out, money spent, planned or coming in, a person in one row only) folds away under More. A new column is named at the top. */
const MORE = ['title', 'sum', 'counts', 'attention', 'out', 'lists', 'then', 'once'];
function colLine(t, f, i, ks) {
  const l = 'fields:' + t.id, at = (k, pre) => ' id="' + esc(pre + '-' + t.id + '-' + f.key) + '"' + data({ act: 'cfg', l, i, k }), tf = titleField(t), isT = f === tf, p = ks.indexOf(f.key);
  const b = (label, carries, aria, off, cls = 'ib', more = '') => '<button type="button" class="' + cls + '"' + data(Object.assign({ id: t.id, k: f.key }, carries)) + more + ' aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
  const more = rowFields(l, i, MORE.filter(k => !(isT && k === 'title'))), open = S.ui.colMore === t.id + ':' + f.key, asking = S.confirm === 'col:' + t.id + ':' + f.key;
  return '<li class="cl" id="' + esc('cl-' + t.id + '-' + f.key) + '"><div class="clr">' +
    '<input class="cn"' + at('label', 'cn') + ' value="' + esc(f.label) + '" aria-label="Column name" autocomplete="off" maxlength="60">' +
    (isT ? '<span class="ck muted">Each row’s name</span>' : '<select class="ck"' + at('type', 'ck') + ' aria-label="' + esc('Kind of ' + f.label) + '">' + options(KINDS.map(k => [k, TYPE_NAMES[k]]), f.type) + '</select>') +
    '<span class="clb">' + (more ? b('More', { act: 'col-more' }, 'More about ' + f.label, false, 'ib tx', ' aria-expanded="' + open + '"') : '') +
    (isT ? '' : b('↑', { act: 'col-move', v: -1 }, 'Move ' + f.label + ' up', p <= 0) + b('↓', { act: 'col-move', v: 1 }, 'Move ' + f.label + ' down', p >= ks.length - 1) + b('×', { act: 'col-del' }, 'Delete the column ' + f.label)) + '</span></div>' +
    (f.type === 'choice' ? '<div class="clx"><label>Choices' + line(at('options', 'co') + ' placeholder="Separate with commas"', (f.options || []).join(', ')) + '</label></div>' : '') +
    (f.type === 'link' ? linkSet(t, f, at) : f.type === 'formula' ? formulaSet(t, f, at) : '') +
    (open && more ? '<div class="clx ed">' + more + '</div>' : '') +
    (asking ? '<div class="clx">' + askDel('Delete the column ' + f.label + '? What ' + plural(holding(t, f.key), 'row') + ' hold in it goes too.', data({ act: 'col-del-yes', id: t.id, k: f.key })) + '</div>' : '') + '</li>';
}
/* A link column's sheet, or the schedule, and whether a cell links one row or several. */
const linkSet = (t, f, at) => '<div class="clx"><label>Rows of<select' + at('to', 'lt') + '>' + options([[SCHEDULE, 'The schedule']].concat(X.cfg.tables.map(x => [x.id, x.name])), f.to || '', 'Choose a sheet') + '</select></label>' +
  '<label class="chk"><input type="checkbox"' + at('many', 'lm') + (f.many ? ' checked' : '') + '> More than one</label></div>';
/* A formula column's formula, why it cannot be worked out if it cannot, and how its result is shown. */
function formulaSet(t, f, at) {
  const bad = formulaProblem(t, f);
  return '<div class="clx fxe"><label>Formula' + line(at('formula', 'fx') + ' placeholder="=[Adults] + [Kids]" spellcheck="false" autocomplete="off"', f.formula || '') + '</label>' +
    '<label>Shown as<select' + at('fmt', 'fm') + '>' + options([['money', 'Currency']], f.fmt || '', 'Worked out') + '</select></label>' +
    (bad ? '<p class="fxp bad" role="status">' + esc(bad + ': ' + (ERRORS[bad] || '')) + '</p>' : '') +
    (bad || !String(f.formula || '').trim() ? '<p class="fxp muted">[Column] reads this row’s cell; Sheet[Column] reads a whole column of another sheet, as in =COUNTIF(People[Room], [Room]). A list of the rows that link here, as =TEXTJOIN(", ", TRUE, FILTER(People[Name], People[Room] = [Room])), can be changed in its cells: add and × set the other sheet’s link.</p>' : '') + '</div>';
}
export function sheetEditor(t) {
  if (!CW()) return '';
  const ks = columns(t).map(f => f.key);
  return '<div class="box page-ed she"><div class="ed"><label for="tb-' + esc(t.id) + '-name">Sheet name<input id="tb-' + esc(t.id) + '-name"' + data({ act: 'sheet-name', id: t.id }) + ' value="' + esc(t.name) + '" autocomplete="off"></label></div>' +
    '<div class="ed">' + groupBy(t) + '</div>' +
    '<div class="gh">Columns</div>' + addForm('colnew', 'col-new', data({ id: t.id }) + ' maxlength="60"', 'Add a column', 'Name of the new column') + '<ol class="cls">' + t.fields.map((f, i) => colLine(t, f, i, ks)).join('') + '</ol>' +
    viewLines(t) + '<div class="ed">' + formEnd('table/' + t.id, delBtn(data({ act: 'table-del', id: t.id }), 'Delete sheet'),
      S.confirm === 'table-' + t.id ? askDel('Delete ' + t.name + ' and its ' + plural(X.byTable.get(t.id).length, 'row') + '?', data({ act: 'table-del-yes', id: t.id })) : '') + '</div></div>';
}
changes['sheet-name'] = (d, n) => { okOrSay(renameSheet(d.id, n.value.trim())); };
const holding = (t, k) => X.byTable.get(t.id).filter(r => !blankVal(r[k])).length;
const openAt = (id, focus) => { openForm('table/' + id); setTimeout(() => { const n = $(focus); if (n) { n.focus(); if (n.select) n.select(); n.scrollIntoView({ block: 'nearest' }); } }); };
acts['col-add'] = d => { openAt(d.id, '#colnew'); };
const openCol = (id, k) => openAt(id, '#' + CSS.escape('cn-' + id + '-' + k));
acts['col-menu'] = (d, b) => { const t = tableDef(d.id); if (t) openMenu(t, d.k, b, () => { openCol(d.id, d.k); render(); }); return false; };
acts['col-sort'] = d => { const t = tableDef(d.id); if (t) sortToggle(t, d.k); return false; };
changes['sheet-sort'] = (d, n) => { const t = tableDef(d.id), [k, dir] = n.value.split('|'); n.value = ''; if (t && k) sortBy(t, k, Number(dir)); return false; };
/* On a narrow page the column names are not shown, so the rows are sorted from a drop-down above the sheet. */
export const sortPick = t => {      // showing the order the sheet is in while it holds
  if (!CW()) return '';
  const on = sortedNow(t), ways = [titleField(t)].concat(columns(t)).filter(f => f && f.type !== 'photo').flatMap(f => [[f.key + '|1', f.label + ', A to Z'], [f.key + '|-1', f.label + ', Z to A']]);
  return '<label class="sortby" for="' + esc('srt-' + t.id) + '">Sort by<select id="' + esc('srt-' + t.id) + '"' + data({ act: 'sheet-sort', id: t.id }) + '>' + options(ways, on ? on.k + '|' + on.dir : '', 'Sheet order') + '</select></label>';
};
acts['col-more'] = d => { const k = d.id + ':' + d.k; S.ui.colMore = S.ui.colMore === k ? null : k; };
/* A new column goes in as a new row does: first, after the rows' names, and the next one typed after it. */
let typed = null;      // the column last typed: its sheet, its key and when
function newPlace(t) {
  const after = typed && typed.t === t.id && Date.now() - typed.ms < 300000 ? t.fields.findIndex(f => f.key === typed.k) + 1 : 0, first = t.fields.findIndex(f => f !== titleField(t));
  return after || (first < 0 ? t.fields.length : first);
}
changes['col-new'] = (d, inp) => {
  const name = inp.value.trim(), L = listOf('fields:' + d.id);
  if (!name || !L.table) return false;
  if (hasColumn(L.table, name)) { toast('“' + name + '” is already a column.'); return false; }
  inp.value = '';
  typed = { t: d.id, k: addColumn(L.table, name, 'text', null, newPlace(L.table)).key, ms: Date.now() };
  saveCfg(L.table.name + ': added the column ' + name, () => L.save());
};
submits['col-new'] = (d, form) => { const i = form.querySelector('input'); return i ? changes['col-new'](i.dataset, i) : false; };
acts['col-move'] = d => {                                // among the columns after the name, one place up (left) or down (right)
  const L = listOf('fields:' + d.id), t = L.table, f = L.list.find(x => x.key === d.k), v = Number(d.v);
  if (!f || !moveColumn(t, f, v)) return false;
  saveCfg(t.name + ': ' + f.label + ' moved ' + (v > 0 ? 'right' : 'left'), () => L.save());
};
acts['col-del'] = d => {                                 // asked first when a row holds something in it
  const t = tableDef(d.id), f = t && columnOf(t, d.k);
  if (!f) return false;
  if (holding(t, f.key)) { S.confirm = 'col:' + d.id + ':' + d.k; return; }
  return acts['col-del-yes'](d);
};
acts['col-del-yes'] = d => {
  const L = listOf('fields:' + d.id), f = L.list.find(x => x.key === d.k);
  S.confirm = null;
  if (!f || L.list.length < 2) return;
  removeColumn(L.table, f);
  saveCfg(L.table.name + ': deleted the column ' + f.label, () => L.save());
};
acts['table-del'] = d => { S.confirm = 'table-' + d.id; };
/* A sheet or a list deleted, with its rows: from its form or the side list. */
export function deleteSheet(id) {
  removeSheet(id);
  closeForm();
  if (S.view === 't' && S.arg === id) { setView('overview'); return false; }      // deleted from its own page
}
acts['table-del-yes'] = d => deleteSheet(d.id);
