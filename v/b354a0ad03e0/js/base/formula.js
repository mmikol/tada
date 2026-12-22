/* Formulas, as in an Excel table: one formula for a whole column, worked out for each row.
     =[Adults] + [Kids]                                  this row's cells, by column name
     =COUNTIFS(People[Household], [Household], People[Age], "Kid")      a whole column of another sheet, by its name
     =IF([Paid] >= [Cost], "Paid", "Owes " & TEXT([Cost] - [Paid], "$0.00"))
   Numbers, text in "double quotes", TRUE and FALSE; + - * / ^ & = <> < > <= >= and %; and the functions in FN and LAZY
   below, which behave as Excel's do, but for two things: an argument they do not take gives #VALUE! (MOST), and a total leaves out a cell that shows an error.
   A cell that links to rows of another sheet reads as their names. An error shows as Excel shows it: #NAME? for an unknown function or column,
   #VALUE! for a sum of words, #DIV/0!, #REF! for a missing sheet, #CYCLE! for a formula that leads back to itself. */
import { isoDate } from './model.js';

export class FErr { constructor(code) { this.code = code; } toString() { return this.code; } }
/* A row of a sheet, as a link cell holds it and as a sheet's name column reads: it shows as the row's name, and two of them are equal when they are the same
   row, so =COUNTIF(People[Room], [Room]) counts the people in this very room even if another room has the same name. */
export class Ref { constructor(id, title) { this.id = id; this.title = title == null ? '' : String(title); } toString() { return this.title; } }
/** What a formula, or a cell it reads, comes to. An error is a value too, so that it shows in its own cell. @typedef {number|string|boolean|null|Ref|FErr|any[]} CellValue */
const isRef = v => v instanceof Ref;
const err = c => new FErr(c);
const isErr = v => v instanceof FErr;

