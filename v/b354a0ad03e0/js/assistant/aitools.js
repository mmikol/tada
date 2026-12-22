/* What the assistant can do to the event open in the app, and what it is told about it: its instructions, its tools as the model is given them, and
   the tools themselves. They read the event as the screens have it, and change it through the app's own writes and rules (structure.js), all of a
   request's changes as one step in History, so one Undo takes it back. The chat itself is assistant.js. */
import { X, S, CW } from '../base/state.js';
import { KINDS, NOBODY, ENTRY_FIELDS, isDate, blankEntry } from '../base/model.js';
import { addColumn, beforeNotes, blankRow, carryChoice, hasColumn, makeSheet, newGroup, newPerson, peopleCopy, renameColumn, setChoices, teamsCopy } from '../edit/structure.js';
import { curOf, write, remove, create, nextSeq, putCfg, action } from '../edit/write.js';
import { SCHEDULE, linkRows, linkName } from '../base/calc.js';
import { hasTypes, lightName, titleOf, tableDef, secOf, endLabel } from '../base/rows.js';
import { blankVal } from '../base/sheets.js';
import { isObj, copy, same } from '../shared/rules.js';
import { ownerValue, titleField, peopleSheetIn } from '../base/indexing.js';
import { plural } from '../base/format.js';

export const SYSTEM = `You are the assistant inside TA-DA, a family event planner, for the person who runs this event. You read and change the open event with your tools; what you change shows on everyone's screens at once.

How the event is kept:
- The schedule: days and lists (keys like "fri"), each holding entries (ref "entries/<id>") with a title, start and end times ("HH:MM", 24-hour), who leads it (owner: a name or a list of names), helpers, a status, location, why and notes.
- Sheets: rows (ref "rows/<id>") with the sheet's own columns. A "link" column holding schedule entry ids is the sheet's For: which events the row is for. The TODO, Shop, Pack and Run of show lists are made from the sheets' rows, so change the rows, never the lists. TODO is for planning: a task with a Day or a When is for the day itself, and is on the Run of show instead.
- Statuses, people and groups are the event's own: use them as outline gives them, spelled exactly.
- You can also change the event's make-up: add a sheet, add a column to a sheet, rename a column or change its choices or formula, add a person, add a group or change who is in it. Do it in the same change call as the rows that need it: a column added first can be filled in by later ops of the same call. A formula reads other columns as [Column label], e.g. =[How many] * [Price]; renaming a column changes the formulas that read it.
- When no event is open (the list of events), you can only talk; say to open an event to read or change it.

House style:
- Write a new row the way its sheet's own rows are written: read a few first, then match their naming, units, capitals and which columns they fill.
- Every sheet keeps its Notes column.

How to work:
- Change only what was asked. When it is unclear what is meant, ask one short question before changing anything.
- Find and read what you will change first, and use refs and ids exactly as the tools give them. Never invent a person, a status or an id.
- Make each request's changes in one change call where you can, with a short label naming what changed ("Supplies: Pizza - cheese to 4"), so one Undo takes it all back.
- Answer in one or two plain sentences: what you changed, or the answer. No headings. A short list only when there are several things to name.`;


