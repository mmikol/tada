/* The headings of the side list and what is under each: the app's own (Schedule, Sheets, People, Records, More) and the sections an event adds,
   which hold lists and sheets. What changes one saves it and answers { id }, its name, or { why } when it did nothing. */
import { X } from '../base/state.js';
import { isList } from '../base/model.js';
import { copy, same } from '../shared/rules.js';
import { listOf, nameFault } from '../edit/structure.js';
import { putCfg, saveCfg } from '../edit/write.js';

const plain = o => Object.assign(Object.create(null), o);      // a name typed by someone ("constructor", "toString") is never mistaken for one of these
/* The app's own headings: the key a list's or a sheet's settings store (nav), kept from its first name, and what it is called now. */
const HEADS = plain({ Plan: 'Schedule', Tables: 'Sheets', 'Follow up': 'People', Records: 'Records', More: 'More' });
/* Every name one of those has had. "Tables", "Sheets" and "Lists" are one key: under it a list shows under Lists and a sheet under Sheets. */
const HEAD_OF = plain({ plan: 'Tables', schedule: 'Tables', tables: 'Tables', sheets: 'Tables', lists: 'Tables', 'follow up': 'Follow up', people: 'Follow up', records: 'Records', more: 'More', event: 'More', template: 'More' });
const headKey = name => { const k = String(name || '').trim(); return HEAD_OF[k.toLowerCase()] || k; };
const placed = cfg => cfg.sections.filter(s => s.kind !== 'day').concat(cfg.tables);      // what can be under a heading: the lists and the sheets
/* The event's own sections, in the order they were made: those added from the side list (navHeads), then any a list's or a sheet's settings name.
   One section whatever the case it is written in ("Vendors", "vendors"), under the spelling it was first given. */
export function ownHeads() {
  const out = [];
  for (const n of X.cfg.navHeads.concat(X.cfg.tables.concat(X.cfg.sections).map(x => x.nav || ''))) { const k = headKey(n); if (k && !(k in HEADS) && !out.some(h => same(h, k))) out.push(k); }
  return out;
}
/* The heading a list or a sheet is under, by its key. */
export function navHead(x) { const k = headKey(x.nav) || 'Tables'; return k in HEADS ? k : ownHeads().find(h => same(h, k)) || k; }
/* What a heading holds: lists (the event's own, then those made as sheets of lines), and sheets. The people's sheet is the People page. */
export function underHead(h) {
  const on = placed(X.cfg).filter(x => navHead(x) === h), line = x => !x.fields || isList(x);
  return { lists: on.filter(line), sheets: on.filter(x => !line(x) && x.id !== X.cfg.peopleSheet) };
}
/* What is wrong with a name for a section ('' when nothing is): none given, a heading of the app's own, or another section's. skip: the one renamed. */
const headFault = (name, skip) => HEAD_OF[name.toLowerCase()] ? '“' + name + '” is already in use.' : nameFault(ownHeads(), name, skip);

export function addHead(name) {
  const why = headFault(name);
  if (why) return { why };
  saveCfg('Added the section ' + name, () => putCfg({ navHeads: X.cfg.navHeads.concat([name]) }));
  return { id: name };
}
/* Every list and sheet under a section put under another (to: its key; none: back to Lists or Sheets), and the saved list of sections changed with them. */
function moveAll(from, to, navHeads, say) {
  const L = listOf('sections'), tables = copy(X.cfg.tables);
  for (const x of placed({ sections: L.list, tables })) if (navHead(x) === from) { if (to) x.nav = to; else delete x.nav; }
  saveCfg(say, () => { L.save(L.list); putCfg({ tables, navHeads }); });
}
export function renameHead(was, name) {
  if (name === was) return { id: was };
  const why = headFault(name, was);
  if (why) return { why };
  moveAll(was, name, X.cfg.navHeads.map(h => same(h, was) ? name : h), 'Renamed the section ' + was + ' to ' + name);
  return { id: name };
}
/* A section deleted: nothing in it is, its lists go to Lists and its sheets to Sheets. */
export function removeHead(name) { moveAll(name, '', X.cfg.navHeads.filter(h => !same(h, name)), 'Deleted the section ' + name); }
/* A list or a sheet moved under another heading (head: its key). what: 'sec', a list by its key; 'tbl', a sheet or a list by its id. */
export function moveUnder(what, id, head) {
  const L = listOf('sections'), tables = copy(X.cfg.tables), x = what === 'sec' ? L.list.find(s => s.key === id) : tables.find(t => t.id === id);
  if (!x) return;
  if (head === 'Tables') delete x.nav; else x.nav = head;
  saveCfg('Moved ' + (x.label || x.name) + ' to ' + headName(head, what === 'sec' || isList(x)), () => { if (what === 'sec') L.save(L.list); else putCfg({ tables }); });
}
/* A heading as the page shows it; Tables is Lists to a list and Sheets to a sheet. */
export const headName = (key, list) => key === 'Tables' && list ? 'Lists' : HEADS[key] || key;
