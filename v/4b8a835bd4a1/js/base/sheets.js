/* What a sheet's rows hold: a field as text, groups, who has each row, and who is placed in one (or nowhere, or twice). */
import { W, X } from './state.js';
import { peopleSheetIn, titleField } from './indexing.js';
import { fmtDate, fmtTime, money } from './format.js';
import { sortedNames } from './rows.js';
import { pluralOf } from './model.js';
import { eq, same, byText } from '../shared/rules.js';
import { linkText, textOf } from './calc.js';
export const blankVal = v => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
export const columnOf = (t, k) => t.fields.find(f => f.key === k) || null;
export const columns = t => { const tf = titleField(t); return t.fields.filter(f => f !== tf); };      // every column but the one that names the row
export const alike = (a, b) => (blankVal(a) && blankVal(b)) || eq(a, b);      // two cells that show the same
export function fieldText(f, v) {
  if (blankVal(v)) return '';
  if (f.type === 'link') return textOf(f, v);      // the rows it names, or the text it held before it was a link
  return Array.isArray(v) ? v.join(', ') : f.type === 'money' ? money(v) : f.type === 'date' ? fmtDate(v) : f.type === 'time' ? fmtTime(v) : f.type === 'check' ? 'Yes' : String(v);
}
/* Who has each row of a sheet. A column that holds people and is named as the event names its DRI says who has the row, and one named as it names
   its helpers says who helps: the event's own words (Settings), so it holds for any sheet. A column of people under another name (who a shirt is
   for) says nothing about who does the work. */
export const called = (f, ...words) => words.some(w => w && same(f.label, w));
export const peopleCols = t => t.fields.filter(f => f.type === 'person' || f.type === 'people');
export function whoseCols(t) {
  const w = W(), all = peopleCols(t);
  return { dri: all.filter(f => called(f, w.owner, pluralOf(w.owner))), help: all.filter(f => called(f, w.helper, w.helpers)) };
}
export const namesIn = (r, f) => [].concat(r[f.key] || []);
export const hasName = (t, r) => { const f = t.fields.filter(x => x.title); return (f.length ? f : t.fields.slice(0, 1)).some(x => !blankVal(r[x.key])); };      // a row that is more than an empty line
/* A field that holds several people. With "each person in one row only", someone placed anywhere in the table is no longer offered, so the list runs out as people are placed. */
export const peopleIn = (r, f) => Array.isArray(r[f.key]) ? r[f.key] : [];
export function unplaced(t, f) { const used = new Set(); for (const r of X.byTable.get(t.id)) for (const n of peopleIn(r, f)) used.add(n); return sortedNames().filter(n => !used.has(n)); }
/* A dropdown column can name the answers that leave a row out of what is still to place ("Left out when": an RSVP of No). Why a row is left out, or ''. */
export const outWhy = (t, r) => { const f = t.fields.find(f => f.type === 'choice' && !blankVal(r[f.key]) && (f.out || []).includes(r[f.key])); return f ? f.label + ' ' + r[f.key] : ''; };
/* The same for the event's people, by their own rows on the people sheet: each name left out, and why. */
export function outNames() {
  const ps = peopleSheetIn(X.cfg), tf = ps && titleField(ps), m = new Map();
  if (tf) for (const r of X.byTable.get(ps.id)) { const why = outWhy(ps, r), n = String(r[tf.key] || '').trim(); if (why && n) m.set(n, why); }
  return m;
}
/* With "each person in one row only", two people placing the same person at the same moment can leave them in two rows. Who that happened to, and where. */
export function twice(t, f) {
  const at = new Map();
  for (const r of X.byTable.get(t.id)) for (const n of peopleIn(r, f)) at.set(n, (at.get(n) || []).concat([r]));
  return [...at].filter(([, rs]) => rs.length > 1);
}
/* A person's own row on the people sheet, where the event has one. */
export const personRow = name => { const t = peopleSheetIn(X.cfg), f = t && titleField(t); return f ? X.byTable.get(t.id).find(r => String(r[f.key] || '').trim() === name) || null : null; };
/* Every row a person is placed in. */
export function placements(name) {
  const out = [];
  for (const t of X.cfg.tables) for (const f of t.fields.filter(f => f.type === 'people')) for (const r of X.byTable.get(t.id)) if (peopleIn(r, f).includes(name)) out.push([t, r]);
  const me = personRow(name);      // and the rows their own row on the people sheet links to (their room)
  if (me) for (const f of peopleSheetIn(X.cfg).fields.filter(f => f.type === 'link')) { const to = X.cfg.tables.find(t => t.id === f.to); for (const id of [].concat(me[f.key] || [])) { const r = X.rows.get(id); if (to && r && r.t === to.id) out.push([to, r]); } }
  return out;
}
export function tableGroups(t, rows) {      // [name, rows, value]: ungrouped, one group with no name
  const g = t.fields.find(f => f.key === t.group);
  if (!g) return [['', rows, '']];
  const byName = ['people', 'person', 'link'].includes(g.type), m = new Map(byName ? [] : (g.options || []).map(o => [o, []]));      // a dropdown's groups in its own order, names A to Z
  const keyOf = v => Array.isArray(v) ? (v.length ? String(v[0]) : '') : blankVal(v) ? '' : String(v);      // a person or a link groups by its first
  const nameOf = k => g.type === 'link' ? linkText(g, k) || k : k;
  for (const r of rows) { const k = keyOf(r[g.key]); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  const out = [...m].filter(x => x[1].length).map(([k, list]) => [k ? nameOf(k) : 'No ' + g.label.toLowerCase(), list, k]);      // its name, its rows, the value they share
  if (byName) out.sort((a, b) => !a[2] - !b[2] || byText(a[0], b[0]));
  return out;
}
