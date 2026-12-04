/* Back from one list of things to days, lists and decisions: the one-list layout changed the menus as well as the forms, and was put back. On Nov 30 every event was changed to one list of things (convert.js), and a full copy of it as it was went to trash first. This puts
   each event back as that copy has it, then lays on top whatever people did in the new layout since: a thing they changed changes its old row, a
   thing they added becomes a row (an entry, or an item when it is for an entry), a thing they deleted takes its row with it. What was typed in a
   field the old rows do not have (Why) stays on the row under that name.

   Pure: no DOM, no network. The server (through require), the no-server edition (remote.js) and the screens all use this one file.
   With no copy from before (an event made in the new layout), the things alone are turned into days, entries and items. */
import { COLORS, DECIDED, FINISH, OPEN, blankConfig, blankEntry, blankItem, dayLabel, dayLong, isDate, uniqueKey } from './model.js';
import { copy, eq, isObj } from './rules.js';
import { CONVERTED, OLD_KEYS, OLD_ROWS, THING, convertDocs, has, hasOld, pairs, plainDay, str } from './convert.js';
export const PUT_BACK = 'Put back the days and lists from before';

/* Is this document in the new layout? (path relative to the event) */
export const isNewDoc = (path, d) => path.split('/')[0] === 'things' || (path === 'meta/config' && isObj(d) && 'days' in d);
export const hasNew = docs => { for (const [p, d] of pairs(docs)) if (isNewDoc(p, d)) return true; return false; };
/* A History entry about things or the new days: its Undo would bring the new layout back, so it goes with it. */
const newChange = l => isObj(l) && (l.label === CONVERTED || (Array.isArray(l.ch) && l.ch.some(c => c && (c.c === 'things' || (c.c === 'meta' && c.id === 'config' && [c.a, c.b].some(x => isObj(x) && 'days' in x))))));

const verbOf = k => { const l = str(k && (k.label || k.name)).trim(), m = l.match(/^to\s+(.+)$/i); return !l || /^(to )?do$/i.test(l) ? '' : m ? m[1].trim() : ''; };
const prefixOf = k => { const l = str(k && (k.label || k.name)).trim(); return !l || /^(to )?do$/i.test(l) || /^to\s+/i.test(l) ? '' : l + ': '; };
const amountOf = it => { const q = it.qty != null && it.qty !== '' && Number(it.qty) !== 0 ? str(it.qty) : '', u = str(it.unit).trim(); return q || u ? ' (' + [q, u].filter(Boolean).join(' ') + ')' : ''; };
const AMOUNT = /\s\((\d+(?:\.\d+)?)(?:\s+([^()]+))?\)$/;

/* The copies kept in trash/ before the change ("<id>-before-<ms>.json"), newest first. id is a checked plan id. */
export const beforeCopies = (id, names) => { const at = new RegExp('^' + id + '-before-(\\d+)\\.json$'), ms = n => Number(at.exec(n)[1]); return names.filter(n => at.test(n)).sort((a, b) => ms(b) - ms(a)); };
/* A kept copy's documents, or null when it cannot be read: the one before it is used instead. */
export const copyDocs = text => { try { const j = JSON.parse(text); return j && Array.isArray(j.docs) ? j.docs : null; } catch (e) { return null; } };

/* docs: the event as it is now; before: the copy kept before the change ({path, data} list, Map or [[path, data]]), or null.
   Returns { sets: [{path, data}], deletes: [path] }: nothing when the event has nothing in the new layout. */
