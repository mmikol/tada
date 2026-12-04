/* The People and Groups pages: everyone in the event, each person's rows and places, and the groups they are in. */
import { $, esc, idOf } from './html.js';
import { CW, S, W, X, acts, changes, hooks, submits, views } from './state.js';
import { led, ownerValue, ownersOf, peopleSheetIn } from './indexing.js';
import { an, pct, plural } from './format.js';
import { allEntries, allItems, byDay, dayKey, entryOf, helpersText, lead, real, secDot, secOf, sortedNames, titleOf } from './rows.js';
import { idFor, withIds } from './rules.js';
import { go, ownerSel, refRow, statusSel } from './fields.js';
import { setView } from './navigate.js';
import { toast } from './notice.js';
import { peopleIn, placements } from './sheets.js';
import { personStats, personSummary } from './stats.js';
import { amountBar, askDel, delBtn, editBtn, formEnd, head, line, meter, moreMenu, newBtn, newForm, options, seg } from './ui.js';
import { action, create, curOf, nextSeq, putCfg, remove, write } from './write.js';
import { fieldBlank } from './model.js';
import { papers, printBtn } from './paper.js';
import { personSheet } from './print.js';
/* ---------- people and groups ---------- */
/* The people and groups (stored as `teams`) are saved as whole lists, built from what this screen shows (X.people) and saying so, so the far side keeps
   what someone else changed meanwhile. Every person and group carries an id, which a rename keeps: a change made at the same moment still finds them. */
const putPeople = patch => write('meta', 'people', patch, X.people);
const PEOPLE_ROW = { row: 'People and groups', rc: 'meta', rid: 'people' };
const savePeople = (label, patch) => action(label, () => putPeople(patch), PEOPLE_ROW);
const teamsCopy = () => withIds(X.teams).map(({ id, name, members, note }) => ({ id, name, members: (members || []).slice(), note: note || '' }));      // a group is a name and its people; a type or captains from before go when it is saved
const peopleCopy = () => withIds(X.people.people || []).map(p => Object.assign({}, p));
const tid = g => idOf(g.id || 'n-' + g.name);
/* ---------- the people as a sheet ----------
   An event can keep its people as a sheet: a row per person, with whatever columns it wants (their household, adult or kid, their room). Its rows
   are then the people everywhere: a name typed into a row adds that person, renaming the row renames them on every row and group that names
   them, and deleting it takes them off those, as Delete person does. Without such a sheet the people are the plain list of names below. */
export const peopleSheet = () => peopleSheetIn(X.cfg);
const nameCol = t => t.fields.find(f => f.title) || t.fields[0];
const personRow = name => { const t = peopleSheet(), f = t && nameCol(t); return f ? (X.byTable.get(t.id) || []).find(r => String(r[f.key] || '').trim() === name) || null : null; };
hooks.wrote.push((c, cur, p) => {
  const t = peopleSheet(), f = t && nameCol(t);
  if (c !== 'rows' || !f || cur.t !== t.id || !(f.key in p)) return;
  const a = String(cur[f.key] == null ? '' : cur[f.key]).trim(), b = String(p[f.key] == null ? '' : p[f.key]).trim();
  if (!a || !b || a === b || X.names.filter(n => n === a).length > 1 || (X.byTable.get(t.id) || []).some(r => r.id !== cur.id && String(r[f.key] || '').trim() === a)) return;      // a name another row still has stays where it is
  putPeople({ teams: teamsCopy().map(g => Object.assign(g, { members: g.members.map(x => x === a ? b : x) })) });
  renameEverywhere(a, b);
});
hooks.removed.push((c, cur) => {
  const t = peopleSheet(), f = t && nameCol(t);
  if (c !== 'rows' || !f || cur.t !== t.id) return;
  const a = String(cur[f.key] == null ? '' : cur[f.key]).trim();
  if (!a || (X.byTable.get(t.id) || []).some(r => r.id !== cur.id && String(r[f.key] || '').trim() === a)) return;
  putPeople({ teams: teamsCopy().map(g => Object.assign(g, { members: g.members.filter(x => x !== a) })) });
  renameEverywhere(a, null);
});
/* Everyone as a sheet: a row for each person on the list, their name and note, under People in the side list. Nothing is deleted: the list of names
   stays as it was, unused while the sheet is there. */
