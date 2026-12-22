/* Printed, a sheet is a plain table of what its cells show: the rows the open view shows, grouped its way, under the sheet's and the view's
   names; a column that is empty in every one of those rows is left off, and photos are. Print from the sheet's menu or the browser's own. */
import { X, acts, S } from '../base/state.js';
import { papers } from '../parts/paper.js';
import { tableDef } from '../base/rows.js';
import { isList } from '../base/model.js';
import { viewShown, asViewed } from './sheetviews.js';
import { titleField } from '../base/indexing.js';
import { esc } from '../base/html.js';
import { plural, csv } from '../base/format.js';
import { tableGroups, fieldText, columns } from '../base/sheets.js';
import { formulaText, cellCopy } from '../base/calc.js';
import { download } from '../parts/ui.js';
import { shownRows } from './sheetorder.js';
papers.t = sheetPaper;
export function sheetPaper(id) {
  const t = tableDef(id);
  if (!t) return '';
  if (isList(t)) return listPaper(t);
  return paperOf(asViewed(t), viewShown(t), shownRows(t, X.byTable.get(id)));
}
/* A list on paper: its lines, each with a box to tick by hand (ticked when it is done). */
function listPaper(t) {
  const tf = titleField(t), df = t.fields.find(f => f.type === 'check'), rows = X.byTable.get(t.id);
  return '<div class="ph"><h1>' + esc(t.name) + '</h1><p>' + esc(plural(rows.length, 'line')) + '</p></div><ul class="pl">' +
    rows.map(r => '<li>' + (df && r[df.key] ? '<span class="tick on"></span>' : '<span class="tick"></span>') + esc(tf ? r[tf.key] || '' : '') + '</li>').join('') + '</ul>';
}
function paperOf(t, v, rows) {
  const tf = titleField(t), cs = [tf].concat(columns(t)).filter(f => f && f.type !== 'photo' && rows.some(r => cellText(t, r, f) !== ''));
  const groups = rows.length ? tableGroups(t, rows) : [];
  return '<div class="ph"><h1>' + esc(t.name) + (v ? ': ' + esc(v.name) : '') + '</h1><p>' + esc(plural(rows.length, 'row')) + '</p></div>' +
    '<table class="pt grid"><thead><tr>' + cs.map(f => '<th>' + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' +
    groups.map(([name, list]) => (name ? '<tr class="hd"><td colspan="' + cs.length + '">' + esc(name) + ' (' + list.length + ')</td></tr>' : '') +
      list.map(r => '<tr>' + cs.map(f => '<td>' + esc(cellText(t, r, f)) + '</td>').join('') + '</tr>').join('')).join('') + '</tbody></table>';
}
const cellText = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) : f.type === 'check' ? (r[f.key] ? '✓' : '') : fieldText(f, r[f.key]);

acts['table-csv'] = d => {
  const t = tableDef(d.id), f = t.fields.filter(x => x.type !== 'photo');
  download(S.plan + '-' + t.id + '.csv', csv([f.map(x => x.label)].concat(X.byTable.get(t.id).map(r => f.map(x => x.type === 'check' ? (r[x.key] ? 'Yes' : '') : cellCopy(t, r, x))))), 'text/csv');
  return false;
};
