/* One event's documents, indexed, and the rules read from that index: who has a row, where a status sits, what a sheet holds in money,
   how an amount is typed. Pure: no DOM, no network, nothing runs on load, so the unit tests import it. */
import { FINISH, FORMAT, NOBODY, STOPLIGHT, WORDS, pluralOf } from './model.js';
import { hasNew, revertedView } from './revert.js';
const cap1 = w => w.charAt(0).toUpperCase() + w.slice(1);
export function wordsOf(cfg) {                                // what this event calls things, in the forms the screens need
  const w = {};
  for (const k of Object.keys(WORDS)) w[k] = String((cfg && cfg.words && cfg.words[k]) || '').replace(/[<>]/g, '').trim().slice(0, 24) || WORDS[k];
  const fin = FINISH;
  return { Done: fin, done: fin === fin.toUpperCase() ? fin : fin.toLowerCase(), crew: w.crew, owner: w.owner, helper: w.helper, helpers: pluralOf(w.helper).toLowerCase(), Helpers: cap1(pluralOf(w.helper)), Helper: cap1(w.helper), entry: w.entry, entries: pluralOf(w.entry), Entry: cap1(w.entry), Entries: cap1(pluralOf(w.entry)),
    item: w.item, items: pluralOf(w.item), Item: cap1(w.item), Items: cap1(pluralOf(w.item)),
    task: w.task, tasks: pluralOf(w.task), Task: cap1(w.task), Tasks: cap1(pluralOf(w.task)), thing: w.thing, things: pluralOf(w.thing), Thing: cap1(w.thing), Things: cap1(pluralOf(w.thing)) };
}
/* One event's documents, indexed. `docs` is any map of path -> document that holds the list of events and that event's own documents.
   An event still in one list of things (Nov 30) is read as it will be once put back (revert.js), and nothing can be changed until that is saved (X.back). */
/* The event's setup as the screens read it: each of its lists is a list (empty when the setup has none), so no reader has to guard against a
   missing one. cfgRaw keeps it as stored, which a change to it is written against. */
export const CONFIG_LISTS = ['sections', 'entryTypes', 'itemKinds', 'statuses', 'tables', 'navHeads', 'viewsOff', 'checksOff'];
export const readConfig = d => {
  const o = Object.assign({}, d);
  for (const k of CONFIG_LISTS) o[k] = Array.isArray(d[k]) ? d[k] : [];
  o.oldStatuses = o.statuses.map(oldStage);      // what rows saved before the stoplight may still say
  o.statuses = STOPLIGHT;
  return o;
};
/* The light a status shows: green when it counts as finished (or was left out of counts), amber when under way, red otherwise. */
export const lightOf = s => !s ? STOPLIGHT[0] : s.done || s.skip ? STOPLIGHT[2] : s.doing ? STOPLIGHT[1] : STOPLIGHT[0];
/* A status saved before each one said how it counts (Settings, "Counts as"): under way when it has a colour, as it always counted. Read once, here. */
const oldStage = s => s && typeof s === 'object' && !s.done && !s.skip && typeof s.doing !== 'boolean' ? Object.assign({}, s, { doing: !!s.tone }) : s;
/** One event's documents, indexed: what every screen reads.
 * @typedef {object} Index
 * @property {string} id                     the event ('' for none)
 * @property {object[]} plans                every event and template, newest first; events and templates: the same, apart
 * @property {object|null} plan              the event's own entry in the list
 * @property {import('./model.js').Config|null} cfg   its setup, every list a list (readConfig); cfgRaw: as stored
 * @property {Map<string, import('./model.js').Entry>} entries
 * @property {Map<string, import('./model.js').Item>} items
 * @property {Map<string, import('./model.js').SheetRow>} rows
 * @property {Map<string, import('./model.js').Decision>} decisions
 * @property {import('./model.js').Section[]} secs
 * @property {Object<string, import('./model.js').Entry[]>} bySec   each section's entries, in the order they are shown
 * @property {Map<string, import('./model.js').Item[]>} kids        each entry's items
 * @property {Object<string, import('./model.js').Item[]>} loose    items on a section, under no entry
 * @property {import('./model.js').Item[]} free                     items on their checklist alone
 * @property {Map<string, import('./model.js').SheetRow[]>} byTable
 * @property {string[]} names                the people; teams: the groups; team: a group by name; memberOf: a person's groups
 * @property {boolean} back                  still in the one-list layout, shown as it will be once put back
 */