export const TOOLS = [
  { name: 'outline', description: "The open event: its name, its days and lists (with their keys), its sheets with every column (key, label, type, the options of a choice column, what a link column links to, the formula of a formula column), the people, the groups, the statuses and the entry types.", input_schema: { type: 'object', properties: {} } },
  { name: 'find', description: 'Search the event. Returns schedule entries (ref entries/<id>) and sheet rows (ref rows/<id>) with their main fields, under the names change takes; link_names has the names behind the ids of a link. Every word given must appear somewhere in the record, case ignored. With no text, lists everything in the day or sheet named.',
    input_schema: { type: 'object', properties: { text: { type: 'string', description: 'words to look for; empty to list all' }, sheet: { type: 'string', description: 'a sheet id or name, or "schedule" for the days and lists; leave out for everything' }, sec: { type: 'string', description: 'a day or list key, for schedule entries' }, limit: { type: 'integer', minimum: 1, maximum: 300, description: 'at most this many; 80 when left out' } } } },
  { name: 'read', description: 'Whole records by ref (entries/<id> or rows/<id>), each with the names of the rows or entries its links point to.',
    input_schema: { type: 'object', properties: { refs: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 60 } }, required: ['refs'] } },
  { name: 'change', description: 'Change the event: every op together, in order, as one step in History that one Undo takes back. Nothing is changed when any op is wrong; the answer then says what to fix. Field values are as outline and read show them: text, a number (or null), true or false, a date "YYYY-MM-DD", a time "HH:MM", a name or a list of names, a link id or a list of ids.\n' +
      'Ops: update, create, delete (records); add_sheet (name, and columns: a list of {label, type, options, links_to, many, formula}; it gets a name column and Notes); add_column (sheet, label, type, options for a choice, links_to "schedule" or a sheet for a link, many, formula for a formula); update_column (sheet, column: its key or label, and label, options or formula); add_person (name); add_group (name, members); update_group (group, members: the whole list). Column types: ' + KINDS.join(', ') + '.',
    input_schema: { type: 'object', properties: {
      label: { type: 'string', description: 'what changed, for History, e.g. "Supplies: Pizza - cheese to 4"' },
      ops: { type: 'array', minItems: 1, maxItems: 120, items: { type: 'object', properties: {
        op: { type: 'string', enum: ['update', 'create', 'delete', 'add_sheet', 'add_column', 'update_column', 'add_person', 'add_group', 'update_group'] },
        ref: { type: 'string', description: 'update and delete: entries/<id> or rows/<id>' },
        kind: { type: 'string', enum: ['entry', 'row'], description: 'create: a schedule entry or a sheet row' },
        sheet: { type: 'string', description: "create a row, add_column, update_column: the sheet's id or name" },
        fields: { type: 'object', description: 'update and create: column key → value. A new entry needs sec (its day or list key) and title; a new row its name column.' },
        name: { type: 'string', description: 'add_sheet, add_person, add_group: its name' },
        name_column: { type: 'string', description: "add_sheet: the name column's label, Name when left out" },
        columns: { type: 'array', items: { type: 'object' }, description: 'add_sheet: its columns, each {label, type, options, links_to, many, formula}' },
        column: { type: 'string', description: "update_column: the column's key or label" },
        label: { type: 'string', description: "add_column: the new column's label; update_column: its new label" },
        type: { type: 'string', enum: KINDS, description: 'add_column: what the column holds' },
        options: { type: 'array', items: { type: 'string' }, description: "a choice column's choices, all of them" },
        links_to: { type: 'string', description: 'a link column: "schedule" or a sheet id or name' },
        many: { type: 'boolean', description: 'a link column: more than one (true when left out)' },
        formula: { type: 'string', description: 'a formula column: starts with =, reads columns as [Label]' },
        group: { type: 'string', description: "update_group: the group's name" },
        members: { type: 'array', items: { type: 'string' }, description: "add_group, update_group: the people in it" },
      }, required: ['op'] } } }, required: ['label', 'ops'] } },
].map(t => Object.assign(t, { eager_input_streaming: true }));

