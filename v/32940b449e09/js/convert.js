/* From the old layout of an event to the one-list layout (Who, What, When, Where, Why, Notes) that was live from Nov 30 to Dec 1, 2026.

   Before: days and sections, entries (the schedule), items on checklists (To bring, To buy…), decisions, entry types, statuses.
   After: one list of things, each with who, what, when (day, time, end), where, why (`for`: the thing it is for, or `why`: a few words), notes, done.

   Pure: no DOM, no network, nothing runs on load. The server (through require), the no-server edition (remote.js) and the screens (to show an
   event that has not been saved in the new layout yet) all use this one file, so every copy converts an event the same way.

   It works one document at a time: an old row becomes a thing with the same id, the old keys come off the settings, and anything already in the
   new layout is left alone. An event with nothing old in it gives nothing to do, so it can run again at any time, also when a phone still running
   the old version writes an old row after the switch. Nothing a person typed is thrown away: what has no place among the six stays on the thing
   (an old cost, a due date that was not needed for When) and shows under "From before"; the words the old layout used for kinds of rows
   (type, slot, checklist, status) become part of What or the tick. */
import { NOBODY } from './model.js';
import { isObj } from './rules.js';
export const OLD_ROWS = ['entries', 'items', 'decisions'];
export const OLD_KEYS = ['sections', 'entryTypes', 'itemKinds', 'statuses', 'teamTypes', 'boards', 'words', 'viewsOff', 'checksOff', 'navHeads'];
export const CONVERTED = 'Changed to Who · What · When · Where · Why';
const KNOWN = {      // fields the conversion reads; anything else on an old row with a value is kept as it is
  entries: ['sec', 'seq', 'type', 'slot', 'title', 'start', 'end', 'due', 'location', 'owner', 'helpers', 'source', 'status', 'notes', 'src', 'chg'],
  items: ['entry', 'sec', 'seq', 'kind', 'title', 'qty', 'unit', 'where', 'owner', 'helpers', 'status', 'notes', 'src', 'chg', 'cost'],
  decisions: ['seq', 'topic', 'detail', 'refs', 'status', 'decision', 'src', 'chg'],
};
export const THING = ['what', 'who', 'day', 'time', 'end', 'where', 'for', 'why', 'notes', 'done', 'seq'];

/* Shared with revert.js. */
export const has = v => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(isObj(v) && !Object.keys(v).length);
export const str = v => v == null ? '' : String(v);
const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
export const plainDay = s => !s || /^(Day \d+|New day( \d+)?)$/.test(s) || /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*[, ]/i.test(s);      // a name that only says which day it is

/* Is this document in the old layout? (path relative to the event: "entries/x", "meta/config"…) */
export const isOldDoc = (path, d) => OLD_ROWS.includes(path.split('/')[0]) || (path === 'meta/config' && isObj(d) && OLD_KEYS.some(k => k in d));
export const hasOld = docs => { for (const [p, d] of pairs(docs)) if (isOldDoc(p, d)) return true; return false; };
/* An event's documents as [path, data] pairs, given as a Map, a {path, data} list, [[path, data]] or an object. */
export const pairs = docs => docs instanceof Map ? docs.entries() : Array.isArray(docs) ? docs.map(x => Array.isArray(x) ? x : [x.path, x.data]) : Object.entries(docs || {});
/* A History entry that changed old rows or old settings: its Undo would bring back the old layout, so it goes with them. */
const oldChange = l => isObj(l) && Array.isArray(l.ch) && l.ch.some(c => c && (OLD_ROWS.includes(c.c) || (c.c === 'meta' && c.id === 'config' && [c.a, c.b].some(x => isObj(x) && OLD_KEYS.some(k => k in x)))));

/* A row's names, in the order the old layout gave them: its DRIs first, then its helpers, each once. "No one needed" stays when nobody else is named. */
function whoOf(r) {
  const o = r.owner, own = (Array.isArray(o) ? o : o ? [o] : []).filter(n => typeof n === 'string' && n);
  const out = [];
  for (const n of own.concat(Array.isArray(r.helpers) ? r.helpers : [])) if (typeof n === 'string' && n && n !== NOBODY && !out.includes(n)) out.push(n);
  return out.length ? out : own.includes(NOBODY) ? [NOBODY] : [];
}
/* Ticked: the status counts as finished, or is left out of counts (nothing is left to do), or is called Bought
   or Planned. With the event's statuses gone (a row written by an old phone after the switch), the usual finishing names. */
