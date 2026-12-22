/* TODO, Shop, Pack and the Run of show: which rows of which sheets are on them, each row as a line, what ticking it off sets, and the lines in order (by stage, by
   store, by person). Rows are changed on their sheets; a list shows them (listpage.js), prints them (print.js) and counts them (stats.js). */
import { X } from './state.js';
import { titleField } from './indexing.js';
import { lettersOnly } from './format.js';
import { rowTitle } from './rows.js';
import { LISTS, STOPLIGHT, dayLong } from './model.js';
import { called, fieldText, hasName, namesIn, whoseCols } from './sheets.js';
import { fieldByName, plainOf } from './calc.js';
import { refsOf } from './formula.js';
import { same, byText } from '../shared/rules.js';
/* ---------- which list a row is on ----------
   A dropdown column with "Puts its row on TODO, Shop or Pack" (in its More) puts each row on the list its answer names: TODO, Shop or Pack,
   the start of one, or Shopping or Bring, their names before. A task with a Day or a When is on the Run of show, not on TODO (listOf). */
const listCol = t => t.fields.find(f => f.type === 'choice' && f.lists) || null;
function listNamed(v) {
  const s = lettersOnly(v), l = s && LISTS.find(([k, name]) => s === k || s === lettersOnly(name) || (s.length > 2 && lettersOnly(name).startsWith(s)));
  return l ? l[0] : '';
}
const listOf = (named, r, { when, day }) => named === 'todo' && ((when && r[when.key]) || (day && r[day.key])) ? 'run' : named, namedFor = k => k === 'run' ? 'todo' : k;      // namedFor: what a row's dropdown names to be on that list
export const rowList = (t, r) => { const c = lineCols(t); return c ? listOf(listNamed(r[c.lc.key]), r, c.as) : ''; };
/* What ticking a row off on a list sets, from its sheet's own columns: a dropdown whose choices hold a status the event counts as done (GTG) is set
   to it, and back to what it held, or its first choice not done, when unticked; on a sheet made as a list, its tick box column. null: nothing to tick. */
const skipped = v => !!(X.cfg.oldStatuses.find(s => s.name === v) || {}).skip;      // an older event's Not needed: done, but not done by anyone
const doneStatus = v => !!(X.status.get(v) || {}).done, DONE = STOPLIGHT.filter(s => s.done).flatMap(s => [s.name].concat(s.was || []));      // GTG before another done choice (Not needed)
export function doneCol(t) {
  for (const f of t.fields) if (f.type === 'choice' && !f.lists) { const o = f.options || [], on = o.find(x => DONE.includes(x)) || o.find(x => doneStatus(x) && !skipped(x)); if (on) return { f, on, off: o.find(x => !doneStatus(x)) || '' }; }
  const c = t.list && t.fields.find(f => f.type === 'check');
  return c ? { f: c, on: true, off: false } : null;
}
const isTicked = (d, r) => !!d && (d.f.type === 'check' ? !!r[d.f.key] : doneStatus(r[d.f.key]));
export const untickTo = (d, was) => d.f.type === 'check' || was === undefined || doneStatus(was) ? d.off : was;
/* ---------- a row as a line ---------- */
/* The columns whose names make them one of a line's own fields: [field, the names, the types it may be]. */
const AS_LINE = [['qty', ['quantity', 'qty', 'amount'], ['number', 'formula']], ['unit', ['unit'], null], ['where', ['store', 'where'], null], ['cost', ['cost', 'total cost', 'price', 'total'], ['money', 'formula']], ['notes', ['notes', 'note'], null], ['when', ['when', 'stage', 'phase'], ['choice', 'text']], ['day', ['day', 'date'], ['date']], ['at', ['time', 'at', 'start'], ['time']]];
/* A sheet's columns as a list's line reads them: its list column, who has it and who helps, ticking it off, and the line's fields. */
function lineCols(t) {
  const lc = listCol(t);
  if (!lc || t.id === X.cfg.peopleSheet) return null;
  const { dri, help } = whoseCols(t), dc = doneCol(t), used = new Set([titleField(t), lc, ...dri, ...help].concat(dc ? [dc.f] : [])), as = {};
  for (const [p, words, types] of AS_LINE) { const f = t.fields.find(x => !used.has(x) && called(x, ...words) && (!types || types.includes(x.type))); if (f) { as[p] = f; used.add(f); } }
  let qin = as.qty && as.qty.type === 'number' ? as.qty : null;      // what is typed to change a line's quantity: its own number, or the number its formula is worked out from (How many)
  for (const f of Object.values(as)) if (f.type === 'formula') for (const ref of refsOf(f.formula || '')) {      // what a line's quantity is worked out from (How many, Per event) is not listed again
    const x = !ref.sheet || same(ref.sheet, t.name) ? fieldByName(t, ref.name) : null;
    if (x && x !== titleField(t)) used.add(x);
    if (f === as.qty && x && x.type === 'number' && !qin) qin = x;
  }
  const then = t.fields.find(f => f.type === 'check' && /^[a-z]+>[a-z]+$/.test(f.then || '')) || null;      // a tick box column that ticks off, on a second list, what is done on the first (shopped, then packed)
  if (then) used.add(then);
  return { lc, dri, help, dc, used, as, qin, then };
}
/* The sheet a line typed on a list is added to: of the sheets that can put a row on it (and that have a When column, for a line with one), the one
   with the most rows on it now; and the answer that does. */