/* ---------- what the tools read ---------- */
const people = () => new Set([...X.names, ...X.teams.map(g => g.name), NOBODY]);
const sheetIn = (tables, s) => !s ? null : tables.find(t => t.id === s) || tables.find(t => same(t.name, s)) || null;
const recordOf = ref => { const [c, id] = String(ref || '').split('/'), d = (c === 'entries' || c === 'rows') && curOf(c, id); return d ? { c, id, d } : null; };
const brief = v => Array.isArray(v) ? v.join(', ') : typeof v === 'string' && v.length > 160 ? v.slice(0, 159) + '…' : v;
const onEvent = () => S.screen === 'plan' && !!X.plan && !!X.cfg;
const NO_EVENT = { error: 'No event is open. Open one from the list of events first.' };
export function outline() {
  if (!onEvent()) return { event: null, note: 'No event is open: this is the list of events.' };
  return {
    event: { name: X.plan.name, dates: X.plan.dates || '', venue: X.plan.venue || '' },
    days_and_lists: X.secs.map(s => ({ key: s.key, name: s.long || s.label, kind: s.kind === 'day' ? 'day' : 'list' })),
    sheets: X.cfg.tables.map(t => ({ id: t.id, name: t.name, columns: t.fields.map(f => Object.assign({ key: f.key, label: f.label, type: f.type }, f.title ? { name_column: true } : {},
      f.type === 'choice' ? { options: f.options || [] } : {}, f.type === 'link' ? { links_to: f.to === SCHEDULE ? 'schedule' : f.to, many: !!f.many } : {}, f.type === 'formula' ? { formula: f.formula } : {})) })),
    entry_fields: ENTRY_FIELDS.concat(['why']),
    people: X.names, groups: X.teams.map(g => ({ name: g.name, members: g.members || [] })),
    statuses: X.cfg.statuses.map(s => s.name), ...(hasTypes() ? { entry_types: X.cfg.entryTypes.map(t => t.name) } : {}),
  };
}
const entryBrief = e => Object.fromEntries(Object.entries({ ref: 'entries/' + e.id, sec: e.sec, title: titleOf(e), start: e.start, end: e.end, owner: e.owner, helpers: e.helpers, status: e.status && lightName(e.status), location: e.location }).filter(([, v]) => !blankVal(v)));
function rowBrief(r) {
  const t = tableDef(r.t), o = { ref: 'rows/' + r.id, sheet: t ? t.name : r.t };
  for (const f of t ? t.fields : []) if (f.type !== 'photo' && f.type !== 'formula' && !blankVal(r[f.key])) o[f.key] = f.type === 'link' ? r[f.key] : brief(r[f.key]);
  return Object.assign(o, namesBehind(t, r));
}
function namesBehind(t, r) {      // the ids are what change takes; the names are to read
  const links = (t ? t.fields : []).filter(f => f.type === 'link' && !blankVal(r[f.key])).map(f => [f.key, linkRows(f, r[f.key]).map(x => linkName(f, x))]);
  return links.length ? { link_names: Object.fromEntries(links) } : {};
}
const MOST = 300;      // records one find may answer with
function find(input) {
  if (!onEvent()) return NO_EVENT;
  const { text, sheet, sec, limit } = Object.assign({ text: '', sheet: '', sec: '', limit: 80 }, Object.fromEntries(Object.entries(input).filter(([, v]) => v != null)));
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean), hit = r => { const s = JSON.stringify(r).toLowerCase(); return words.every(w => s.includes(w)); };
  const schedule = !sheet || same(sheet, 'schedule'), t = schedule ? null : sheetIn(X.cfg.tables, sheet);
  if (!schedule && !t) return { error: 'No sheet "' + sheet + '". Sheets: ' + X.cfg.tables.map(x => x.id + ' (' + x.name + ')').join(', ') };
  if (sec && !secOf(sec)) return { error: 'No day or list "' + sec + '". Keys: ' + X.secs.map(s => s.key + ' (' + (s.long || s.label) + ')').join(', ') };
  if (sec && t) return { error: 'A sheet\'s rows are on no day: leave sec out, or sheet' };
  const out = [];
  if (schedule) for (const e of X.entries.values()) if ((!sec || e.sec === sec) && hit(e)) out.push(entryBrief(e));
  if (!sec && (!sheet || t)) for (const r of X.rows.values()) if (!t || r.t === t.id) { const b = rowBrief(r); if (hit(Object.assign({}, r, b))) out.push(b); }
  return { found: out.length, shown: out.slice(0, limit) };
}
function read({ refs }) {
  if (!onEvent()) return NO_EVENT;
  return refs.map(ref => {
    const at = recordOf(ref), t = at && at.c === 'rows' ? tableDef(at.d.t) : null;
    if (!at) return { ref, error: 'not found' };
    return Object.assign({ ref }, at.d, namesBehind(t, at.d));
  });
}

