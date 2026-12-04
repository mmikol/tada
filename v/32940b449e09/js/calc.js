/* What the cells of link and formula columns hold.
   A link cell keeps the ids of rows of another sheet (one id, or a list when the column takes more than one) and shows those rows' names, so renaming a
   row renames it everywhere it is linked. A formula cell keeps nothing: its value is worked out from the column's formula (formula.js) whenever the plan
   changes, and kept until it changes again. */
import { X } from './state.js';
import { rowTitle, tableDef } from './rows.js';
import { money } from './format.js';
import { FErr, Ref, isErr, isRef, parse, run, shown } from './formula.js';

const low = s => String(s == null ? '' : s).trim().toLowerCase();
export const titleCol = t => t.fields.find(f => f.title) || t.fields[0] || null;
export const tableByName = name => (X.cfg.tables || []).find(t => low(t.name) === low(name)) || null;
export const fieldByName = (t, name) => t.fields.find(f => low(f.label) === low(name)) || t.fields.find(f => f.key === name) || null;

/* ---------- links ---------- */
export const linkIds = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).filter(x => typeof x === 'string' && x);
export const linkRows = (f, v) => linkIds(v).map(id => X.rows.get(id)).filter(r => r && r.t === f.to);
export function linkText(f, v) { const t = tableDef(f.to); return t ? linkRows(f, v).map(r => rowTitle(t, r)).join(', ') : ''; }
/* The rows a link column can point to, in their sheet's order, with their names. */
export function linkChoices(f) { const t = tableDef(f.to); return t ? (X.byTable.get(t.id) || []).map(r => [r.id, rowTitle(t, r)]) : []; }
/* Names typed or pasted into a link cell, matched to rows of its sheet (any case). undefined when a name matches no row. */
export function linkFromText(f, s) {
  const names = f.many ? String(s).split(/\s*[,;\n]\s*/).map(x => x.trim()).filter(Boolean) : [String(s).trim()].filter(Boolean);
  const all = linkChoices(f), ids = [];
  for (const n of names) { const hit = all.find(([, title]) => low(title) === low(n)); if (!hit) return undefined; if (!ids.includes(hit[0])) ids.push(hit[0]); }
  return f.many ? ids : (ids[0] || '');
}

