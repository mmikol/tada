/* An event's make-up and the rules for changing it: its days and lists, its sheets and their columns, its people and groups. The screens and the
   assistant both go through these, so a column added, renamed or given other choices comes out the same whoever changed it. */
import { S, X } from '../base/state.js';
import { plural } from '../base/format.js';
import { COLORS, LIST_FIELDS, addDays, dateRange, dayLabel, dayLong, fieldBlank, isDate, isList, slug, uniqueKey } from '../base/model.js';
import { titleField } from '../base/indexing.js';
import { copy, idFor, newId, withIds, same } from '../shared/rules.js';
import { renameRefs } from '../base/formula.js';
import { nextSeq, putCfg, remove, saveCfg, write } from './write.js';
import { retype } from './retype.js';
/** @import { Field, Kind, Sheet, Section } from '../base/model.js' */
/** What adds or renames answers: the id of what it made or renamed, or why it did nothing, in words. @typedef {{ id?: string, why?: string }} Answer */

/* A key for a new section or column: one nobody else can pick at the same moment, and never one a deleted item had (rows may still hold its values). */
const freshKey = (pre, list) => uniqueKey(pre + '-' + newId().slice(0, 6), list.map(x => x.key));
/* What is wrong with a name: none given, or another item of the list has it, whatever its case (skip: the item being renamed; nameOf: an item's name);
   '' when it can be used. Nothing here says it on the page. */
export const nameFault = (list, v, skip, nameOf = x => x) => !v ? 'A name is needed.' : list.some(x => x !== skip && same(nameOf(x), v)) ? '“' + v + '” is already in use.' : '';
/* A settings list by its id: "sections", or "fields:<sheet id>". Returns a copy to change and a way to save it. The copy is of what this screen
   shows, and is saved saying so, so a change someone else made meanwhile stays. Every item carries an id (or a key), which a rename keeps. */
/** @param {string} l  @returns {{ kind: string, list: object[], save: (list?: object[]) => void, tables?: Sheet[], table?: Sheet }} */
export function listOf(l) {
  if (!l.startsWith('fields:')) return { kind: l, list: withIds(copy(X.cfg[l])), save: list => putCfg({ [l]: list }) };
  const tables = copy(X.cfg.tables), t = tables.find(x => x.id === l.slice(7));
  return { kind: 'fields', tables, table: t, list: t ? t.fields : [], save: () => putCfg({ tables }) };
}

/* ---------- days and lists ---------- */
export const rowsIn = key => (X.bySec[key] || []).length;
/* A new day: the day after the last dated one, or, when none has a date (a template), the next free "Day N"; coloured after the sections before it.
   A label a list already has gets a number. */
export function nextDay(list) {
  const last = list.filter(s => s.kind === 'day' && isDate(s.date)).map(s => s.date).sort().pop(), date = last ? addDays(last, 1) : '', used = v => list.some(s => same(s.label, v));
  let label = date ? dayLabel(date) : '';
  for (let i = list.filter(s => s.kind === 'day').length + 1; !label; i++) if (!used('Day ' + i)) label = 'Day ' + i;
  let long = date ? dayLong(date) : label;
  for (let i = 2, base = label; used(label); i++) label = long = base + ' ' + i;
  return { key: freshKey('d', list), kind: 'day', label, long, date, note: '', color: list.length % COLORS };
}
/* The next day, put after the others; its key. */
export function addDay() {
  const list = copy(X.cfg.sections), row = nextDay(list);
  const at = list.map(s => s.kind).lastIndexOf('day');
  list.splice(at < 0 ? list.length : at + 1, 0, row);
  saveCfg('Added the day ' + row.label, () => { putCfg({ sections: list }); if (row.date) syncDates(list); });
  return row.key;
}
export function syncDates(sections) {                          // the event's date line follows its days
  const dates = list => list.filter(s => s.date).map(s => s.date).sort(), range = ds => dateRange(ds[0], ds[ds.length - 1]), now = dates(sections), was = dates(X.cfg.sections);
  if (now.length && (!X.plan.dates || X.plan.dates === range(was))) write('plan', S.plan, { dates: range(now) });
}
/** A day or a list renamed, from its form, Settings or the side list. long: its long name follows, as in the side list, which shows one name for both.
 *  @param {string} key  @param {string} v  @param {boolean} [long]  @returns {Answer} */
