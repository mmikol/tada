/* What a chart on the Overview can count, what it can group by, how it can show it, and the counting. */
import { byText } from '../shared/rules.js';
import { W, X } from '../base/state.js';
import { tableDef, hasTypes, isDone, isDoing, allEntries, hasTitle, secOf, lightName, leadNames, lead, NOBODY_YET } from '../base/rows.js';
import { firstSec, moneyRole } from '../base/indexing.js';
import { spentOf } from '../base/calc.js';

export const ROWS = ['rows', 'entries'];      // entries: a chart saved when rows and line items were counted apart
export function whatList() {
  const w = W(), out = [['rows', w.Entries], ['cost', 'Money spent']];
  for (const t of X.cfg.tables) {
    out.push(['table:' + t.id, t.name]);
    for (const f of t.fields) if (f.type === 'number' || f.type === 'money') out.push(['sum:' + t.id + ':' + f.key, t.name + ' ' + f.label.toLowerCase() + ', added up']);
  }
  return out;
}
/* What a chart counts of a sheet, taken apart: table or sum, the sheet's id, and the field a sum adds up; nothing for rows, entries or cost. */
export const countOf = what => { const m = /^(table|sum):([^:]+)(?::(.+))?$/.exec(what || ''); return m ? { kind: m[1], sheet: m[2], key: m[3] } : {}; };
/* The field a chart is grouped by ("field:<key>"), or null when it is grouped by something else. */
const groupKey = by => /^field:/.test(by || '') ? by.slice(6) : null;
export const tableOf = what => { const s = countOf(what).sheet; return s ? tableDef(s) : null; };
export function byList(what) {
  const w = W(), t = tableOf(what), none = [['', 'Nothing: one total']];
  if (what === 'cost') return none.concat([['group', 'Category']]);
  if (countOf(what).sheet) return none.concat(t ? t.fields.filter(f => ['choice', 'person', 'people', 'text', 'check'].includes(f.type)).map(f => ['field:' + f.key, f.label]) : []);
  const out = none.concat([['section', 'Day or list'], ['status', 'Status'], ['owner', w.owner]]);
  if (hasTypes()) out.push(['type', w.Entry + ' type']);
  return out;
}
const fieldOf = (what, by) => { const t = tableOf(what), k = groupKey(by); return t && k != null ? t.fields.find(f => f.key === k) || null : null; };
export const ranked = (what, by) => { const f = fieldOf(what, by); return by === 'owner' || !!(f && f.type !== 'choice'); };      // groups with no order of their own, shown largest first
export function asList(what, by) {
  if (!by) return [['number', 'One number']];
  const many = (fieldOf(what, by) || {}).type === 'people';      // a row with several people counts once for each: its parts are not shares of one whole
  return (ROWS.includes(what) ? [['progress', 'Progress bars']] : []).concat([['bars', 'Bars']], many ? [] : [['split', 'One bar, split']], [['table', 'Figures only'], ['number', 'One number']]);
}
/* A chart's count: { list: [{ name, v, n, done, doing }], ranked, total, count, isMoney, label, byLabel }, or { gone } when what it counted or grouped by is
   no longer there, in words. list: the groups in order, a natural order where there is one (sections, statuses, types, a field's choices), else
   largest first; v: what each adds up to; n: its rows; done and doing: how many of those are. */
