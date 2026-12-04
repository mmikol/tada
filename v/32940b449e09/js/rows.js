/* The open event's rows, read through its index: sections, statuses, who has what, names and places. */
import { W, X } from './state.js';
import { isMineIn, leadIn, moneyOf, stageOf } from './indexing.js';
import { fmtTime, qtyText, titleCase } from './format.js';
import { NOBODY, STOPLIGHT } from './model.js';
export const isTemplate = () => !!(X.plan && X.plan.kind === 'template');
export const daySecs = () => X.secs.filter(s => s.kind === 'day');
export const secOf = k => X.secs.find(s => s.key === k) || null;
export const secLabel = k => { const s = secOf(k); return s ? s.label : k; };
export const secDot = k => { const s = secOf(k); return '<span class="dot c' + (s ? Number(s.color) || 0 : 0) + '"></span>'; };
export const typeDef = name => X.type.get(name) || {};
export const named = r => (r.title || '') !== '';
export const isDone = r => !!(X.status.get(r.status) || {}).done;
export const isDoing = r => stageOf(X.status.get(r.status)) === 'doing';
export const real = named;      // a row that is more than an empty slot; nothing leaves a list for its status (Dec 3)
export const entryOf = it => X.entries.get(it.entry) || null;
export const onlyListed = it => !it.entry && !it.sec;      // an item that lives on its list alone, under no day or section
export const secOfItem = it => { const e = entryOf(it); return e ? e.sec : onlyListed(it) ? '' : (X.loose[it.sec] ? it.sec : (X.secs.find(s => s.kind !== 'day') || X.secs[0] || { key: '' }).key); };
export const allEntries = () => X.secs.flatMap(s => X.bySec[s.key] || []);
export const allItems = () => X.secs.flatMap(s => (X.bySec[s.key] || []).flatMap(e => X.kids.get(e.id)).concat(X.loose[s.key] || [])).concat(X.free || []);
export const sortedNames = () => [...X.names].sort((a, b) => a.localeCompare(b));
export const tableDef = id => X.cfg.tables.find(t => t.id === id) || null;
export const rowTitle = (t, r) => { const f = t.fields.filter(x => x.title); return (f.length ? f : t.fields.slice(0, 1)).map(x => r[x.key]).filter(v => v != null && v !== '').join(' ') || '(no name)'; };
export const lead = (r, parent) => leadIn(X, r, parent);
export const isMine = (r, name, parent) => isMineIn(X, r, name, parent);
export const tone = name => (X.status.get(name) || STOPLIGHT[0]).light;      // red, amber or green
export const lightName = name => (X.status.get(name) || STOPLIGHT[0]).name;
export const helpersText = r => (r.helpers && r.helpers.length) ? r.helpers.join(', ') : '';
export function ctxOf(c, r) {
  if (c === 'entries') return [secLabel(r.sec), r.start && fmtTime(r.start)].filter(Boolean).join(', ');
  if (c === 'rows') { const t = tableDef(r.t); return t ? t.name : ''; }
  const e = entryOf(r);
  return [secLabel(secOfItem(r)), e && titleOf(e)].filter(Boolean).join(', ');
}
export const rowName = (c, r) => c === 'decisions' ? (r.topic || '') : c === 'handouts' ? (r.name || '') : c === 'plan' ? 'Event details' : c === 'meta' ? (r.sections ? 'Settings' : 'People and groups')
  : c === 'rows' ? (tableDef(r.t) ? rowTitle(tableDef(r.t), r) : '(row)') : (titleOf(r) || '(no name)');