export function renameSection(key, v, long) {
  const L = listOf('sections'), s = L.list.find(x => x.key === key);
  if (!s || s.label === v) return { id: key };
  const why = nameFault(L.list, v, s, x => x.label), was = s.label;
  if (why) return { why };
  s.label = v;
  if (long) s.long = v;
  saveCfg('Renamed ' + was + ' to ' + v, () => L.save(L.list));
  return { id: key };
}
/* A day or a list deleted, with its rows. */
export function removeSection(key) {
  const s = X.cfg.sections.find(x => x.key === key), left = X.cfg.sections.filter(x => x.key !== key);
  if (!s) return;
  saveCfg('Deleted ' + (s.long || s.label) + (rowsIn(key) ? ' and ' + plural(rowsIn(key), 'row') : ''), () => {
    for (const e of X.bySec[key] || []) remove('entries', e.id);
    putCfg({ sections: withIds(copy(left)) });
    syncDates(left);
  });
}

/* ---------- sheets ---------- */
/** A sheet (a name and Notes; first: what its name column is called) or a list (lines, each with a tick box and a photo) put last among tables.
 *  @param {Sheet[]} tables  @param {string} name  @param {{ list?: boolean, nav?: string, first?: string }} [o]  first: what its name column is called  @returns {Sheet} */
export function makeSheet(tables, name, { list, nav, first } = {}) {
  const fields = list ? LIST_FIELDS() : [{ key: 'name', label: first || 'Name', type: 'text', title: true }, { key: 'notes', label: 'Notes', type: 'text' }];
  const t = Object.assign({ id: uniqueKey(slug(name) || 'table', tables.map(x => x.id)), name, one: 'row', group: '', fields }, list ? { list: true } : null, nav ? { nav } : null);
  tables.push(t);
  return t;
}
/** The same, saved.
 *  @param {string} name  @param {{ list?: boolean, nav?: string }} [opts]  @returns {Answer} */
export function addSheet(name, opts = {}) {
  const tables = copy(X.cfg.tables), what = opts.list ? 'list' : 'sheet', why = nameFault(tables, name, null, x => x.name);
  if (why) return { why };
  const t = makeSheet(tables, name, opts);
  saveCfg('Added ' + what + ' ' + name, () => putCfg({ tables }));
  return { id: t.id };
}
/** A sheet or a list renamed, from its form, Settings or the side list: a formula that reads it by name follows.
 *  @param {string} id  @param {string} v  @returns {Answer} */
export function renameSheet(id, v) {
  const tables = copy(X.cfg.tables), t = tables.find(x => x.id === id);
  if (!t || t.name === v) return { id };
  const why = nameFault(tables, v, t, x => x.name), was = t.name;
  if (why) return { why };
  t.name = v;
  eachFormula(tables, () => ({ sheet, name }) => sheet && same(sheet, was) ? { sheet: v, name } : null);
  saveCfg('Renamed the ' + (isList(t) ? 'list ' : 'sheet ') + was + ' to ' + v, () => putCfg({ tables }));
  return { id };
}
/* A sheet or a list deleted, with its rows. */
export function removeSheet(id) {
  const t = X.cfg.tables.find(x => x.id === id), rows = X.byTable.get(id) || [];
  if (!t) return;
  saveCfg('Deleted ' + (isList(t) ? 'list ' : 'sheet ') + t.name + ' and ' + plural(rows.length, isList(t) ? 'line' : 'row'), () => {
    for (const r of rows) remove('rows', r.id);
    putCfg({ tables: X.cfg.tables.filter(x => x.id !== id) });
  });
}

/* ---------- columns ----------
   These change a copy of the sheets (tables), which the caller saves. */
const eachFormula = (tables, change) => { for (const t of tables) for (const f of t.fields) if (f.type === 'formula' && f.formula) f.formula = renameRefs(f.formula, change(t)); };
export const hasColumn = (t, label, skip) => t.fields.some(f => f !== skip && same(f.label, label));
/* Where a new column goes when nobody says: before Notes, which stays last. */
export const beforeNotes = t => { const at = t.fields.findIndex(x => !x.title && same(x.label, 'Notes')); return at < 0 ? t.fields.length : at; };
/** A new column, at the end or at a place given. more: its choices, what it links to, its formula.
 *  @param {Sheet} t  @param {string} label  @param {Kind} [type]  @param {Partial<Field>} [more]  @param {number} [at]  where, among its columns  @returns {Field} */
