/* The data model: shared by the browser modules and the Node unit tests. No DOM, no network.

   One event ("plan") is a set of documents:
     app/settings                    name (what the app calls itself)
     plans/<plan>                    name, dates, venue, note, created, from; kind "template" (and days) when it is one to copy from
     p/<plan>/meta/config            sections, entryTypes, itemKinds (the checklists), statuses, tables; optional words, format, viewsOff, checksOff, boards
     p/<plan>/meta/people            people [{name, note}], teams (the groups) [{name, members, note}]
     p/<plan>/meta/origin            where imported rows came from (optional, never edited)
     p/<plan>/entries/<id>           sec, seq, type, slot, meal, title, start, end, due, location, owner, helpers, source, status, why, notes
     p/<plan>/items/<id>             entry | sec | neither (on its checklist only), seq, kind, title, qty, unit, where, owner, helpers, status, notes, cost (optional, Dec 4: adds into Budget required as planned)
     p/<plan>/rows/<id>              t (table id), seq, then one value per field of that table
     p/<plan>/handouts/<id>          name, seq, lines [{role, label, text}]
     p/<plan>/decisions/<id>         seq, topic, detail, refs, status, decision, owner, due, where, notes
     p/<plan>/log/<id>               one entry per change, for History and undo

   owner (who has a row, its DRIs): one name as text, or several as a list of names; "No one needed" says nobody, on purpose. Read it through
   ownersOf() and write it through ownerValue() (indexing.js), never by testing which it is.                                       */
import { copy } from './rules.js';
/** One row of the schedule: something happening at a time, on a day or in a list.
 * @typedef {{ id: string, sec: string, seq: number, type: string, slot: string, title: string, start: string, end: string, due: string,
 *   location: string, owner: string|string[], helpers: string[], source: string, status: string, why?: string, notes: string }} Entry */
/** A thing on a checklist: under an entry, loose on a section, or on its checklist alone (no entry, no sec).
 * @typedef {{ id: string, entry: string, sec: string, seq: number, kind: string, title: string, qty: number|null, unit: string, where: string,
 *   owner: string|string[], helpers: string[], status: string, why?: string, notes: string }} Item */
/** A question the event has to settle. @typedef {{ id: string, seq: number, topic: string, detail: string, refs: string[], status: string,
 *   decision: string, owner?: string|string[], due?: string, where?: string, notes?: string }} Decision */
/** A row of a sheet: its sheet's id (t), then one value per field. @typedef {{ id: string, t: string, seq: number } & Object<string, any>} SheetRow */
/** A day or a list. @typedef {{ key: string, kind: 'day'|'general', label: string, long: string, date: string, note: string, color: number, nav?: string }} Section */
/** @typedef {{ name: string, done?: boolean, skip?: boolean, doing?: boolean, tone?: string, items?: boolean }} Status */
/** @typedef {{ key: string, label: string, type: string, options?: string[], title?: boolean, quick?: boolean, sum?: boolean, counts?: string,
 *   attention?: string[], once?: boolean, gap?: boolean }} Field */
/** A sheet, or a list (list: true): a list is a sheet with three fixed fields, its lines' text, a tick and a photo.
 * @typedef {{ id: string, name: string, one?: string, group?: string, layout?: string, nav?: string, list?: boolean, fields: Field[] }} Sheet */
/** The event's setup (meta/config). @typedef {{ sections: Section[], entryTypes: object[], itemKinds: { name: string, label?: string }[],
 *   statuses: Status[], tables: Sheet[], words?: object, format?: object, viewsOff?: string[], checksOff?: string[], navHeads?: string[], boards?: object }} Config */

export const NOBODY = 'No one needed';          // owner value meaning "deliberately nobody"
export const FIELD_TYPES = ['text', 'long', 'number', 'money', 'date', 'choice', 'check', 'person', 'people', 'photo', 'link', 'formula'];
/* The kinds offered for a column, in the order offered: long text is ordinary text now (Alt+Enter starts a new line in any cell). */
export const KINDS = ['text', 'number', 'money', 'date', 'choice', 'check', 'photo', 'link', 'formula', 'person', 'people'];
export const COLORS = 8;                         // section colours c0..c7 in app.css
/* A list: lines of text, each with a tick box and, if wanted, a photo. Nothing else: no one to lead it, no status, no date. */
export const LIST_FIELDS = () => [{ key: 'title', label: 'What', type: 'text', title: true }, { key: 'done', label: 'Done', type: 'check' }, { key: 'photo', label: 'Photo', type: 'photo' }];
export const isList = t => !!(t && t.list);

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const utc = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(utc(s).getTime()) && utc(s).toISOString().slice(0, 10) === s;      // a day that exists: 2026-02-30 is not Mar 2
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
export const blankEntry = o => Object.assign({ sec: '', seq: 0, type: '', slot: '', meal: false, title: '', start: '', end: '', due: '', location: '', owner: '', helpers: [], source: '', status: '', notes: '' }, o);
export const blankItem = o => Object.assign({ entry: '', sec: '', seq: 0, kind: '', title: '', qty: null, unit: '', where: '', owner: '', helpers: [], status: '', notes: '' }, o);
export const fieldBlank = f => f.type === 'number' || f.type === 'money' ? null : f.type === 'check' ? false : f.type === 'people' || (f.type === 'link' && f.many) ? [] : '';
export const ENTRY_FIELDS = ['sec', 'type', 'slot', 'meal', 'title', 'start', 'end', 'due', 'location', 'owner', 'helpers', 'source', 'status', 'notes'];
export const ITEM_FIELDS = ['entry', 'sec', 'kind', 'title', 'qty', 'unit', 'where', 'owner', 'helpers', 'status', 'notes', 'cost'];

