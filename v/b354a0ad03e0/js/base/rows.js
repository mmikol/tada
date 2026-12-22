/* The open event's rows, read through its index: sections, statuses, who has what, names and places. */
import { X } from './state.js';
import { isMineIn, leadIn } from './indexing.js';
import { fmtTime, titleCase } from './format.js';
import { NOBODY, STOPLIGHT } from './model.js';
import { byText } from '../shared/rules.js';
export const isTemplate = () => !!(X.plan && X.plan.kind === 'template');
export const daySecs = () => X.secs.filter(s => s.kind === 'day');
export const secOf = k => X.secs.find(s => s.key === k) || null;
export const secLabel = k => { const s = secOf(k); return s ? s.label : k; };
export const secDot = k => { const s = secOf(k); return '<span class="dot c' + (s ? Number(s.color) || 0 : 0) + '"></span>'; };
export const hasTitle = r => (r.title || '') !== '';      // a row that is more than an empty slot
export const isDone = r => !!(X.status.get(r.status) || {}).done;
export const isDoing = r => !!(X.status.get(r.status) || {}).doing;
export const allEntries = () => X.secs.flatMap(s => X.bySec[s.key] || []);
export const sortedNames = () => [...X.names].sort(byText);
/* The groups that are not also a person's name (a family kept as one name is both); and everyone: the people, then the groups. */
export const sortedGroups = () => X.teams.map(g => g.name).filter(g => !X.names.includes(g)).sort(byText);
export const everyone = () => sortedNames().concat(sortedGroups());
export const tableDef = id => X.cfg.tables.find(t => t.id === id) || null;
/* A sheet row's name, "(no name)" when it has none: whether it has one is hasName's to say (sheets.js). */
export const rowTitle = (t, r) => { const f = t.fields.filter(x => x.title); return (f.length ? f : t.fields.slice(0, 1)).map(x => r[x.key]).filter(v => v != null && v !== '').join(' ') || '(no name)'; };
export const lead = r => leadIn(X, r);
/* A lead as names: who has the row, joined with +; No one needed when that is said on purpose; '' when nobody has it yet. */
export const leadNames = l => l.how === 'nobody' ? NOBODY : l.who.join(' + ');
export const isMine = (r, name) => isMineIn(X, r, name);
export const tone = name => (X.status.get(name) || STOPLIGHT[0]).light;      // red, amber or green
export const lightName = name => (X.status.get(name) || STOPLIGHT[0]).name;
export const helpersText = r => (r.helpers && r.helpers.length) ? r.helpers.join(', ') : '';
export function ctxOf(c, r) {
  if (c === 'entries') return [secLabel(r.sec), r.start && fmtTime(r.start)].filter(Boolean).join(', ');
  if (c === 'rows') { const t = tableDef(r.t); return t ? t.name : ''; }
  return '';
}
export const rowName = (c, r) => c === 'plan' ? 'Event details' : c === 'meta' ? (r.sections ? 'Settings' : 'People and groups')
  : c === 'rows' ? (tableDef(r.t) ? rowTitle(tableDef(r.t), r) : '(row)') : (titleOf(r) || '(no name)');
/* The day a row is scheduled on: its own day; a row on a list due on one of the event's days, that day. */
export function dayKey(r) {
  const s = secOf(r.sec), due = s && s.kind !== 'day' && r.due ? X.secs.find(x => x.kind === 'day' && x.date === r.due) : null;
  return due ? due.key : r.sec;
}
/* Schedule rows ({ r, … }) by the day they are scheduled on: the days in order, then the lists, then what is on no day or list; inside each, by time, then A–Z. */
export function byDay(rows) {
  const at = x => x.r.start || '99', keys = daySecs().concat(X.secs.filter(s => s.kind !== 'day')).map(s => s.key).concat(['']);
  const m = new Map(keys.map(k => [k, []]));
  for (const x of rows) { const k = dayKey(x.r); m.get(m.has(k) ? k : '').push(x); }
  return [...m].filter(([, l]) => l.length).map(([k, l]) => [secOf(k), l.sort((a, b) => at(a).localeCompare(at(b)) || byTitle(a.r, b.r))]);
}
/* A meal is a row with Meal ticked; which meal it is (Dinner, Brunch at the lake) is in its name. A row saved with a meal label is a meal too,
   and its label reads in front of its name ("Dinner: Tacos") until the name is next changed, which saves the two as one (endLabel). */
export const isMeal = e => !!(e && (e.meal || e.slot));
/* A row's name as typed (a form edits this one, and a change saves it), with a meal label saved before the Meal box in front. */
export const typedTitle = r => { const t = (r && r.title) || '', s = (r && r.slot) || ''; return !s ? t : !t ? s : t.toLowerCase().startsWith(s.toLowerCase()) ? t : s + ': ' + t; };
/* A change to such a row's name or its Meal tick ends the label: it goes into the name, or gives way to the name just typed. */
export const endLabel = (r, patch) => r.slot && ('title' in patch || 'meal' in patch) ? Object.assign({ title: typedTitle(r), meal: true }, patch, { slot: '' }) : patch;
export const titleOf = r => titleCase(typedTitle(r));      // a day's or a list's row reads in Title Case
/* Rows are no longer given a type. An event whose rows were keeps its types: the list of them in Settings, and a chart by type. */
export const hasTypes = () => allEntries().some(e => e.type);
/* An empty row the import left for a meal not planned yet (no name, no notes) is not shown anywhere. */
export const shown = e => hasTitle(e) || !!String(e.notes || '').trim();
export const byTitle = (a, b) => byText(titleOf(a), titleOf(b));
export const NOBODY_YET = 'Nobody yet';