function doneOf(status, statuses) {
  if (!status) return false;
  const s = (statuses || []).find(x => x && x.name === status);
  if (s) return !!(s.done || s.skip) || /^bought$/i.test(status);
  return /^(done|planned|bought|done\/planned|decided|not needed)$/i.test(status);
}
/* What an item says, with its checklist's verb in front ("Bring chairs (6)"): a checklist called "To X" gives "X …", To do gives
   nothing, any other name is written before it ("On the menu: Lasagna"). */
function itemWhat(it, kinds, names) {
  const k = (kinds || []).find(x => x && x.name === it.kind), label = str((k && (k.label || k.name)) || it.kind).trim();
  let title = str(it.title).trim();
  const q = it.qty != null && it.qty !== '' && Number(it.qty) !== 0 ? str(it.qty) : '', u = str(it.unit).trim(), amount = q || u ? ' (' + [q, u].filter(Boolean).join(' ') + ')' : '';
  if (!label || /^(to )?do$/i.test(label)) return title + amount;
  const m = label.match(/^to\s+(.+)$/i) || (!k && /^[A-Za-z]+$/.test(label) ? [label, label] : null);      // with no checklist settings left, a one-word kind is its verb
  if (!m) return label + ': ' + title + amount;
  const verb = m[1].trim().toLowerCase(), words = title.split(/\s+/), first = words[0] || '';
  if (first.toLowerCase() === verb) return title + amount;      // "Print menu" on To print stays as it is
  /* "Bring chairs", but "Bring Ana's quilt" and "Buy Texas Swedish dishcloth": only a plain capital on its own, not a name, not a name's start */
  if (/^[A-Z][a-z'’]+$/.test(first) && !names.has(first.replace(/['’]s$/, '')) && !/^[A-Z]/.test(words[1] || '')) title = first.charAt(0).toLowerCase() + title.slice(1);
  return cap(verb) + (title ? ' ' + title : '') + amount;
}

/* The conversion. docs: the event's documents, as a Map or [[path, doc]] with paths relative to the event. ms: now, for the History line.
   Returns { sets: [{path, data}], deletes: [path], from }: nothing at all when the event has nothing old in it. from: each new thing's id ->
   the old document it came from ("entries/x", "items/x", "decisions/x", or "sections/<key>" for a general section), for revert.js. */
