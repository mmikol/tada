/* What a sheet's rows hold: a field as text, totals, groups, and who is placed in a row (or nowhere, or twice). */
import { X } from './state.js';
import { fmtDate, money } from './format.js';
import { sortedNames } from './rows.js';
import { singularOf } from './model.js';
import { linkText, plainOf } from './calc.js';
export const blankVal = v => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
export function fieldText(f, v) {
  if (blankVal(v)) return '';
  if (f.type === 'link') return linkText(f, v);
  return Array.isArray(v) ? v.join(', ') : f.type === 'money' ? money(v) : f.type === 'date' ? fmtDate(v) : f.type === 'check' ? 'Yes' : String(v);
}
/* A field that holds several people. With "each person in one row only", someone placed anywhere in the table is no longer offered, so the list runs out as people are placed. */
export const peopleIn = (r, f) => Array.isArray(r[f.key]) ? r[f.key] : [];
export function unplaced(t, f) { const used = new Set(); for (const r of X.byTable.get(t.id) || []) for (const n of peopleIn(r, f)) used.add(n); return sortedNames().filter(n => !used.has(n)); }
/* With "each person in one row only", two people placing the same person at the same moment can leave them in two rows. Who that happened to, and where. */
export function twice(t, f) {
  const at = new Map();
  for (const r of X.byTable.get(t.id) || []) for (const n of peopleIn(r, f)) at.set(n, (at.get(n) || []).concat([r]));
  return [...at].filter(([, rs]) => rs.length > 1);
}
export function placements(name) {
  const out = [];
  for (const t of X.cfg.tables || []) for (const f of t.fields.filter(f => f.type === 'people')) for (const r of X.byTable.get(t.id) || []) if (peopleIn(r, f).includes(name)) out.push([t, r]);
  const ps = (X.cfg.tables || []).find(t => t.id === X.cfg.peopleSheet), tf = ps && (ps.fields.find(f => f.title) || ps.fields[0]);      // and the rows their own row on the people sheet links to (their room)
  const me = tf && (X.byTable.get(ps.id) || []).find(r => String(r[tf.key] || '').trim() === name);
  if (me) for (const f of ps.fields.filter(f => f.type === 'link')) { const to = (X.cfg.tables || []).find(t => t.id === f.to); for (const id of [].concat(me[f.key] || [])) { const r = X.rows.get(id); if (to && r && r.t === to.id) out.push([to, r]); } }
  return out;
}
export function tableSums(t, rows, some) {           // some: leave out the counts that came to nothing
  return t.fields.filter(f => f.sum).map(f => {
    const v = rows.reduce((a, r) => a + (Number(f.type === 'formula' ? plainOf(t, r, f) : r[f.key]) || 0), 0);
    return some && !v && f.type !== 'money' ? '' : (f.type === 'money' ? money(v) : v) + ' ' + (f.type !== 'money' && v === 1 ? singularOf(f.label) : f.label).toLowerCase();
  }).filter(Boolean);
}
export function tableGroups(t, rows) {      // [name, rows, value]: ungrouped, one group with no name
  const g = t.fields.find(f => f.key === t.group);
  if (!g) return [['', rows, '']];
  const m = new Map();
  for (const o of g.options || []) m.set(o, []);
  const keyOf = v => Array.isArray(v) ? (v.length ? String(v[0]) : '') : blankVal(v) ? '' : String(v);      // a person or a link groups by its first
  const nameOf = k => g.type === 'link' ? linkText(g, k) || k : k;
  if (g.type === 'people' || g.type === 'person' || g.type === 'link') m.clear();
  for (const r of rows) { const k = keyOf(r[g.key]); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  const out = [...m].filter(x => x[1].length).map(([k, list]) => [k ? nameOf(k) : 'No ' + g.label.toLowerCase(), list, k]);      // its name, its rows, the value they share
  if (g.type === 'people' || g.type === 'person' || g.type === 'link') out.sort((a, b) => !a[2] - !b[2] || a[0].localeCompare(b[0]));
  return out;
}