acts['people-sheet'] = () => {
  if (peopleSheet() || !CW()) return;
  const tables = (X.cfg.tables || []).slice(), ids = new Set(tables.map(t => t.id));
  let id = 'people'; for (let i = 2; ids.has(id); i++) id = 'people' + i;
  const t = { id, name: 'People', nav: 'Follow up', fields: [{ key: 'name', label: 'Name', type: 'text', title: true }, { key: 'note', label: 'Notes', type: 'text' }] };
  const list = (X.people.people || []).filter(p => String(p.name || '').trim()).sort((a, b) => a.name.localeCompare(b.name));
  action('Made everyone a sheet', () => {
    putCfg({ tables: tables.concat([t]), peopleSheet: id });
    list.forEach((p, i) => create('rows', { t: id, seq: (i + 1) * 10, name: p.name, note: p.note || '' }));
  }, { row: 'People', rc: 'meta', rid: 'people' });
  setView('people', '', true);
  return false;
};
const refCount = name => allEntries().concat(allItems()).filter(r => ownersOf(r).includes(name) || (r.helpers || []).includes(name)).length;
function sheet(p) {
  const isTeam = X.team.has(p) && !X.names.includes(p), g = X.team.get(p);
  let h = head(esc(p), { small: true, note: esc(isTeam ? (g.members || []).join(', ') : (X.memberOf.get(p) || []).join(', ')),
    actions: '<button type="button" class="btn" data-act="lists-whose" data-v="' + esc(p) + '">Checklist</button>' + (isTeam ? '' : '<button type="button" class="btn" data-act="list-print" data-v="' + esc(p) + '">Print</button>') +
      (!isTeam && CW() ? editBtn('person/' + p, p) : '') });
  if (!isTeam && CW() && S.edit === 'person/' + p) {
    const n = refCount(p);
    h += '<div class="box"><div class="ed beside"><label for="rename">Name<input id="rename" value="' + esc(p) + '" data-act="person-name" data-v="' + esc(p) + '" autocomplete="off"></label>' +
      formEnd('person/' + p, S.confirm === 'person' ? askDel('Delete ' + p + ' and take them off ' + plural(n, 'row') + '?', ' data-act="person-del-yes" data-v="' + esc(p) + '"')
        : delBtn(' data-act="person-del" data-v="' + esc(p) + '"', 'Delete person')) + '</div></div>';
  }
  if (!isTeam) for (const [t, r] of placements(p)) h += '<p class="muted placed">' + esc(t.name) + ': ' + go('rows', r) + (t.group && r[t.group] ? ' (' + esc(r[t.group]) + ')' : '') + '</p>';
  const rows = isTeam ? groupRows(p) : personRows(p);
  for (const [s, list] of byDay(rows))      // each under the day it is scheduled on
    h += '<div class="box"><div class="gh">' + (s ? secDot(s.key) + ' ' + esc(s.long || s.label) : 'On no day') + '</div>' + list.map(([c, r, why]) => refRow(c, r, c === 'entries' ? statusSel('p', c, r) : '', why)).join('') + '</div>';
  return h + (rows.length ? '' : '<p class="empty">Nothing assigned yet.</p>');
}
/* A person's rows: what they lead, then what they help on or have through a group, each with why it is theirs. */
function personRows(p) {
  const st = personStats(p), dri = '<b>' + esc(W().owner) + '</b>';
  return st.entries.map(e => ['entries', e, dri]).concat(st.items.map(i => ['items', i, dri]), st.helping.concat(st.viaGroups).map(([c, r, why]) => [c, r, esc(why)]));
}
/* A group's rows: those it is named on, as their DRI or among their helpers. */
const groupRows = g => allEntries().filter(e => real(e) && named(g, e)).map(e => ['entries', e, '']).concat(allItems().filter(i => named(g, i)).map(i => ['items', i, '']));
const named = (g, r) => ownersOf(r).includes(g) || (r.helpers || []).includes(g);
/* A row named plainly, so two "Food setup" lines can be told apart: an item says its event and day. */
const rowLabel = (c, r) => { const e = c === 'entries' ? r : entryOf(r), s = secOf(dayKey(c, r)); return (s ? s.label + ' · ' : '') + (c === 'items' ? (e ? titleOf(e) + ' › ' : '') + r.title : titleOf(r)); };      // as Assign to names it
/* Groups: a name and its people, nothing more (no type, no captain). A group goes on a
   row as a helper, from the row's own Helpers or with Assign to… here; a row with no DRI named shows the group as who has it. */
