/* What the cells of link and formula columns hold.
   A link cell keeps the ids of rows of another sheet or of the schedule (one id, or a list when the column takes more than one) and shows those rows'
   names, so renaming a row renames it everywhere it is linked. A formula cell keeps nothing: its value is worked out from the column's formula
   (formula.js) when it is first read from an index, and kept with that index; render() builds a new index for each drawing. */
import { same } from '../shared/rules.js';
import { fieldBlank, isDate } from './model.js';
import { X } from './state.js';
import { hasTitle, rowTitle, secLabel, secOf, tableDef, titleOf } from './rows.js';
import { money } from './format.js';
import { titleField, moneyRole } from './indexing.js';
import { blank, compare, FErr, isErr, isRef, parse, Ref, run, asText } from './formula.js';

export const tableByName = name => X.cfg.tables.find(t => same(t.name, name)) || null;
export const fieldByName = (t, name) => t.fields.find(f => same(f.label, name)) || t.fields.find(f => f.key === name) || null;

/* ---------- links ---------- */
export const linkIds = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).filter(x => typeof x === 'string' && x);
/* A link column points to the rows of a sheet, or (to: SCHEDULE) to the schedule's own rows, the rows of the event's days and lists, each named
   with its date after it, "Mocktails (12/11)" (a list's row: its due date, or the list's name). A sheet called anything cannot take that id: it is not
   a name's slug. */
export const SCHEDULE = '~schedule';
const onSchedule = f => f.to === SCHEDULE;
export const linkRows = (f, v) => linkIds(v).map(id => onSchedule(f) ? X.entries.get(id) : X.rows.get(id)).filter(r => r && (onSchedule(f) ? hasTitle(r) : r.t === f.to));
const md = ymd => (([, m, d]) => Number(m) + '/' + Number(d))(ymd.split('-'));
const dayOf = r => { const s = secOf(r.sec), date = s && s.kind === 'day' && s.date || r.due; return date ? md(date) : secLabel(r.sec); };
export const linkName = (f, r) => onSchedule(f) ? titleOf(r) + ' (' + dayOf(r) + ')' : (t => t ? rowTitle(t, r) : '')(tableDef(f.to));
export function linkText(f, v) { return linkRows(f, v).map(r => linkName(f, r)).join(', '); }
/* The rows a link column can point to, with their names: a sheet's in its order, the schedule's day by day in time order, then its lists'. */
export function linkChoices(f) {
  if (onSchedule(f)) return X.secs.flatMap(s => (X.bySec[s.key] || []).filter(hasTitle).map(e => [e.id, linkName(f, e)]));
  const t = tableDef(f.to); return t ? X.byTable.get(t.id).map(r => [r.id, rowTitle(t, r)]) : [];
}
const splitNames = s => String(s).split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
/* Names typed or pasted into a link cell, matched to rows of its sheet (any case). undefined when a name matches no row. */
function linkFromText(f, s) {
  const all = linkChoices(f);
  if (!f.many) return all.find(([, title]) => same(title, s))?.[0];
  const parts = splitNames(s), ids = new Set();
  for (let i = 0; i < parts.length;) {      // a name may have a comma of its own: the longest run of parts that is a name is taken as one
    let n = parts.length - i, hit;
    while (n && !(hit = all.find(([, title]) => same(splitNames(title).join(), parts.slice(i, i + n).join())))) n--;
    if (!hit) return undefined;
    ids.add(hit[0]); i += n;
  }
  return [...ids];
}

