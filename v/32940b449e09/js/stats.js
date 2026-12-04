/* The figures one event adds up to (planStats: progress, who carries what, checklists, money, sheets) and how far off it is (whenText).
   Read by the Overview, the events across the app, and the list of events. */
import { W, X } from './state.js';
import { led, ownersOf } from './indexing.js';
import { today } from './format.js';
import { allEntries, allItems, entryOf, isDoing, isDone, lead, lightName, moneyTotals, real } from './rows.js';
import { STOPLIGHT } from './model.js';
/* ---------- one event, added up (reads whichever event is the current index) ---------- */
export function planStats(lite) {      // lite: without the pass over every person
  const ents = allEntries().filter(real), its = allItems().filter(i => !entryOf(i) || real(entryOf(i))), td = today();
  const sec = new Map(X.secs.map(s => [s.key, { key: s.key, label: s.label, long: s.long || s.label, n: 0, done: 0, doing: 0, entries: 0, led: 0 }]));
  const stat = new Map(STOPLIGHT.map(s => [s.name, { name: s.name, n: 0 }]));
  const m = moneyTotals(), st = { entries: ents.length, items: its.length, rows: ents.length, done: 0, doing: 0, led: 0, covered: 0, cost: m.spent, planned: m.planned, overdue: 0 };
  for (const e of ents) {      // only a day's or a list's rows have a status; their line items do not (Dec 3)
    const s = sec.get(e.sec), d = isDone(e), u = !d && isDoing(e);
    if (d) st.done++; else if (u) st.doing++;
    stat.get(lightName(e.status)).n++;
    if (s) { s.n++; s.entries++; if (d) s.done++; else if (u) s.doing++; }
    if (led(lead(e))) { st.led++; if (s) s.led++; }
    if (e.due && e.due < td && !d) st.overdue++;
  }
  for (const i of its) if (lead(i, entryOf(i)).how !== 'none') st.covered++;
  st.secs = [...sec.values()]; st.statuses = [...stat.values()].filter(s => s.n);
  st.byPerson = new Map(); st.people = [];
  if (!lite) for (const name of X.names) { const s = personSummary(name); st.byPerson.set(name, s.stats); st.people.push({ name, lead: s.lead, done: s.done, help: s.help, follow: s.follow }); }
  st.first = (X.secs.find(s => s.date) || {}).date || ''; st.last = (X.secs.filter(s => s.date).pop() || {}).date || '';
  st.days = st.first ? Math.round((Date.parse(st.first) - Date.parse(td)) / 864e5) : null;
  return st;
}
export const whenText = st => st.days == null ? '' : st.days > 1 ? 'In ' + st.days + ' days' : st.days === 1 ? 'Tomorrow' : st.days === 0 ? 'Today' : st.last && st.last >= today() ? 'Under way' : 'Past';
/* One person in figures: the rows they lead, how many of those are done, what they help on, and what follows their lead. stats: the rows themselves. */
export const personSummary = name => { const p = personStats(name); return { lead: p.entries.length + p.items.length, done: p.entries.filter(isDone).length, help: p.helping.length + p.viaGroups.length, follow: p.following, stats: p }; };
export function personStats(name) {
  const st = { entries: [], items: [], following: 0, helping: [], viaGroups: [] }, mine = X.memberOf.get(name) || [];
  const look = (c, r, parent) => {
    const l = lead(r, parent);
    if (ownersOf(r).includes(name)) (c === 'entries' ? st.entries : st.items).push(r);
    else if ((r.helpers || []).includes(name)) st.helping.push([c, r, W().Helper]);
    else { const g = ownersOf(r).concat(r.helpers || []).find(x => mine.includes(x)); if (g) st.viaGroups.push([c, r, g]); else if (l.how === 'via' && l.who.some(w => w === name || mine.includes(w))) st.following++; }
  };
  for (const e of allEntries().filter(real)) look('entries', e);
  for (const i of allItems()) look('items', i, entryOf(i));
  return st;
}
