/* Formulas, as in an Excel table: one formula for a whole column, worked out for each row.
     =[Adults] + [Kids]                                  this row's cells, by column name
     =COUNTIFS(People[Household], [Household], People[Age], "Kid")      a whole column of another sheet, by its name
     =IF([Paid] >= [Cost], "Paid", "Owes " & TEXT([Cost] - [Paid], "$0.00"))
   Numbers, text in "double quotes", TRUE and FALSE; + - * / ^ & = <> < > <= >= and %; and the functions in FN below, which behave as Excel's do.
   A cell that links to rows of another sheet reads as their names. An error shows as Excel shows it: #NAME? for an unknown function or column,
   #VALUE! for a sum of words, #DIV/0!, #REF! for a missing sheet, #CYCLE! for a formula that leads back to itself. */

export class FErr { constructor(code) { this.code = code; } toString() { return this.code; } }
/* A row of a sheet, as a link cell holds it and as a sheet's name column reads: it shows as the row's name, and two of them are equal when they are the same
   row, so =COUNTIF(People[Room], [Room]) counts the people in this very room even if another room has the same name. */
export class Ref { constructor(id, title) { this.id = id; this.title = title == null ? '' : String(title); } toString() { return this.title; } }
const isRef = v => v instanceof Ref;
const err = c => new FErr(c);
const isErr = v => v instanceof FErr;