export function tally(w) {
  const what = w.what || 'rows', by = w.by || '', gone = missing(what, by);
  if (gone) return { gone };
  const records = recordsOf(what), namesOf = grouper(what, by), order = orderOf(what, by), groups = new Map(), everyDay = by === 'section' && ROWS.includes(what);
  const group = name => { if (!groups.has(name)) groups.set(name, { name, v: 0, n: 0, done: 0, doing: 0 }); return groups.get(name); };
  for (const { r, v } of records) for (const name of namesOf(r)) {
    const g = group(name);
    g.v += v; g.n++;
    if (ROWS.includes(what)) { if (isDone(r)) g.done++; else if (isDoing(r)) g.doing++; }
  }
  if (everyDay) for (const s of X.secs) group(s.label);      // a day with nothing in it yet is worth seeing
  const place = g => { const i = order ? order.indexOf(g.name) : 0; return i < 0 ? order.length : i; };
  const list = [...groups.values()].filter(g => g.v || everyDay).sort((a, b) => place(a) - place(b) || b.v - a.v || byText(a.name, b.name));
  const sum = countOf(what).kind === 'sum' ? summed(what) : null;
  return { list, ranked: !order, total: records.reduce((a, x) => a + x.v, 0), count: records.length, isMoney: what === 'cost' || !!sum && sum.type === 'money', label: what === 'cost' ? 'Spent' : sum ? sum.label : 'Rows',
    byLabel: (byList(what).find(x => x[0] === by) || ['', ''])[1] };
}
/* The field a sum adds up. */
const summed = what => { const t = tableOf(what); return t && t.fields.find(f => f.key === countOf(what).key && (f.type === 'number' || f.type === 'money')); };
/* What a chart saved earlier names that is no longer there, in words, or ''. */
function missing(what, by) {
  const { kind, sheet } = countOf(what), t = tableOf(what);
  if (sheet && !t) return 'The sheet it counted is no longer in this event';
  if (kind === 'sum' && !summed(what)) return 'The field it added up is no longer in ' + t.name;
  return groupKey(by) != null && !fieldOf(what, by) ? 'The field it grouped by is no longer in ' + (t ? t.name : 'this event') : '';
}
const spending = () => X.cfg.tables.filter(t => t.fields.some(f => moneyRole(f) === 'spent'));
/* What is counted: [{ r, v }], v what each adds: every row of the schedule, the money spent, a sheet's rows or one of its figures. */
function recordsOf(what) {
  if (ROWS.includes(what)) return allEntries().filter(hasTitle).map(r => ({ r, v: 1 }));
  if (what === 'cost') return spending().flatMap(t => X.byTable.get(t.id).map(r => ({ r, v: spentOf(t, r) }))).filter(x => x.v);
  const { kind, key, sheet } = countOf(what);
  return (X.byTable.get(sheet) || []).map(r => ({ r, v: kind === 'sum' ? Number(r[key]) || 0 : 1 }));
}
const BY = { section: r => r.sec ? [(secOf(r.sec) || firstSec(X.secs)).label] : [], status: r => [lightName(r.status)], owner: r => [leadNames(lead(r)) || NOBODY_YET], type: r => [r.type || 'No type'] };
/* The groups a row counts in, by name: more than one where its field holds several people. */
function grouper(what, by) {
  if (!by) return () => ['All'];
  if (what === 'cost') {      // by the category its own sheet is grouped by
    const many = spending().length > 1;
    return r => { const t = tableDef(r.t), g = t.fields.find(f => f.key === t.group), v = g ? r[g.key] : ''; return [v == null || v === '' ? (many ? t.name : 'No ' + (g ? g.label.toLowerCase() : 'category')) : String(v)]; };
  }
  const f = fieldOf(what, by);
  if (!f) return BY[by] || (() => []);
  return r => {
    const v = r[f.key];
    if (Array.isArray(v)) return v.length ? v.map(String) : ['None'];
    return [f.type === 'check' ? (v ? 'Yes' : 'No') : v == null || v === '' ? 'None' : String(v)];
  };
}
/* The order its groups have of their own, as names, or null. */
function orderOf(what, by) {
  const ts = spending(), f = what !== 'cost' ? fieldOf(what, by) : ts.length === 1 ? ts[0].fields.find(x => x.key === ts[0].group) : null;
  if (f) return f.type === 'choice' ? f.options || [] : null;
  return what === 'cost' ? null : by === 'section' ? X.secs.map(s => s.label) : by === 'status' ? X.cfg.statuses.map(s => s.name) : by === 'type' ? X.cfg.entryTypes.map(x => x.name) : null;
}