export function revertDocs(docs, before, ms) {
  const all = new Map(pairs(docs));
  if (!hasNew(all)) return { sets: [], deletes: [] };
  const was = before ? new Map(pairs(before)) : null, useWas = !!(was && hasOld(was));
  const curCfg = isObj(all.get('meta/config')) ? all.get('meta/config') : {};
  const out = new Map(all);      // the event as it will be

  /* What the new layout was given, as the conversion made it: changes since are told apart from it. */
  const base = new Map(), baseDays = [];
  let from = new Map(), oldCfg = {};
  if (useWas) {
    const r = convertDocs(was, 0);
    for (const s of r.sets) { if (s.path.startsWith('things/')) base.set(s.path.slice(7), s.data); else if (s.path === 'meta/config') baseDays.push(...(s.data.days || [])); }
    from = r.from;
    for (const [p, d] of was) if (OLD_ROWS.includes(p.split('/')[0]) && !out.has(p)) out.set(p, copy(d));      // an old row that is here already was written since, by an old phone
    oldCfg = isObj(was.get('meta/config')) ? was.get('meta/config') : {};
    for (const [p, d] of was) if (p.startsWith('log/') && !out.has(p) && !newChange(d)) out.set(p, d);      // the History the change took away
  } else {
    const b = blankConfig();
    oldCfg = { sections: [], entryTypes: b.entryTypes, itemKinds: [], statuses: b.statuses };
  }

  /* Settings: the old setup back, with everything else as it is now (sheets, formats, a name changed since). */
  const cfg = {};
  for (const k of Object.keys(curCfg)) if (k !== 'days') cfg[k] = curCfg[k];
  for (const k of OLD_KEYS) if (!(k in curCfg) && k in oldCfg) cfg[k] = copy(oldCfg[k]);
  const secs = cfg.sections = Array.isArray(cfg.sections) ? cfg.sections.filter(isObj).map(s => Object.assign({}, s)) : [];
  if (!Array.isArray(cfg.tables)) cfg.tables = [];
  const statuses = Array.isArray(cfg.statuses) ? cfg.statuses : [], finish = str((statuses.find(s => s && s.done) || {}).name) || FINISH;
  const kinds = Array.isArray(cfg.itemKinds) ? cfg.itemKinds.filter(isObj) : [];
  const keys = () => secs.map(s => s.key);

  /* Days: each one now is matched to its day section (by the section it came from, or its date) and carries over a new date, name or note;
     a day added since gets a section of its own. */
  const secOfDay = new Map();
  let n = 0;
  for (const s of secs) if (s.kind === 'day') { n++; secOfDay.set(str(s.date) || '+' + n, s.key); }      // numbered as convert.js numbers them
  const dayNo = s => secs.filter(x => x.kind === 'day').indexOf(s) + 1;
  const curDays = Array.isArray(curCfg.days) ? curCfg.days.filter(isObj) : [];
  for (const d of curDays) {
    const date = str(d.date), b = baseDays.find(x => (d.key && x.key === d.key) || x.date === date) || null;
    let s = secs.find(x => x.kind === 'day' && d.key && x.key === d.key) || secs.find(x => x.kind === 'day' && (x.date ? x.date === date : secOfDay.get(date) === x.key));
    if (!s) {
      const days = secs.filter(x => x.kind === 'day'), after = isDate(date) ? days.filter(x => x.date && x.date < date).pop() : days[days.length - 1];
      s = { key: uniqueKey(d.key || 'd' + (days.length + 1), keys()), kind: 'day', label: '', long: '', date: isDate(date) ? date : '', note: str(d.note), color: (days.length + 1) % COLORS };
      secs.splice(after ? secs.indexOf(after) + 1 : secs.findIndex(x => x.kind === 'day') < 0 ? secs.length : secs.findIndex(x => x.kind === 'day'), 0, s);
      const name = str(d.name), nth = dayNo(s);
      s.label = name || (s.date ? dayLabel(s.date) : 'Day ' + nth); s.long = name || (s.date ? dayLong(s.date) : 'Day ' + nth);
    } else if (b) {
      if (date !== str(b.date) && (isDate(date) || /^\+\d+$/.test(date))) {
        s.date = isDate(date) ? date : '';
        if (plainDay(s.label)) s.label = s.date ? dayLabel(s.date) : 'Day ' + dayNo(s);
        if (plainDay(s.long)) s.long = s.date ? dayLong(s.date) : 'Day ' + dayNo(s);
      }
      if (str(d.name) !== str(b.name)) { s.label = str(d.name) || (s.date ? dayLabel(s.date) : 'Day ' + dayNo(s)); s.long = str(d.name) || (s.date ? dayLong(s.date) : 'Day ' + dayNo(s)); }
      if (str(d.note) !== str(b.note)) s.note = str(d.note);
    }
    secOfDay.set(date, s.key);
  }

  /* The things, oldest first: where each goes (a section, an entry, an item or a decision). */
  const things = [...all].filter(([p]) => p.startsWith('things/')).map(([p, d]) => [p.slice(7), isObj(d) ? d : {}]).sort((a, b) => (Number(a[1].seq) || 0) - (Number(b[1].seq) || 0));
  const thing = new Map(things);
  const generalFor = new Map();      // thing id -> section key, for a thing that stands for a general section
  for (const [id] of things) { const f = from.get(id); if (f && f.startsWith('sections/')) generalFor.set(id, f.slice(9)); }
  if (!useWas) for (const [id, t] of things) if (/^sec-/.test(id) && !t.for && !t.day) {      // made by the change itself, in an event that has no copy from before
    const key = uniqueKey(id.slice(4) || 'gen', keys());
    secs.splice(secs.findIndex(x => x.kind === 'day') < 0 ? secs.length : secs.findIndex(x => x.kind === 'day'), 0, { key, kind: 'general', label: str(t.what) || key, long: str(t.what) || key, date: '', note: str(t.notes), color: 0 });
    generalFor.set(id, key);
  }
  const general = () => {
    let s = secs.find(x => x.kind !== 'day');
    if (!s) { s = { key: uniqueKey('gen', keys()), kind: 'general', label: 'Planning', long: 'Planning', date: '', note: '', color: 0 }; secs.unshift(s); }
    return s.key;
  };
  const target = new Map(), rowId = new Map();
  const collOf = (id, seen) => {
    if (target.has(id)) return target.get(id);
    if (generalFor.has(id)) return 'sections';
    const f = from.get(id);
    if (f && out.has(f)) return f.split('/')[0];
    const t = thing.get(id);
    if (!t) return '';
    seen = seen || new Set(); if (seen.has(id)) return 'entries'; seen.add(id);      // a loop of things each for the next
    const up = t.for && thing.has(t.for) ? collOf(t.for, seen) : '';
    return up === 'entries' || up === 'items' || up === 'decisions' ? 'items' : 'entries';
  };
  const taken = new Set([...out.keys()]);
  for (const [id] of things) {
    const c = collOf(id); target.set(id, c);
    if (c === 'sections') continue;
    const f = from.get(id);
    if (f && out.has(f)) { rowId.set(id, f.split('/')[1]); continue; }
    let rid = id, i = 1;
    while (taken.has(c + '/' + rid)) rid = id + '-' + ++i;
    taken.add(c + '/' + rid); rowId.set(id, rid);
  }

  /* Where a row of the old layout sits, from a thing's day and what it is for. */
  const entryOf = id => {
    const c = target.get(id);
    if (c === 'entries') return rowId.get(id);
    if (c === 'items' || c === 'decisions') { const t = thing.get(id); return t && t.for ? entryOf(t.for) : ''; } return '';
  };
  const secFor = t => {
    if (t.for && generalFor.has(t.for)) return { sec: generalFor.get(t.for) };
    const day = str(t.day);
    if (day && secOfDay.has(day)) return { sec: secOfDay.get(day) };
    if (isDate(day)) return { sec: general(), due: day };      // a date that is not one of the days
    return null;
  };
  const setWho = (r, who) => {
    const list = (Array.isArray(who) ? who : []).filter(x => typeof x === 'string' && x);
    const helpers = (Array.isArray(r.helpers) ? r.helpers : []).filter(h => list.includes(h)), owners = list.filter(x => !helpers.includes(x));
    r.owner = owners.length > 1 ? owners : owners[0] || ''; r.helpers = helpers;
  };
  const status = (r, done) => {
    if (done) r.status = finish;
    else if (r.status === finish || (statuses.find(s => s && s.name === r.status) || {}).done || (statuses.find(s => s && s.name === r.status) || {}).skip || /^(bought|planned|done)$/i.test(str(r.status))) r.status = '';
  };
  const extras = (r, b, t, c) => {      // what has no place among the six: kept on the row (an old cost, a due date, Why); a decision's references are its own
    const own = k => THING.includes(k) || (c === 'decisions' && k === 'refs');
    if (b) for (const k of Object.keys(b)) if (!own(k) && !(k in t)) delete r[k];
    for (const k of Object.keys(t)) if (!own(k) && (!b || !eq(b[k], t[k]))) r[k] = t[k];
    if (has(t.why) || (b && str(b.why) !== str(t.why))) r.why = str(t.why);
  };
  /* An item's What without its checklist's verb and its amount: "Bring chairs (6)" on To bring is chairs, 6. */
  const parseItem = (what, it, b) => {
    let w = str(what).trim();
    const old = b ? amountOf(it) : '';
    if (old && w.endsWith(old)) w = w.slice(0, -old.length);
    else { const m = AMOUNT.exec(w); if (m) { it.qty = Number(m[1]); it.unit = str(m[2]).trim(); w = w.slice(0, m.index); } else if (b) { it.qty = null; it.unit = ''; } }
    const own = kinds.find(k => k.name === it.kind);
    let k = own && (verbOf(own) || prefixOf(own)) ? own : null;
    if (!k || !(w.toLowerCase().startsWith(verbOf(k).toLowerCase() + ' ') || (prefixOf(k) && w.startsWith(prefixOf(k))))) k = kinds.find(x => verbOf(x) && w.toLowerCase().startsWith(verbOf(x).toLowerCase() + ' ')) || (own && !verbOf(own) && !prefixOf(own) ? own : null);
    if (k) {
      it.kind = k.name;
      if (verbOf(k) && w.toLowerCase().startsWith(verbOf(k).toLowerCase() + ' ')) w = w.slice(verbOf(k).length + 1);
      else if (prefixOf(k) && w.startsWith(prefixOf(k))) w = w.slice(prefixOf(k).length);
    }
    const t = str(it.title);
    it.title = t && t.toLowerCase() === w.toLowerCase() ? t : w;      // "Bring chairs" keeps the title as it was typed
  };

  let seq = 0;
  for (const [p, d] of out) if (OLD_ROWS.includes(p.split('/')[0]) && isObj(d)) seq = Math.max(seq, Number(d.seq) || 0);
  for (const [id, t] of things) {
    const c = target.get(id), b = base.get(id) || null, ch = k => !b || !eq(b[k] == null ? '' : b[k], t[k] == null ? '' : t[k]);
    if (c === 'sections') {      // Logistics and the like: its name and note
      const s = secs.find(x => x.key === generalFor.get(id));
      if (s && b && ch('what') && str(t.what)) { s.long = str(t.what); s.label = str(t.what); }
      if (s && b && ch('notes')) s.note = str(t.notes);
      continue;
    }
    const path = c + '/' + rowId.get(id), known = !!b && out.has(path);
    const r = known ? Object.assign({}, out.get(path)) : c === 'entries' ? blankEntry({ seq: seq += 10 }) : c === 'items' ? blankItem({ seq: seq += 10 }) : { seq: seq += 10, topic: '', detail: '', refs: [], status: OPEN, decision: '' };
    if (c === 'entries') {
      if (ch('what')) { let w = str(t.what); if (r.slot && w.toLowerCase().startsWith(str(r.slot).toLowerCase() + ': ')) w = w.slice(str(r.slot).length + 2); r.title = w; }
      if (ch('day') || ch('for')) { const at = secFor(t); if (at) { r.sec = at.sec; if (at.due) r.due = at.due; } else if (!known) r.sec = general(); }
      if (ch('time')) r.start = str(t.time);
      if (ch('end')) r.end = str(t.end);
      if (ch('where')) {
        const src = str(r.source).trim(), w = str(t.where);
        r.location = src && w.endsWith(' · ' + src) ? w.slice(0, -(src.length + 3)) : src && w === src ? '' : w;
        if (src && !w.includes(src)) r.source = '';
      }
      if (!known) {
        const types = Array.isArray(cfg.entryTypes) ? cfg.entryTypes.filter(isObj) : [], day = (secs.find(s => s.key === r.sec) || {}).kind === 'day';
        r.type = str(((day ? types.find(x => !x.general && !(x.slots || []).length) : types.find(x => x.general)) || types[0] || {}).name);
      }
    } else if (c === 'items') {
      if (ch('what')) parseItem(t.what, r, known ? b : null);
      if (ch('for') || ch('day') || !known) {
        const up = t.for && thing.has(t.for) ? t.for : '', e = up ? entryOf(up) : '';
        if (e) { r.entry = e; r.sec = ''; }
        else { r.entry = ''; const at = secFor(t); r.sec = at ? at.sec : ''; }
      }
      if (ch('where')) r.where = str(t.where);
    } else {      // a decision
      if (ch('what')) r.topic = str(t.what);
      if (ch('notes')) { const det = str(r.detail), nt = str(t.notes); if (det && nt.startsWith(det)) r.decision = nt.slice(det.length).trim(); else { if (r.topic) r.detail = ''; r.decision = nt; } }
      if (ch('done')) r.status = t.done ? DECIDED : OPEN;
      if (ch('for') || ch('refs')) { const up = t.for && target.get(t.for); r.refs = (up === 'entries' || up === 'items' ? [up + '/' + rowId.get(t.for)] : []).concat(Array.isArray(t.refs) ? t.refs : []); }      // the one it is for, then the rest
      for (const k of ['day', 'time', 'end', 'where']) if (ch(k) && has(t[k])) r[k] = t[k];
      if (ch('who') && has(t.who)) r.owner = t.who;
    }
    if (c !== 'decisions') {
      if (ch('who')) setWho(r, t.who);
      if (ch('notes')) r.notes = str(t.notes);
      if (ch('done')) status(r, !!t.done);
    }
    extras(r, known ? b : null, t, c);
    out.set(path, r);
  }
  /* A thing deleted since takes its row with it. */
  for (const [id] of base) {
    if (thing.has(id)) continue;
    const f = from.get(id);
    if (f && !f.startsWith('sections/')) out.delete(f);
  }

  for (const p of [...out.keys()]) if (p.startsWith('things/') || (p.startsWith('log/') && newChange(out.get(p)))) out.delete(p);
  out.set('meta/config', cfg);
  out.set('log/back-' + Number(ms || 0).toString(36), { ms: Number(ms) || 0, by: '', label: PUT_BACK, row: '', rc: '', rid: '', ch: [], big: false, undone: false, info: true, undoOf: '' });

  const sets = [], deletes = [];
  for (const [p, d] of out) if (!all.has(p) || !eq(all.get(p), d)) sets.push({ path: p, data: d });
  for (const p of all.keys()) if (!out.has(p)) deletes.push(p);
  return { sets, deletes };
}

/* The event as it will be once put back, for showing it before that is saved (or on a device that cannot save it). */
export function revertedView(docs, before) {
  const out = new Map(pairs(docs)), r = revertDocs(out, before, 0);
  for (const p of r.deletes) out.delete(p);
  for (const s of r.sets) out.set(s.path, s.data);
  return out;
}
