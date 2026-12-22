/* Who is in the event: saving its people and groups, and every row and group that names one following when they are renamed or go. */
import { action, curOf, write } from './write.js';
import { X, hooks } from '../base/state.js';
import { peopleSheetIn, titleField, ownersOf, ownerValue } from '../base/indexing.js';
import { same } from '../shared/rules.js';
import { teamsCopy } from './structure.js';
import { namesIn, peopleCols } from '../base/sheets.js';
import { hasTitle } from '../base/rows.js';

/* The people and groups (stored as `teams`) are saved as whole lists, built from what this screen shows (X.people) and saying so, so the far side keeps
   what someone else changed meanwhile. Every person and group carries an id, which a rename keeps: a change made at the same moment still finds them. */
export const putPeople = patch => write('meta', 'people', patch, X.people);
export const PEOPLE_ROW = { row: 'People and groups', rc: 'meta', rid: 'people' };
export const savePeople = (label, patch) => action(label, () => putPeople(patch), PEOPLE_ROW);
/* ---------- the people as a sheet ----------
   An event can keep its people as a sheet: a row per person, with whatever columns it wants (their household, adult or kid, their room). Its rows
   are then the people everywhere: a name typed into a row adds that person, renaming the row renames them on every row and group that names
   them, and deleting it takes them off those, as Delete person does. Without such a sheet the people are the plain list of names below. */
export const peopleSheet = () => peopleSheetIn(X.cfg);
/* Rows of that sheet renamed or deleted: at the end of the action that did it, so several at once are followed together and two people can swap
   names. A name another row still has stays where it is, and so does one only cleared from its row. */
hooks.stepped.push(ch => {
  const t = peopleSheet(), f = t && titleField(t);
  if (!f) return;
  const nameOf = r => String(r == null || r[f.key] == null ? '' : r[f.key]).trim(), touched = new Set(ch.filter(x => x.c === 'rows').map(x => x.id));
  const rows = X.byTable.get(t.id).map(r => { const now = touched.has(r.id) ? curOf('rows', r.id) : r; return { was: nameOf(r), now: nameOf(now), gone: !now }; });
  const still = new Set(rows.filter(r => r.was === r.now).map(r => r.was)), to = new Map();
  for (const r of rows) if (r.was && r.was !== r.now && !still.has(r.was) && (r.now || r.gone)) to.set(r.was, r.now || null);
  if (to.size) renameEverywhere(to);
});
export const taken = name => X.names.concat(X.teams.map(g => g.name)).some(n => same(n, name));
/* People renamed or gone, in the groups they are in and on every row that names them. to: each one's old name and the new one, or null. people: the
   list of people, when it changes with them. */
export function renameEverywhere(to, people) {
  putPeople({ people: people || X.people.people, teams: teamsCopy().map(g => Object.assign(g, { members: swapped(g.members, to) })) });
  replaceNames(to);
}
/* Rows that name people or groups follow them. to: each old name and what takes its place: a new name, null to take it off, or a list of names (a
   group's people). All at once: a name that takes another's place is not itself replaced. */
const swapped = (names, to) => [...new Set(names.flatMap(x => !to.has(x) ? [x] : to.get(x) == null ? [] : to.get(x)))];
export function replaceNames(to) {
  const hit = names => names.some(x => to.has(x));
  for (const was of X.entries.values()) {
    const r = curOf('entries', was.id), p = {};
    if (!r) continue;
    if (hit(ownersOf(r))) p.owner = ownerValue(swapped(ownersOf(r), to));
    if (hit(r.helpers || [])) { const own = ownersOf(Object.assign({}, r, p)); p.helpers = swapped(r.helpers, to).filter(x => !own.includes(x)); }
    if (hit(r.crew || [])) p.crew = swapped(r.crew, to);
    if (Object.keys(p).length) write('entries', r.id, p, r);      // built from the row as this screen has it, and said so
  }
  for (const t of X.cfg.tables) for (const f of peopleCols(t)) for (const was of X.byTable.get(t.id)) {
    const r = curOf('rows', was.id);
    if (!r || !hit(namesIn(r, f))) continue;
    if (f.type === 'people') write('rows', r.id, { [f.key]: swapped(r[f.key], to) }, r);
    else { const b = to.get(r[f.key]); write('rows', r.id, { [f.key]: typeof b === 'string' ? b : '' }); }
  }
}
/* How many rows name someone or a group: entries, by their lead, helpers and crew, and sheet rows, by a Person or People column. */
export const rowsNaming = name => [...X.entries.values()].filter(r => hasTitle(r) && ownersOf(r).concat(r.helpers || [], r.crew || []).includes(name)).length +
  X.cfg.tables.reduce((n, t) => n + X.byTable.get(t.id).filter(r => peopleCols(t).some(f => namesIn(r, f).includes(name))).length, 0);