/* ---------- what an event's setup can say, and the words it falls back on ---------- */
export const WORDS = { owner: 'DRI', helper: 'Helper', entry: 'entry', item: 'line item', task: 'task', thing: 'item', crew: 'cleanup' };      // each event can rename these in its settings; task and thing: the two kinds of line item; crew: the line item a meal's crew is read from
export const FORMAT = { currency: '$', clock: '12' };
export const DECIDED = 'Decided', OPEN = 'Open';      // a decision's two states
/* A row's status is a stoplight: red, amber, green. Only the rows of a day or a list have one; the line items under them do not.
   A status saved before Dec 3 (Planned, Waiting, Not needed…) reads as the light its "Counts as" gives it (indexing.js lightOf). */
export const STOPLIGHT = [{ name: 'Not started', light: 'red' }, { name: 'In progress', light: 'amber', doing: true }, { name: 'GTG', light: 'green', done: true, was: ['Complete'] }];      // GTG: good to go; rows saved as Complete still read green
export const FINISH = 'GTG';
export const singularOf = w => /ies$/i.test(w) ? w.slice(0, -3) + 'y' : /(ch|sh|x|z|ss)es$/i.test(w) ? w.slice(0, -2) : w.length > 3 && /[^su]s$/i.test(w) ? w.slice(0, -1) : w;      // Kids -> Kid, Boxes -> Box, Parties -> Party; Glass and Bus stay
export const pluralOf = w => /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : w + 's';
/* The Overview of an event is a board of widgets. An event that has arranged its own keeps them in config.boards (one list per board);
   one that has not shows these. Each widget is data: a kind, and the choices that kind takes (see public/js/boards.js). */
export const DEFAULT_BOARDS = {
  overview: [
    { id: 'figures', kind: 'figures', show: ['done', 'led', 'budget'] },
    { id: 'sections', kind: 'sections', as: 'cards' },
    { id: 'slots', kind: 'slots' },
  ],
};
export const VIEWS = [['agenda', 'Agenda'], ['people', 'Everyone'], ['teams', 'Groups'], ['lists', 'Checklists']];      // the views an event can switch off, by the names the side list gives them

/* The one setup kept in code: what "Blank" gives. Every other starting point is a template, and a template is an event. */
export function blankConfig() {
  return { sections: [{ key: 'd1', kind: 'day', label: 'Day 1', long: 'Day 1', date: '', note: '', color: 1 }],
    entryTypes: [{ name: 'Activity' }, { name: 'Meal' }, { name: 'Travel' }, { name: 'Task', general: true }],
    itemKinds: [],      // no checklists until someone makes one
    statuses: STOPLIGHT.map(x => Object.assign({}, x)),
    tables: [{ id: 'to-do', name: 'To do', list: true, fields: LIST_FIELDS() }] };
}
/* How a table opens when its settings do not say: a grouped table that holds photos (rooms in their buildings) reads best as a map. */
export const grouped = t => !!t.group && (t.fields || []).some(f => f.key === t.group);
export const layoutFor = t => !grouped(t) ? 'list' : t.layout === 'map' || t.layout === 'list' ? t.layout : (t.fields || []).some(f => f.type === 'photo') ? 'map' : 'list';

/* ---------- starting one event from another ---------- */
const plainDay = (s, k) => !s[k] || /^(Day \d+|New day( \d+)?)$/.test(s[k]) || /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*[, ]/i.test(s[k]);      // a name that only says which day it is
/* Lay a setup's days onto real dates: its first `days` day sections get the dates (and new names, unless someone named them), more are added if asked for,
   and the rest are left out. `map` says where each old day went, so its rows can follow or be dropped with it. */
