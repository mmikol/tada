/* One event's documents, indexed, and the rules read from that index: who has a row, where a status sits, what a sheet holds in money.
   Pure: no DOM, no network, nothing runs on load, so the unit tests import it. */
import { FINISH, FORMAT, FORMER_WORDS, NOBODY, STOPLIGHT, WORDS, pluralOf } from './model.js';
import { byText } from '../shared/rules.js';
const cap1 = w => w.charAt(0).toUpperCase() + w.slice(1);
const inText = w => /^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase();      // a word inside a sentence ("with a lead"); one in capitals (DRI) keeps them
export function wordsOf(cfg) {                                // what this event calls things, in the forms the screens need
  const w = {}, own = k => String((cfg && cfg.words && cfg.words[k]) || '').replace(/[<>]/g, '').trim().slice(0, 24);
  for (const k of Object.keys(WORDS)) w[k] = own(k) || WORDS[k];
  /* What a sheet's column of people is named to say who has a row (ownerCols) or who helps (helperCols): the word or its plural, or, while the
     event has not set a word of its own, a word that was the usual one before (FORMER_WORDS: a column still named DRI). sheets.js whoseCols */
  const cols = k => [w[k]].concat(own(k) ? [] : FORMER_WORDS[k] || []).flatMap(x => [x, pluralOf(x)]);
  return { Done: FINISH, done: FINISH, crew: w.crew, Crew: cap1(w.crew) + ' crew', owner: w.owner, ownerInText: inText(w.owner), ownerCols: cols('owner'), helperCols: cols('helper'), helper: w.helper, helpers: pluralOf(w.helper).toLowerCase(), Helpers: cap1(pluralOf(w.helper)), Helper: cap1(w.helper), entry: w.entry, entries: pluralOf(w.entry), Entry: cap1(w.entry), Entries: cap1(pluralOf(w.entry)),
  };
}
/** The event's setup as the screens read it, which is what readConfig answers: the setup as stored (Config, model.js) with each of the lists in
 * CONFIG_LISTS a list (empty when the setup has none), so no reader has to guard against a missing one. Its statuses are the stoplight's three;
 * oldStatuses are the ones it stored, each saying how it counts. cfgRaw keeps it as stored, which a change to it is written against.
 * @typedef {import('./model.js').Config & { sections: import('./model.js').Section[], entryTypes: import('./model.js').EntryType[],
 *   statuses: import('./model.js').Status[], tables: import('./model.js').Sheet[], navHeads: string[], viewsOff: string[],
 *   oldStatuses: import('./model.js').Status[] }} ReadConfig */
export const CONFIG_LISTS = ['sections', 'entryTypes', 'statuses', 'tables', 'navHeads', 'viewsOff'];
/** @param {import('./model.js').Config} d  the setup as stored: any of its lists may be missing  @returns {ReadConfig} */
export const readConfig = d => {
  const o = Object.assign({}, d);
  for (const k of CONFIG_LISTS) o[k] = Array.isArray(d[k]) ? d[k] : [];
  o.oldStatuses = o.statuses.map(oldStage);      // what rows saved before the stoplight may still say
  o.statuses = STOPLIGHT;
  o.tables = o.tables.map(t => (t.fields || []).some(f => f.type === 'long') ? Object.assign({}, t, { fields: t.fields.map(f => f.type === 'long' ? Object.assign({}, f, { type: 'text' }) : f) }) : t);      // long text is ordinary text now
  return o;
};
/* The light a status shows: green when it counts as finished (or was left out of counts), amber when under way, red otherwise. */
export const lightOf = s => !s ? STOPLIGHT[0] : s.done || s.skip ? STOPLIGHT[2] : s.doing ? STOPLIGHT[1] : STOPLIGHT[0];
/* A status saved before each one said how it counts (Settings, "Counts as"): under way when it has a colour, as it always counted. Read once, here. */
const oldStage = s => s && typeof s === 'object' && !s.done && !s.skip && typeof s.doing !== 'boolean' ? Object.assign({}, s, { doing: !!s.tone }) : s;
/** One event's documents, indexed: what every screen reads.
 * @typedef {object} Index
 * @property {string} id                     the event ('' for none)
 * @property {import('./model.js').Plan[]} plans                every event and template, newest first
 * @property {import('./model.js').Plan[]} events               the events among them that are not archived, newest first
 * @property {import('./model.js').Plan[]} archived             the archived events, newest first
 * @property {import('./model.js').Plan[]} templates            the templates among them, by name
 * @property {import('./model.js').Plan|null} plan              the event's own entry in the list
 * @property {ReadConfig|null} cfg           its setup, every list a list (readConfig); null when it has no setup document, as with no event open
 * @property {import('./model.js').Config} [cfgRaw]   the setup as stored, which a change to it is written against: set only when the event has a setup document
 * @property {{ people?: import('./model.js').Person[], teams?: import('./model.js').Group[] }} people    the stored people document
 * @property {object|null} origin            the stored origin note (where imported rows came from), or null
 * @property {Map<string, import('./model.js').Entry>} entries
 * @property {Map<string, import('./model.js').SheetRow>} rows
 * @property {import('./model.js').LogEntry[]} log                  the History entries, newest first
 * @property {import('./model.js').Section[]} secs
 * @property {Object<string, import('./model.js').Entry[]>} bySec   each section's entries, in the order they are shown
 * @property {Map<string, import('./model.js').SheetRow[]>} byTable
 * @property {string[]} names                the people
 * @property {import('./model.js').Group[]} teams                the groups, as stored: each a name and its members
 * @property {Map<string, import('./model.js').Group>} team      a group by name
 * @property {Map<string, string[]>} memberOf   the names of a person's groups, by the person's name
 * @property {Map<string, import('./model.js').EntryType>} type      an entry type by name
 * @property {Map<string, import('./model.js').Status>} status    a stoplight status by name, and by each name a row saved before it may still say
 * @property {Object<string, any>} w         the event's words (wordsOf): each a word, but ownerCols and helperCols, a list of them
 * @property {{ currency: string, clock: string }} fmt            its currency sign and its clock, '12' or '24'
 * @property {Set<string>} off               the views turned off
 * @property {import('./stats.js').Stats} [stats]           the event added up: set by gather() (across.js) for the lists of events and templates
 */