/* ---------- reading a formula ---------- */
const BARE = /^[A-Za-z_][\w .'&-]*$/;      // a sheet's name that needs no quotes
function tokens(src) {
  const out = []; let i = 0;
  const s = String(src).replace(/^\s*=/, '');
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; for (; j < s.length; j++) { if (s[j] === '"' && s[j + 1] === '"') { v += '"'; j++; } else if (s[j] === '"') break; else v += s[j]; } if (j >= s.length) throw err('#ERROR!'); out.push({ t: 'str', v }); i = j + 1; continue; }
    if (ch === '[') { const j = s.indexOf(']', i); if (j < 0) throw err('#ERROR!'); out.push({ t: 'col', v: s.slice(i + 1, j).trim().replace(/^@/, ''), at: i, end: j + 1 }); i = j + 1; continue; }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
    if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const two = s.slice(i, i + 2);
    if (['<>', '<=', '>='].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/^&=<>%(),'.includes(ch)) { out.push({ t: ch === '(' || ch === ')' || ch === ',' ? ch : 'op', v: ch }); i++; continue; }
    if (ch === "'") { const j = s.indexOf("'", i + 1); if (j < 0 || s[j + 1] !== '[') throw err('#ERROR!'); const k = s.indexOf(']', j); if (k < 0) throw err('#ERROR!'); out.push({ t: 'ref', sheet: s.slice(i + 1, j), v: s.slice(j + 2, k).trim(), at: i, end: k + 1 }); i = k + 1; continue; }
    const word = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
    if (word) {
      const br = s.indexOf('[', i), par = s.indexOf('(', i);
      if (br >= 0 && BARE.test(s.slice(i, br)) && (par < 0 || br < par) && !/\s/.test(s[br - 1] || 'x') ) {      // Sheet Name[Column]
        const k = s.indexOf(']', br); if (k < 0) throw err('#ERROR!');
        out.push({ t: 'ref', sheet: s.slice(i, br).trim(), v: s.slice(br + 1, k).trim(), at: i, end: k + 1 }); i = k + 1; continue;
      }
      const up = word[0].toUpperCase();
      if (up === 'TRUE' || up === 'FALSE') out.push({ t: 'bool', v: up === 'TRUE' });
      else out.push({ t: 'name', v: up });
      i += up.length; continue;
    }
    throw err('#ERROR!');
  }
  return out;
}
export function parse(src) {                          // the formula as a tree; throws an FErr when it cannot be read
  const tk = tokens(src); let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const want = t => { const x = next(); if (!x || x.t !== t) throw err('#ERROR!'); return x; };
  const BIN = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']];
  function level(n) {
    if (n === BIN.length) return unary();
    let left = level(n + 1);
    while (peek() && peek().t === 'op' && BIN[n].includes(peek().v)) { const op = next().v; left = { k: 'bin', op, a: left, b: level(n + 1) }; }
    return left;
  }
  function unary() {
    if (peek() && peek().t === 'op' && (peek().v === '-' || peek().v === '+')) { const op = next().v; const a = unary(); return op === '-' ? { k: 'neg', a } : a; }
    let a = atom();
    while (peek() && peek().t === 'op' && peek().v === '%') { next(); a = { k: 'bin', op: '/', a, b: { k: 'lit', v: 100 } }; }
    return a;
  }
  function atom() {
    const x = next();
    if (!x) throw err('#ERROR!');
    if (x.t === 'num' || x.t === 'str' || x.t === 'bool') return { k: 'lit', v: x.v };
    if (x.t === 'col') return { k: 'col', name: x.v };
    if (x.t === 'ref') return { k: 'ref', sheet: x.sheet, name: x.v };
    if (x.t === '(') { const e = level(0); want(')'); return e; }
    if (x.t === 'name') {
      if (!peek() || peek().t !== '(') throw err('#NAME?');
      next(); const args = [];
      if (peek() && peek().t === ')') next();
      else { for (;;) { args.push(peek() && (peek().t === ',' || peek().t === ')') ? { k: 'lit', v: null } : level(0)); const y = next(); if (!y) throw err('#ERROR!'); if (y.t === ')') break; if (y.t !== ',') throw err('#ERROR!'); } }
      return { k: 'fn', name: x.v, args };
    }
    throw err('#ERROR!');
  }
  const tree = level(0);
  if (p < tk.length) throw err('#ERROR!');
  return tree;
}
/* The columns a formula reads: [Column] of this sheet and Sheet[Column] of others, so a column that is renamed can be followed. */
export function refsOf(src) { try { return tokens(src).filter(x => x.t === 'col' || x.t === 'ref').map(x => ({ sheet: x.sheet || null, name: x.v })); } catch (e) { return []; } }
/* The formula with the columns and sheets it reads under new names. to: given { sheet, name } (sheet null for this row's own cell), the same with its
   new names, or null to leave it. A formula that cannot be read is left as it is. */
export function renameRefs(src, to) {
  const all = String(src), from = all.match(/^\s*=?/)[0].length, s = all.slice(from);
  let list, out = '', done = 0;
  try { list = tokens(s); } catch (e) { return src; }
  for (const x of list) {
    const now = x.t === 'col' ? to({ sheet: null, name: x.v }) : x.t === 'ref' ? to({ sheet: x.sheet, name: x.v }) : null;
    if (!now) continue;
    out += s.slice(done, x.at) + (x.t === 'col' ? '' : s[x.at] === "'" || !BARE.test(now.sheet) ? "'" + now.sheet + "'" : now.sheet) + '[' + now.name + ']';
    done = x.end;
  }
  return all.slice(0, from) + out + s.slice(done);
}