/* ---------- reading a formula ---------- */
function tokens(src) {
  const out = []; let i = 0;
  const s = String(src).replace(/^\s*=/, '');
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; for (; j < s.length; j++) { if (s[j] === '"' && s[j + 1] === '"') { v += '"'; j++; } else if (s[j] === '"') break; else v += s[j]; } if (j >= s.length) throw err('#ERROR!'); out.push({ t: 'str', v }); i = j + 1; continue; }
    if (ch === '[') { const j = s.indexOf(']', i); if (j < 0) throw err('#ERROR!'); out.push({ t: 'col', v: s.slice(i + 1, j).trim().replace(/^@/, '') }); i = j + 1; continue; }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
    if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const two = s.slice(i, i + 2);
    if (['<>', '<=', '>='].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/^&=<>%(),'.includes(ch)) { out.push({ t: ch === '(' || ch === ')' || ch === ',' ? ch : 'op', v: ch }); i++; continue; }
    if (ch === "'") { const j = s.indexOf("'", i + 1); if (j < 0 || s[j + 1] !== '[') throw err('#ERROR!'); const k = s.indexOf(']', j); out.push({ t: 'ref', sheet: s.slice(i + 1, j), v: s.slice(j + 2, k).trim() }); i = k + 1; continue; }
    const word = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*(?:\s+[A-Za-z0-9_.]+)*/);
    if (word) {
      let w = word[0], after = i + w.length;
      const br = s.indexOf('[', i), par = s.indexOf('(', i);
      if (br >= 0 && /^[A-Za-z_][\w .'&-]*$/.test(s.slice(i, br)) && (par < 0 || br < par) && !/\s/.test(s[br - 1] || 'x') ) {      // Sheet Name[Column]
        const k = s.indexOf(']', br); if (k < 0) throw err('#ERROR!');
        out.push({ t: 'ref', sheet: s.slice(i, br).trim(), v: s.slice(br + 1, k).trim() }); i = k + 1; continue;
      }
      w = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/)[0]; after = i + w.length;
      const up = w.toUpperCase();
      if (up === 'TRUE' || up === 'FALSE') out.push({ t: 'bool', v: up === 'TRUE' });
      else out.push({ t: 'name', v: up });
      i = after; continue;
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
const round = (n, d) => { const f = 10 ** (d || 0); return Math.round((n + Number.EPSILON) * f) / f; };
const today = () => new Date().toISOString().slice(0, 10);
const fromDays = d => new Date(d * 864e5).toISOString().slice(0, 10);
function text(v, fmt) {                               // a few of Excel's number formats: 0, 0.00, #,##0, $0.00, 0%
  fmt = str(fmt);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) && /[dmy]/i.test(fmt)) { const [y, m, d] = str(v).split('-'); return fmt.replace(/yyyy/i, y).replace(/yy/i, y.slice(2)).replace(/mm/i, m).replace(/dd/i, d); }
  const n = num(v), pct = fmt.includes('%'), dec = (fmt.split('.')[1] || '').replace(/[^0#]/g, '').length, grp = fmt.includes(',');
  const x = (pct ? n * 100 : n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grp });
  return (fmt.trim().startsWith('$') ? '$' : '') + x + (pct ? '%' : '');
}
/* The functions, Excel's names; each takes its arguments already worked out (a whole column comes as a list). IF, IFERROR, AND, OR are lazy below. */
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
  ROUND: a => round(num(a[0]), num(a[1])), ROUNDUP: a => { const f = 10 ** num(a[1] || 0); return Math.ceil(num(a[0]) * f) / f; }, ROUNDDOWN: a => { const f = 10 ** num(a[1] || 0); return Math.floor(num(a[0]) * f) / f; },
  ABS: a => Math.abs(num(a[0])), INT: a => Math.floor(num(a[0])), MOD: a => { const d = num(a[1]); if (!d) throw err('#DIV/0!'); return num(a[0]) - d * Math.floor(num(a[0]) / d); }, POWER: a => num(a[0]) ** num(a[1]), SQRT: a => Math.sqrt(num(a[0])),
  NOT: a => !bool(a[0]),
  LEN: a => str(a[0]).length, UPPER: a => str(a[0]).toUpperCase(), LOWER: a => str(a[0]).toLowerCase(), TRIM: a => str(a[0]).trim().replace(/\s+/g, ' '),
  PROPER: a => str(a[0]).toLowerCase().replace(/(^|[^a-z'])([a-z])/g, (m, p, c) => p + c.toUpperCase()),
  LEFT: a => str(a[0]).slice(0, a.length > 1 ? num(a[1]) : 1), RIGHT: a => { const s = str(a[0]), n = a.length > 1 ? num(a[1]) : 1; return n ? s.slice(-n) : ''; }, MID: a => str(a[0]).substr(num(a[1]) - 1, num(a[2])),
  CONCAT: a => flat(a).map(str).join(''), CONCATENATE: a => flat(a).map(str).join(''),
  TEXTJOIN: a => flat(a.slice(2)).filter(v => !(bool(a[1]) && blank(v))).map(str).join(str(a[0])),
  SUBSTITUTE: a => str(a[0]).split(str(a[1])).join(str(a[2])), FIND: a => { const i = str(a[1]).indexOf(str(a[0])); if (i < 0) throw err('#VALUE!'); return i + 1; },
  SEARCH: a => { const i = str(a[1]).toLowerCase().indexOf(str(a[0]).toLowerCase()); if (i < 0) throw err('#VALUE!'); return i + 1; },
  TEXT: a => text(a[0], a[1]), VALUE: a => num(a[0]),
  ISBLANK: a => Array.isArray(a[0]) ? !a[0].some(x => !blank(x)) : blank(a[0]), ISNUMBER: a => typeof a[0] === 'number', ISTEXT: a => (typeof a[0] === 'string' && a[0] !== '') || isRef(a[0]),
  TODAY: () => today(),
  DAYS: a => num(a[0]) - num(a[1]),
  DATE: a => fromDays(Date.UTC(num(a[0]), num(a[1]) - 1, num(a[2])) / 864e5),
  YEAR: a => Number(str(a[0]).slice(0, 4)) || 0, MONTH: a => Number(str(a[0]).slice(5, 7)) || 0, DAY: a => Number(str(a[0]).slice(8, 10)) || 0,
  WEEKDAY: a => new Date(str(a[0]) + 'T00:00:00Z').getUTCDay() + 1,
  FILTER: a => { const r = Array.isArray(a[0]) ? a[0] : [a[0]], k = Array.isArray(a[1]) ? a[1] : [a[1]]; const out = r.filter((v, i) => bool(k[i])); return out; },
  UNIQUE: a => { const seen = new Set(), out = []; for (const v of flat([a[0]])) { const key = str(v).toLowerCase(); if (!seen.has(key)) { seen.add(key); out.push(v); } } return out; },
  SORT: a => [...flat([a[0]])].sort((x, y) => compare(x, y) * (a.length > 2 && num(a[2]) < 0 ? -1 : 1)),
  XLOOKUP: a => { const look = Array.isArray(a[1]) ? a[1] : [a[1]], back = Array.isArray(a[2]) ? a[2] : [a[2]], i = look.findIndex(v => compare(v, a[0]) === 0 && !blank(v)); if (i < 0) { if (a.length > 3) return a[3]; throw err('#N/A'); } return back[i]; },
  CHOOSE: a => { const i = num(a[0]); if (i < 1 || i >= a.length) throw err('#VALUE!'); return a[i]; },
  ROWS: a => (Array.isArray(a[0]) ? a[0].length : 1),
};
const LAZY = new Set(['IF', 'IFERROR', 'IFS', 'AND', 'OR', 'IFNA', 'SWITCH']);
export const FUNCTIONS = Object.keys(FN).concat([...LAZY]).sort();

/* ---------- working one out ----------
   ctx: { col(name) → this row's value of that column, ref(sheet, name) → that column of another sheet as a list }; either throws an FErr. */
export function run(tree, ctx) {
  const ev = n => {
    switch (n.k) {
      case 'lit': return n.v;
      case 'col': return ctx.col(n.name);
      case 'ref': return ctx.ref(n.sheet, n.name);
      case 'neg': return -num(ev(n.a));
      case 'bin': {
        const a = ev(n.a), b = ev(n.b);
        if (Array.isArray(a) && Array.isArray(b) && n.op !== '&') return a.map((x, i) => run({ k: 'bin', op: n.op, a: { k: 'lit', v: x }, b: { k: 'lit', v: b[i] } }, ctx));      // FILTER(People[Name], People[Room] = [Room])
        if (Array.isArray(a) && !['&'].includes(n.op)) return a.map(x => run({ k: 'bin', op: n.op, a: { k: 'lit', v: x }, b: { k: 'lit', v: b } }, ctx));
        if (isErr(a)) throw a; if (isErr(b)) throw b;
        switch (n.op) {
          case '+': return num(a) + num(b);
          case '-': return num(a) - num(b);
          case '*': return num(a) * num(b);
          case '/': { const d = num(b); if (!d) throw err('#DIV/0!'); return num(a) / d; }
          case '^': return num(a) ** num(b);
          case '&': return str(a) + str(b);
          case '=': return compare(a, b) === 0;
          case '<>': return compare(a, b) !== 0;
          case '<': return compare(a, b) < 0;
          case '>': return compare(a, b) > 0;
          case '<=': return compare(a, b) <= 0;
          case '>=': return compare(a, b) >= 0;
        }
        throw err('#ERROR!');
      }
      case 'fn': {
        const name = n.name, A = n.args;
        if (name === 'IF') return bool(ev(A[0])) ? ev(A[1]) : (A.length > 2 ? ev(A[2]) : false);
        if (name === 'IFS') { for (let i = 0; i + 1 < A.length; i += 2) if (bool(ev(A[i]))) return ev(A[i + 1]); throw err('#N/A'); }
        if (name === 'SWITCH') { const v = ev(A[0]); for (let i = 1; i + 1 < A.length; i += 2) if (compare(v, ev(A[i])) === 0) return ev(A[i + 1]); if (A.length % 2 === 0) return ev(A[A.length - 1]); throw err('#N/A'); }
        if (name === 'IFERROR' || name === 'IFNA') { try { const v = ev(A[0]); if (isErr(v)) throw v; return v; } catch (e) { if (isErr(e) && (name === 'IFERROR' || e.code === '#N/A')) return ev(A[1]); throw e; } }
        if (name === 'AND') return flat(A.map(ev)).every(bool);
        if (name === 'OR') return flat(A.map(ev)).some(bool);
        const f = FN[name];
        if (!f) throw err('#NAME?');
        const args = A.map(ev);
        for (const x of args) if (isErr(x)) throw x;
        return f(args);
      }
    }
    throw err('#ERROR!');
  };
  return ev(tree);
}
/* A formula's result as a cell shows it: a whole number plainly, others to at most two places, TRUE / FALSE, a list joined with commas. */
export function shown(v) {
  if (isErr(v)) return v.code;
  if (Array.isArray(v)) return v.map(shown).filter(x => x !== '').join(', ');
  if (typeof v === 'number') return Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : String(round(v, 2))) : '#NUM!';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (isRef(v)) return v.title;
  return v == null ? '' : String(v);
}
export { isErr, isRef };
