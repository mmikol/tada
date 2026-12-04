/* The Sheets pages and the lists. A sheet works like a spreadsheet: one table, every cell changed where it stands, rows and columns added where
   they go. A list is lines of text, each with a tick box and a photo if wanted. Both keep their rows as sheet rows, with their photos and CSV. */
import { $, esc } from './html.js';
import { CW, P, S, X, acts, changes, store, submits, views } from './state.js';
import { moneyOf, moneyRole } from './indexing.js';
import { csv, money, plural } from './format.js';
import { rowTitle, sortedNames, tableDef } from './rows.js';
import { KINDS, fieldBlank, isList } from './model.js';
import { api } from './store.js';
import { compact, fileUrl } from './remote.js';
import { TYPE_NAMES, freshKey, listOf, rowFields } from './editors.js';
import { toast } from './notice.js';
import { clearFilters, filters, openMenu, shownRows } from './grid.js';
import { render } from './render.js';
import { blankVal, fieldText, peopleIn, tableGroups, twice, unplaced } from './sheets.js';
import { askDel, count, delBtn, download, editBtn, formEnd, head, line, moreMenu, options, pick, sel } from './ui.js';
import { copy, eq } from './rules.js';
import { papers } from './paper.js';
import { ERRORS, cellCopy, formulaOf, formulaProblem, formulaText, linkChoices, linkIds, linkText } from './calc.js';
import { isErr } from './formula.js';
import { create, curOf, nextSeq, refused, remove, saveCfg, write } from './write.js';
/* ---------- a cell: changed where it stands ---------- */
const isNum = f => f.type === 'money' || f.type === 'number';
const titleField = t => t.fields.find(f => f.title) || t.fields[0] || null;      // the row's name: the first column, and what names it everywhere
const columns = t => { const tf = titleField(t); return t.fields.filter(f => f !== tf); };
const named = (t, r) => rowTitle(t, r) || 'this row';
const thumb = (t, r, f, v) => '<a href="' + esc(fileUrl(v)) + '" data-file="' + esc(v) + '" target="_blank" rel="noopener" aria-label="' + esc(f.label + ' of ' + named(t, r)) + '"><img class="thumb" src="' + esc(fileUrl(v)) + '" data-file="' + esc(v) + '" alt="" loading="lazy"></a>';
/* A photo where it belongs: the picture, which opens full size, then a camera to add or change it, and × to take it off. */
function photoCell(t, r, f) {
  const v = r[f.key], id = 'up-' + r.id + '-' + f.key;
  if (!CW()) return v ? thumb(t, r, f, v) : '';
  return '<span class="phc">' + (v ? thumb(t, r, f, v) : '') + '<label class="pha" for="' + esc(id) + '" title="' + (v ? 'Change the photo' : 'Add a photo') + '"><span class="ic-cam" aria-hidden="true"></span>' +
    '<input type="file" accept="image/*" id="' + esc(id) + '" data-act="upload" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" aria-label="' + esc((v ? 'Change the photo of ' : 'Add a photo to ') + named(t, r)) + '"></label>' +
    (v ? '<button type="button" class="phx" data-act="set" data-c="rows" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" data-v="" aria-label="' + esc('Take the photo off ' + named(t, r)) + '" title="Take the photo off">×</button>' : '') + '</span>';
}
function cellIn(t, r, f) {
  const v = r[f.key], label = f.label + ' of ' + named(t, r);
  if (f.type === 'formula') { const x = formulaOf(t, r, f); return '<output class="fx' + (isErr(x) ? ' bad' : '') + '" id="' + esc('c-' + r.id + '-' + f.key) + '" tabindex="-1" aria-label="' + esc(label) + '"' + (isErr(x) ? ' title="' + esc(ERRORS[x.code] || '') + '"' : '') + '>' + esc(formulaText(t, r, f)) + '</output>'; }
  if (f.type === 'people') return peopleEdit(t, r, f);
  if (f.type === 'photo') return photoCell(t, r, f);
  if (f.type === 'link' && f.many) return linkEdit(t, r, f);
  if (!CW()) return f.type === 'check' ? (v ? 'Yes' : '') : esc(fieldText(f, v));
  if (f.type === 'link') return linkOne(t, r, f, label);
  if (f.type === 'choice' || f.type === 'person') return sel({ ctx: 'c', c: 'rows', id: r.id, f: f.key, list: f.type === 'person' ? sortedNames() : (f.options || []), cur: v, blank: '', label, extra: (f.attention || []).includes(String(v || '')) ? ' data-tone="warn"' : '' });
  const at = ' id="' + esc('c-' + r.id + '-' + f.key) + '" data-c="rows" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" aria-label="' + esc(label) + '"';
  if (f.type === 'check') return '<input type="checkbox"' + at + (v ? ' checked' : '') + '>';
  if (isNum(f)) return '<input type="number" inputmode="decimal" value="' + esc(v == null ? '' : v) + '"' + at + ' data-num step="' + (f.type === 'money' ? '0.01' : 'any') + '">';
  if (f.type === 'date') return '<input type="date" value="' + esc(v || '') + '"' + at + '>';
  return line(at, v);
}
/* A link to one row of another sheet: a drop-down of that sheet's rows. A name it held that no row has (from before the column was a link) stays in sight. */
function linkOne(t, r, f, label) {
  const v = r[f.key], cur = linkIds(v)[0] || '', ch = linkChoices(f), lost = cur && !ch.some(([id]) => id === cur);
  const o = '<option value=""></option>' + ch.map(([id, n]) => '<option value="' + esc(id) + '"' + (id === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + (lost ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '');
  return pick('<select id="' + esc('c-' + r.id + '-' + f.key) + '" class="s" data-c="rows" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" aria-label="' + esc(label) + '">' + o + '</select>', lost ? cur : linkText(f, v), '');
}
/* A link to several rows: their names, each with × to take it off, and a drop-down of the rest to add one. */
function linkEdit(t, r, f) {
  const ids = linkIds(r[f.key]), ch = linkChoices(f), by = new Map(ch), cw = CW(), free = ch.filter(([id]) => !ids.includes(id));
  let h = '<span class="hps ppl">';
  for (const id of ids) { const n = by.get(id) || id; h += '<span class="hp">' + esc(n) + (cw ? '<button type="button" data-act="link-rm" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" data-v="' + esc(id) + '" aria-label="' + esc('Take ' + n + ' off ' + rowTitle(t, r)) + '">×</button>' : '') + '</span>'; }
  if (cw && free.length) h += '<select id="' + esc('c-' + r.id + '-' + f.key) + '" data-act="link-add" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" aria-label="' + esc('Add to ' + f.label + ' of ' + rowTitle(t, r)) + '"><option value="">Add</option>' + free.map(([id, n]) => '<option value="' + esc(id) + '">' + esc(n) + '</option>').join('') + '</select>';
  return h + '</span>';
}
changes['link-add'] = (d, n) => { const r = curOf('rows', d.id), cur = linkIds(r && r[d.f]); if (n.value && !cur.includes(n.value)) write('rows', d.id, { [d.f]: cur.concat([n.value]) }); };
acts['link-rm'] = d => { const r = curOf('rows', d.id), cur = linkIds(r && r[d.f]); write('rows', d.id, { [d.f]: cur.filter(x => x !== d.v) }); };
const cellClass = f => f.type === 'people' || (f.type === 'link' && f.many) ? 'c-p' : f.type === 'photo' ? 'c-ph' : isNum(f) ? 'num' : f.type === 'check' ? 'c-q' : f.type === 'date' ? 'c-d' : f.type === 'formula' ? 'c-f' : '';
/* Whether a cell shows nothing (a phone leaves those out of a row's card), and whether a formula's result is a number, which lines up on the right. */
const empty = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) === '' : blankVal(r[f.key]);
const cls = (t, r, f) => (cellClass(f) + (f.type === 'formula' && typeof formulaOf(t, r, f) === 'number' ? ' num' : '') + (empty(t, r, f) ? ' e' : '')).trim();
/* ---------- a sheet ----------
   One table: the row's name first, then every other field in order, whether or not anything is in it yet. A cell shows its value plainly; its control
   shows when the row is pointed at or the cell is in use. A column's name opens Edit sheet at that column; + at the end of the names adds one. The
   blank row at the foot of each group adds a row there as soon as a name is typed in it. On a narrow page each row is a card. */
/* A column's name: pressed, it opens Edit sheet at that column. Beside it, a menu to sort and filter by it; its right edge is dragged to change its width. */
const colHead = (t, f) => !f ? '' : '<span class="thw">' + (!CW() ? '<span class="colh">' + esc(f.label) + '</span>' : '<button type="button" class="colh" data-act="col-open" data-id="' + esc(t.id) + '" data-k="' + esc(f.key) + '" title="' + esc('Edit the column ' + f.label) + '">' + esc(f.label) + '</button>') +
  '<button type="button" class="cfb' + (filters(t.id)[f.key] ? ' on' : '') + '" data-act="col-menu" data-id="' + esc(t.id) + '" data-k="' + esc(f.key) + '" aria-label="' + esc('Sort and filter by ' + f.label) + '" title="Sort and filter"></button></span>' +
  (CW() ? '<span class="rz" aria-hidden="true" title="Drag to change the width; double-click to fit"></span>' : '');
const wide = f => f && f.w ? ' style="width:' + f.w + 'rem;min-width:' + f.w + 'rem;max-width:' + f.w + 'rem"' : '';      // a width set by dragging the column's edge
/* The handle a row is dragged by, or moved with the arrow keys (drag.js). */
const grip = (t, r) => !CW() ? '' : '<button type="button" class="grip" id="' + esc('g-' + r.id) + '" aria-label="' + esc('Move ' + named(t, r) + ': drag, or press the up and down arrows') + '" title="Drag to move"></button>';
const delRow = (t, r, title) => !CW() ? '' : '<button type="button" class="lx" data-act="row-del" data-id="' + esc(r.id) + '" aria-label="' + esc('Delete ' + named(t, r)) + '" title="' + title + '">×</button>';
/* A row: its name, with the grip before it and × after it, so both stay in sight however far the sheet is scrolled; then a cell for each column. */
function sheetRow(t, r, cs) {
  const tf = titleField(t);
  return '<tr' + (S.flash === r.id ? ' class="flash"' : '') + ' id="r-row-' + esc(r.id) + '"><th scope="row" class="c-t" data-r="' + esc(r.id) + '" data-k="' + esc(tf ? tf.key : '') + '"' + wide(tf) + '>' + grip(t, r) + (tf ? cellIn(t, r, tf) : '') + delRow(t, r, 'Delete row') + '</th>' +
    cs.map(f => '<td class="' + cls(t, r, f) + '" data-r="' + esc(r.id) + '" data-k="' + esc(f.key) + '" data-label="' + esc(f.label) + '"' + wide(f) + '>' + cellIn(t, r, f) + '</td>').join('') + '<td class="c-e"></td></tr>';
}
/* The blank row at the foot of a group: a name typed in it adds a row to that group, and the cursor stays there for the next one. */
const addRow = (t, cs, g, gi) => !CW() ? '' : '<tr class="add-row"><th scope="row" class="c-t"><form class="ga" data-act="row-add"><input id="' + esc('add-' + t.id + '-' + gi) + '" data-act="row-add" data-t="' + esc(t.id) + '" data-g="' + esc(g) + '" data-gk="' + esc(t.group || '') + '"' +
  ' placeholder="New row" aria-label="' + esc('New row' + (g ? ' in ' + g : '')) + '" autocomplete="off"></form></th><td colspan="' + (cs.length + 1) + '"></td></tr>';
/* One table for the whole sheet, in a box of its own that scrolls both ways, so the column names stay at its top and the row names at its left. */
function sheetTable(t, groups, cs) {
  const tf = titleField(t), n = cs.length + 2;
  return '<div class="sh-x"><table class="sh' + (CW() ? ' mv' : '') + '" data-t="' + esc(t.id) + '"><thead><tr><th scope="col" class="c-t" data-k="' + esc(tf ? tf.key : '') + '"' + wide(tf) + '>' + colHead(t, tf) + '</th>' + cs.map(f => '<th scope="col" data-k="' + esc(f.key) + '"' + (cellClass(f) ? ' class="' + cellClass(f) + '"' : '') + wide(f) + '>' + colHead(t, f) + '</th>').join('') +
    '<th scope="col" class="c-e">' + (CW() ? '<button type="button" class="nplus" data-act="col-add" data-id="' + esc(t.id) + '" aria-label="Add a column" title="Add a column">+</button>' : '') + '</th></tr></thead>' +
    groups.map(([name, list, g], gi) => '<tbody>' + (name ? '<tr class="gr"><th scope="rowgroup" colspan="' + n + '"><span class="grn">' + esc(name) + count(list.length) + '</span></th></tr>' : '') + list.map(r => sheetRow(t, r, cs)).join('') + addRow(t, cs, g, gi) + '</tbody>').join('') + '</table></div>';
}
/* ---------- Edit sheet ----------
   Its name, then its columns, one line each: the name, the kind, a way up and down, and ×. A choice column lists its choices under it; what few
   columns need (a total, a flag in Gaps, money spent or planned, a person in one row only) folds away under More. A new column is named at the foot. */
const MORE = ['title', 'sum', 'counts', 'attention', 'once', 'gap'];
function colLine(t, f, i, ks) {
  const l = 'fields:' + t.id, at = (k, pre) => ' id="' + esc(pre + '-' + t.id + '-' + f.key) + '" data-act="cfg" data-l="' + esc(l) + '" data-i="' + i + '" data-k="' + k + '"', tf = titleField(t), isT = f === tf, p = ks.indexOf(f.key);
  const b = (label, act, v, aria, off) => '<button type="button" class="ib" data-act="' + act + '" data-id="' + esc(t.id) + '" data-k="' + esc(f.key) + '"' + (v ? ' data-v="' + v + '"' : '') + ' aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
  const more = rowFields(l, i, MORE.filter(k => !(isT && k === 'title'))), open = S.ui.colMore === t.id + ':' + f.key, asking = S.confirm === 'col:' + t.id + ':' + f.key;
  return '<li class="cl" id="' + esc('cl-' + t.id + '-' + f.key) + '"><div class="clr">' +
    '<input class="cn"' + at('label', 'cn') + ' value="' + esc(f.label) + '" aria-label="Column name" autocomplete="off" maxlength="60">' +
    (isT ? '<span class="ck muted">Each row’s name</span>' : '<select class="ck"' + at('type', 'ck') + ' aria-label="' + esc('Kind of ' + f.label) + '">' + KINDS.map(k => '<option value="' + k + '"' + ((f.type === 'long' ? 'text' : f.type) === k ? ' selected' : '') + '>' + esc(TYPE_NAMES[k] || k) + '</option>').join('') + '</select>') +
    '<span class="clb">' + (more ? b('More', 'col-more', '', 'More about ' + f.label).replace('class="ib"', 'class="ib tx" aria-expanded="' + open + '"') : '') +
    (isT ? '' : b('↑', 'col-move', '-1', 'Move ' + f.label + ' up', p <= 0) + b('↓', 'col-move', '1', 'Move ' + f.label + ' down', p >= ks.length - 1) + b('×', 'col-del', '', 'Delete the column ' + f.label)) + '</span></div>' +
    (f.type === 'choice' ? '<div class="clx"><label>Choices' + line(at('options', 'co') + ' placeholder="Separate with commas"', (f.options || []).join(', ')) + '</label></div>' : '') +
    (f.type === 'link' ? linkSet(t, f, at) : f.type === 'formula' ? formulaSet(t, f, at) : '') +
    (open && more ? '<div class="clx ed">' + more + '</div>' : '') +
    (asking ? '<div class="clx">' + askDel('Delete the column ' + f.label + '? What ' + plural(holding(t, f.key), 'row') + ' hold in it goes too.', ' data-act="col-del-yes" data-id="' + esc(t.id) + '" data-k="' + esc(f.key) + '"') + '</div>' : '') + '</li>';
}
/* A link column's sheet, and whether a cell links one row or several. */
const linkSet = (t, f, at) => '<div class="clx"><label>Rows of<select' + at('to', 'lt') + '><option value="">Choose a sheet</option>' +
  X.cfg.tables.map(x => '<option value="' + esc(x.id) + '"' + (f.to === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></label>' +
  '<label class="chk"><input type="checkbox"' + at('many', 'lm') + (f.many ? ' checked' : '') + '> More than one</label></div>';
/* A formula column's formula, why it cannot be worked out if it cannot, and how its result is shown. */
function formulaSet(t, f, at) {
  const bad = formulaProblem(t, f);
  return '<div class="clx fxe"><label>Formula' + line(at('formula', 'fx') + ' placeholder="=[Adults] + [Kids]" spellcheck="false" autocomplete="off"', f.formula || '') + '</label>' +
    '<label>Shown as<select' + at('fmt', 'fm') + '><option value="">Worked out</option><option value="money"' + (f.fmt === 'money' ? ' selected' : '') + '>Currency</option></select></label>' +
    (bad ? '<p class="fxp bad" role="status">' + esc(bad + ': ' + (ERRORS[bad] || '')) + '</p>' : '') +
    (bad || !String(f.formula || '').trim() ? '<p class="fxp muted">[Column] reads this row’s cell; Sheet[Column] reads a whole column of another sheet, as in =COUNTIF(People[Room], [Room]).</p>' : '') + '</div>';
}
function sheetEditor(t) {
  const ti = X.cfg.tables.findIndex(x => x.id === t.id), ks = columns(t).map(f => f.key);
  if (ti < 0 || !CW()) return '';
  return '<div class="box page-ed she"><div class="ed"><label for="tb-' + esc(t.id) + '-name">Sheet name<input id="tb-' + esc(t.id) + '-name" data-act="tbl" data-i="' + ti + '" data-k="name" value="' + esc(t.name) + '" autocomplete="off"></label></div>' +
    '<div class="ed">' + groupBy(openView(t) ? Object.assign({}, t, { group: openView(t).group || '' }) : t, openView(t)) + '</div>' +
    '<div class="gh">Columns</div><ol class="cls">' + t.fields.map((f, i) => colLine(t, f, i, ks)).join('') + '</ol>' +
    viewLines(t) + '<form class="add colf" data-act="col-new" data-id="' + esc(t.id) + '"><input id="colnew" placeholder="New column name" aria-label="Name of the new column" autocomplete="off" maxlength="60" required><button class="btn" type="submit">Add column</button></form>' +
    '<div class="ed">' + formEnd('table/' + t.id, S.confirm === 'table-' + t.id ? askDel('Delete ' + t.name + ' and its ' + plural((X.byTable.get(t.id) || []).length, 'row') + '?', ' data-act="table-del-yes" data-id="' + esc(t.id) + '"')
      : delBtn(' data-act="table-del" data-id="' + esc(t.id) + '"', 'Delete sheet')) + '</div></div>';
}
const holding = (t, k) => (X.byTable.get(t.id) || []).filter(r => !blankVal(r[k])).length;
const openAt = (id, focus) => { S.edit = 'table/' + id; S.confirm = null; setTimeout(() => { const n = $(focus); if (n) { n.focus(); if (n.select) n.select(); n.scrollIntoView({ block: 'nearest' }); } }); };
acts['col-add'] = d => { openAt(d.id, '#colnew'); };
acts['col-menu'] = (d, b) => { openMenu(d.id, d.k, b); return false; };
acts['flt-clear'] = d => { clearFilters(d.id); };
acts['col-open'] = d => { openAt(d.id, '#' + CSS.escape('cn-' + d.id + '-' + d.k)); };
acts['col-more'] = d => { const k = d.id + ':' + d.k; S.ui.colMore = S.ui.colMore === k ? null : k; };
submits['col-new'] = d => {
  const inp = $('#colnew'), name = inp.value.trim(), L = listOf('fields:' + d.id);
  if (!name || !L.table) return false;
  if (L.list.some(f => String(f.label).toLowerCase() === name.toLowerCase())) { toast('“' + name + '” is already a column.'); return false; }
  L.list.push({ key: freshKey('f', L.list), label: name, type: 'text' });
  saveCfg(L.table.name + ': added the column ' + name, () => L.save(L.list));
  setTimeout(() => { const n = $('#colnew'); if (n) n.focus(); });      // ready for the next one
};
acts['col-move'] = d => {                                // among the columns after the name, one place up (left) or down (right)
  const L = listOf('fields:' + d.id), t = L.table, v = Number(d.v);
  if (!t) return false;
  const tf = titleField(t), ks = L.list.filter(f => !tf || f.key !== tf.key).map(f => f.key), p = ks.indexOf(d.k), other = p < 0 ? null : ks[p + v];
  if (!other) return false;
  const [f] = L.list.splice(L.list.findIndex(x => x.key === d.k), 1), at = L.list.findIndex(x => x.key === other);
  L.list.splice(v > 0 ? at + 1 : at, 0, f);
  saveCfg(t.name + ': ' + f.label + ' moved ' + (v > 0 ? 'right' : 'left'), () => L.save(L.list));
};
acts['col-del'] = d => {                                 // asked first when a row holds something in it
  const t = tableDef(d.id), f = t && t.fields.find(x => x.key === d.k);
  if (!f) return false;
  if (holding(t, f.key)) { S.confirm = 'col:' + d.id + ':' + d.k; return; }
  return acts['col-del-yes'](d);
};
acts['col-del-yes'] = d => {                             // what the rows held stays in them, so Undo brings the column back whole
  const L = listOf('fields:' + d.id), i = L.list.findIndex(f => f.key === d.k);
  S.confirm = null;
  if (i < 0 || L.list.length < 2) return;
  const [f] = L.list.splice(i, 1);
  if (L.table.group === f.key) L.table.group = '';
  saveCfg(L.table.name + ': deleted the column ' + f.label, () => L.save(L.list));
};
/* A table that holds money says its totals beside its name. */
function moneyNote(t, rows) {
  if (!t.fields.some(f => moneyRole(f))) return '';
  const tot = moneyOf(t, rows);
  if (!tot.spent && !tot.planned) return '';
  return 'Spent ' + money(tot.spent) + (tot.planned ? ' of ' + money(tot.planned) + ' planned' : '');
}
/* A row (or a list's line) is added with its name, in the group whose blank row it was typed in; one is deleted at once, and Undo brings it back. */
changes['row-add'] = (d, t) => {
  const tb = tableDef(d.t), tf = tb && titleField(tb), v = t.value.trim();
  if (!tf || !v) return false;
  t.value = '';
  const row = { t: tb.id, seq: nextSeq(X.rows.values()) }, g = tb.fields.find(f => f.key === (d.gk == null ? tb.group : d.gk));
  for (const f of tb.fields) row[f.key] = fieldBlank(f);
  row[tf.key] = isNum(tf) ? (Number(v) || null) : v;
  if (g && g !== tf && d.g) row[g.key] = g.type === 'people' || (g.type === 'link' && g.many) ? [d.g] : d.g;
  create('rows', row);
};
submits['row-add'] = (d, form) => { const i = form.querySelector('input'); return i ? changes['row-add'](i.dataset, i) : false; };
acts['row-del'] = d => { remove('rows', d.id); };
/* ---------- a list ---------- */
function lineRow(t, r) {
  const tf = titleField(t), df = t.fields.find(f => f.type === 'check'), pf = t.fields.find(f => f.type === 'photo'), cw = CW(), what = named(t, r);
  return '<li class="' + (df && r[df.key] ? 'done' : '') + '" id="r-row-' + esc(r.id) + '">' + grip(t, r) +
    (df ? '<input type="checkbox" id="' + esc('ln-' + r.id + '-' + df.key) + '" data-c="rows" data-id="' + esc(r.id) + '" data-f="' + esc(df.key) + '" aria-label="' + esc('Done: ' + what) + '"' + (r[df.key] ? ' checked' : '') + (cw ? '' : ' disabled') + '>' : '') +
    (cw ? line(' id="' + esc('ln-' + r.id) + '" data-c="rows" data-id="' + esc(r.id) + '" data-f="' + esc(tf.key) + '" aria-label="Line"', r[tf.key]) : '<span class="lt">' + esc(r[tf.key] || '') + '</span>') +
    (pf ? photoCell(t, r, pf) : '') + (cw ? '<button type="button" class="lx" data-act="row-del" data-id="' + esc(r.id) + '" aria-label="' + esc('Delete ' + what) + '" title="Delete">×</button>' : '') + '</li>';
}
function listView(t, more) {
  const rows = X.byTable.get(t.id) || [], cw = CW() && titleField(t);
  const h = head(esc(t.name), { actions: moreMenu(more) });
  if (!rows.length && !cw) return h + '<p class="empty">Nothing here yet.</p>';
  return h + '<div class="llb box"><ul class="ll' + (CW() ? ' mv' : '') + '">' + rows.map(r => lineRow(t, r)).join('') + (cw ? '<li class="ln-add"><form class="ga" data-act="row-add"><input id="' + esc('add-' + t.id) + '" data-act="row-add" data-t="' + esc(t.id) + '" data-g=""' +
    ' placeholder="Add a line" aria-label="' + esc('Add a line to ' + t.name) + '" autocomplete="off"></form></li>' : '') + '</ul></div>';
}
function peopleEdit(t, r, f, ctx) {                     // ctx: set where the same row is drawn a second time (its open form), so each drop-down keeps an id of its own
  const have = peopleIn(r, f), free = f.once ? unplaced(t, f) : sortedNames().filter(n => !have.includes(n)), cw = CW();
  let h = '<span class="hps ppl">';
  const two = f.once ? new Set(twice(t, f).map(([n]) => n)) : new Set();
  for (const n of have) h += '<span class="hp' + (two.has(n) ? ' twice' : '') + '"' + (two.has(n) ? ' title="' + esc(n + ' is in more than one row') + '"' : '') + '>' + esc(n) + (two.has(n) ? ' <b class="bad">×2</b>' : '') + (cw ? '<button type="button" data-act="people-rm" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" data-v="' + esc(n) + '" aria-label="' + esc('Take ' + n + ' out of ' + rowTitle(t, r)) + '">×</button>' : '') + '</span>';
  if (cw && free.length) h += '<select id="' + (ctx || 'pp') + '-' + esc(r.id) + '-' + esc(f.key) + '-add" data-act="people-add" data-id="' + esc(r.id) + '" data-f="' + esc(f.key) + '" aria-label="' + esc('Add a person to ' + rowTitle(t, r)) + '"><option value="">' + (have.length ? 'Add' : 'Add a person') + '</option>' + options(free, '', null) + '</select>';
  else if (!have.length) h += '<span class="muted">' + (cw ? 'Nobody left to place' : 'Nobody yet') + '</span>';
  return h + '</span>';
}
changes['people-add'] = (d, t) => {
  const r = curOf('rows', d.id), cur = r && Array.isArray(r[d.f]) ? r[d.f] : [];
  if (!r || !t.value || cur.includes(t.value)) return false;
  write('rows', d.id, { [d.f]: cur.concat([t.value]) });
};
acts['people-rm'] = d => { const r = curOf('rows', d.id); if (r) write('rows', d.id, { [d.f]: (Array.isArray(r[d.f]) ? r[d.f] : []).filter(x => x !== d.v) }); };
function freeLine(t) {                                  // who is still in no row, for a sheet that places each person once
  const f = t.fields.find(f => f.type === 'people' && f.once);
  if (!f || !X.names.length) return '';
  const free = unplaced(t, f), two = twice(t, f);
  return '<p class="muted free">' + esc(free.length ? 'Not placed yet (' + free.length + '): ' + free.join(', ') : 'Everyone is placed.') + '</p>' +
    two.map(([n, rs]) => '<p class="bad free">' + esc(n + ' is in ' + rs.length + ' rows at once: ' + rs.map(r => rowTitle(t, r)).join(', ') + '. Take them out of all but one.') + '</p>').join('');
}
/* Group by: the same drop-down on every sheet, the sheet's own setting (Edit sheet has it too), for everyone. */
function groupBy(t, v) {
  const i = (X.cfg.tables || []).findIndex(x => x.id === t.id), opts = t.fields.filter(f => ['choice', 'text', 'person', 'people', 'link', 'date'].includes(f.type));
  if (i < 0 || !opts.length) return '';
  return '<label class="gb" for="sh-' + esc(t.id) + '-group">' + (v ? 'Group ' + esc(v.name) + ' by' : 'Group rows by') + '<select id="sh-' + esc(t.id) + '-group" ' + (v ? 'data-act="sv-group" data-id="' + esc(t.id) + '" data-v="' + esc(v.id) + '"' : 'data-act="tbl" data-i="' + i + '" data-k="group"') + (CW() ? '' : ' disabled') + '><option value="">Nothing</option>' +
    opts.map(f => '<option value="' + esc(f.key) + '"' + (t.group === f.key ? ' selected' : '') + '>' + esc(f.label) + '</option>').join('') + '</select></label>';
}
views.t = (id, under) => {
  const t = tableDef(id);
  if (!t) return '<p class="empty">No such sheet.</p>';
  const out = '<button type="button" class="btn" data-act="page-print">Print</button><button type="button" class="btn" data-act="table-csv" data-id="' + esc(id) + '">Download .csv</button>';
  if (isList(t)) return listView(t, out);
  const all = X.byTable.get(id) || [], rows = shownRows(t, all), v = openView(t), tv = v ? Object.assign({}, t, { group: v.group || '' }) : t;
  return head(esc(t.name), { note: esc(moneyNote(t, all)), actions: editBtn('table/' + id, t.name, 'Edit sheet') + moreMenu((CW() ? '<button type="button" class="btn" data-act="col-add" data-id="' + esc(id) + '">Add column</button>' : '') + out) }) +
    (under || '') + (S.edit === 'table/' + id ? sheetEditor(t) : '') + viewTabs(t, v, all) + freeLine(t) + filterBar(t, v, rows, all) +
    '<div class="shb box">' + sheetTable(tv, rows.length ? tableGroups(tv, rows) : [['', [], '']], columns(t)) + '</div>';
};
/* ---------- a sheet on paper ----------
   Printed, a sheet is a plain table of what its cells show: the rows the open view shows, grouped its way, under the sheet's and the view's
   names; a column that is empty in every one of those rows is left off, and photos are. Print from the sheet's menu or the browser's own. */
papers.t = id => {
  const t = tableDef(id);
  if (!t) return '';
  if (isList(t)) return listPaper(t);
  const v = openView(t), tv = v ? Object.assign({}, t, { group: v.group || '' }) : t;
  return paperOf(tv, v, shownRows(t, X.byTable.get(id) || []));
};
/* A list on paper: its lines, each with a box to tick by hand (ticked when it is done). */
function listPaper(t) {
  const tf = titleField(t), df = t.fields.find(f => f.type === 'check'), rows = X.byTable.get(t.id) || [];
  return '<div class="ph"><h1>' + esc(t.name) + '</h1><p>' + esc(plural(rows.length, 'line')) + '</p></div><ul class="pl">' +
    rows.map(r => '<li>' + (df && r[df.key] ? '<span class="tick on"></span>' : '<span class="tick"></span>') + esc(tf ? r[tf.key] || '' : '') + '</li>').join('') + '</ul>';
}
export function paperOf(t, v, rows) {
  const tf = titleField(t), cs = [tf].concat(columns(t)).filter(f => f && f.type !== 'photo' && rows.some(r => cellText(t, r, f) !== ''));
  const groups = rows.length ? tableGroups(t, rows) : [];
  return '<div class="ph"><h1>' + esc(t.name) + (v ? ': ' + esc(v.name) : '') + '</h1><p>' + esc(plural(rows.length, 'row')) + '</p></div>' +
    '<table class="pt grid"><thead><tr>' + cs.map(f => '<th>' + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' +
    groups.map(([name, list]) => (name ? '<tr class="hd"><td colspan="' + cs.length + '">' + esc(name) + ' (' + list.length + ')</td></tr>' : '') +
      list.map(r => '<tr>' + cs.map(f => '<td>' + esc(cellText(t, r, f)) + '</td>').join('') + '</tr>').join('')).join('') + '</tbody></table>';
}
const cellText = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) : f.type === 'check' ? (r[f.key] ? '✓' : '') : fieldText(f, r[f.key]);

/* ---------- a sheet's views ----------
   A view is a sheet's rows narrowed by its columns' filters and grouped its own way, kept under a name for everyone: "Shopping list" for the
   rows to buy, by store; "Bring list" for what each person brings. Its name is a tab above the sheet. Filtering the sheet offers to keep the
   filters as a view, or to change the open view to them. A view changes which rows show and how they are grouped, never the rows. */
const viewsOf = t => Array.isArray(t.views) ? t.views : [];
const openView = t => { const id = (S.ui.sv || {})[t.id]; return viewsOf(t).find(x => x.id === id) || null; };
function viewTabs(t, v, all) {
  const vs = viewsOf(t);
  if (!vs.length) return '';
  const n = x => shownRows(Object.assign({}, t), all, x ? x.flt || {} : {}).length;
  return '<div class="tools"><div class="seg svt">' + [null].concat(vs).map(x => '<button type="button" data-act="sv" data-id="' + esc(t.id) + '" data-v="' + esc(x ? x.id : '') + '" aria-pressed="' + ((v ? v.id : '') === (x ? x.id : '')) + '">' + esc(x ? x.name : 'All rows') + count(n(x)) + '</button>').join('') + '</div></div>';
}
function filterBar(t, v, rows, all) {
  const fl = filters(t.id), keys = Object.keys(fl).filter(k => t.fields.some(f => f.key === k)), same = v && eq(fl, v.flt || {});
  if (!keys.length && !v) return '';
  if (same) return '';
  const cw = CW(), naming = S.ui.svNew === t.id;
  const said = keys.length ? 'Filtered by ' + esc(keys.map(k => t.fields.find(f => f.key === k).label).join(', ')) + ': showing ' + rows.length + ' of ' + plural(all.length, 'row') : 'No filters: showing every row';
  return '<div class="fbar"><span>' + said + '</span>' +
    (cw && v ? '<button type="button" class="lnk" data-act="sv-save" data-id="' + esc(t.id) + '" data-v="' + esc(v.id) + '">' + esc('Change ' + v.name + ' to this') + '</button>' : '') +
    (cw && keys.length && !naming ? '<button type="button" class="lnk" data-act="sv-name" data-id="' + esc(t.id) + '">Keep as a view</button>' : '') +
    (cw && naming ? '<form class="svf" data-act="sv-new" data-id="' + esc(t.id) + '"><input id="sv-new" placeholder="Name of the view" aria-label="Name of the view" autocomplete="off" maxlength="40" required><button class="btn sm pri" type="submit">Keep</button></form>' : '') +
    '<button type="button" class="lnk" data-act="flt-clear" data-id="' + esc(t.id) + '">' + (v ? 'Back to ' + esc(v.name) : 'Show all rows') + '</button></div>';
}
const saveViews = (tid, label, fn) => { const L = listOf('fields:' + tid); L.table.views = fn(copy(viewsOf(L.table))); saveCfg(L.table.name + ': ' + label, () => L.save(L.list)); };
acts.sv = d => { const t = tableDef(d.id), x = t && viewsOf(t).find(y => y.id === d.v); S.ui.sv = Object.assign({}, S.ui.sv, { [d.id]: x ? x.id : '' }); S.ui.flt = Object.assign({}, S.ui.flt, { [d.id]: x ? copy(x.flt || {}) : {} }); S.ui.svNew = null; };
acts['sv-name'] = d => { S.ui.svNew = d.id; setTimeout(() => { const n = $('#sv-new'); if (n) n.focus(); }); };
submits['sv-new'] = d => {
  const t = tableDef(d.id), name = ($('#sv-new') || {}).value.trim(), v = openView(t);
  if (!t || !name) return false;
  if (viewsOf(t).some(x => x.name.toLowerCase() === name.toLowerCase())) { toast('“' + name + '” is already a view of ' + t.name + '.'); return false; }
  const id = 'v' + Date.now().toString(36), flt = copy(filters(d.id));
  saveViews(d.id, 'view “' + name + '” kept', vs => vs.concat([{ id, name, flt, group: v ? v.group || '' : t.group || '' }]));
  S.ui.sv = Object.assign({}, S.ui.sv, { [d.id]: id }); S.ui.svNew = null;
};
acts['sv-save'] = d => { const flt = copy(filters(d.id)), t = tableDef(d.id), v = openView(t); if (v) saveViews(d.id, 'view “' + v.name + '” changed', vs => vs.map(x => x.id === d.v ? Object.assign(x, { flt }) : x)); };
changes['sv-group'] = (d, n) => { const t = tableDef(d.id), v = t && viewsOf(t).find(x => x.id === d.v); if (v && (v.group || '') !== n.value) saveViews(d.id, 'view “' + v.name + '” grouped by ' + (n.value ? (t.fields.find(f => f.key === n.value) || {}).label : 'nothing'), vs => vs.map(x => x.id === d.v ? Object.assign(x, { group: n.value }) : x)); };
changes['sv-rename'] = (d, n) => { const t = tableDef(d.id), v = t && viewsOf(t).find(x => x.id === d.v), name = n.value.trim(); if (!v || !name || name === v.name) return false; saveViews(d.id, 'view “' + v.name + '” renamed ' + name, vs => vs.map(x => x.id === d.v ? Object.assign(x, { name }) : x)); };
acts['sv-del'] = d => { const t = tableDef(d.id), v = t && viewsOf(t).find(x => x.id === d.v); if (!v) return; saveViews(d.id, 'view “' + v.name + '” deleted', vs => vs.filter(x => x.id !== d.v)); if ((S.ui.sv || {})[d.id] === d.v) acts.sv({ id: d.id, v: '' }); };
/* Edit sheet lists the views, to rename or delete; a view is made from the filters, above the sheet. */
const viewLines = t => !viewsOf(t).length ? '' : '<div class="gh">Views</div><ol class="cls">' + viewsOf(t).map(v => '<li class="cl"><div class="clr"><input class="cn" id="' + esc('svn-' + t.id + '-' + v.id) + '" data-act="sv-rename" data-id="' + esc(t.id) + '" data-v="' + esc(v.id) + '" value="' + esc(v.name) + '" aria-label="Name of the view" autocomplete="off" maxlength="40">' +
  '<span class="clb"><button type="button" class="ib" data-act="sv-del" data-id="' + esc(t.id) + '" data-v="' + esc(v.id) + '" aria-label="' + esc('Delete the view ' + v.name) + '" title="' + esc('Delete the view ' + v.name) + '">×</button></span></div></li>').join('') + '</ol>';
const sending = new Map();
changes.upload = (d, t) => {
  const file = t.files && t.files[0], ext = file && (/\.(jpe?g|png|webp|gif)$/i.exec(file.name) || [])[0];
  if (!file) return false;
  if (!ext) { toast('Choose a JPEG, PNG, WebP or GIF image.'); return false; }
  const plan = S.plan, path = P() + 'rows/' + d.id, slot = path + '|' + d.f, ticket = (sending.get(slot) || 0) + 1;      // the row this photo is for, in the event that is open now
  sending.set(slot, ticket);
  toast('Sending the photo…');
  compact(file).then(f => api('api/files/' + plan + '/' + d.id.replace(/[^A-Za-z0-9_-]/g, '') + '-' + Date.now().toString(36) + (f === file ? ext.toLowerCase() : '.jpg'), { method: 'PUT', body: f, raw: true }))
    .then(res => {
      if (sending.get(slot) !== ticket) return;          // another photo was chosen for the same place since: that one is kept
      if (S.plan !== plan || !store.docs.has(path)) { toast('The photo was sent, but its row is no longer open, so it was not attached. Choose it again there.', { stay: true }); return; }
      write('rows', d.id, { [d.f]: res.url }); render();
    }, e => { if (sending.get(slot) === ticket) refused(e, 'The photo was not saved'); });
  return false;
};
acts['table-csv'] = d => {
  const t = tableDef(d.id), f = t.fields.filter(x => x.type !== 'photo');
  download(S.plan + '-' + t.id + '.csv', csv([f.map(x => x.label)].concat((X.byTable.get(t.id) || []).map(r => f.map(x => x.type === 'check' ? (r[x.key] ? 'Yes' : '') : cellCopy(t, r, x))))), 'text/csv');
  return false;
};