/** @param {Map<string, object>|Iterable<[string, object]>} docs  @param {string} plan  @returns {Index} */
export function makeIndex(docs, plan) {
  const ix = { id: plan, plans: [], events: [], templates: [], plan: null, cfg: null, people: { people: [], teams: [] }, origin: null, entries: new Map(), items: new Map(), rows: new Map(), handouts: new Map(), decisions: new Map(), log: [],
    secs: [], bySec: {}, kids: new Map(), loose: {}, free: [], byTable: new Map(), names: [], teams: [], team: new Map(), memberOf: new Map(), type: new Map(), status: new Map(), kind: new Map(), w: wordsOf(null), fmt: FORMAT, off: new Set() };
  const pre = plan ? 'p/' + plan + '/' : null, own = new Map();
  for (const [path, d] of docs) {
    if (path.startsWith('plans/')) { const id = path.slice(6), r = Object.assign({ id }, d); ix.plans.push(r); if (id === plan) ix.plan = r; continue; }
    if (pre && path.startsWith(pre)) own.set(path.slice(pre.length), d);
  }
  ix.back = hasNew(own);
  for (const [rel, d] of ix.back ? revertedView(own, null) : own) {
    const i = rel.indexOf('/'), c = rel.slice(0, i), id = rel.slice(i + 1);
    if (c === 'meta') { if (id === 'config') { ix.cfg = readConfig(d); ix.cfgRaw = d; } else if (id === 'people') ix.people = d; else if (id === 'origin') ix.origin = d; }      // cfgRaw: as stored, which a change to it says it was
    else if (c === 'log') ix.log.push(Object.assign({ id }, d));
    else if (ix[c] instanceof Map) ix[c].set(id, Object.assign({ id }, d));
  }
  ix.plans.sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')) || String(a.name || '').localeCompare(String(b.name || '')));
  ix.events = ix.plans.filter(p => p.kind !== 'template'); ix.templates = ix.plans.filter(p => p.kind === 'template').sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  ix.log.sort((a, b) => b.ms - a.ms);
  if (!ix.cfg) return ix;
  const cfg = ix.cfg, seq = (a, b) => (a.seq || 0) - (b.seq || 0);
  ix.w = wordsOf(cfg); ix.fmt = Object.assign({}, FORMAT, cfg.format); ix.fmt.currency = String(ix.fmt.currency || '').replace(/[<>&"']/g, '').slice(0, 4);      // a sign, never markup: it is written into the page as it stands
  ix.off = new Set((cfg.viewsOff || []).concat((cfg.checksOff || []).map(k => 'check:' + k)));
  ix.secs = cfg.sections || [];
  for (const s of ix.secs) { ix.bySec[s.key] = []; ix.loose[s.key] = []; }
  for (const t of cfg.entryTypes || []) ix.type.set(t.name, t);
  for (const t of cfg.oldStatuses || []) ix.status.set(t.name, lightOf(t));      // Planned reads as GTG, Waiting as In progress
  for (const t of STOPLIGHT) for (const n of [t.name].concat(t.was || [])) ix.status.set(n, t);
  for (const t of cfg.itemKinds || []) ix.kind.set(t.name, t);
  for (const t of cfg.tables || []) ix.byTable.set(t.id, []);
  const first = (ix.secs.find(s => s.kind !== 'day') || ix.secs[0] || { key: '' }).key;
  for (const e of [...ix.entries.values()].sort(seq)) { (ix.bySec[e.sec] || ix.bySec[first] || (ix.bySec[e.sec] = [])).push(e); ix.kids.set(e.id, []); }      // an entry whose section is gone shows in the first, as loose items do
  for (const s of ix.secs) {
    if (s.kind !== 'day') continue;                    // inside a day, a row with no time stays after the row above it
    let t = '';
    const keyed = ix.bySec[s.key].map((e, i) => { if (e.start) t = e.start; return [t || '00:00', i, e]; });
    keyed.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
    ix.bySec[s.key] = keyed.map(x => x[2]);
  }
  for (const it of [...ix.items.values()].sort(seq)) {
    const kids = ix.kids.get(it.entry);
    if (kids) kids.push(it); else if (!it.entry && !it.sec) ix.free.push(it);      // on its list and nowhere else
    else { const k = ix.loose[it.sec] ? it.sec : first; (ix.loose[k] || (ix.loose[k] = [])).push(it); }
  }
  for (const r of [...ix.rows.values()].sort(seq)) { const l = ix.byTable.get(r.t); if (l) l.push(r); }
  const ps = peopleSheetIn(cfg);
  ix.names = ps ? namesIn(ps, ix.byTable.get(ps.id) || []) : (ix.people.people || []).map(p => p.name);
  ix.teams = ix.people.teams || [];
  for (const g of ix.teams) { ix.team.set(g.name, g); for (const m of g.members || []) { if (!ix.memberOf.has(m)) ix.memberOf.set(m, []); ix.memberOf.get(m).push(g.name); } }
  return ix;
}
/* The sheet whose rows are the event's people, when it has one: each row is a person, named by its name column, and every place that picks a person
   (a row's DRI and helpers, a group, a Person or People column) picks from its rows. Without one, the people are a plain list of names. */
export const peopleSheetIn = cfg => (cfg && cfg.peopleSheet && (cfg.tables || []).find(t => t.id === cfg.peopleSheet)) || null;
const namesIn = (t, rows) => { const f = t.fields.find(x => x.title) || t.fields[0]; return f ? [...new Set(rows.map(r => String(r[f.key] == null ? '' : r[f.key]).trim()).filter(Boolean))] : []; };
/* Where a status sits in the event's workflow: finished, left out of counts, under way, or not started, as its "Counts as" says. */
export const stageOf = s => !s ? '' : s.done ? 'done' : s.skip ? 'skip' : s.doing ? 'doing' : 'todo';
/* A row's DRIs. One is kept as plain text and several as a list, so a row with one reads the same to every copy of the app; "No one needed" says nobody, on purpose. */
/** @param {{ owner?: string|string[] }} r  @returns {string[]} */
export const ownersOf = r => { const o = r && r.owner; return (Array.isArray(o) ? o : o ? [o] : []).filter(n => typeof n === 'string' && n && n !== NOBODY); };
/** @param {string[]} list  @returns {string|string[]} */
export const ownerValue = list => { const l = [...new Set(list.filter(n => typeof n === 'string' && n && n !== NOBODY))]; return l.length > 1 ? l : l[0] || ''; };
/* Who has a row. A named DRI wins; with none, any group among its helpers has it; an item with neither follows its entry. */
/** @param {Index} ix  @param {object} r  @param {object} [parent]  @returns {{ how: 'own'|'nobody'|'grp'|'help'|'via'|'none', who: string[], nobody?: boolean }} */
export function leadIn(ix, r, parent) {
  const own = ownersOf(r);
  if (own.length) return { how: 'own', who: own };
  if (r.owner === NOBODY) return { how: 'nobody', who: [] };
  const groups = (r.helpers || []).filter(h => ix.team.has(h) && !ix.names.includes(h));
  if (groups.length) return { how: 'grp', who: groups };
  if (r.helpers && r.helpers.length) return { how: 'help', who: [] };
  if (parent) { const p = leadIn(ix, parent); if (led(p)) return { how: 'via', who: p.who, nobody: p.how === 'nobody' }; }
  return { how: 'none', who: [] };
}
export const led = l => l.how === 'own' || l.how === 'grp' || l.how === 'nobody';
/* Whether a row is this person's: they have it (named, through a group they are in, or through the entry an item belongs to), or help on it. */
/** @param {Index} ix  @param {object} r  @param {string} name  @param {object} [parent]  @returns {boolean} */
export function isMineIn(ix, r, name, parent) {
  if (!name) return true;
  const mine = ix.memberOf.get(name) || [], me = x => x === name || mine.includes(x);
  return leadIn(ix, r, parent).who.some(me) || (r.helpers || []).some(me);
}
/* Money lives in tables, never on items: a sheet such as Budget is the one place for money. A money field counts as spent or as planned;
   until a table's settings say, its name decides: Paid, Actual and Spent are spent; Estimate, Budget and Planned are planned. */
export const moneyRole = f => !f || f.type !== 'money' ? '' : f.counts != null ? f.counts : /\b(paid|actual|spent)\b/i.test(f.label || f.key || '') ? 'spent' : /\b(est(imated?)?|budget(ed)?|plan(ned)?)\b/i.test(f.label || f.key || '') ? 'planned' : '';
/* What some rows of one sheet hold in money: spent and planned, by what each money field counts as. */
/** @param {import('./model.js').Sheet} t  @param {object[]} rows  @returns {{ spent: number, planned: number }} */
export function moneyOf(t, rows) {
  const m = { spent: 0, planned: 0 };
  for (const f of t.fields) { const role = moneyRole(f); if (role) for (const r of rows) m[role] += Number(r[f.key]) || 0; }
  return m;
}
export const spentOf = (t, r) => moneyOf(t, [r]).spent;
/* Amount: quantity and unit typed as one, "50 each", "2 bags", "per kid"; kept as the number and the words after it. */
/** @param {string} v  @returns {{ qty: number|null, unit: string }} */
export const amountPatch = v => { const m = String(v || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*(.*)$/); return m ? { qty: Number(m[1].replace(/,(\d{3})$/, '$1').replace(',', '.')), unit: m[2].trim() } : { qty: null, unit: String(v || '').trim() }; };
