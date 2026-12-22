/* Under a schedule row's form, each sheet with a column linking to the schedule (Supplies' and Tasks' For) shows the rows that name this one: their
   names and the columns a row is mostly set by (its choices, people, numbers, ticks and formulas), each changed where it stands; the line at
   the top adds a row to the sheet, For this one; and × takes a row off this one, leaving it on its sheet. They are the sheet's own rows, so a change
   here is the same change there, and the other way round. */
import { X, W, CW, changes, submits, acts } from '../base/state.js';
import { SCHEDULE, linkIds, asKept, without } from '../base/calc.js';
import { titleField } from '../base/indexing.js';
import { titleOf, tableDef } from '../base/rows.js';
import { data, esc } from '../base/html.js';
import { titleIn, cellEdit, cellClass, hid, columnClass, comingIn } from '../parts/cells.js';
import { addForm, unblurs } from '../parts/ui.js';
import { addAtTop } from './tables.js';
import { blankRow } from '../edit/structure.js';
import { curOf, write } from '../edit/write.js';
const ON_EVENT = ['choice', 'person', 'people', 'number', 'check', 'formula'];
const forCol = t => t.fields.find(f => f.type === 'link' && f.to === SCHEDULE) || null;
export function eventSheets(e) {      // side by side, across the form's width
  const ss = X.cfg.tables.filter(t => t.id !== X.cfg.peopleSheet && titleField(t) && forCol(t)).map(t => {
    const tf = titleField(t), lf = forCol(t), cs = t.fields.filter(f => f !== tf && f !== lf && ON_EVENT.includes(f.type)), what = titleOf(e) || 'this ' + W().entry;
    const rows = X.byTable.get(t.id).filter(r => linkIds(r[lf.key]).includes(e.id));
    const off = r => !CW() ? '' : '<button type="button" class="lx"' + data({ act: 'ev-unlink', id: r.id, e: e.id }) + ' aria-label="' + esc('Take ' + titleIn(t, r) + ' off ' + what) + '" title="' + esc('Take off ' + what) + '">×</button>';
    const row = r => '<tr id="' + esc('ev-row-' + r.id) + '"><th scope="row" class="c-t">' + cellEdit(t, r, tf) + off(r) + '</th>' + cs.map(f => '<td class="' + cellClass(t, r, f) + '" data-label="' + esc(f.label) + '"' + unblurs(comingIn(f)) + '>' + cellEdit(t, r, f) + '</td>').join('') + '</tr>';
    const add = !CW() ? '' : '<tr class="add-row"><th scope="row" class="c-t">' + addForm('ev-add-' + t.id, 'ev-add', data({ t: t.id, e: e.id }), 'Add to ' + t.name, 'New row of ' + t.name + ' for ' + what) + '</th><td colspan="' + cs.length + '"></td></tr>';
    return '<section class="evs"><h4>' + esc(t.name) + '</h4><div class="shb"><div class="evs-x"><table class="sh evt' + hid(cs) + '" data-t="' + esc(t.id) + '"><thead><tr><th scope="col" class="c-t">' + esc(tf.label) + '</th>' +
      cs.map(f => '<th scope="col"' + (columnClass(f) ? ' class="' + columnClass(f) + '"' : '') + '>' + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' + add + rows.map(row).join('') + '</tbody></table></div></div></section>';
  }).join('');
  return ss ? '<div class="evss">' + ss + '</div>' : '';
}
changes['ev-add'] = (d, t) => {
  const tb = tableDef(d.t), tf = tb && titleField(tb), lf = tb && forCol(tb), v = t.value.trim();
  if (!tf || !lf || !v || !X.entries.get(d.e)) return false;
  t.value = '';
  const row = blankRow(tb, v);
  row[lf.key] = asKept(lf, d.e);
  addAtTop(tb, 'on:' + d.e, row);
};
submits['ev-add'] = (d, form) => { const i = form.querySelector('input'); return i ? changes['ev-add'](i.dataset, i) : false; };
acts['ev-unlink'] = d => {
  const r = curOf('rows', d.id), tb = r && tableDef(r.t), lf = tb && forCol(tb);
  if (!lf) return false;
  write('rows', d.id, { [lf.key]: without(lf, r[lf.key], d.e) });
};