/* ---------- what a change may hold ---------- */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const listed = v => Array.isArray(v) ? v : v === '' ? [] : [v];
const isWords = v => Array.isArray(v) && v.every(x => typeof x === 'string');
const FITS = {      // by kind of column: what is wrong with a value, or ''; known: the names there are, with any added in the same change
  formula: () => 'is worked out by its formula, not set',
  photo: () => 'is a photo, not set',
  number: v => v === null || (typeof v === 'number' && isFinite(v)) ? '' : 'wants a number or null',
  check: v => typeof v === 'boolean' ? '' : 'wants true or false',
  date: v => v === '' || isDate(v) ? '' : 'wants a date "YYYY-MM-DD" or ""',
  time: v => v === '' || TIME.test(v) ? '' : 'wants a time "HH:MM" or ""',
  choice: (v, f) => v === '' || (f.options || []).includes(v) ? '' : 'wants one of ' + JSON.stringify(f.options || []),
  status: v => v === '' || X.cfg.statuses.some(s => s.name === v) ? '' : 'wants a status the event has',
  sec: v => secOf(v) ? '' : 'wants a day or list key the event has',
  person: (v, f, known) => Array.isArray(v) ? 'wants one name' : FITS.who(v, f, known),
  people: (v, f, known) => Array.isArray(v) ? FITS.who(v, f, known) : 'wants a list of names',
  who: (v, f, known) => { const odd = listed(v).filter(n => !known.has(n)); return odd.length ? 'has no one called ' + odd.join(', ') + ' in the event' : ''; },
  link: (v, f) => {
    if (!f.many && Array.isArray(v)) return 'wants one id';
    const odd = listed(v).filter(id => f.to === SCHEDULE ? !X.entries.has(id) : (X.rows.get(id) || {}).t !== f.to);
    return odd.length ? 'points at nothing for ' + odd.join(', ') : '';
  },
  text: v => typeof v === 'string' ? '' : 'wants text',
};
FITS.money = FITS.number;
const asStored = fields => 'owner' in fields ? Object.assign({}, fields, { owner: ownerValue(listed(fields.owner)) }) : fields;      // one lead is stored as a name, several as a list
const ENTRY_TYPES = { sec: 'sec', meal: 'check', start: 'time', end: 'time', due: 'date', owner: 'who', helpers: 'people', crew: 'people', status: 'status', seq: 'number' };
const entryField = k => k === 'why' || k === 'seq' || ENTRY_FIELDS.includes(k) ? { key: k, type: ENTRY_TYPES[k] || 'text' } : null;
const rowField = (t, k) => k === 'seq' ? { key: k, type: 'number' } : t.fields.find(f => f.key === k) || null;
/* What is wrong with the fields of an entry (t null) or of a row of sheet t. */
const fieldProblems = (fields, t, known) => Object.entries(fields).map(([k, v]) => {
  const f = t ? rowField(t, k) : entryField(k);
  if (!f) return 'no field ' + k + (t ? ' in ' + t.name : ' on an entry');
  const why = FITS[f.type](v, f, known);
  return why && k + ': ' + why;
}).filter(Boolean);

/* ---------- the ops of a change ----------
   Each is checked against a draft, which it changes: the event's sheets, people and groups copied (tables, people, teams), the names there are, the records
   deleted (gone), and what is to be written (todo). So a column or a person added by one op can be used by the next. Each returns what is wrong with it. */