function teamsPage() {
  const names = sortedNames(), cw = CW(), dis = cw ? '' : ' disabled';
  let h = newForm('team', 'team-new', '<input id="newteam" placeholder="Name, e.g. Setup crew" aria-label="Name of the new group" autocomplete="off" required>'), list = '';
  const order = X.teams.map((g, i) => [g, i]).sort((a, b) => a[0].name.localeCompare(b[0].name, undefined, { sensitivity: 'base', numeric: true }));      // shown A–Z; i is its place in the saved list
  for (const [g, i] of order) {
    const k = tid(g), ed = S.edit === 'team/' + k, members = g.members || [];
    list += '<div class="rr grp' + (S.flash === k ? ' flash' : '') + '" id="team-' + k + '"><div class="who"><button type="button" class="lnk lb" data-act="group" data-v="' + esc(g.name) + '">' + esc(g.name) + '</button>' +
      '<span class="ctx">' + esc(members.join(', ') || 'Nobody in it yet') + '</span>' + (g.note ? '<span class="ctx">' + esc(g.note) + '</span>' : '') + '</div><div class="ctl">' + (cw ? editBtn('team/' + k, g.name) : '') + '</div>';
    if (!ed) { list += '</div>'; continue; }
    const mine = byDay(groupRows(g.name)).flatMap(x => x[1]);
    list += '<div class="ed beside">' +
      '<label for="tm-' + k + '-name">Name' + line(' id="tm-' + k + '-name" data-act="team-set" data-i="' + i + '" data-k="name"' + dis, g.name) + '</label>' +
      '<label class="wide" for="tm-' + k + '-note">Note' + line(' id="tm-' + k + '-note" data-act="team-set" data-i="' + i + '" data-k="note"' + dis, g.note || '') + '</label>' +
      '<div class="wide"><span class="lab">People</span><div class="hps">';
    for (const m of members) list += '<span class="hp">' + esc(m) + (cw ? '<button type="button" data-act="team-member-rm" data-i="' + i + '" data-v="' + esc(m) + '" aria-label="Remove ' + esc(m) + '">×</button>' : '') + '</span>';
    if (cw) list += '<select id="tm-' + k + '-add" data-act="team-member-add" data-i="' + i + '" class="auto-w" aria-label="Add someone to ' + esc(g.name) + '"><option value="">Add someone</option>' + options(names.filter(x => !members.includes(x)), '', null) + '</select>';
    list += '</div></div><div class="wide"><span class="lab">Assigned to</span><div class="hps lst">';
    for (const [c, r] of mine) list += '<span class="hp">' + go(c, r, rowLabel(c, r)) + (cw ? '<button type="button" data-act="who-rm" data-c="' + c + '" data-id="' + esc(r.id) + '" data-v="' + esc(g.name) + '" aria-label="' + esc('Take ' + g.name + ' off ' + titleOf(r)) + '">×</button>' : '') + '</span>';
    if (cw) {      // one plain list, day by day: each row, and each line item under it by name
      const free = byDay(allEntries().filter(real).flatMap(e => [['entries', e]].concat((X.kids.get(e.id) || []).map(it => ['items', it]))).filter(([, r]) => !named(g.name, r)));
      const o = free.flatMap(([, l]) => l.map(([c, r]) => '<option value="' + c + '/' + esc(r.id) + '">' + esc(rowLabel(c, r)) + '</option>')).join('');
      if (o) list += '<select id="tm-' + k + '-assign" data-act="team-row-add" data-i="' + i + '" class="auto-w" aria-label="Assign ' + esc(g.name) + ' to a row"><option value="">Assign to…</option>' + o + '</select>';
    }
    const ask = !mine.length ? '' : members.length ? 'Delete ' + g.name + '? Its ' + plural(members.length, 'person', 'people') + ' take its place on ' + plural(mine.length, 'row') + '.' : 'Delete ' + g.name + ' and take it off ' + plural(mine.length, 'row') + '?';
    list += '</div></div>' + formEnd('team/' + k, S.confirm === 'team-' + k ? askDel(ask, ' data-act="team-del-yes" data-i="' + i + '"')
      : delBtn(' data-act="team-del" data-i="' + i + '"', 'Delete group')) + '</div></div>';
  }
  return h + (list ? '<div class="box team">' + list + '</div>' : '<p class="empty">No groups yet.</p>');
}
views.teams = () => head('Groups', { actions: printBtn() + newBtn('team', 'New group') }) + teamsPage();
/* Groups on paper: each group, its people, and the rows it is named on. */
papers.teams = () => '<header class="ph"><h1>Groups</h1><p>' + esc([X.plan.name, X.plan.dates].filter(Boolean).join(' · ')) + '</p></header>' + (X.teams.length ? X.teams.map(g => {
  const on = groupRows(g.name);
  return '<section class="psec"><h2>' + esc(g.name) + ' <small>' + esc(plural((g.members || []).length, 'person', 'people')) + '</small></h2>' + (g.note ? '<p class="pm">' + esc(g.note) + '</p>' : '') +
    ((g.members || []).length ? '<p class="pp">' + esc(g.members.join(', ')) + '</p>' : '') +
    (on.length ? '<p class="pkind">Named on</p><ul class="pl">' + on.map(([c, r]) => '<li><span class="tick"></span>' + esc(rowLabel(c, r)) + '</li>').join('') + '</ul>' : '') + '</section>';
}).join('') : '<p class="pm">No groups yet.</p>');
/* People on paper: the sheet of everyone, a person's own page, or one page for each person. */
papers.people = p => { const ps = peopleSheet(); if (ps && !p) return papers.t(ps.id); if (X.names.includes(p)) return personSheet(p); return sortedNames().map(personSheet).join(''); };
acts.group = d => { setView('people', d.v); return false; };
views.people = () => {
  const names = sortedNames(), p = S.arg || '';      // the person whose sheet is open: #/<event>/people/<name>
  const noDri = allEntries().filter(e => real(e) && !led(lead(e)));
  const ps = peopleSheet();
  const tabs = '<div class="tools">' + seg('person', [['', 'Everyone', names.length]].concat(ps ? [['@work', 'Assignments']] : [], [['@none', 'No ' + W().owner + ' yet', noDri.length]]), names.includes(p) || X.team.has(p) ? '-' : p) + '</div>';
  if (ps && !p) return views.t(ps.id, tabs);      // everyone, as the sheet they are kept in
  let h = head('People', { actions: newBtn('person', 'New person') + moreMenu(printBtn() + (!ps && CW() ? '<button type="button" class="btn" data-act="people-sheet">Keep everyone as a sheet</button>' : '')) }) + newForm('person', 'person-new', '<input id="newp" placeholder="Name" aria-label="Name of the new person" autocomplete="off" required>') + tabs;
  if (p === '@none') {
    h += '<div class="box">' + (noDri.map(e => refRow('entries', e, ownerSel('p', 'entries', e), helpersText(e) ? esc(W().Helpers) + ': ' + esc(helpersText(e)) : '')).join('') || '<div class="rr muted">' + esc('Every ' + W().entry + ' has ' + an(W().owner) + '.') + '</div>') + '</div>';
    const loose = allItems().filter(i => !entryOf(i) && lead(i).how === 'none');
    return h + (loose.length ? '<h3>Loose ' + esc(W().items) + ' with nobody</h3><div class="box">' + loose.map(i => refRow('items', i, ownerSel('p', 'items', i, null))).join('') + '</div>' : '');
  }
  if (names.includes(p) || X.team.has(p)) return h + sheet(p);
  const rows = names.map(n => { const s = personSummary(n); return { n, lead: s.lead, done: s.done, help: s.help, follow: s.follow,
    teams: (X.memberOf.get(n) || []).join(', ') }; });
  const max = Math.max(1, ...rows.map(r => r.lead));
  if (names.length) h += meter(['Person', 'Rows they lead', 'Leads', W().Done, 'Helps', 'Groups'], rows.map(r => ['<button type="button" class="lnk" data-act="person" data-v="' + esc(r.n) + '">' + esc(r.n) + '</button>',
    amountBar(r.lead, max, r.n + ' leads ' + plural(r.lead, 'row') + (r.follow ? ', and ' + plural(r.follow, W().item) + ' follow' : '') + ', ' + r.done + ' ' + W().done), String(r.lead || ''), r.lead ? pct(r.done, r.lead) + '%' : '', String(r.help || ''), esc(r.teams)]), 'people');
  else h += '<p class="empty">Nobody yet.</p>';
  return h;
};
acts.person = d => { S.confirm = null; setView('people', d.v || ''); return false; };
const taken = name => X.names.concat(X.teams.map(g => g.name)).some(n => n.toLowerCase() === name.toLowerCase());
submits['person-new'] = () => {
  const name = $('#newp').value.trim(); if (!name) return false;
  if (taken(name)) { toast(name + ' is already on the list.'); return false; }
  const ps = peopleSheet();
  if (ps) {
    const row = { t: ps.id, seq: nextSeq(X.byTable.get(ps.id) || []) };
    for (const f of ps.fields) row[f.key] = fieldBlank(f);
    row[nameCol(ps).key] = name;
    create('rows', row, 'Added ' + name);
    S.ui.new = null;
    return;
  }
  const people = peopleCopy();
  savePeople('Added ' + name, { people: people.concat([{ id: idFor(name, people), name, note: '' }]) });
  S.ui.new = null;
};
/* Rows that name a person or group follow it: b is the new name, null to take it off, or a list of names to put in its place (a group's people). */
function renameEverywhere(a, b) {
  const to = b == null ? [] : [].concat(b), swap = x => x === a ? to : [x], one = Array.isArray(b) ? '' : b == null ? '' : b;
  for (const [c, m] of [['entries', X.entries], ['items', X.items]]) for (const r of m.values()) {
    const p = {};
    if (ownersOf(r).includes(a)) p.owner = ownerValue(ownersOf(r).flatMap(swap));
    if ((r.helpers || []).includes(a)) p.helpers = [...new Set(r.helpers.flatMap(swap))].filter(x => !ownersOf(Object.assign({}, r, p)).includes(x));
    if (Object.keys(p).length) write(c, r.id, p, r);      // built from the row as this screen has it, and said so
  }
  for (const t of X.cfg.tables || []) for (const f of t.fields.filter(f => f.type === 'person')) for (const r of X.byTable.get(t.id) || []) if (r[f.key] === a) write('rows', r.id, { [f.key]: one });
  for (const t of X.cfg.tables || []) for (const f of t.fields.filter(f => f.type === 'people')) for (const r of X.byTable.get(t.id) || []) if (peopleIn(r, f).includes(a)) write('rows', r.id, { [f.key]: [...new Set(r[f.key].flatMap(swap))] }, r);
}
changes['person-name'] = (d, t) => {
  const a = d.v, b = t.value.trim(); if (!b || a === b) return false;
  if (taken(b) && a.toLowerCase() !== b.toLowerCase()) { toast(b + ' is already on the list.'); return false; }
  const pr = personRow(a);
  if (pr) { write('rows', pr.id, { [nameCol(peopleSheet()).key]: b }); S.edit = 'person/' + b; setView('people', b, true); return false; }
  action('Renamed ' + a + ' to ' + b, () => {
    putPeople({ people: peopleCopy().map(p => p.name === a ? Object.assign(p, { name: b }) : p), teams: teamsCopy().map(g => Object.assign(g, { members: g.members.map(x => x === a ? b : x) })) });
    renameEverywhere(a, b);
  }, PEOPLE_ROW);
  S.edit = 'person/' + b; setView('people', b, true);
  return false;
};
acts['person-del'] = d => { if (refCount(d.v)) { S.confirm = 'person'; return; } return acts['person-del-yes'](d); };      // asks first when rows would lose them
acts['person-del-yes'] = d => {
  const pr = personRow(d.v);
  if (pr) { remove('rows', pr.id); S.edit = null; S.confirm = null; setView('people', '', true); return false; }
  action('Removed ' + d.v, () => {
    putPeople({ people: peopleCopy().filter(p => p.name !== d.v), teams: teamsCopy().map(g => Object.assign(g, { members: g.members.filter(x => x !== d.v) })) });
    renameEverywhere(d.v, null);                       // and out of any table that had them
  }, PEOPLE_ROW);
  S.edit = null; S.confirm = null; setView('people', '', true);
  return false;
};
changes['team-set'] = (d, t) => {
  const teams = teamsCopy(), g = teams[+d.i], v = t.value.trim(); if (!g || g[d.k] === v) return;
  if (d.k !== 'name') { g[d.k] = v; savePeople(g.name + ': ' + d.k + ' set', { teams }); return; }
  if (!v || taken(v)) { toast(v ? v + ' is already in use.' : 'A group needs a name.'); return; }
  const a = g.name; g.name = v;
  action('Renamed ' + a + ' to ' + v, () => { putPeople({ teams }); renameEverywhere(a, v); }, PEOPLE_ROW);
};
/* A group put on a row joins its teams; put on a line item, it is the one who has it. */
changes['team-row-add'] = (d, t) => {
  const g = X.teams[+d.i], [c, id] = String(t.value || '').split('/'), r = g && id && curOf(c, id);
  if (!r) return false;
  if (c === 'items') write('items', id, { owner: g.name, helpers: [] });
  else if (!(r.helpers || []).includes(g.name)) write('entries', id, { helpers: (r.helpers || []).concat([g.name]) });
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
  if (allEntries().concat(allItems()).some(r => named(g.name, r))) S.confirm = 'team-' + tid(g);      // on a row as a helper, or holding a line item
  else { savePeople('Deleted ' + g.name, { teams: teamsCopy().filter((x, i) => i !== +d.i) }); S.edit = null; }
};
acts['team-del-yes'] = d => {      // the rows it was on keep its people
  const g = X.teams[+d.i]; if (!g) return;
  action('Deleted ' + g.name, () => { putPeople({ teams: teamsCopy().filter((x, i) => i !== +d.i) }); renameEverywhere(g.name, (g.members || []).filter(m => X.names.includes(m))); }, PEOPLE_ROW); S.confirm = null; S.edit = null;
};
submits['team-new'] = () => {
  const name = $('#newteam').value.trim(); if (!name) return false;
  if (taken(name)) { toast(name + ' is already in use.'); return false; }
  const teams = teamsCopy();
  const id = idFor(name, teams);
  savePeople('Added group ' + name, { teams: teams.concat([{ id, name, members: [], note: '' }]) });
  S.ui.new = null; S.edit = 'team/' + idOf(id); S.jump = 'team-' + idOf(id);
};
