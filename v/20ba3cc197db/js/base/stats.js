/* The figures one event adds up to (planStats: progress, who carries what, lists, money, sheets) and how far off it is (whenText).
   Read by the Overview, the events across the app, and the list of events. */
import { W, X } from './state.js';
import { led, ownersOf } from './indexing.js';
import { today } from './format.js';
import { allEntries, isDoing, isDone, lead, hasTitle } from './rows.js';
import { ALL_LISTS } from './model.js';
import { hasName, namesIn, whoseCols } from './sheets.js';
import { rowList } from './lists.js';
import { moneyOf } from './calc.js';
/* The event's money: what its sheets have spent and planned, and what they have coming in. */
function moneyTotals() {
  const m = { spent: 0, planned: 0, in: 0 };
  for (const t of X.cfg.tables) { const s = moneyOf(t, X.byTable.get(t.id)); for (const k in m) m[k] += s[k]; }
  return m;
}
/* ---------- one event, added up (reads whichever event is the current index) ---------- */
/** An event in figures: its entries, how many are done, under way and led by someone; its money; the first and last dated day and how many days off
 *  the first is (null with none); and what each person has (personSummary), when asked for.
 *  @typedef {{ entries: number, done: number, doing: number, led: number, cost: number, planned: number, income: number, people: object[], first: string, last: string, days: number|null }} Stats */
/** @param {{ people?: boolean }} [o]  people: with what each person has, which takes a pass over every row for each  @returns {Stats} */
export function planStats({ people = false } = {}) {
  const ents = allEntries().filter(hasTitle), dated = X.secs.filter(s => s.date), m = moneyTotals(), first = (dated[0] || {}).date || '';
  return {
    entries: ents.length, done: ents.filter(isDone).length, doing: ents.filter(e => !isDone(e) && isDoing(e)).length, led: ents.filter(e => led(lead(e))).length,
    cost: m.spent, planned: m.planned, income: m.in,
    people: people ? X.names.map(name => Object.assign({ name }, personSummary(name))) : [],
    first, last: (dated[dated.length - 1] || {}).date || '', days: first ? Math.round((Date.parse(first) - Date.parse(today())) / 864e5) : null,
  };
}
export const whenText = st => st.days == null ? '' : st.days > 1 ? 'In ' + st.days + ' days' : st.days === 1 ? 'Tomorrow' : st.days === 0 ? 'Today' : st.last && st.last >= today() ? 'Under way' : 'Past';
/* Each sheet whose rows are somebody's, with its columns that say so and its rows. The sheet everyone is kept in is nobody's work. */
function sheetRoles() {
  const out = [];
  for (const t of X.cfg.tables) {
    if (t.id === X.cfg.peopleSheet) continue;
    const { dri, help } = whoseCols(t);
    if (dri.length || help.length) out.push({ t, dri, help, rows: X.byTable.get(t.id).filter(r => hasName(t, r)) });
  }
  return out;
}
const namedIn = (cols, r, name) => cols.some(f => namesIn(r, f).includes(name));
/* What a person has, by the kind of thing it is: the entries they lead, their sheet rows on each list, and their sheet rows on none. Each
   is one thing they have; together they are what the person carries. */
function partsOf(p) {
  const n = { entries: p.entries.length, rows: p.rows.length };
  for (const [k] of ALL_LISTS) n[k] = 0;
  for (const { t, r } of p.rows) { const l = rowList(t, r); if (l) { n[l]++; n.rows--; } }      // a sheet row on a list counts as on that list
  return n;
}
/* The money on what a person has: each of their sheet rows' money (what is paid, or what is planned when that is more). */
const moneyOn = p => p.rows.reduce((a, { t, r }) => { const m = moneyOf(t, [r]); return a + Math.max(m.spent, m.planned); }, 0);
/* One person in figures: what they have (lead, and parts: the same by kind), how many of the entries they lead are done, and what they help on.
   stats: the rows themselves. */
export const personSummary = name => {
  const p = personStats(name), parts = partsOf(p);
  return { lead: Object.values(parts).reduce((a, b) => a + b, 0), parts, money: moneyOn(p), entriesLed: p.entries.length, done: p.entries.filter(x => isDone(x.r)).length, help: p.helping.length + p.viaGroups.length + p.rowHelps.length, stats: p };
};
/** One thing a person has or helps on: a schedule row (c 'entries') or a sheet's (c 'rows', with its sheet t). why: what they are on it, in the
 *  event's words, or the group it came through; '' when it is theirs.
 *  @typedef {{ c: 'entries'|'rows', r: object, t?: import('./model.js').Sheet, why: string }} Held */
/** What a person leads on the schedule (entries) and on sheets (rows), and what they help on: by name (helping, rowHelps) and through a group.
 *  @returns {{ entries: Held[], rows: Held[], helping: Held[], rowHelps: Held[], viaGroups: Held[] }} */
export function personStats(name) {
  const st = { entries: [], rows: [], rowHelps: [], helping: [], viaGroups: [] }, mine = X.memberOf.get(name) || [];
  for (const r of allEntries().filter(hasTitle)) {
    const c = 'entries', own = ownersOf(r), helpers = r.helpers || [], crew = r.crew || [], group = own.concat(helpers, crew).find(x => mine.includes(x));
    if (own.includes(name)) st.entries.push({ c, r, why: '' });
    else if (helpers.includes(name)) st.helping.push({ c, r, why: W().Helper });
    else if (crew.includes(name)) st.helping.push({ c, r, why: W().Crew });
    else if (group) st.viaGroups.push({ c, r, why: group });
  }
  for (const role of sheetRoles()) for (const r of role.rows) {
    if (namedIn(role.dri, r, name)) st.rows.push({ c: 'rows', r, t: role.t, why: '' });
    else if (namedIn(role.help, r, name)) st.rowHelps.push({ c: 'rows', r, t: role.t, why: W().Helper });
  }
  return st;
}