const str = v => typeof v === 'string' ? v.trim() : '';
const wordList = list => [...new Set(list.map(s => s.trim()).filter(Boolean))];
const nameProblem = (name, draft, what) => !name ? 'a ' + what + ' needs a name' : [...draft.names].some(n => same(n, name)) ? name + ' is already in the event' : '';
const memberProblem = (members, draft, self) => { const odd = members.filter(m => !draft.names.has(m) || m === self); return odd.length ? 'no one called ' + odd.join(', ') : ''; };
function addCheckedColumn(draft, t, c) {      // a new column of sheet t, added when nothing is wrong with it; what is wrong, or ''
  const label = str(c.label), type = c.type || 'text', more = {};
  if (!label) return 'a column needs a label';
  if (hasColumn(t, label)) return t.name + ' already has a column ' + label;
  if (!KINDS.includes(type)) return 'type is one of ' + KINDS.join(', ');
  if (type === 'choice') { if (c.options != null && !isWords(c.options)) return 'options is a list of words'; more.options = wordList(c.options || []); }
  if (type === 'link') { more.to = same(c.links_to, 'schedule') ? SCHEDULE : (sheetIn(draft.tables, c.links_to) || {}).id; more.many = c.many !== false; if (!more.to) return 'a link column needs links_to: "schedule" or a sheet'; }
  if (type === 'formula') { more.formula = str(c.formula); if (!more.formula.startsWith('=')) return 'a formula column needs a formula starting with ='; }
  addColumn(t, label, type, more, beforeNotes(t));
  draft.cfg = true;
  return '';
}
const OPS = {
  update(o, draft) {
    const at = draft.gone.has(o.ref) ? null : recordOf(o.ref), fields = isObj(o.fields) ? o.fields : {}, t = at && at.c === 'rows' ? sheetIn(draft.tables, at.d.t) : null;
    if (!at) return 'no record ' + o.ref;
    if (at.c === 'rows' && !t) return 'the sheet of ' + o.ref + ' is gone';
    if (!Object.keys(fields).length) return 'nothing to change';
    draft.todo.push(() => write(at.c, at.id, at.c === 'entries' ? endLabel(at.d, asStored(fields)) : fields));
    return fieldProblems(fields, t, draft.names);
  },
  delete(o, draft) {
    const at = draft.gone.has(o.ref) ? null : recordOf(o.ref);
    if (!at) return 'no record ' + o.ref;
    draft.gone.add(o.ref);
    draft.todo.push(() => remove(at.c, at.id));
  },
  create(o, draft) {
    const fields = isObj(o.fields) ? o.fields : {};
    if (o.kind === 'entry') {
      draft.todo.push(made => { const id = create('entries', blankEntry(Object.assign({ seq: nextSeq(X.entries.values()) + made.length * 10 }, asStored(fields)))); made.push({ ref: 'entries/' + id, title: fields.title }); });
      return [secOf(fields.sec) ? '' : 'a new entry needs sec, a day or list key', blankVal(fields.title) ? 'a new entry needs a title' : ''].concat(fieldProblems(fields, null, draft.names));
    }
    if (o.kind !== 'row') return 'create needs kind "entry" or "row"';
    const t = sheetIn(draft.tables, o.sheet), key = t && titleField(t).key;
    if (!t) return 'no sheet ' + o.sheet;
    draft.todo.push(made => { const id = create('rows', Object.assign(blankRow(t, null, nextSeq(X.rows.values()) + made.length * 10), fields)); made.push({ ref: 'rows/' + id, title: fields[key] }); });
    return [blankVal(fields[key]) ? 'a new row needs its name (' + key + ')' : ''].concat(fieldProblems(fields, t, draft.names));
  },
  add_sheet(o, draft) {
    const name = str(o.name);
    if (!name) return 'a new sheet needs a name';
    if (draft.tables.some(t => same(t.name, name))) return 'there is already a sheet called ' + name;
    const t = makeSheet(draft.tables, name, { first: str(o.name_column) });
    draft.cfg = true;
    return (Array.isArray(o.columns) ? o.columns : []).map(c => !isObj(c) ? 'each column is {label, type}' : same(c.label, 'Notes') ? '' : addCheckedColumn(draft, t, c));      // it has its Notes already
  },
  add_column(o, draft) { const t = sheetIn(draft.tables, o.sheet); return t ? addCheckedColumn(draft, t, o) : 'no sheet ' + o.sheet; },
  update_column(o, draft) {
    const t = sheetIn(draft.tables, o.sheet), f = t && (t.fields.find(x => x.key === o.column) || t.fields.find(x => same(x.label, o.column))), label = str(o.label);
    if (!t) return 'no sheet ' + o.sheet;
    if (!f) return t.name + ' has no column ' + o.column;
    if (o.label == null && o.options == null && o.formula == null) return 'give label, options or formula to change';
    if (o.label != null && !label) return 'a column needs a label';
    if (o.label != null && hasColumn(t, label, f)) return t.name + ' already has a column ' + label;
    if (o.options != null && f.type !== 'choice') return f.label + ' is not a choice column';
    if (o.options != null && !isWords(o.options)) return 'options is a list of words';
    if (o.formula != null && f.type !== 'formula') return f.label + ' is not a formula column';
    if (o.formula != null && !str(o.formula).startsWith('=')) return 'a formula starts with =';
    if (o.label != null) renameColumn(draft.tables, t, f, label);
    if (o.formula != null) f.formula = str(o.formula);
    if (o.options != null) { const renamed = setChoices(f, wordList(o.options)); draft.todo.push(() => carryChoice(t, f, renamed)); }
    draft.cfg = true;
  },
  add_person(o, draft) {
    const name = str(o.name), why = nameProblem(name, draft, 'person'), ps = peopleSheetIn({ tables: draft.tables, peopleSheet: X.cfg.peopleSheet });
    if (why) return why;
    if (ps) draft.todo.push(() => create('rows', blankRow(ps, name)));      // on an event with a people sheet, a person is a row of it
    else { draft.people.push(newPerson(name, draft.people)); draft.ppl = true; }
    draft.names.add(name);
  },
  add_group(o, draft) {
    const name = str(o.name), members = Array.isArray(o.members) ? [...new Set(o.members)] : [], why = nameProblem(name, draft, 'group') || memberProblem(members, draft);
    if (why) return why;
    draft.teams.push(newGroup(name, draft.teams, members)); draft.ppl = true;
    draft.names.add(name);
  },
  update_group(o, draft) {
    const g = draft.teams.find(x => same(x.name, o.group));
    if (!g) return 'no group ' + o.group;
    if (!Array.isArray(o.members)) return 'members is the whole list of names';
    const why = memberProblem(o.members, draft, g.name);
    if (why) return why;
    g.members = [...new Set(o.members)]; draft.ppl = true;
  },
};
/* Every op checked against the event as it is: what is wrong, and what to write when nothing is (the make-up first, then the rows that use it). */
function checkChange(ops) {
  const draft = { tables: copy(X.cfg.tables), people: peopleCopy(), teams: teamsCopy(), names: people(), gone: new Set(), cfg: false, ppl: false, todo: [] };
  const errs = ops.flatMap((o, i) => [].concat(OPS[o.op] ? OPS[o.op](o, draft) || [] : 'op is one of ' + Object.keys(OPS).join(', ')).filter(Boolean).map(why => 'op ' + (i + 1) + ': ' + why));
  return { errs, todo: [draft.cfg && (() => putCfg({ tables: draft.tables })), draft.ppl && (() => write('meta', 'people', { people: draft.people, teams: draft.teams }, X.people))].filter(Boolean).concat(draft.todo) };
}
function change({ label, ops }) {
  if (!onEvent()) return NO_EVENT;
  if (!CW()) return { error: 'This device cannot change the event just now.' };
  const { errs, todo } = checkChange(ops), name = String(label || 'Changes').trim().slice(0, 140), created = [];
  if (errs.length) return { error: 'Nothing was changed.', fix: errs };
  if (!action('Assistant: ' + name, () => { for (const step of todo) step(created); }, { row: name, rc: '', rid: '' })) return { done: 'Nothing to change: it was already so.' };
  return { done: plural(ops.length, 'change'), history: 'Assistant: ' + name, created };
}

/* ---------- running one ---------- */
const RUN = { outline, find, read, change };
const inputProblem = (name, input) => {      // eager input streaming: the server no longer checks a tool's input, so it is checked here before running
  if (!RUN[name]) return 'no tool ' + name;
  if (!isObj(input)) return 'input must be an object';
  if (name === 'read' && (!isWords(input.refs) || !input.refs.length)) return 'refs must be a list of refs';
  if (name === 'change' && (typeof input.label !== 'string' || !Array.isArray(input.ops) || !input.ops.length || !input.ops.every(isObj))) return 'change needs a label and a list of ops';
  if (name === 'find' && ['text', 'sheet', 'sec'].some(k => input[k] != null && typeof input[k] !== 'string')) return 'text, sheet and sec are text';
  if (name === 'find' && input.limit != null && !(Number.isInteger(input.limit) && input.limit >= 1 && input.limit <= MOST)) return 'limit is a whole number from 1 to ' + MOST;
  return '';
};
/* A tool the model asked for, run: its answer, or { error }. */
export function runTool(name, input) {
  const why = inputProblem(name, input);
  if (why) return { error: why };
  try { return RUN[name](input); } catch (e) { console.error(e); return { error: String((e && e.message) || e) }; }
}