/** One event's documents, indexed. `docs` is any map of path -> document that holds the list of events and that event's own documents.
 * @param {Map<string, object>|Iterable<[string, object]>} docs  @param {string|null} plan  the event; '' or null: no event open  @returns {Index} */
export function makeIndex(docs, plan) {
  const ix = { id: plan || '', plans: [], events: [], templates: [], plan: null, cfg: null, people: { people: [], teams: [] }, origin: null, entries: new Map(), rows: new Map(), log: [],
    secs: [], bySec: {}, byTable: new Map(), names: [], teams: [], team: new Map(), memberOf: new Map(), type: new Map(), status: new Map(), w: wordsOf(null), fmt: FORMAT, off: new Set() };
  const pre = plan ? 'p/' + plan + '/' : null, own = new Map();
  for (const [path, d] of docs) {
    if (path.startsWith('plans/')) { const id = path.slice(6), r = Object.assign({ id }, d); ix.plans.push(r); if (id === plan) ix.plan = r; continue; }
    if (pre && path.startsWith(pre)) own.set(path.slice(pre.length), d);
  }
  for (const [rel, d] of own) {
    const i = rel.indexOf('/'), c = rel.slice(0, i), id = rel.slice(i + 1);
    if (c === 'meta') { if (id === 'config') { ix.cfg = readConfig(d); ix.cfgRaw = d; } else if (id === 'people') ix.people = d; else if (id === 'origin') ix.origin = d; }      // cfgRaw: as stored, which a change to it says it was
    else if (c === 'log') ix.log.push(Object.assign({ id }, d));
    else if (ix[c] instanceof Map) ix[c].set(id, Object.assign({ id }, d));
  }
  ix.plans.sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')) || byText(a.name, b.name));
  ix.events = ix.plans.filter(p => p.kind !== 'template' && !p.archived); ix.archived = ix.plans.filter(p => p.kind !== 'template' && p.archived); ix.templates = ix.plans.filter(p => p.kind === 'template').sort((a, b) => byText(a.name, b.name));
  /* an event is archived, never deleted: an archived one leaves the list of events for Archived */
  ix.log.sort((a, b) => b.ms - a.ms);
  if (!ix.cfg) return ix;
  const cfg = ix.cfg, seq = (a, b) => (a.seq || 0) - (b.seq || 0);
  ix.w = wordsOf(cfg); ix.fmt = Object.assign({}, FORMAT, cfg.format); ix.fmt.currency = String(ix.fmt.currency || '').replace(/[<>&"']/g, '').slice(0, 4);      // a sign, never markup: it is written into the page as it stands
  ix.off = new Set(cfg.viewsOff);
  ix.secs = cfg.sections;
  for (const s of ix.secs) ix.bySec[s.key] = [];
  for (const t of cfg.entryTypes) ix.type.set(t.name, t);
  for (const t of cfg.oldStatuses) ix.status.set(t.name, lightOf(t));      // Planned reads as GTG, Waiting as In progress
  for (const t of STOPLIGHT) for (const n of [t.name].concat(t.was || [])) ix.status.set(n, t);
  for (const t of cfg.tables) ix.byTable.set(t.id, []);
  const first = (firstSec(ix.secs) || { key: '' }).key;
  for (const e of [...ix.entries.values()].sort(seq)) (ix.bySec[e.sec] || ix.bySec[first] || (ix.bySec[e.sec] = [])).push(e);      // an entry whose section is gone shows in the first
  for (const s of ix.secs) {
    if (s.kind !== 'day') continue;                    // inside a day, a row with no time stays after the row above it
    let t = '';
    const keyed = ix.bySec[s.key].map((e, i) => { if (e.start) t = e.start; return [t || '00:00', i, e]; });
    keyed.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
    ix.bySec[s.key] = keyed.map(x => x[2]);
  }
  for (const r of [...ix.rows.values()].sort(seq)) { const l = ix.byTable.get(r.t); if (l) l.push(r); }
  const ps = peopleSheetIn(cfg);
  ix.names = ps ? namesIn(ps, ix.byTable.get(ps.id)) : (ix.people.people || []).map(p => p.name);
  ix.teams = ix.people.teams || [];
  for (const g of ix.teams) { ix.team.set(g.name, g); for (const m of g.members || []) { if (!ix.memberOf.has(m)) ix.memberOf.set(m, []); ix.memberOf.get(m).push(g.name); } }
  return ix;
}
/* The sheet whose rows are the event's people, when it has one: each row is a person, named by its name column, and every place that picks a person
   (a row's lead and helpers, a group, a Person or People column) picks from its rows. Without one, the people are a plain list of names. */
export const peopleSheetIn = cfg => (cfg && cfg.peopleSheet && cfg.tables.find(t => t.id === cfg.peopleSheet)) || null;
/* A sheet's title field: the one marked as what names its rows, else its first; null for a sheet with no fields. */
export const titleField = t => t.fields.find(f => f.title) || t.fields[0] || null;
const namesIn = (t, rows) => { const f = titleField(t); return f ? [...new Set(rows.map(r => String(r[f.key] == null ? '' : r[f.key]).trim()).filter(Boolean))] : []; };
/* Where an entry shows whose own section is gone: the first list, or the first day when there is no list. */
export const firstSec = secs => secs.find(s => s.kind !== 'day') || secs[0];
/* A row's leads. One is kept as plain text and several as a list, so a row with one reads the same to every copy of the app; "No one needed" says nobody, on purpose. */
/** @param {{ owner?: string|string[] }} r  @returns {string[]} */
export const ownersOf = r => { const o = r && r.owner; return (Array.isArray(o) ? o : o ? [o] : []).filter(n => typeof n === 'string' && n && n !== NOBODY); };
/** @param {string[]} list  @returns {string|string[]} */
export const ownerValue = list => { const l = ownersOf({ owner: [...new Set(list)] }); return l.length > 1 ? l : l[0] || (list.includes(NOBODY) ? NOBODY : ''); };
/* Who has a row. A named lead wins; with none, any group among its helpers has it. */
/** @param {Index} ix  @param {object} r  @returns {{ how: 'own'|'nobody'|'grp'|'help'|'none', who: string[] }} */
export function leadIn(ix, r) {
  const own = ownersOf(r);
  if (own.length) return { how: 'own', who: own };
  if (r.owner === NOBODY) return { how: 'nobody', who: [] };
  const groups = (r.helpers || []).filter(h => ix.team.has(h) && !ix.names.includes(h));
  if (groups.length) return { how: 'grp', who: groups };
  if (r.helpers && r.helpers.length) return { how: 'help', who: [] };
  return { how: 'none', who: [] };
}
export const led = l => l.how === 'own' || l.how === 'grp' || l.how === 'nobody';
/* Whether a row is this person's: they have it (named, or through a group they are in), or help on it or are on its crew. */
/** @param {Index} ix  @param {object} r  @param {string} name  @returns {boolean} */
export function isMineIn(ix, r, name) {
  if (!name) return true;
  const mine = ix.memberOf.get(name) || [], me = x => x === name || mine.includes(x);
  return leadIn(ix, r).who.some(me) || (r.helpers || []).some(me) || (r.crew || []).some(me);
}
/* Money lives in sheets: a sheet such as Budget is the one place for money. A money field counts as spent or as planned;
   until a table's settings say, its name decides: Paid, Actual and Spent are spent; Estimate, Budget and Planned are planned. A money field can
   also count as coming in (contributions, ticket sales): only its setting says so, never its name. */
export const isMoney = f => !!f && (f.type === 'money' || (f.type === 'formula' && f.fmt === 'money'));      // a formula shown as currency (Total cost) is money too
export const moneyRole = f => !isMoney(f) ? '' : f.counts != null ? f.counts : /\b(paid|actual|spent)\b/i.test(f.label || f.key || '') ? 'spent' : /\b(est(imated?)?|budget(ed)?|plan(ned)?)\b/i.test(f.label || f.key || '') ? 'planned' : '';