/* ---------- a cell as text, and text into a cell ---------- */
export const noValue = v => v == null || v === '' || (Array.isArray(v) && !v.length);      // false is an answer: a box not ticked
/* What a spreadsheet makes of a stored value: numbers as numbers, dates as dates, a tick as TRUE, a link as its rows' names. */
export function textOf(f, v) {
  if (f && f.type === 'check') return v ? 'TRUE' : 'FALSE';
  if (noValue(v) || !f) return noValue(v) ? '' : String(v);
  if (f.type === 'photo') return '';
  if (f.type === 'link') { const rows = linkRows(f, v); return rows.length ? linkText(f, v) : linkIds(v).join(', '); }
  return Array.isArray(v) ? v.join(', ') : String(v);
}
/* A cell's text as copied or written to a CSV file, worked out where it is a formula. */
export const cellCopy = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) : textOf(f, r[f.key]);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = n => String(n).padStart(2, '0');
function readTime(s) {                         // 9:00 AM, 9am, 2 pm, 14:30: the time it says, as HH:MM, or null
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?$/i.exec(String(s).trim());
  if (!m) return null;
  let h = +m[1]; const mi = +(m[2] || 0), ap = (m[3] || '').toLowerCase();
  if (mi > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap === 'p' && h < 12) h += 12;
  if (ap === 'a' && h === 12) h = 0;
  return pad(h) + ':' + pad(mi);
}
const dayOn = (y, m, d) => { const s = y + '-' + pad(m) + '-' + pad(d); return isDate(s) ? s : null; };      // null for Feb 31, which no calendar has
function readDate(s) {                         // 2026-12-11, 12/11/2026, 12/11/26, Dec 11 2026, 11 Dec 2026: the day it says, or null
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][\d:.Z+-]+)?$/);
  if (m) return dayOn(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) return dayOn(m[3].length === 2 ? '20' + m[3] : m[3], m[1], m[2]);
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i) || s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i);
  if (m) { const mon = isNaN(+m[1]) ? m[1] : m[2], day = isNaN(+m[1]) ? m[2] : m[1], i = MONTHS.indexOf(mon.toLowerCase()); return i < 0 ? null : dayOn(m[3], i + 1, day); }
  return null;
}
/* A word as the list of choices has it, whatever case it was typed in; a word of its own stays as it is. */
const asOffered = (list, s) => list.find(x => same(x, s)) || s;
const whoNames = () => X.names.concat(X.teams.map(g => g.name));
const YES = /^(true|yes|y|x|1|✓|✔|done)$/i, NO = /^(false|no|n|0|)$/i;
/* Text pasted or typed into a column, as that column keeps it; undefined when it cannot go there (a word in a number column, a name no row has). */
/** @param {import('./model.js').Field} f  @param {string} s  @param {boolean} [strict]
 *  @returns {string|number|boolean|string[]|null|undefined}  null: an empty number, to be written; undefined: it does not fit, and nothing is */
