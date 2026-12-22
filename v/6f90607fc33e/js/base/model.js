/* The data model: shared by the browser modules and the Node unit tests. No DOM, no network.

   One event ("plan") is a set of documents:
     app/settings                    name (what the app calls itself)
     plans/<plan>                    name, dates, venue, note, created, from; kind "template" (and days) when it is one to copy from
     p/<plan>/meta/config            sections, entryTypes, statuses, tables; optional words, format, viewsOff, navHeads, boards, peopleSheet, tax
     p/<plan>/meta/people            people [{id, name, note}], teams (the groups) [{id, name, members, note}]
     p/<plan>/meta/origin            where imported rows came from (optional, never edited)
     p/<plan>/entries/<id>           sec, seq, type, slot, meal, title, start, end, due, location, owner, helpers, crew, source, status, why, notes
     p/<plan>/rows/<id>              t (table id), seq, then one value per field of that table
     p/<plan>/handouts, decisions, items   what older events also hold: kept as it is, read by nothing, left out of a new event
     p/<plan>/log/<id>               one entry per change, for History and undo

   owner (who has a row, its leads): one name as text, or several as a list of names; "No one needed" says nobody, on purpose. Read it through
   ownersOf() and write it through ownerValue() (indexing.js), never by testing which it is.                                       */
import { copy } from '../shared/rules.js';
/* A member that a stored object may lack is marked so (?), and is read with that in mind: nothing is filled in as an event is read, but its setup (readConfig). */
/** One row of the schedule: something happening at a time, on a day or in a list. slot: which meal it is, on a row made before meals had names of their own.
 * @typedef {{ id: string, sec: string, seq: number, type?: string, slot?: string, meal?: boolean, title: string, start?: string, end?: string, due?: string,
 *   location?: string, owner?: string|string[], helpers?: string[], crew?: string[], source?: string, status?: string, why?: string, notes?: string }} Entry */
/** A row of a sheet: its sheet's id (t), then one value per field. @typedef {{ id: string, t: string, seq: number } & Object<string, any>} SheetRow */
/** A day or a list. @typedef {{ key: string, kind: 'day'|'general', label: string, long?: string, date?: string, note?: string, color?: number, nav?: string }} Section */
/** What a row can be about (Settings). general: for lists, not days; slots: what a meal could be called before its name said it, read in older events.
 * @typedef {{ id?: string, name: string, general?: boolean, slots?: string[] }} EntryType */
/** light: the stoplight's own (STOPLIGHT); was: the names older rows may still hold. An event saved before the stoplight keeps its own, with a tone.
 * @typedef {{ name: string, done?: boolean, skip?: boolean, doing?: boolean, tone?: string, light?: string, was?: string[] }} Status */
/** A sheet's column. title: it names the row; w: its width, in rem. What a kind of column adds: choice: options, the answers that are flagged
 * (attention), that leave a row out (out), and whether they are the lists its row goes on (lists); check: then, the list it ticks off on another
 * ("shopping>bring"); link: the sheet it points to (to, or SCHEDULE in calc.js) and whether to several rows (many); formula: the formula and how
 * its result shows (fmt); money: what it counts as (counts: spent, planned, in); people: each person in one row only (once).
 * @typedef {{ key: string, label: string, type: Kind, title?: boolean, sum?: boolean, w?: number, options?: string[], attention?: string[], out?: string[],
 *   lists?: boolean, then?: string, to?: string, many?: boolean, formula?: string, fmt?: ''|'money', counts?: ''|'spent'|'planned'|'in', once?: boolean }} Field */
/** A sheet's rows filtered and grouped its own way, kept under a name (sheetviews.js). @typedef {{ id: string, name: string, flt?: object, group?: string }} View */
/** A sheet, or a list (list: true): a list is a sheet with three fixed fields, its lines' text, a tick and a photo. group: the column it is grouped by.
 * @typedef {{ id: string, name: string, one?: string, group?: string, nav?: string, list?: boolean, views?: View[], fields: Field[] }} Sheet */
/** The event's setup as stored (meta/config): any of it may be missing. peopleSheet: the sheet its people are the rows of; tax: added to what is planned.
 * @typedef {{ sections?: Section[], entryTypes?: EntryType[], statuses?: Status[], tables?: Sheet[], peopleSheet?: string, tax?: { on: boolean, rate: number },
 *   words?: object, format?: object, viewsOff?: string[], navHeads?: string[], boards?: object }} Config */
