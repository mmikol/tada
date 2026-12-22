/* The Groups page: each group, its people, and the rows that name it. */
import { $, data, esc, idOf } from '../base/html.js';
import { ownersOf } from '../base/indexing.js';
import { allEntries, hasTitle, secOf, dayKey, titleOf, byDay, sortedNames } from '../base/rows.js';
import { X, S, CW, views, acts, changes, submits } from '../base/state.js';
import { byText } from '../shared/rules.js';
import { newForm, editBtn, line, chip, addPick, formEnd, askDel, delBtn, head, newBtn, rmBtn, openForm, closeForm } from '../parts/ui.js';
import { plural } from '../base/format.js';
import { go } from '../parts/fields.js';
import { printBtn, papers } from '../parts/paper.js';
import { setView } from '../parts/navigate.js';
import { teamsCopy, newGroup } from '../edit/structure.js';
import { savePeople, taken, putPeople, replaceNames, rowsNaming, PEOPLE_ROW } from '../edit/roster.js';
import { toast } from '../draw/notice.js';
import { action, curOf, write } from '../edit/write.js';

const tid = g => idOf(g.id || 'n-' + g.name);
/* A group's rows: those that name it, as their lead, among their helpers or on their crew. */
const isOn = (g, r) => ownersOf(r).includes(g) || (r.helpers || []).includes(g) || (r.crew || []).includes(g);
export const groupRows = g => allEntries().filter(r => hasTitle(r) && isOn(g, r)).map(r => ({ r }));
/* A row's name with its day after it, so two rows of one name can be told apart. */
const rowLabel = r => { const s = secOf(dayKey(r)); return titleOf(r) + (s ? ' (' + s.label + ')' : ''); };
/* Groups: a name and its people, nothing more (no type, no captain). A group goes on a
   row as a helper, from the row's own Helpers or with Assign to… here; a row with no lead then shows the group as who has it. */