/* The event's money: what its sheets have spent and planned, and each line item's cost (optional, in its form), which counts as planned. */
export function moneyTotals() {
  const m = { spent: 0, planned: 0 };
  for (const t of X.cfg.tables || []) { const s = moneyOf(t, X.byTable.get(t.id) || []); m.spent += s.spent; m.planned += s.planned; }
  for (const i of X.items.values()) m.planned += Number(i.cost) || 0;
  return m;
}
/* Who has a row, as names: its DRIs, else the group or the people on it, else (an item) its event's. */
export const holders = (r, parent) => { const l = lead(r, parent); return l.how === 'help' ? (r.helpers || []).slice() : l.who; };
/* The day a row is scheduled on: its own day; an item, its event's day; a row on a list due on one of the event's days, that day. */
export function dayKey(c, r) {
  const e = c === 'entries' ? r : entryOf(r), k = e ? e.sec : secOfItem(r), s = secOf(k);
  if (s && s.kind !== 'day' && e && e.due) { const d = X.secs.find(x => x.kind === 'day' && x.date === e.due); if (d) return d.key; }
  return k;
}
/* A line item's description: its notes, with an amount saved before Dec 3 written in front. */
export const describe = it => [qtyText(it), it.notes || ''].filter(Boolean).join(' · ');
/* Rows ([c, r, …]) by the day they are scheduled on: the days in order, then the lists, then what is on no day or list; inside each, by time, then A–Z. */
export function byDay(rows) {
  const at = ([c, r]) => { const e = c === 'entries' ? r : entryOf(r); return (e && e.start) || '99'; }, keys = daySecs().concat(X.secs.filter(s => s.kind !== 'day')).map(s => s.key).concat(['']);
  const m = new Map(keys.map(k => [k, []]));
  for (const x of rows) { const k = dayKey(x[0], x[1]); (m.get(m.has(k) ? k : keys[0]) || []).push(x); }
  return [...m].filter(([, l]) => l.length).map(([k, l]) => [secOf(k), l.sort((a, b) => at(a).localeCompare(at(b)) || byTitle(a[1], b[1]))]);
}
/* Line items by the day they are scheduled on, then by the row they are under: rows by time, then A–Z; lines under no row come last in their
   day or list. Each row's lines A–Z. The checklists and the printed sheets read them this way. */
export function itemsByDay(items) {
  return byDay(items.map(i => ['items', i])).map(([s, l]) => {
    const m = new Map();
    for (const [, it] of l) { const e = entryOf(it) || null, k = e ? e.id : ''; if (!m.has(k)) m.set(k, { e, list: [] }); m.get(k).list.push(it); }
    const groups = [...m.values()].sort((a, b) => !a.e - !b.e || ((a.e && a.e.start) || '99').localeCompare((b.e && b.e.start) || '99') || (a.e && b.e ? byTitle(a.e, b.e) : 0));
    for (const g of groups) g.list.sort(byTitle);
    return [s, groups];
  });
}
/* A meal is a row with Meal ticked; which meal it is (Dinner, Brunch at the lake) is in its name. A row saved with a meal label is a meal too,
   and its label reads in front of its name ("Dinner: Tacos") until the name is next changed, which saves the two as one (plan.js retitle). */
export const isMeal = e => !!(e && (e.meal || e.slot));
/* A row's name as typed (a form edits this one, and a change saves it), with a meal label saved before the Meal box in front. */
export const typedTitle = r => { const t = (r && r.title) || '', s = (r && r.slot) || ''; return !s ? t : !t ? s : t.toLowerCase().startsWith(s.toLowerCase()) ? t : s + ': ' + t; };
export const titleOf = r => r && !('entry' in r) ? titleCase(typedTitle(r)) : typedTitle(r);      // a day's or a list's row (an event) reads in Title Case; a line item as typed
/* The type a new meal gets: the one most meals already have, else the first type for a day. Types are not asked any more; they stay on the rows. */
export function newType(day, meal) {
  const types = X.cfg.entryTypes.filter(t => day ? !t.general : t.general), first = (types[0] || X.cfg.entryTypes[0] || {}).name || '';
  if (!meal) return (types.find(t => !(t.slots || []).length) || types[0] || {}).name || first;
  const n = new Map(); for (const e of allEntries()) if (isMeal(e) && e.type) n.set(e.type, (n.get(e.type) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || first;
}
/* An empty row the import left for a meal not planned yet (no name, nothing under it, no notes) is not shown anywhere (Dec 3). */
export const shown = e => named(e) || (X.kids.get(e.id) || []).length > 0 || !!String(e.notes || '').trim();
export const byTitle = (a, b) => titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: 'base', numeric: true });
export const NOBODY_YET = 'Nobody yet';
/* A line item is a task (something to do) or an item (something to have: bought, brought, made, printed). One saved with the old category
   "To do" is a task; any other category, or none, makes it an item. The switch in its form saves Task or Item. */
export const isTask = i => /^(do|to ?do|task)$/i.test(String((i && i.kind) || '').trim());
export const splitKinds = list => [list.filter(isTask), list.filter(i => !isTask(i))];
export function whoLabel(i) {
  const l = lead(i, entryOf(i));
  return l.how === 'own' || l.how === 'grp' ? l.who.join(' + ') : l.how === 'nobody' ? NOBODY : l.how === 'via' ? (l.nobody ? NOBODY : l.who.join(' + ') + ' (through the ' + W().entry + ')') : helpersText(i) || NOBODY_YET;
}