export function addColumn(t, label, type = 'text', more, at = t.fields.length) {
  const f = Object.assign({ key: freshKey('f', t.fields), label, type }, more);
  t.fields.splice(at, 0, f);
  return f;
}
/** A column's name changed: every formula that reads it follows, on its own sheet ([Cost]) and on the others (Supplies[Cost]).
 *  @param {Sheet[]} tables  @param {Sheet} t  @param {Field} f  @param {string} label */
export function renameColumn(tables, t, f, label) {
  const was = f.label;
  f.label = label;
  if (!same(was, label)) eachFormula(tables, on => ({ sheet, name }) => same(name, was) && (sheet ? same(sheet, t.name) : on === t) ? { sheet, name: label } : null);
}
/** A column taken out of its sheet, which is no longer grouped by it. What the rows held stays in them, so Undo brings the column back whole.
 *  @param {Sheet} t  @param {Field} f */
export function removeColumn(t, f) {
  t.fields = t.fields.filter(x => x !== f);
  if (t.group === f.key) t.group = '';
}
/** A column moved one place up (by -1: left on the sheet) or down (1) among those after the name; false when it is at the end already.
 *  @param {Sheet} t  @param {Field} f  @param {number} by  @returns {boolean} */
export function moveColumn(t, f, by) {
  const tf = titleField(t), ks = t.fields.filter(x => x !== tf), other = ks[ks.indexOf(f) + by];
  if (f === tf || !other) return false;
  const list = t.fields.filter(x => x !== f);
  list.splice(list.indexOf(other) + (by > 0 ? 1 : 0), 0, f);
  t.fields = list;
  return true;
}
/* A column's choices changed. With one of them renamed, what it is flagged for and leaves out follows, and [old, new] comes back for the rows (carryChoice). */
export function setChoices(f, options) {
  const was = f.options || [], moved = was.length === options.length ? was.map((x, i) => [x, options[i]]).filter(([a, b]) => a !== b) : [], one = moved.length === 1 ? moved[0] : null;
  f.options = options;
  if (one) for (const k of ['attention', 'out']) if (f[k]) f[k] = f[k].map(x => x === one[0] ? one[1] : x);
  return one;
}
/* Rows using a renamed word follow it. */
export const carryWord = (coll, field, [a, b], only = () => true) => { for (const r of X[coll].values()) if (r[field] === a && only(r)) write(coll, r.id, { [field]: b }); };
export const carryChoice = (t, f, pair) => { if (pair) carryWord('rows', f.key, pair, r => r.t === t.id); };
/** What saving a column of another kind does to the rows: their cells are read again as the new kind. was: the column as it was.
 *  @param {Sheet} t  @param {Field} f  @param {Field} was  the column as it was before the change */
export function carryColumn(t, f, was) { if (was.type !== f.type || was.to !== f.to || !!was.many !== !!f.many) retype(t, f, was); }

/* ---------- rows ---------- */
/** A new row of a sheet, v its name: every other column blank.
 *  @param {Sheet} t  @param {string|null} v  its name  @param {number} [seq] */
export function blankRow(t, v, seq = nextSeq(X.rows.values())) {
  const row = { t: t.id, seq }, tf = titleField(t);
  for (const f of t.fields) row[f.key] = fieldBlank(f);
  if (tf && v != null) row[tf.key] = tf.type === 'number' || tf.type === 'money' ? Number(v) || null : v;
  return row;
}

/* ---------- people and groups ---------- */
export const peopleCopy = () => withIds(X.people.people || []).map(p => Object.assign({}, p));
export const teamsCopy = () => withIds(X.teams).map(({ id, name, members, note }) => ({ id, name, members: (members || []).slice(), note: note || '' }));      // a group is a name and its people; a type or captains from before go when it is saved
export const newPerson = (name, people) => ({ id: idFor(name, people), name, note: '' });
export const newGroup = (name, teams, members = []) => ({ id: idFor(name, teams), name, members, note: '' });