export function readCell(f, s, strict) {               // strict: a tick box takes only words that mean yes or no
  s = String(s == null ? '' : s).replace(/\r/g, '');
  const t = s.trim();
  if (f.type === 'photo' || f.type === 'formula') return undefined;
  if (!t) return fieldBlank(f);
  if (f.type === 'number' || f.type === 'money') { const n = !/\d/.test(t) ? NaN : Number(t.replace(/[$€£,\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(n) ? n : undefined; }
  if (f.type === 'check') return YES.test(t) ? true : !strict || NO.test(t) ? false : undefined;
  if (f.type === 'date') return readDate(t) || undefined;
  if (f.type === 'time') return readTime(t) || undefined;
  if (f.type === 'choice') return asOffered(f.options || [], t);
  if (f.type === 'person') return asOffered(whoNames(), t);
  if (f.type === 'people') return splitNames(t).reduce((list, n) => { const name = asOffered(whoNames().concat(list), n); return list.includes(name) ? list : list.concat([name]); }, []);
  if (f.type === 'link') return linkFromText(f, t);
  return t;
}

/* A column of which a cell holds a list: people, or links to more than one row. */
export const holdsMany = f => f.type === 'people' || (f.type === 'link' && !!f.many);
/* One name or row id as an empty cell of the column keeps it, and what is left in a cell when one is taken out. */
export const asKept = (f, one) => holdsMany(f) ? (one ? [one] : []) : one;
export const without = (f, held, one) => { const rest = [].concat(held == null ? [] : held).filter(x => x !== one); return holdsMany(f) ? rest : rest[0] || ''; };

/* ---------- formulas ---------- */
const trees = new Map();                              // a formula's text → its tree, or the error it cannot be read for
export function treeOf(src) {
  if (!trees.has(src)) { try { trees.set(src, parse(src)); } catch (e) { trees.set(src, isErr(e) ? e : new FErr('#ERROR!')); } }
  return trees.get(src);
}
/* What a formula reads a cell as: a sheet's name column as that row (so links to it compare equal), a link as the rows it points to, a tick as TRUE or FALSE. */
function cellVal(t, r, f) {
  const v = r[f.key];
  if (f.type === 'formula') return formulaOf(t, r, f);
  if (f === titleField(t)) return new Ref(r.id, v == null ? '' : v);
  if (f.type === 'link') { const refs = linkRows(f, v).map(x => new Ref(x.id, linkName(f, x))); return f.many ? refs : (refs[0] || ''); }
  if (f.type === 'check') return !!v;
  if (f.type === 'photo') return v ? 'Photo' : '';
  return v == null ? '' : v;
}
function ctxFor(t, r) {
  return {
    col: name => { const f = fieldByName(t, name); if (!f) throw new FErr('#NAME?'); return cellVal(t, r, f); },
    ref: (sheet, name) => {
      const s = tableByName(sheet); if (!s) throw new FErr('#REF!');
      const f = fieldByName(s, name); if (!f) throw new FErr('#NAME?');
      return X.byTable.get(s.id).map(x => cellVal(s, x, f));
    },
  };
}
const memo = new WeakMap(), busy = new Set();          // results for each state of the plan; the cells being worked out, to catch a formula that needs itself
/** A formula column's result for a row. @param {import('./model.js').Sheet} t  @param {import('./model.js').SheetRow} r  @param {import('./model.js').Field} f
 *  @returns {import('./formula.js').CellValue}  an error comes back as a value (FErr) */
export function formulaOf(t, r, f) {
  let m = memo.get(X);
  if (!m) { m = new Map(); memo.set(X, m); }
  const key = r.id + '|' + f.key;
  if (m.has(key)) return m.get(key);
  if (busy.has(key)) return new FErr('#CYCLE!');
  const src = String(f.formula || '').trim(), tr = src ? treeOf(src) : null;
  let v = '';
  if (isErr(tr)) v = tr;
  else if (tr) {
    busy.add(key);
    try { v = run(tr, ctxFor(t, r)); } catch (e) { v = isErr(e) ? e : new FErr('#ERROR!'); } finally { busy.delete(key); }
  }
  m.set(key, v);
  return v;
}
/* The rows of another sheet that a lookup's key finds in its column (s, kf): every one XLOOKUP could have returned, the first being the one it
   does. key: the lookup's first argument, as parsed, worked out for row r of sheet t. */
export function lookupRows(t, r, key, s, kf) {
  let k;
  try { k = run(key, ctxFor(t, r)); } catch (e) { return []; }
  if (Array.isArray(k) || blank(k)) return [];
  return X.byTable.get(s.id).filter(x => { const v = cellVal(s, x, kf); return !blank(v) && compare(v, k) === 0; });
}
/* What a formula's cell shows, as text: money as money, if the column says so. Other kinds are written by fieldText (sheets.js). */
export function formulaText(t, r, f) { const v = formulaOf(t, r, f); return typeof v === 'number' && f.fmt === 'money' ? money(v) : asText(v); }
/* A cell's value to sort and filter by: what it holds, with a formula's result and a link's names in place of what is stored. */
/** @returns {number|string|boolean|string[]|null}  a formula's error as its code, "#NAME?" */
export function plainOf(t, r, f) {
  if (f.type === 'link') return linkText(f, r[f.key]);
  if (f.type !== 'formula') return r[f.key];
  const v = formulaOf(t, r, f);
  return isErr(v) ? v.code : isRef(v) ? v.title : Array.isArray(v) ? asText(v) : v;
}
/* Why a formula cannot be worked out, in words, for Edit sheet. */
export const ERRORS = {
  '#ERROR!': 'It cannot be read: check its brackets, quotes and commas.',
  '#NAME?': 'It names a column or function that does not exist.',
  '#REF!': 'It names a sheet that does not exist.',
  '#VALUE!': 'It does sums with words, or with a link.',
  '#DIV/0!': 'It divides by nothing.',
  '#CYCLE!': 'It uses its own result.',
  '#N/A': 'A lookup found nothing.',
  '#NUM!': 'The number is too large.',
};
export function formulaProblem(t, f) {                 // the first error the formula gives, across the sheet's rows, or ''
  const src = String(f.formula || '').trim();
  if (!src) return '';
  const tr = treeOf(src);
  if (isErr(tr)) return tr.code;
  for (const r of X.byTable.get(t.id)) { const v = formulaOf(t, r, f); if (isErr(v) && v.code !== '#DIV/0!' && v.code !== '#N/A') return v.code; }
  return '';
}
/* ---------- money ---------- */
const cellMoney = (t, r, f) => Number(f.type === 'formula' ? formulaOf(t, r, f) : r[f.key]) || 0;
/* What some rows of one sheet hold in money: spent, planned and coming in, by what each money column counts as. */
/** @param {import('./model.js').Sheet} t  @param {import('./model.js').SheetRow[]} rows  @returns {{ spent: number, planned: number, in: number }} */
export function moneyOf(t, rows) {
  const m = { spent: 0, planned: 0, in: 0 };
  for (const f of t.fields) { const role = moneyRole(f); if (Object.hasOwn(m, role)) for (const r of rows) m[role] += cellMoney(t, r, f); }
  return m;
}
export const spentOf = (t, r) => moneyOf(t, [r]).spent;