export function listHome(k, when) {
  let best = null;
  for (const t of X.cfg.tables) {
    const c = lineCols(t), opt = c && (c.lc.options || []).find(o => listNamed(o) === namedFor(k));
    if (!opt || (when ? !c.as.when : k === 'run' && !c.as.day)) continue;
    const n = X.byTable.get(t.id).filter(r => listNamed(r[c.lc.key]) === namedFor(k)).length;
    if (!best || n > best.n) best = { t, c, opt, n };
  }
  return best;
}
/** A row as a list shows and prints it.
    @typedef {object} Line
    @property {import('./model.js').Sheet} t  its sheet, and r, the row there
    @property {import('./model.js').SheetRow} r
    @property {string} list  the list it is on: 'todo', 'shopping', 'bring' or 'run' (model.js ALL_LISTS)
    @property {string} [from]  on a second list only: the list it was done on first. Without it, this is the row's own list, so a count of rows leaves out the lines that have it
    @property {{f: import('./model.js').Field, on: any, off: any}|null} tick  what ticking it off sets (doneCol); null: nothing to tick
    @property {boolean} done
    @property {string} title
    @property {string[]} who  who has it, and help, who helps: people or groups
    @property {string[]} help
    @property {number|string|null} qty  a number, or a formula's answer (its error code when it has one)
    @property {string} unit
    @property {string} where  the store
    @property {number} cost
    @property {string} notes
    @property {string} when  its stage, or ''
    @property {string} day  a date, or ''
    @property {string} at  a time, or ''
    @property {string} more  the rest of the row, as text
    @property {import('./model.js').Field|null} qtyCol  the columns its quantity (the number a formula is worked out from), unit and store are typed into
    @property {import('./model.js').Field|null} unitCol
    @property {import('./model.js').Field|null} whereCol */