export function placeDays(sections, first, days) {
  const out = [], map = {}, taken = sections.filter(s => s.kind !== 'day').map(s => s.key);
  let n = 0, at = -1, color = 0;
  const day = (s, i) => { const date = isDate(first) ? addDays(first, i) : '', key = uniqueKey('d' + (i + 1), taken); taken.push(key);
    return Object.assign({}, s, { key, kind: 'day', date, label: plainDay(s, 'label') ? (date ? dayLabel(date) : 'Day ' + (i + 1)) : s.label, long: plainDay(s, 'long') ? (date ? dayLong(date) : 'Day ' + (i + 1)) : s.long }); };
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
   `docs` are the rows to bring along ([{path: 'entries/…' | 'items/…' | 'rows/…' | 'handouts/…' | 'decisions/…', data}]), each following its day. */
export function newPlan({ id, name, first, days, config, people, docs, from, kind }) {
  const cfg = config ? copy(config) : blankConfig(), placed = placeDays(cfg.sections || [], first, Math.max(kind === 'template' ? 0 : 1, days || 0));
  cfg.sections = placed.sections;
  const secOf = k => k in placed.map ? placed.map[k] : k, kept = new Set(), out = [];
  for (const d of docs || []) if (d.path.startsWith('entries/')) { const sec = secOf(d.data.sec); if (sec != null) { kept.add(d.path.slice(8)); out.push({ path: d.path, data: Object.assign(bare(d.data), { sec }) }); } }
  for (const d of docs || []) {
    if (d.path.startsWith('entries/')) continue;
    if (!d.path.startsWith('items/')) { out.push({ path: d.path, data: bare(d.data) }); continue; }
    if (d.data.entry) { if (kept.has(d.data.entry)) out.push({ path: d.path, data: bare(d.data) }); continue; }
    const sec = secOf(d.data.sec);
    if (sec != null) out.push({ path: d.path, data: Object.assign(bare(d.data), { sec }) });
  }
  const dates = cfg.sections.filter(s => s.date).map(s => s.date).sort();
  const plan = { id, name, dates: dates.length ? dateRange(dates[0], dates[dates.length - 1]) : '', venue: '', note: '', from: from || '' };
  if (kind === 'template') { plan.kind = 'template'; plan.days = cfg.sections.filter(s => s.kind === 'day').length; }
  return { plan, docs: [{ path: 'meta/config', data: cfg }, { path: 'meta/people', data: people ? copy(people) : { people: [], teams: [] } }].concat(out) };
}
/* An event turned into a template: its setup with the dates taken off, and as much of the rest as `keep` asks for.
   keep.rows: entries, items, handouts and the lines of its lists · keep.people: people, teams and who leads what · keep.tables: the rows of its sheets. */
export function templatePack({ id, name, note, config, people, docs, keep }) {
  const cfg = copy(config);
  let n = 0;
  cfg.sections = (cfg.sections || []).map(s => {
    if (s.kind !== 'day') return s;
    n++;
    return Object.assign(s, { date: '', label: plainDay(s, 'label') ? 'Day ' + n : s.label, long: plainDay(s, 'long') ? 'Day ' + n : s.long });
  });
  const photos = new Map((cfg.tables || []).map(t => [t.id, t.fields.filter(f => f.type === 'photo').map(f => f.key)])), out = [], ents = new Set();
  const blankIn = new Map((cfg.tables || []).map(t => [t.id, t.fields.filter(f => f.type === 'money' || f.type === 'check' || (!keep.people && (f.type === 'person' || f.type === 'people')))]));
  const person = d => keep.people ? {} : { owner: '', helpers: [] };
  const lists = new Set((cfg.tables || []).filter(isList).map(t => t.id)), folk = keep.people ? '' : cfg.peopleSheet || '';
  for (const d of docs) {
    const c = d.path.split('/')[0];
    if (c === 'entries' && keep.rows && d.data.title) { ents.add(d.path.slice(8)); out.push({ path: d.path, data: Object.assign(bare(d.data), { status: '', due: '' }, person()) }); }
    else if (c === 'handouts' && keep.rows) out.push({ path: d.path, data: bare(d.data) });
    else if (c === 'rows' && d.data.t !== folk && (lists.has(d.data.t) ? keep.rows : keep.tables)) {      // photos stay with the event they were added to; money, ticks and (unless people are kept) names start empty
      const r = bare(d.data);
      for (const k of photos.get(r.t) || []) r[k] = '';
      for (const f of blankIn.get(r.t) || []) r[f.key] = fieldBlank(f);
      out.push({ path: d.path, data: r });
    }
  }
  if (keep.rows) for (const d of docs) if (d.path.startsWith('items/') && (!d.data.entry || ents.has(d.data.entry))) {      // an item's old cost stays with its event
    const it = Object.assign(bare(d.data), { status: '' }, person());
    delete it.cost;
    out.push({ path: d.path, data: it });
  }
  return { plan: { id, name, kind: 'template', dates: '', venue: '', note: note || '', days: n },
    docs: [{ path: 'meta/config', data: cfg }, { path: 'meta/people', data: keep.people && people ? copy(people) : { people: [], teams: [] } }].concat(out) };
}
