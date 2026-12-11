/* Master: one box adds a row to any sheet (its name, and which sheet it goes on), and under it are every sheet's rows, each with the sheet it
   is on: a drop-down, which moves it to another. Beside those, the columns that more than one sheet has (the same name and kind), changed where
   they stand; a sheet's other columns are on its own page. The People sheet is left out: people are added on Guests.
   A row moved to another sheet takes its name and what it has in the columns the two share; what it had in the others stays with it, unseen,
   and shows again if it is moved back. A cell's corner is a fill handle: dragged down or up, it copies the cell along its column (fill.js). */
import { X, views, CW, S, changes, submits } from '../base/state.js';
import { titleField } from '../base/indexing.js';
import { data, esc, $ } from '../base/html.js';
import { options, head, href, count, rmBtn } from '../parts/ui.js';
import { cellEdit, titleIn } from '../parts/cells.js';
import { tableDef, rowTitle } from '../base/rows.js';
import { create, curOf, nextSeq, action, write } from '../edit/write.js';
import { blankRow } from '../edit/structure.js';
import { render } from '../draw/render.js';
import { fieldBlank } from '../base/model.js';
import { same } from '../shared/rules.js';
const masterTables = () => X.cfg.tables.filter(t => t.id !== X.cfg.peopleSheet && titleField(t));
const sameCol = (a, b) => a.type === b.type && same(a.label, b.label);
const colIn = (t, c) => t.fields.find(f => f !== titleField(t) && sameCol(f, c));
function sharedCols(tabs) {
  const out = [];
  for (const t of tabs) for (const f of t.fields) if (f !== titleField(t) && f.type !== 'photo' && f.type !== 'formula' && !out.some(c => sameCol(c, f)) && tabs.filter(o => colIn(o, f)).length > 1) out.push(f);      // a formula is worked out on its own sheet: two of one name are not one column (the owner, Dec 10: "why is there a people column?")
  return out;
}
const sheetPick = (id, cur, attrs) => '<select id="' + esc(id) + '"' + attrs + '>' + options(masterTables().map(t => [t.id, t.name]), cur) + '</select>';
views.sheets = () => {
  const tabs = masterTables(), cols = sharedCols(tabs), cw = CW(), to = tabs.some(t => t.id === S.ui.masterTo) ? S.ui.masterTo : (tabs[0] || {}).id || '';
  let h = head('Master');
  if (!tabs.length) return h + '<p class="empty">No sheets yet. Add one from the side list.</p>';
  if (cw) h += '<form class="add master" data-act="row-new-in"><input id="ms-what" placeholder="+ Add a row" aria-label="What: a new row" autocomplete="off" required>' + sheetPick('ms-to', to, ' data-act="master-to" aria-label="Which sheet to add it to"') + '<button class="btn" type="submit">Add</button></form>';
  h += '<div class="msb box"><table class="ms"><thead><tr><th scope="col">Name</th><th scope="col">Sheet</th>' + cols.map(c => '<th scope="col">' + esc(c.label) + '</th>').join('') + '</tr></thead>';
  for (const t of tabs) {
    const rows = X.byTable.get(t.id), tf = titleField(t);
    h += '<tbody data-t="' + esc(t.id) + '"><tr class="gr"><th scope="rowgroup" colspan="' + (cols.length + 2) + '"><a class="lnk" href="' + href('t', t.id) + '">' + esc(t.name) + '</a>' + count(rows.length) + '</th></tr>' +
      rows.map(r => '<tr' + (S.flash === r.id ? ' class="flash"' : '') + ' id="m-row-' + esc(r.id) + '"><th scope="row"' + data({ r: r.id, k: tf.key }) + '>' + cellEdit(t, r, tf) + rmBtn(data({ act: 'row-del-yes', id: r.id }), titleIn(t, r)) + '</th><td>' +
        (cw ? sheetPick('ms-' + r.id + '-t', t.id, data({ act: 'row-sheet', id: r.id }) + ' aria-label="' + esc('Sheet for ' + titleIn(t, r)) + '"') : esc(t.name)) + '</td>' +
        cols.map(c => { const f = colIn(t, c); return '<td' + (f ? data({ r: r.id, k: f.key }) : ' class="e"') + '>' + (f ? cellEdit(t, r, f) : '') + '</td>'; }).join('') + '</tr>').join('') + '</tbody>';
  }
  return h + '</table></div>';
};
changes['master-to'] = (d, t) => { S.ui.masterTo = t.value; return false; };
submits['row-new-in'] = (d, form) => {
  const what = form.querySelector('#ms-what'), tb = tableDef(form.querySelector('#ms-to').value), v = what.value.trim();
  if (!tb || !titleField(tb) || !v) return false;
  S.ui.masterTo = tb.id;
  S.flash = create('rows', blankRow(tb, v), 'Added “' + v + '” to ' + tb.name);
  what.value = '';
  render();
  const n = $('#ms-what'); if (n) n.focus();
  return false;
};
changes['row-sheet'] = (d, t) => {
  const r = curOf('rows', d.id), from = r && tableDef(r.t), to = tableDef(t.value);
  if (!from || !to || from.id === to.id) return false;
  const patch = { t: to.id, seq: nextSeq(X.rows.values()) }, tf = titleField(from), name = rowTitle(from, r);
  for (const f of to.fields) {
    const src = f === titleField(to) ? tf : colIn(from, f);
    if (src && src.key !== f.key) patch[f.key] = r[src.key];      // the same column, kept under another key there
    else if (!src && r[f.key] === undefined) patch[f.key] = fieldBlank(f);
  }
  action('Moved “' + name + '” to ' + to.name, () => write('rows', d.id, patch), { row: name, rc: 'rows', rid: d.id });
  S.flash = d.id;
};