/** The lines on a list, or with no list named on any. @param {string} [k] @returns {Line[]} */
export function sheetLines(k) {
  const out = [];
  for (const t of X.cfg.tables) {
    const cols = lineCols(t);
    if (!cols) continue;
    const { lc, dri, help, dc, used, as, qin, then } = cols, [from, to] = then ? then.then.split('>') : [];
    const rest = t.fields.filter(f => !used.has(f) && f.type !== 'photo');
    for (const r of X.byTable.get(t.id)) {
      const own = listOf(listNamed(r[lc.key]), r, as);
      if (!own || !hasName(t, r)) continue;
      const on = [own].concat(then && own === from && isTicked(dc, r) ? [to] : []).filter(l => !k || l === k);      // done on its own list (shopped): on the next too, and still on its own
      if (!on.length) continue;
      const val = f => f ? plainOf(t, r, f) : null, text = f => String(val(f) == null ? '' : val(f)).trim(), names = fs => [...new Set(fs.flatMap(f => namesIn(r, f)))];
      const line = { t, r, qtyCol: qin, unitCol: as.unit || null, whereCol: as.where || null, title: rowTitle(t, r), who: names(dri), help: names(help), qty: val(as.qty), unit: text(as.unit), where: text(as.where), cost: Number(val(as.cost)) || 0, notes: text(as.notes), when: text(as.when), day: as.day ? String(r[as.day.key] || '') : '', at: as.at ? String(r[as.at.key] || '') : '',
        more: rest.map(f => f.type === 'check' ? (r[f.key] ? f.label : '') : fieldText(f, f.type === 'formula' ? plainOf(t, r, f) : r[f.key])).filter(Boolean).join(', ') };
      for (const list of on) out.push(Object.assign({}, line, list === own ? { list, tick: dc, done: isTicked(dc, r) } : { list, from: own, tick: { f: then, on: true, off: false }, done: !!r[then.key] }));
    }
  }
  return out;
}
/* ---------- the lines in order ---------- */
/* The Run of show's stages (Day before, Day of, During): the answers of the When column (or Stage, or Phase) of the sheets that put tasks on a list, in their
   order, then any other a line says. */
export function stagesOf(lines = []) {
  const out = [];
  for (const t of X.cfg.tables) {
    const c = lineCols(t), f = c && c.as.when;
    if (!f || !(c.lc.options || []).some(o => listNamed(o) === 'todo')) continue;
    for (const v of f.type === 'choice' ? f.options || [] : []) if (v && !out.includes(v)) out.push(v);
  }
  for (const l of lines) if (l.when && !out.includes(l.when)) out.push(l.when);
  return out;
}
/* Whether the event has a Run of show: a sheet that puts tasks on a list has a When or a Day. */
export const hasRun = () => !!(listHome('run', true) || listHome('run'));
/* The Run of show's lines in parts, the earliest day first: one for each When, and one for each day's lines that have none. { name, when, day, ls } */
export function runParts(lines) {
  const days = [...new Set(lines.filter(l => !l.when).map(l => l.day))], first = p => p.ls.map(l => l.day).filter(Boolean).sort()[0] || '~';
  return stagesOf(lines).map(s => ({ name: s, when: s, day: '', ls: lines.filter(l => l.when === s) }))
    .concat(days.map(d => ({ name: dayLong(d), when: '', day: d, ls: lines.filter(l => !l.when && l.day === d) }))).sort((a, b) => first(a).localeCompare(first(b)));
}
/* Shop's stores, from what its lines say (their Store, or Where): [key, name], A–Z, and the lines that name none last, as Anywhere. */
export const NO_STORE = '~none';
export const storeKey = l => String(l.where || '').trim().toLowerCase() || NO_STORE;
export function storesIn(lines) {
  const m = new Map();
  for (const l of lines) { const k = storeKey(l); if (!m.has(k)) m.set(k, k === NO_STORE ? 'Anywhere' : String(l.where).trim()); }
  return [...m].sort((a, b) => (a[0] === NO_STORE) - (b[0] === NO_STORE) || byText(a[1], b[1]));
}
export const atStore = (lines, k) => k && lines.some(l => storeKey(l) === k) ? lines.filter(l => storeKey(l) === k) : lines;      // a store no line names any more: every store
/* Whether a list's sheet row is a person's: they have it or help on it, by name or through a group they are in. */
export const rowIsMine = (l, name) => { const g = X.memberOf.get(name) || [], me = x => x === name || g.includes(x); return l.who.some(me) || l.help.some(me); };
/* A list's sheet rows by who has them, each person's A–Z: a row two people have is under both, and the rows nobody has yet come last, under none. */
export function byPerson(rows, none) {
  const by = new Map();
  for (const l of rows) for (const n of l.who.length ? l.who : [none]) { if (!by.has(n)) by.set(n, []); by.get(n).push(l); }
  for (const l of by.values()) l.sort(byLine);
  return [...by].sort((a, b) => (a[0] === none) - (b[0] === none) || byText(a[0], b[0]));
}
export const byLine = (a, b) => byText(a.title, b.title);