export function convertDocs(docs, ms) {
  const all = new Map(pairs(docs));
  const cfg = isObj(all.get('meta/config')) ? all.get('meta/config') : {}, people = isObj(all.get('meta/people')) ? all.get('meta/people') : {};
  const old = [...all].filter(([p, d]) => isOldDoc(p, d));
  if (!old.length) return { sets: [], deletes: [], from: new Map() };
  const sets = [], deletes = [];
  const names = new Set([...(people.people || []).map(p => p && p.name), ...(people.teams || []).map(g => g && g.name)].filter(Boolean).map(n => String(n).split(/\s+/)[0]));
  const sections = Array.isArray(cfg.sections) ? cfg.sections.filter(isObj) : [], statuses = cfg.statuses, kinds = cfg.itemKinds;

  /* The days: from the old day sections (merged into any days the event already has), each remembering the section it came from. */
  const days = Array.isArray(cfg.days) ? cfg.days.filter(isObj).map(d => Object.assign({}, d)) : [];
  const dayOfSec = new Map(), forOfSec = new Map();
  let n = 0;
  for (const s of sections) {
    if (s.kind !== 'day') continue;
    n++;
    const date = str(s.date) || '+' + n, name = plainDay(s.long) && plainDay(s.label) ? '' : str(plainDay(s.long) ? s.label : s.long), note = str(s.note);
    let d = days.find(x => x.date === date) || days.find(x => s.key && x.key === s.key);
    if (!d) { d = { date, name: '', note: '' }; if (s.key) d.key = s.key; days.push(d); }
    if (name && !str(d.name).split(' · ').includes(name)) d.name = d.name ? d.name + ' · ' + name : name;
    if (note && !str(d.note).includes(note)) d.note = d.note ? d.note + '\n' + note : note;
    dayOfSec.set(s.key, d.date);
  }
  for (const d of days) if (d.key && !dayOfSec.has(d.key)) dayOfSec.set(d.key, d.date);      // a day converted before, for an old row that arrives later
  days.sort((a, b) => str(a.date).localeCompare(str(b.date), 'en', { numeric: true }));

  /* Ids: an old row keeps its id; one taken by a thing already (or by another old row) gets its collection's letter after it. */
  const taken = new Set([...all.keys()].filter(p => p.startsWith('things/')).map(p => p.slice(7)));
  const idFor = (want, c) => { let id = want, i = 1; if (taken.has(id)) id = want + '-' + c.charAt(0); while (taken.has(id)) id = want + '-' + c.charAt(0) + ++i; taken.add(id); return id; };
  const newId = new Map(), from = new Map();      // old path -> thing id, and back
  let seq = 0;
  const things = [];
  const add = (path, data) => { data.seq = (seq += 10); things.push([path, data]); };

  /* A general section (Logistics, Planning) becomes a thing of its own, and what was in it becomes things for it. */
  for (const s of sections) {
    if (s.kind === 'day' || !s.key) continue;
    const id = 'sec-' + s.key;
    forOfSec.set(s.key, all.has('things/' + id) ? id : null);
  }
  const genThing = key => {
    if (forOfSec.get(key)) return forOfSec.get(key);
    const s = sections.find(x => x.key === key);
    if (!s || s.kind === 'day') return '';
    const id = idFor('sec-' + key, 'sections');
    forOfSec.set(key, id); from.set(id, 'sections/' + key);
    add('things/' + id, { what: str(s.long || s.label || key), who: [], day: '', time: '', end: '', where: '', for: '', why: '', notes: str(s.note), done: false });
    return id;
  };
  for (const [p] of old) { const [c, id] = p.split('/'); if (OLD_ROWS.includes(c)) { newId.set(p, idFor(id, c)); from.set(newId.get(p), p); } }

  /* The old display order: by section, each entry (inside a day, by time; a row with no time stays after the one above it) followed by its items. */
  const bySeq = (a, b) => (Number(a[1].seq) || 0) - (Number(b[1].seq) || 0);
  const oldOf = c => old.filter(([p]) => p.startsWith(c + '/')).sort(bySeq);
  const ents = oldOf('entries'), its = oldOf('items'), decs = oldOf('decisions');
  const secKeys = sections.map(s => s.key), first = (sections.find(s => s.kind !== 'day') || sections[0] || {}).key;
  const entryOrder = [];
  for (const key of secKeys.concat([null])) {
    let list = ents.filter(([, e]) => key === null ? !secKeys.includes(e.sec) : e.sec === key);
    if (key !== null && sections.find(s => s.key === key).kind === 'day') {
      let t = '';
      list = list.map((x, i) => { if (x[1].start) t = x[1].start; return [t || '00:00', i, x]; }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]).map(x => x[2]);
    }
    entryOrder.push(...list);
  }
  const kidsOf = new Map();
  for (const x of its) { const e = 'entries/' + x[1].entry; if (x[1].entry && newId.has(e)) { if (!kidsOf.has(e)) kidsOf.set(e, []); kidsOf.get(e).push(x); } }

  const common = (r, c) => {
    const t = { what: '', who: whoOf(r), day: '', time: '', end: '', where: '', for: '', why: '', notes: str(r.notes), done: doneOf(r.status, statuses) };
    for (const k of Object.keys(r)) if (!KNOWN[c].includes(k) && !THING.includes(k) && has(r[k])) t[k] = r[k];      // anything else someone kept on the row
    if (c === 'items' && has(r.cost)) t.cost = r.cost;
    return t;
  };
  /* Where a row sits: a day gives its date; a general section makes the row a thing for that section; a section that is gone gives nothing. */
  const place = (t, sec) => {
    if (!sec) return;
    if (dayOfSec.has(sec)) t.day = dayOfSec.get(sec);
    else if (sections.some(s => s.key === sec && s.kind !== 'day')) t.for = genThing(sec);
    else if (all.has('things/sec-' + sec)) t.for = 'sec-' + sec;      // a section converted before, for an old row that arrives later
  };
  const doEntry = ([p, e]) => {
    const t = common(e, 'entries'), title = str(e.title).trim(), slot = str(e.slot).trim();
    t.what = title ? (slot && !title.toLowerCase().includes(slot.toLowerCase()) ? slot + ': ' + title : title) : slot || str(e.type);
    place(t, e.sec);      // a section that is gone gives no day
    t.time = str(e.start); t.end = str(e.end);
    if (has(e.due)) { if (!t.day && !t.for) t.day = str(e.due); else t.due = e.due; }
    t.where = [str(e.location).trim(), str(e.source).trim()].filter(Boolean).join(' · ');
    add('things/' + newId.get(p), t);
  };
  const doItem = ([p, it]) => {
    const t = common(it, 'items');
    t.what = itemWhat(it, kinds, names);
    t.where = str(it.where);
    const e = it.entry ? 'entries/' + it.entry : '';
    if (e && newId.has(e)) t.for = newId.get(e);
    else if (e && all.has('things/' + it.entry)) t.for = it.entry;      // its entry was converted before
    else if (it.sec) place(t, it.sec);
    add('things/' + newId.get(p), t);
  };
  const did = new Set();
  for (const x of entryOrder) { doEntry(x); for (const k of kidsOf.get(x[0]) || []) { doItem(k); did.add(k[0]); } }
  for (const x of its) if (!did.has(x[0])) doItem(x);
  for (const s of sections) if (s.kind !== 'day' && s.key && has(s.note)) genThing(s.key);      // an empty section's note is kept too
  for (const [p, q] of decs) {
    const t = common(q, 'decisions'), topic = str(q.topic).trim(), detail = str(q.detail).trim(), refs = Array.isArray(q.refs) ? q.refs.map(str) : [];
    t.what = topic || detail;
    t.notes = [topic ? detail : '', str(q.decision).trim()].filter(Boolean).join('\n');
    t.done = /^decided$/i.test(str(q.status));
    const ref = refs.find(r => /^(entries|items)\//.test(r) && (newId.has(r) || all.has('things/' + r.split('/')[1])));
    if (ref) t.for = newId.get(ref) || ref.split('/')[1];
    const rest = refs.filter(r => r !== ref);
    if (rest.length) t.refs = rest;
    add('things/' + newId.get(p), t);
  }

  /* Settings: the old keys come off; days, sheets, formats and anything else stay. */
  if (all.has('meta/config') && isOldDoc('meta/config', cfg)) {
    const next = {};
    for (const k of Object.keys(cfg)) if (!OLD_KEYS.includes(k)) next[k] = cfg[k];
    next.days = days;
    if (!Array.isArray(next.tables)) next.tables = [];
    sets.push({ path: 'meta/config', data: next });
  }
  for (const [p, d] of things) sets.push({ path: p, data: d });
  for (const [p] of old) if (p !== 'meta/config') deletes.push(p);
  for (const [p, d] of all) if (p.startsWith('log/') && oldChange(d)) deletes.push(p);
  sets.push({ path: 'log/convert-' + Number(ms || 0).toString(36), data: { ms: Number(ms) || 0, by: '', label: CONVERTED, row: '', rc: '', rid: '', ch: [], big: false, undone: false, info: true, undoOf: '' } });
  return { sets, deletes, from };
}

/* The event as it will be once converted, for showing it before that is saved (or on a device that cannot save it). */
export function convertedView(docs, ms) {
  const out = new Map(pairs(docs)), r = convertDocs(out, ms);
  for (const p of r.deletes) out.delete(p);
  for (const s of r.sets) out.set(s.path, s.data);
  return out;
}