/** An event or a template in the list of them. carried: the event on the device it was copied from, so it is not copied twice (join.js). @typedef {{ id: string, name: string, dates?: string, venue?: string, note?: string, created?: string,
 *   from?: string, kind?: 'template', days?: number, archived?: boolean, carried?: string }} Plan */
/** @typedef {{ id?: string, name: string, note?: string }} Person */
/** @typedef {{ id?: string, name: string, members: string[], note?: string }} Group */
/** A change in History: who, when, what it is called, the row it is about (rc, rid), each document it changed as it was before and after, and whether
 * it is, or was undone by, another. big: too large to keep what changed. @typedef {{ id: string, ms: number, by: string, label: string, row: string, rc: string,
 *   rid: string, ch: { c: string, id: string, b: object|null, a: object|null }[], big: boolean, undone: boolean, undoOf: string }} LogEntry */

export const NOBODY = 'No one needed';          // owner value meaning "deliberately nobody"
/* The kinds of column, in the order offered. One saved as long text reads as text (indexing.js): Shift+Enter or Alt+Enter starts a new line in any cell. */
/** @typedef {'text'|'number'|'money'|'date'|'time'|'choice'|'check'|'photo'|'link'|'formula'|'person'|'people'} Kind */
/** @type {Kind[]} */
export const KINDS = ['text', 'number', 'money', 'date', 'time', 'choice', 'check', 'photo', 'link', 'formula', 'person', 'people'];
export const COLORS = 8;                         // section colours c0..c7 in app.css
/* A list: lines of text, each with a tick box and, if wanted, a photo. Nothing else: no one to lead it, no status, no date. */
export const LIST_FIELDS = () => [{ key: 'title', label: 'What', type: 'text', title: true }, { key: 'done', label: 'Done', type: 'check' }, { key: 'photo', label: 'Photo', type: 'photo' }];
export const isList = t => !!(t && t.list);

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const utc = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(utc(s).getTime()) && utc(s).toISOString().slice(0, 10) === s;      // a day that exists: 2026-02-30 is not Mar 2
export const isoDate = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');      // the day it is where this device is
export const addDays = (iso, n) => new Date(utc(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
export const dayLabel = iso => { const d = utc(iso); return DOW[d.getUTCDay()].slice(0, 3) + ' ' + d.getUTCDate(); };
export const dayLong = iso => { const d = utc(iso); return DOW[d.getUTCDay()] + ', ' + MONTH[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
export function dateRange(a, b) {
  if (!isDate(a)) return '';
  const x = utc(a), y = isDate(b) ? utc(b) : x, m = d => MONTH[d.getUTCMonth()].slice(0, 3);
  if (a === b || !isDate(b)) return m(x) + ' ' + x.getUTCDate() + ', ' + x.getUTCFullYear();
  if (x.getUTCFullYear() !== y.getUTCFullYear()) return m(x) + ' ' + x.getUTCDate() + ', ' + x.getUTCFullYear() + ' – ' + m(y) + ' ' + y.getUTCDate() + ', ' + y.getUTCFullYear();
  return m(x) + ' ' + x.getUTCDate() + '–' + (x.getUTCMonth() === y.getUTCMonth() ? '' : m(y) + ' ') + y.getUTCDate() + ', ' + x.getUTCFullYear();
}
export const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
export function uniqueKey(want, taken) { let k = want || 'x', i = 2; while (taken.includes(k)) k = want + i++; return k; }

/* ---------- blank rows ---------- */
export const blankEntry = o => Object.assign({ sec: '', seq: 0, type: '', meal: false, title: '', start: '', end: '', due: '', location: '', owner: '', helpers: [], crew: [], source: '', status: '', notes: '' }, o);
export const fieldBlank = f => f.type === 'number' || f.type === 'money' ? null : f.type === 'check' ? false : f.type === 'people' || (f.type === 'link' && f.many) ? [] : '';
export const ENTRY_FIELDS = ['sec', 'type', 'meal', 'title', 'start', 'end', 'due', 'location', 'owner', 'helpers', 'crew', 'source', 'status', 'notes'];
/* Units of a quantity that read as words, and take an s after any number but one ("2 bags", "1 bag"). Not here: lb, oz and dozen, which never do. */
export const UNIT_WORDS = ['pack', 'bag', 'box', 'bottle', 'can', 'jar', 'tub', 'carton', 'case', 'tray', 'roll', 'bunch', 'loaf', 'piece', 'set', 'cup', 'gallon', 'liter'];

/* ---------- what an event's setup can say, and the words it falls back on ---------- */
export const WORDS = { owner: 'Lead', helper: 'Helper', entry: 'entry', crew: 'cleanup' };      // each event can rename these in its settings; crew: the job a meal's crew does (Cleanup crew)
/* The words that were the usual ones before those: owner was DRI until 2026-12-20. A sheet's column still named by one (on a copy made before the
   change: a backup, another device, a plan not renamed yet) is read as named by today's word, while the event has not set a word of its own. */
export const FORMER_WORDS = { owner: ['DRI'] };
export const FORMAT = { currency: '$', clock: '12' };
/* A row's status is a stoplight: red, amber, green. Only the rows of a day or a list have one.
   An older event's own status (Planned, Waiting, Not needed…) reads as the light its "Counts as" gives it (indexing.js lightOf). */
export const STOPLIGHT = [{ name: 'Not started', light: 'red' }, { name: 'In progress', light: 'amber', doing: true }, { name: 'GTG', light: 'green', done: true, was: ['Complete'] }];      // GTG: good to go; rows saved as Complete still read green
export const FINISH = 'GTG';
export const pluralOf = w => /loaf$/i.test(w) ? w.slice(0, -1) + 'ves' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : w + 's';
/* The Overview of an event is a board of widgets. An event that has arranged its own keeps them in config.boards (one list per board);
   one that has not shows these. Each widget is data: a kind, and the choices that kind takes (see public/js/screens/boards.js). */
export const DEFAULT_BOARDS = {
  overview: [
    { id: 'figures', kind: 'figures', show: ['done', 'led', 'shopped', 'packed', 'todo', 'run', 'budget', 'deficit'] },
    { id: 'sections', kind: 'sections', as: 'cards' },
    { id: 'slots', kind: 'slots' },
  ],
};
/* The lists a sheet's row can be put on (lists.js listCol): [its key in an address, its name, what one person's is called]. Pack was called Bring
   and Shop Shopping; their keys kept the old names, so no address had to change. listName: a list's name by its key. */
export const LISTS = [['todo', 'TODO', 'TODO list'], ['shopping', 'Shop', 'shopping list'], ['bring', 'Pack', 'packing list']];
/* TODO is for planning: a task with a Day or a When is for the day itself, and is on the Run of show (run.js) in its place. ALL_LISTS: that one too. */
export const ALL_LISTS = LISTS.concat([['run', 'Run of show', 'run of show']]);
export const listName = k => (ALL_LISTS.find(l => l[0] === k) || [])[1] || '';
export const VIEWS = [['agenda', 'Agenda'], ['run', 'Run of show'], ['sheets', 'Master'], ['people', 'Guests'], ['teams', 'Groups'], ['assignments', 'Assignments'], ['lists', 'Lists'], ['accounting', 'Accounting']];      // the views an event can switch off, by the names the side list gives them

/* The one setup kept in code: what "Blank" gives. Every other starting point is a template, and a template is an event. */
export function blankConfig() {
  return { sections: [{ key: 'd1', kind: 'day', label: 'Day 1', long: 'Day 1', date: '', note: '', color: 1 }],
    entryTypes: [{ name: 'Activity' }, { name: 'Meal' }, { name: 'Travel' }],
    tables: [{ id: 'to-do', name: 'TODO', list: true, fields: LIST_FIELDS() }] };
}

/* ---------- starting one event from another ---------- */
/* A day's name that the app gave it: "Day N" or "New day". In Settings such a name follows the day's new date (editors.js). */
export const givenDay = s => /^(New day|Day \d+)$/.test(s);
/* A name that only says which day it is: none, a given one, "New day N", or one that starts with a weekday ("Fri 11", "Friday, December 11"). */
export const plainDay = s => !s || givenDay(s) || /^New day \d+$/.test(s) || /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*[, ]/i.test(s);
/* Lay a setup's days onto real dates: its first `days` day sections get the dates (and new names, unless someone named them), more are added if asked for,
   and the rest are left out. `map` says where each old day went, so its rows can follow or be dropped with it. */
export function placeDays(sections, first, days) {
  const out = [], map = {}, taken = sections.filter(s => s.kind !== 'day').map(s => s.key);
  let n = 0, at = -1, color = 0;
  const day = (s, i) => { const date = isDate(first) ? addDays(first, i) : '', key = uniqueKey('d' + (i + 1), taken); taken.push(key);
    return Object.assign({}, s, { key, kind: 'day', date, label: plainDay(s.label) ? (date ? dayLabel(date) : 'Day ' + (i + 1)) : s.label, long: plainDay(s.long) ? (date ? dayLong(date) : 'Day ' + (i + 1)) : s.long }); };
  for (const s of sections) {
    if (s.kind !== 'day') { out.push(Object.assign({}, s)); if (at < 0) color = Number(s.color) || 0; continue; }
    if (n >= days) { map[s.key] = null; continue; }
    const d = day(s, n++); map[s.key] = d.key; out.push(d); at = out.length - 1; color = Number(d.color) || 0;
  }
  while (n < days) { const d = day({ note: '', color: ++color % COLORS }, n++); out.splice(++at, 0, d); }      // after the last day placed so far
  return { sections: out, map };
}
const bare = d => { const o = Object.assign({}, d); delete o.src; delete o.chg; return o; };      // without the notes on where an imported row came from
/* A new event as an import pack: {plan, docs}. `config` is the setup to start from (a template's, another event's, or none for blank);
   `docs` are the rows to bring along ([{path: 'entries/…' | 'rows/…', data}]), each following its day. */
export function newPlan({ id, name, first, days, config, people, docs, from, kind }) {
  const cfg = config ? copy(config) : blankConfig(), placed = placeDays(cfg.sections || [], first, Math.max(kind === 'template' ? 0 : 1, days || 0));
  cfg.sections = placed.sections;
  const secOf = k => k in placed.map ? placed.map[k] : k, out = [];
  for (const d of docs || []) if (d.path.startsWith('entries/')) { const sec = secOf(d.data.sec); if (sec != null) { out.push({ path: d.path, data: Object.assign(bare(d.data), { sec }) }); } }
  for (const d of docs || []) if (d.path.startsWith('rows/')) out.push({ path: d.path, data: bare(d.data) });      // nothing else: what an older event also holds (items, handouts, decisions) is read by nothing now
  const dates = cfg.sections.filter(s => s.date).map(s => s.date).sort();
  const plan = { id, name, dates: dates.length ? dateRange(dates[0], dates[dates.length - 1]) : '', venue: '', note: '', from: from || '' };
  if (kind === 'template') { plan.kind = 'template'; plan.days = cfg.sections.filter(s => s.kind === 'day').length; }
  return { plan, docs: [{ path: 'meta/config', data: cfg }, { path: 'meta/people', data: people ? copy(people) : { people: [], teams: [] } }].concat(out) };
}
/* An event turned into a template: its setup with the dates taken off, and as much of the rest as `keep` asks for.
   keep.rows: entries and the lines of its lists · keep.people: people, teams and who leads what · keep.tables: the rows of its sheets. */
export function templatePack({ id, name, note, config, people, docs, keep }) {
  const cfg = copy(config);
  let n = 0;
  cfg.sections = (cfg.sections || []).map(s => {
    if (s.kind !== 'day') return s;
    n++;
    return Object.assign(s, { date: '', label: plainDay(s.label) ? 'Day ' + n : s.label, long: plainDay(s.long) ? 'Day ' + n : s.long });
  });
  const photos = new Map((cfg.tables || []).map(t => [t.id, t.fields.filter(f => f.type === 'photo').map(f => f.key)])), out = [];
  const blankIn = new Map((cfg.tables || []).map(t => [t.id, t.fields.filter(f => f.type === 'money' || f.type === 'check' || (!keep.people && (f.type === 'person' || f.type === 'people')))]));
  const person = () => keep.people ? {} : { owner: '', helpers: [], crew: [] };
  const lists = new Set((cfg.tables || []).filter(isList).map(t => t.id)), folk = keep.people ? '' : cfg.peopleSheet || '';
  for (const d of docs) {
    const c = d.path.split('/')[0];
    if (c === 'entries' && keep.rows && d.data.title) { out.push({ path: d.path, data: Object.assign(bare(d.data), { status: '', due: '' }, person()) }); }
    else if (c === 'rows' && d.data.t !== folk && (lists.has(d.data.t) ? keep.rows : keep.tables)) {      // photos stay with the event they were added to; money, ticks and (unless people are kept) names start empty
      const r = bare(d.data);
      for (const k of photos.get(r.t) || []) r[k] = '';
      for (const f of blankIn.get(r.t) || []) r[f.key] = fieldBlank(f);
      out.push({ path: d.path, data: r });
    }
  }
  return { plan: { id, name, kind: 'template', dates: '', venue: '', note: note || '', days: n },
    docs: [{ path: 'meta/config', data: cfg }, { path: 'meta/people', data: keep.people && people ? copy(people) : { people: [], teams: [] } }].concat(out) };
}