function teamsPage() {
  const order = X.teams.map((g, i) => [g, i]).sort((a, b) => byText(a[0].name, b[0].name));      // shown A–Z; i is its place in the saved list
  return newForm('team', 'team-new', '<input id="newteam" placeholder="Name, e.g. Setup crew" aria-label="Name of the new group" autocomplete="off" required>') +
    (order.length ? '<div class="box team">' + order.map(([g, i]) => groupRow(g, i)).join('') + '</div>' : '<p class="empty">No groups yet.</p>');
}
function groupRow(g, i) {
  const k = tid(g);
  return '<div class="rr grp' + (S.flash === k ? ' flash' : '') + '" id="team-' + k + '"><div class="who"><button type="button" class="lnk lb"' + data({ act: 'group', v: g.name }) + '>' + esc(g.name) + '</button>' +
    '<span class="ctx">' + esc((g.members || []).join(', ') || 'Nobody in it yet') + '</span>' + (g.note ? '<span class="ctx">' + esc(g.note) + '</span>' : '') + '</div><div class="ctl">' + (CW() ? editBtn('team/' + k, g.name) : '') + rmBtn(data({ act: 'team-ask', i }), g.name) + '</div>' +
    (S.edit === 'team/' + k ? groupForm(g, i, k) : '') + '</div>';
}
/* A group's form: its name and note, who is in it, and the rows it is on. */
function groupForm(g, i, k) {
  const cw = CW(), members = g.members || [], mine = byDay(groupRows(g.name)).flatMap(x => x[1]);
  const box = (key, label, v) => '<label' + (key === 'note' ? ' class="wide"' : '') + ' for="tm-' + k + '-' + key + '">' + label + line(' id="tm-' + k + '-' + key + '"' + data({ act: 'team-set', i, k: key }) + (cw ? '' : ' disabled'), v) + '</label>';
  const free = !cw ? [] : byDay(allEntries().filter(r => hasTitle(r) && !isOn(g.name, r)).map(r => ({ r }))).flatMap(([, l]) => l.map(({ r }) => ['entries/' + r.id, rowLabel(r)]));      // one plain list, day by day
  const ask = !mine.length ? '' : members.length ? 'Delete ' + g.name + '? Its ' + plural(members.length, 'person', 'people') + ' take its place on ' + plural(mine.length, 'row') + '.' : 'Delete ' + g.name + ' and take it off ' + plural(mine.length, 'row') + '?';
  return '<div class="ed beside">' + box('name', 'Name', g.name) + box('note', 'Note', g.note || '') +
    '<div class="wide"><span class="lab">People</span><div class="hps">' + members.map(m => chip(esc(m), cw && data({ act: 'team-member-rm', i, v: m }), 'Remove ' + m)).join('') +
    (cw ? addPick('tm-' + k + '-add', data({ act: 'team-member-add', i }), 'Add someone to ' + g.name, sortedNames().filter(x => !members.includes(x)), 'Add someone', 'auto-w') : '') + '</div></div>' +
    '<div class="wide"><span class="lab">Assigned to</span><div class="hps lst">' + mine.map(({ r }) => chip(go('entries', r, rowLabel(r)), cw && data({ act: 'who-rm', c: 'entries', id: r.id, v: g.name }), 'Take ' + g.name + ' off ' + titleOf(r))).join('') +
    (free.length ? addPick('tm-' + k + '-assign', data({ act: 'team-row-add', i }), 'Assign ' + g.name + ' to a row', free, 'Assign to…', 'auto-w') : '') + '</div></div>' +
    formEnd('team/' + k, delBtn(data({ act: 'team-del', i }), 'Delete group'), S.confirm === 'team-' + k ? askDel(ask, data({ act: 'team-del-yes', i })) : '') + '</div>';
}
views.teams = () => head('Groups', { add: newBtn('team', 'New group'), more: printBtn() }) + teamsPage();
/* Groups on paper: each group, its people, and the rows that name it. */
papers.teams = () => '<header class="ph"><h1>Groups</h1><p>' + esc([X.plan.name, X.plan.dates].filter(Boolean).join(', ')) + '</p></header>' + (X.teams.length ? X.teams.map(g => {
  const on = groupRows(g.name);
  return '<section class="psec"><h2>' + esc(g.name) + ' <small>' + esc(plural((g.members || []).length, 'person', 'people')) + '</small></h2>' + (g.note ? '<p class="pm">' + esc(g.note) + '</p>' : '') +
    ((g.members || []).length ? '<p class="pp">' + esc(g.members.join(', ')) + '</p>' : '') +
    (on.length ? '<p class="pkind">Named on</p><ul class="pl">' + on.map(({ r }) => '<li><span class="tick"></span>' + esc(rowLabel(r)) + '</li>').join('') + '</ul>' : '') + '</section>';
}).join('') : '<p class="pm">No groups yet.</p>');
acts.group = d => { setView('people', d.v); return false; };
changes['team-set'] = (d, t) => {
  const teams = teamsCopy(), g = teams[+d.i], v = t.value.trim(); if (!g || g[d.k] === v) return;
  if (d.k !== 'name') { g[d.k] = v; savePeople(g.name + ': ' + d.k + ' set', { teams }); return; }
  if (!v || taken(v)) { toast(v ? v + ' is already in use.' : 'A group needs a name.'); return; }
  const a = g.name; g.name = v;
  action('Renamed ' + a + ' to ' + v, () => { putPeople({ teams }); replaceNames(new Map([[a, v]])); }, PEOPLE_ROW);
};
/* A group put on a row joins its helpers. */
changes['team-row-add'] = (d, t) => {
  const g = X.teams[+d.i], [c, id] = String(t.value || '').split('/'), r = g && id && curOf(c, id);
  if (!r) return false;
  if (c === 'entries' && !(r.helpers || []).includes(g.name)) write('entries', id, { helpers: (r.helpers || []).concat([g.name]) });
};
changes['team-member-add'] = (d, t) => {
  const teams = teamsCopy(), g = teams[+d.i];
  if (!g || !t.value) return;
  g.members.push(t.value);
  savePeople('Added ' + t.value + ' to ' + g.name, { teams });
};
acts['team-member-rm'] = d => {
  const teams = teamsCopy(), g = teams[+d.i];
  if (!g) return;
  g.members = g.members.filter(x => x !== d.v);
  savePeople('Removed ' + d.v + ' from ' + g.name, { teams });
};
acts['team-del'] = d => {
  const g = X.teams[+d.i];
  if (!g) return;
  if (rowsNaming(g.name)) S.confirm = 'team-' + tid(g);
  else { savePeople('Deleted ' + g.name, { teams: teamsCopy().filter((x, i) => i !== +d.i) }); closeForm(); }
};
acts['team-ask'] = d => { const g = X.teams[+d.i]; if (!g) return; openForm('team/' + tid(g)); return acts['team-del'](d); };      // from the list: what it asks first is asked by its form
acts['team-del-yes'] = d => {      // the rows it was on keep its people
  const g = X.teams[+d.i]; if (!g) return;
  action('Deleted ' + g.name, () => { putPeople({ teams: teamsCopy().filter((x, i) => i !== +d.i) }); replaceNames(new Map([[g.name, (g.members || []).filter(m => X.names.includes(m))]])); }, PEOPLE_ROW);
  closeForm();
};
submits['team-new'] = () => {
  const name = $('#newteam').value.trim(); if (!name) return false;
  if (taken(name)) { toast(name + ' is already in use.'); return false; }
  const teams = teamsCopy(), g = newGroup(name, teams);
  savePeople('Added group ' + name, { teams: teams.concat([g]) });
  openForm('team/' + idOf(g.id)); S.jump = 'team-' + idOf(g.id);
};