/* ---------- values ---------- */
const blank = v => v == null || v === '' || (Array.isArray(v) && !v.length) || (isRef(v) && !v.id);
function num(v) {
  if (isErr(v)) throw v;
  if (Array.isArray(v)) v = v[0];
  if (blank(v)) return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (isRef(v)) throw err('#VALUE!');
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v + 'T00:00:00Z') / 864e5 : NaN;      // a date counts in days, so dates can be subtracted
  if (!Number.isNaN(d)) return d;
  const n = Number(String(v).replace(/[$,\s]/g, ''));
  if (Number.isNaN(n)) throw err('#VALUE!');
  return n;
}
function str(v) {
  if (isErr(v)) throw v;
  if (Array.isArray(v)) return v.map(str).join(', ');
  if (blank(v)) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(Math.round(v * 1e10) / 1e10);
  if (isRef(v)) return v.title;
  return String(v);
}
const bool = v => { if (isErr(v)) throw v; if (Array.isArray(v)) v = v[0]; if (typeof v === 'string') { if (/^true$/i.test(v)) return true; if (/^false$/i.test(v) || v === '') return false; throw err('#VALUE!'); } return !!num(v); };
const flat = args => args.flatMap(a => Array.isArray(a) ? a.flat(Infinity) : [a]);
const nums = args => flat(args).filter(v => !isErr(v) && !blank(v) && !isRef(v) && typeof v !== 'boolean' && !Number.isNaN(Number(typeof v === 'number' ? v : String(v).replace(/[$,]/g, '')))).map(num);
function compare(a, b) {                              // Excel's order: numbers, then text (any case), then TRUE/FALSE
  if (Array.isArray(a)) a = a[0]; if (Array.isArray(b)) b = b[0];
  if (blank(a) && blank(b)) return 0;
  if (isRef(a) && isRef(b)) return a.id === b.id ? 0 : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : 1);
  if (isRef(a)) a = a.title; if (isRef(b)) b = b.title;
  const na = typeof a === 'number' || (typeof a === 'string' && a !== '' && !Number.isNaN(Number(a))), nb = typeof b === 'number' || (typeof b === 'string' && b !== '' && !Number.isNaN(Number(b)));
  if (na && nb) return Number(a) - Number(b);
  if (blank(a)) return nb ? -Number(b) || -1 : -1;
  if (blank(b)) return na ? Number(a) || 1 : 1;
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
}
function crit(c) {                                    // a COUNTIF criterion: "Kid", ">3", "<>Done", "B*", 5, or a row
  if (Array.isArray(c)) c = c[0];
  if (isRef(c)) return v => (Array.isArray(v) ? v : [v]).some(x => compare(x, c) === 0 && !blank(x));
  if (typeof c === 'number' || typeof c === 'boolean') return v => compare(v, c) === 0 && !blank(v);
  const s = str(c), m = s.match(/^(<=|>=|<>|=|<|>)?(.*)$/s), op = m[1] || '=', rest = m[2];
  const val = rest !== '' && !Number.isNaN(Number(rest)) ? Number(rest) : rest;
  if ((op === '=' || op === '<>') && typeof val === 'string' && /[*?]/.test(val)) {
    const re = new RegExp('^' + val.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'is');
    return v => re.test(str(v)) === (op === '=');
  }
  if (op === '=') return v => val === '' ? blank(v) : (!blank(v) && compare(v, val) === 0);
  if (op === '<>') return v => val === '' ? !blank(v) : (blank(v) || compare(v, val) !== 0);
  return v => !blank(v) && (typeof val !== 'number' || !Number.isNaN(Number(v))) && ({ '<': x => x < 0, '>': x => x > 0, '<=': x => x <= 0, '>=': x => x >= 0 })[op](compare(v, val));
}
const pairs = (args, from) => { const out = []; for (let i = from; i + 1 < args.length; i += 2) out.push([Array.isArray(args[i]) ? args[i] : [args[i]], crit(args[i + 1])]); return out; };
const hit = (ps, i) => ps.every(([range, test]) => test(range[i]));
/* A number to so many decimals, by its size, so that below zero it goes the same way as above: how is Math.round, ceil or floor. Fifteen digits are what
   a number holds, so 1.1 × 100 is 110 here and not a hair more. */