/* ---------- a cell as text, and text into a cell ---------- */
const blank = v => v == null || v === '' || (Array.isArray(v) && !v.length);
/* What a spreadsheet makes of a stored value: numbers as numbers, dates as dates, a tick as TRUE, a link as its rows' names. */
export function textOf(f, v) {
  if (f && f.type === 'check') return v ? 'TRUE' : 'FALSE';
  if (blank(v) || !f) return blank(v) ? '' : String(v);
  if (f.type === 'photo') return '';
  if (f.type === 'link') { const rows = linkRows(f, v); return rows.length ? linkText(f, v) : linkIds(v).join(', '); }
  return Array.isArray(v) ? v.join(', ') : String(v);
}
/* A cell's text as copied or written to a CSV file, worked out where it is a formula. */
export const cellCopy = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) : textOf(f, r[f.key]);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = n => String(n).padStart(2, '0');
export function readDate(s) {                         // 2026-12-11, 12/11/2026, 12/11/26, Dec 11 2026, 11 Dec 2026: the day it says, or null
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31 ? y + '-' + pad(m[1]) + '-' + pad(m[2]) : null; }
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i) || s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i);
  if (m) { const mon = isNaN(+m[1]) ? m[1] : m[2], day = isNaN(+m[1]) ? m[2] : m[1], i = MONTHS.indexOf(mon.toLowerCase()); return i < 0 ? null : m[3] + '-' + pad(i + 1) + '-' + pad(day); }
  return null;
}
const YES = /^(true|yes|y|x|1|✓|✔|done)$/i, NO = /^(false|no|n|0|)$/i;
/* Text pasted or typed into a column, as that column keeps it; undefined when it cannot go there (a word in a number column, a name no row has). */
export function readCell(f, s, strict) {               // strict: a tick box takes only words that mean yes or no
  s = String(s == null ? '' : s).replace(/\r/g, '');
  const t = s.trim();
  if (f.type === 'photo' || f.type === 'formula') return undefined;
  if (!t) return f.type === 'link' && f.many ? [] : f.type === 'number' || f.type === 'money' ? null : f.type === 'check' ? false : f.type === 'people' ? [] : '';
  if (f.type === 'number' || f.type === 'money') { const n = Number(t.replace(/[$€£,\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(n) ? n : undefined; }
  if (f.type === 'check') return YES.test(t) ? true : !strict || NO.test(t) ? false : undefined;
  if (f.type === 'date') return readDate(t) || undefined;
  if (f.type === 'people') return [...new Set(t.split(/\s*[,;\n]\s*/).map(x => x.trim()).filter(Boolean))];
  if (f.type === 'link') return linkFromText(f, t);
  return t;
}

/* ---------- formulas ---------- */
const trees = new Map();                              // a formula's text → its tree, or the error it cannot be read for
function tree(src) {
  if (!trees.has(src)) { try { trees.set(src, parse(src)); } catch (e) { trees.set(src, isErr(e) ? e : new FErr('#ERROR!')); } }
  return trees.get(src);
}
/* What a formula reads a cell as: a sheet's name column as that row (so links to it compare equal), a link as the rows it points to, a tick as TRUE or FALSE. */
function cellVal(t, r, f) {
  const v = r[f.key];
  if (f.type === 'formula') return formulaOf(t, r, f);
  if (f === titleCol(t)) return new Ref(r.id, v == null ? '' : v);
  if (f.type === 'link') { const to = tableDef(f.to), refs = linkRows(f, v).map(x => new Ref(x.id, to ? rowTitle(to, x) : '')); return f.many ? refs : (refs[0] || ''); }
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
      return (X.byTable.get(s.id) || []).map(x => cellVal(s, x, f));
    },
  };
}
const memo = new WeakMap(), busy = new Set();          // results for each state of the plan; the cells being worked out, to catch a formula that needs itself
export function formulaOf(t, r, f) {
  let m = memo.get(X);
  if (!m) { m = new Map(); memo.set(X, m); }
  const key = r.id + '|' + f.key;
  if (m.has(key)) return m.get(key);
  if (busy.has(key)) return new FErr('#CYCLE!');
  const src = String(f.formula || '').trim(), tr = src ? tree(src) : null;
  let v = '';
  if (isErr(tr)) v = tr;
  else if (tr) {
    busy.add(key);
    try { v = run(tr, ctxFor(t, r)); } catch (e) { v = isErr(e) ? e : new FErr('#ERROR!'); } finally { busy.delete(key); }
  }
  m.set(key, v);
  return v;
}
/* What a cell shows, as text: a formula's result (money as money, if the column says so), a link's row names. Other kinds are shown by sheets.js. */
export function formulaText(t, r, f) { const v = formulaOf(t, r, f); return typeof v === 'number' && f.fmt === 'money' ? money(v) : shown(v); }
/* A cell's value to sort and filter by: what it holds, with a formula's result and a link's names in place of what is stored. */
export function plainOf(t, r, f) {
  if (f.type === 'link') return linkText(f, r[f.key]);
  if (f.type !== 'formula') return r[f.key];
  const v = formulaOf(t, r, f);
  return isErr(v) ? v.code : isRef(v) ? v.title : Array.isArray(v) ? shown(v) : v;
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
  const tr = tree(src);
  if (isErr(tr)) return tr.code;
  for (const r of X.byTable.get(t.id) || []) { const v = formulaOf(t, r, f); if (isErr(v) && v.code !== '#DIV/0!' && v.code !== '#N/A') return v.code; }
  return '';
}
