/* A sheet's views and how it is grouped: the tabs above it, the filters kept as a view, and Group by. */
import { X, S, CW, acts, submits, changes } from '../base/state.js';
import { data, esc, $ } from '../base/html.js';
import { count, options } from '../parts/ui.js';
import { eq, copy, same } from '../shared/rules.js';
import { listOf } from '../edit/structure.js';
import { saveCfg, putCfg } from '../edit/write.js';
import { tableDef } from '../base/rows.js';
import { toast } from '../draw/notice.js';
import { shownRows, filters } from './sheetorder.js';
import { columnOf } from '../base/sheets.js';
/* A view is a sheet's rows narrowed by its columns' filters and grouped its own way, kept under a name for everyone: "Shop list" for the
   rows to buy, by store; "Bring list" for what each person brings. Its name is a tab above the sheet. Filtering the sheet offers to keep the
   filters as a view, or to change the open view to them. A view changes which rows show and how they are grouped, never the rows. */
const viewsOf = t => Array.isArray(t.views) ? t.views : [];
export const viewShown = t => { const id = (S.ui.sv || {})[t.id]; return viewsOf(t).find(x => x.id === id) || null; };
/* The sheet as its open view shows it, grouped the view's way; the sheet itself when none is open. */
export const asViewed = t => { const v = viewShown(t); return v ? Object.assign({}, t, { group: v.group || '' }) : t; };
/* The sheet's filters put as a view has them, or to none. */
function filterAs(t, v) { S.ui.flt = Object.assign({}, S.ui.flt, { [t.id]: v ? copy(v.flt || {}) : {} }); S.ui.svNew = null; }
export function viewTabs(t, v, all) {
  const vs = viewsOf(t);
  if (!vs.length) return '';
  const n = x => shownRows(t, all, x ? x.flt || {} : {}).length;
  return '<div class="tools"><div class="seg svt">' + [null].concat(vs).map(x => '<button type="button"' + data({ act: 'sv', id: t.id, v: x ? x.id : '' }) + ' aria-pressed="' + ((v ? v.id : '') === (x ? x.id : '')) + '">' + esc(x ? x.name : 'All rows') + count(n(x)) + '</button>').join('') + '</div></div>';
}
export function filterBar(t, v) {
  const fl = filters(t), keys = Object.keys(fl).filter(k => columnOf(t, k));
  if (v ? eq(fl, v.flt || {}) : !keys.length) return '';
  const cw = CW(), naming = S.ui.svNew === t.id;
  return '<div class="fbar">' +
    (cw && v ? '<button type="button" class="lnk"' + data({ act: 'sv-save', id: t.id, v: v.id }) + '>' + esc('Change ' + v.name + ' to this') + '</button>' : '') +
    (cw && keys.length && !naming ? '<button type="button" class="lnk"' + data({ act: 'sv-name', id: t.id }) + '>Keep as a view</button>' : '') +
    (cw && naming ? '<form class="svf"' + data({ act: 'sv-new', id: t.id }) + '><input id="sv-new" placeholder="Name of the view" aria-label="Name of the view" autocomplete="off" maxlength="40" required><button class="btn sm pri" type="submit">Keep</button></form>' : '') +
    '<button type="button" class="lnk"' + data({ act: 'flt-clear', id: t.id }) + '>' + (v ? 'Back to ' + esc(v.name) : 'Show all rows') + '</button></div>';
}
const saveViews = (tid, label, fn) => { const L = listOf('fields:' + tid); L.table.views = fn(copy(viewsOf(L.table))); saveCfg(L.table.name + ': ' + label, () => L.save()); };
const viewAt = d => { const t = tableDef(d.id); return { t, v: t && viewsOf(t).find(x => x.id === d.v) }; };      // the view a control names
acts.sv = d => { const { t, v } = viewAt(d); if (!t) return; S.ui.sv = Object.assign({}, S.ui.sv, { [t.id]: v ? v.id : '' }); filterAs(t, v); };
acts['flt-clear'] = d => { const t = tableDef(d.id); if (t) filterAs(t, viewShown(t)); };      // back to the open view's filters, or to none
acts['sv-name'] = d => { S.ui.svNew = d.id; setTimeout(() => { const n = $('#sv-new'); if (n) n.focus(); }); };
submits['sv-new'] = d => {
  const t = tableDef(d.id), name = $('#sv-new').value.trim();
  if (!t || !name) return false;
  if (viewsOf(t).some(x => same(x.name, name))) { toast('“' + name + '” is already a view of ' + t.name + '.'); return false; }
  const id = 'v' + Date.now().toString(36), flt = copy(filters(t));
  saveViews(d.id, 'view “' + name + '” kept', vs => vs.concat([{ id, name, flt, group: asViewed(t).group || '' }]));
  S.ui.sv = Object.assign({}, S.ui.sv, { [d.id]: id }); S.ui.svNew = null;
};
acts['sv-save'] = d => { const { t, v } = viewAt(d), flt = t && copy(filters(t)); if (v) saveViews(d.id, 'view “' + v.name + '” changed', vs => vs.map(x => x.id === d.v ? Object.assign(x, { flt }) : x)); };
changes['sv-group'] = (d, n) => { const { t, v } = viewAt(d); if (v && (v.group || '') !== n.value) saveViews(d.id, 'view “' + v.name + '” grouped by ' + (n.value ? (columnOf(t, n.value) || {}).label : 'nothing'), vs => vs.map(x => x.id === d.v ? Object.assign(x, { group: n.value }) : x)); };
changes['sv-rename'] = (d, n) => { const { v } = viewAt(d), name = n.value.trim(); if (!v || !name || name === v.name) return false; saveViews(d.id, 'view “' + v.name + '” renamed ' + name, vs => vs.map(x => x.id === d.v ? Object.assign(x, { name }) : x)); };
acts['sv-del'] = d => { const { v } = viewAt(d); if (!v) return; saveViews(d.id, 'view “' + v.name + '” deleted', vs => vs.filter(x => x.id !== d.v)); if ((S.ui.sv || {})[d.id] === d.v) acts.sv({ id: d.id, v: '' }); };
/* Edit sheet lists the views, to rename or delete; a view is made from the filters, above the sheet. */
export const viewLines = t => !viewsOf(t).length ? '' : '<div class="gh">Views</div><ol class="cls">' + viewsOf(t).map(v => '<li class="cl"><div class="clr"><input class="cn" id="' + esc('svn-' + t.id + '-' + v.id) + '"' + data({ act: 'sv-rename', id: t.id, v: v.id }) + ' value="' + esc(v.name) + '" aria-label="Name of the view" autocomplete="off" maxlength="40">' +
  '<span class="clb"><button type="button" class="ib"' + data({ act: 'sv-del', id: t.id, v: v.id }) + ' aria-label="' + esc('Delete the view ' + v.name) + '" title="' + esc('Delete the view ' + v.name) + '">×</button></span></div></li>').join('') + '</ol>';
changes['sheet-group'] = (d, n) => {
  const tables = copy(X.cfg.tables), t = tables.find(x => x.id === d.id);
  if (!t || (t.group || '') === n.value) return;
  t.group = n.value;
  saveCfg('Sheet ' + t.name + ' edited', () => putCfg({ tables }));
};
/* Group by: the sheet's own setting, or the open view's, for everyone. */
export function groupBy(t) {
  const v = viewShown(t), now = asViewed(t).group || '', opts = t.fields.filter(f => ['choice', 'text', 'person', 'people', 'link', 'date'].includes(f.type));
  if (!opts.length) return '';
  return '<label class="gb" for="sh-' + esc(t.id) + '-group">' + (v ? 'Group ' + esc(v.name) + ' by' : 'Group rows by') + '<select id="sh-' + esc(t.id) + '-group" ' + (v ? 'data-act="sv-group"' + data({ id: t.id, v: v.id }) : 'data-act="sheet-group" data-id="' + esc(t.id) + '"') + (CW() ? '' : ' disabled') + '>' + options(opts.map(f => [f.key, f.label]), now, 'Nothing') + '</select></label>';
}