const round = (n, d, how = Math.round) => { const f = 10 ** d; return Math.sign(n) * how(Number((Math.abs(n) * f).toPrecision(15))) / f; };
function find(a, fold) {                              // FIND and SEARCH: where one text starts in another, looking from the third argument on
  const from = a.length > 2 ? num(a[2]) : 1, i = from < 1 ? -1 : fold(str(a[1])).indexOf(fold(str(a[0])), from - 1);
  if (i < 0) throw err('#VALUE!');
  return i + 1;
}
function substitute([s, old, to, nth]) {              // nth: only that one of them, counted from 1
  const parts = str(s).split(str(old)), n = nth === undefined ? 0 : num(nth);
  if (nth !== undefined && n < 1) throw err('#VALUE!');
  if (!n) return parts.join(str(to));
  return n < parts.length ? parts.slice(0, n).join(str(old)) + str(to) + parts.slice(n).join(str(old)) : str(s);
}
function weekday([date, from = 1]) {                  // from 1: Sunday is 1; 2: Monday is 1; 3: Monday is 0
  const day = new Date(str(date) + 'T00:00:00Z').getUTCDay(), as = { 1: day + 1, 2: (day + 6) % 7 + 1, 3: (day + 6) % 7 }[num(from)];
  if (as === undefined || Number.isNaN(as)) throw err('#VALUE!');
  return as;
}
const fromDays = d => new Date(d * 864e5).toISOString().slice(0, 10);
function text(v, fmt) {                               // a few of Excel's number formats: 0, 0.00, #,##0, $0.00, 0%
  fmt = str(fmt);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) && /[dmy]/i.test(fmt)) { const [y, m, d] = str(v).split('-'); return fmt.replace(/yyyy/i, y).replace(/yy/i, y.slice(2)).replace(/mm/i, m).replace(/dd/i, d); }
  const n = num(v), pct = fmt.includes('%'), dec = (fmt.split('.')[1] || '').replace(/[^0#]/g, '').length, grp = fmt.includes(',');
  const x = Math.abs(pct ? n * 100 : n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grp });
  return (n < 0 && /[1-9]/.test(x) ? '-' : '') + (fmt.trim().startsWith('$') ? '$' : '') + x + (pct ? '%' : '');
}
/* The functions, Excel's names; each takes its arguments already worked out (a whole column comes as a list). The ones that work out only what they need are in LAZY, below. */
const FN = {
  SUM: a => nums(a).reduce((x, y) => x + y, 0),
  AVERAGE: a => { const n = nums(a); if (!n.length) throw err('#DIV/0!'); return n.reduce((x, y) => x + y, 0) / n.length; },
  MIN: a => { const n = nums(a); return n.length ? Math.min(...n) : 0; },
  MAX: a => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  COUNT: a => nums(a).length,
  COUNTA: a => flat(a).filter(v => !blank(v)).length,
  COUNTBLANK: a => flat(a).filter(blank).length,
  COUNTIF: a => (Array.isArray(a[0]) ? a[0] : [a[0]]).filter(crit(a[1])).length,
  COUNTIFS: a => { const ps = pairs(a, 0); return ps.length ? ps[0][0].filter((x, i) => hit(ps, i)).length : 0; },
  SUMIF: a => { const r = Array.isArray(a[0]) ? a[0] : [a[0]], s = a.length > 2 ? (Array.isArray(a[2]) ? a[2] : [a[2]]) : r, t = crit(a[1]); return r.reduce((x, v, i) => x + (t(v) ? (nums([s[i]])[0] || 0) : 0), 0); },
  SUMIFS: a => { const s = Array.isArray(a[0]) ? a[0] : [a[0]], ps = pairs(a, 1); return s.reduce((x, v, i) => x + (hit(ps, i) ? (nums([v])[0] || 0) : 0), 0); },
  AVERAGEIF: a => { const r = Array.isArray(a[0]) ? a[0] : [a[0]], s = a.length > 2 ? a[2] : r, t = crit(a[1]), n = r.map((v, i) => t(v) ? nums([s[i]])[0] : undefined).filter(x => x !== undefined); if (!n.length) throw err('#DIV/0!'); return n.reduce((x, y) => x + y, 0) / n.length; },
  ROUND: a => round(num(a[0]), num(a[1])), ROUNDUP: a => round(num(a[0]), num(a[1]), Math.ceil), ROUNDDOWN: a => round(num(a[0]), num(a[1]), Math.floor),
  ABS: a => Math.abs(num(a[0])), INT: a => Math.floor(num(a[0])), MOD: a => { const d = num(a[1]); if (!d) throw err('#DIV/0!'); return num(a[0]) - d * Math.floor(num(a[0]) / d); }, POWER: a => num(a[0]) ** num(a[1]), SQRT: a => { const n = num(a[0]); if (n < 0) throw err('#NUM!'); return Math.sqrt(n); },
  NOT: a => !bool(a[0]), AND: a => flat(a).every(bool), OR: a => flat(a).some(bool),
  LEN: a => str(a[0]).length, UPPER: a => str(a[0]).toUpperCase(), LOWER: a => str(a[0]).toLowerCase(), TRIM: a => str(a[0]).trim().replace(/\s+/g, ' '),
  PROPER: a => str(a[0]).toLowerCase().replace(/(^|[^a-z'])([a-z])/g, (m, p, c) => p + c.toUpperCase()),
  LEFT: a => str(a[0]).slice(0, a.length > 1 ? num(a[1]) : 1), RIGHT: a => { const s = str(a[0]), n = a.length > 1 ? num(a[1]) : 1; return n ? s.slice(-n) : ''; }, MID: a => str(a[0]).substr(num(a[1]) - 1, num(a[2])),
  CONCAT: a => flat(a).map(str).join(''), CONCATENATE: a => flat(a).map(str).join(''),
  TEXTJOIN: a => flat(a.slice(2)).filter(v => !(bool(a[1]) && blank(v))).map(str).join(str(a[0])),
  SUBSTITUTE: substitute, FIND: a => find(a, s => s), SEARCH: a => find(a, s => s.toLowerCase()),
  TEXT: a => text(a[0], a[1]), VALUE: a => num(a[0]),
  ISBLANK: a => Array.isArray(a[0]) ? !a[0].some(x => !blank(x)) : blank(a[0]), ISNUMBER: a => typeof a[0] === 'number', ISTEXT: a => (typeof a[0] === 'string' && a[0] !== '') || isRef(a[0]),
  TODAY: () => isoDate(new Date()),
  DAYS: a => num(a[0]) - num(a[1]),
  DATE: a => fromDays(Date.UTC(num(a[0]), num(a[1]) - 1, num(a[2])) / 864e5),
  YEAR: a => Number(str(a[0]).slice(0, 4)) || 0, MONTH: a => Number(str(a[0]).slice(5, 7)) || 0, DAY: a => Number(str(a[0]).slice(8, 10)) || 0,
  WEEKDAY: weekday,
  FILTER: a => { const r = Array.isArray(a[0]) ? a[0] : [a[0]], k = Array.isArray(a[1]) ? a[1] : [a[1]]; const out = r.filter((v, i) => bool(k[i])); return out.length || a.length < 3 ? out : a[2]; },
  UNIQUE: a => { const seen = new Set(), out = []; for (const v of flat([a[0]])) { const key = str(v).toLowerCase(); if (!seen.has(key)) { seen.add(key); out.push(v); } } return out; },
  SORT: a => { if (a.length > 1 && num(a[1]) > 1) throw err('#VALUE!'); return [...flat([a[0]])].sort((x, y) => compare(x, y) * (a.length > 2 && num(a[2]) < 0 ? -1 : 1)); },
  XLOOKUP: a => { const look = Array.isArray(a[1]) ? a[1] : [a[1]], back = Array.isArray(a[2]) ? a[2] : [a[2]], i = look.findIndex(v => compare(v, a[0]) === 0 && !blank(v)); if (i < 0) { if (a.length > 3) return a[3]; throw err('#N/A'); } return back[i]; },
  CHOOSE: a => { const i = num(a[0]); if (i < 1 || i >= a.length) throw err('#VALUE!'); return a[i]; },
  ROWS: a => (Array.isArray(a[0]) ? a[0].length : 1),
};

/* The most arguments a function takes, where that is a fixed number: one more is something Excel's reads and this one does not, or a slip. */
const MOST = { COUNTIF: 2, SUMIF: 3, AVERAGEIF: 3, ROUND: 2, ROUNDUP: 2, ROUNDDOWN: 2, ABS: 1, INT: 1, MOD: 2, POWER: 2, SQRT: 1, NOT: 1, LEN: 1, UPPER: 1, LOWER: 1, TRIM: 1, PROPER: 1,
  LEFT: 2, RIGHT: 2, MID: 3, SUBSTITUTE: 4, FIND: 3, SEARCH: 3, TEXT: 2, VALUE: 1, ISBLANK: 1, ISNUMBER: 1, ISTEXT: 1, TODAY: 0, DAYS: 2, DATE: 3, YEAR: 1, MONTH: 1, DAY: 1, WEEKDAY: 2,
  FILTER: 3, UNIQUE: 1, SORT: 3, XLOOKUP: 4, ROWS: 1 };

/* The functions that work out only the arguments they need. A: the arguments as parsed; ev works one out. */
const LAZY = {
  IF: (A, ev) => (bool(ev(A[0])) ? ev(A[1]) : A.length > 2 ? ev(A[2]) : false),
  IFS: (A, ev) => { for (let i = 0; i + 1 < A.length; i += 2) if (bool(ev(A[i]))) return ev(A[i + 1]); throw err('#N/A'); },
  SWITCH: (A, ev) => {
    const v = ev(A[0]);
    for (let i = 1; i + 1 < A.length; i += 2) if (compare(v, ev(A[i])) === 0) return ev(A[i + 1]);
    if (A.length % 2 === 0) return ev(A[A.length - 1]);      // the last one alone is what no match gives
    throw err('#N/A');
  },
  IFERROR: (A, ev) => instead(A, ev, () => true),
  IFNA: (A, ev) => instead(A, ev, e => e.code === '#N/A'),
};
function instead(A, ev, covers) {      // the first argument, or the second when the first came to an error it covers
  try { const v = ev(A[0]); if (isErr(v)) throw v; return v; } catch (e) { if (isErr(e) && covers(e)) return ev(A[1]); throw e; }
}
const OPS = {
  '+': (a, b) => num(a) + num(b),
  '-': (a, b) => num(a) - num(b),
  '*': (a, b) => num(a) * num(b),
  '/': (a, b) => { const d = num(b); if (!d) throw err('#DIV/0!'); return num(a) / d; },
  '^': (a, b) => num(a) ** num(b),
  '&': (a, b) => str(a) + str(b),
  '=': (a, b) => compare(a, b) === 0,
  '<>': (a, b) => compare(a, b) !== 0,
  '<': (a, b) => compare(a, b) < 0,
  '>': (a, b) => compare(a, b) > 0,
  '<=': (a, b) => compare(a, b) <= 0,
  '>=': (a, b) => compare(a, b) >= 0,
};
/* An operator with a list on its left works on each value in it, against the other side or the same place in the other list: FILTER(People[Name], People[Room] = [Room]). & joins the list's text. */
function operate(op, a, b) {
  if (op !== '&' && Array.isArray(a)) return a.map((x, i) => operate(op, x, Array.isArray(b) ? b[i] : b));
  if (isErr(a)) throw a;
  if (isErr(b)) throw b;
  return OPS[op](a, b);
}

/* ---------- working one out ----------
   ctx: { col(name) → this row's value of that column, ref(sheet, name) → that column of another sheet as a list }; either throws an FErr. */
/** @param {object} tree  parse()'s  @param {{ col: (name: string) => CellValue, ref: (sheet: string, name: string) => CellValue }} ctx  @returns {CellValue}  an error is thrown, as an FErr */
export function run(tree, ctx) {
  const ev = n => {
    switch (n.k) {
      case 'lit': return n.v;
      case 'col': return ctx.col(n.name);
      case 'ref': return ctx.ref(n.sheet, n.name);
      case 'neg': return -num(ev(n.a));
      case 'bin': return operate(n.op, ev(n.a), ev(n.b));
      case 'fn': {
        if (Object.hasOwn(LAZY, n.name)) return LAZY[n.name](n.args, ev);
        if (!Object.hasOwn(FN, n.name)) throw err('#NAME?');
        if (n.args.length > MOST[n.name]) throw err('#VALUE!');
        const args = n.args.map(ev);
        for (const x of args) if (isErr(x)) throw x;
        return FN[n.name](args);
      }
    }
    throw err('#ERROR!');
  };
  const v = ev(tree);
  if (isErr(v)) throw v;
  return v;
}
/* A formula's result as a cell shows it: a whole number plainly, others to at most two places, TRUE / FALSE, a list joined with commas. */
export function asText(v) {
  if (isErr(v)) return v.code;
  if (Array.isArray(v)) return v.map(asText).filter(x => x !== '').join(', ');
  if (typeof v === 'number') return Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : String(round(v, 2))) : '#NUM!';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (isRef(v)) return v.title;
  return v == null ? '' : String(v);
}
export { blank, compare, isErr, isRef };
