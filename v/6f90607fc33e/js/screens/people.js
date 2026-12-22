/* The People page: everyone in the event, and each person's rows and places. */
import { $, data, esc } from '../base/html.js';
import { CW, S, W, X, acts, changes, submits, views } from '../base/state.js';
import { led, titleField } from '../base/indexing.js';
import { an, plural } from '../base/format.js';
import { allEntries, byDay, helpersText, lead, hasTitle, secDot, sortedNames } from '../base/rows.js';
import { go, ownerSel, refRow, statusSel } from '../parts/fields.js';
import { setView } from '../parts/navigate.js';
import { toast } from '../draw/notice.js';
import { personRow, placements } from '../base/sheets.js';
import { personStats, personSummary } from '../base/stats.js';
import { askDel, delBtn, editBtn, formEnd, head, href, newBtn, newForm, rmBtn, seg, tag, openForm, closeForm } from '../parts/ui.js';
import { carry } from '../parts/carry.js';
import { action, create, putCfg, remove, write } from '../edit/write.js';
import { findBox } from '../parts/find.js';
import { papers, printBtn } from '../parts/paper.js';
import { personSheet } from './print.js';
import { sheetPage } from '../sheets/tables.js';
import { blankRow, makeSheet, peopleCopy, newPerson } from '../edit/structure.js';
import { sheetPaper } from '../sheets/sheetpaper.js';
import { byText, same } from '../shared/rules.js';
import { peopleSheet, taken, savePeople, renameEverywhere, rowsNaming, PEOPLE_ROW } from '../edit/roster.js';
import { groupRows } from './groups.js';
/* Guests as a sheet: a row for each person on the list, their name and note, under People in the side list. Nothing is deleted: the list of names
   stays as it was, unused while the sheet is there. */
acts['people-sheet'] = () => {
  if (peopleSheet() || !CW()) return;
  const tables = X.cfg.tables.slice(), { id } = makeSheet(tables, 'People', { nav: 'Follow up' });
  const list = (X.people.people || []).filter(p => String(p.name || '').trim()).sort((a, b) => byText(a.name, b.name));
  action('Made everyone a sheet', () => {
    putCfg({ tables, peopleSheet: id });
    list.forEach((p, i) => create('rows', { t: id, seq: (i + 1) * 10, name: p.name, notes: p.note || '' }));
  }, { row: 'People', rc: 'meta', rid: 'people' });
  setView('people', '', true);
  return false;
};
function sheet(p) {
  const isTeam = X.team.has(p) && !X.names.includes(p), g = X.team.get(p);
  let h = head(esc(p), { small: true, note: esc(isTeam ? (g.members || []).join(', ') : (X.memberOf.get(p) || []).join(', ')),
    more: '<button type="button" class="btn"' + data({ act: 'lists-whose', v: p }) + '>Lists</button>' + (isTeam ? '' : '<button type="button" class="btn"' + data({ act: 'list-print', v: p }) + '>Print</button>'),
    edit: isTeam ? '' : editBtn('person/' + p, p), del: isTeam ? '' : delBtn(data({ act: 'person-ask', v: p }), 'Delete person') });
  if (!isTeam && CW() && S.edit === 'person/' + p) {
    const n = rowsNaming(p);
    h += '<div class="box"><div class="ed beside"><label for="rename">Name<input id="rename" value="' + esc(p) + '"' + data({ act: 'person-name', v: p }) + ' autocomplete="off"></label>' +
      formEnd('person/' + p, delBtn(data({ act: 'person-del', v: p }), 'Delete person'),
        S.confirm === 'person' ? askDel('Delete ' + p + ' and take them off ' + plural(n, 'row') + '?', data({ act: 'person-del-yes', v: p })) : '') + '</div></div>';
  }
  const placed = isTeam ? [] : placements(p), st = isTeam ? null : personStats(p);
  for (const [t, r] of placed) h += '<p class="muted placed">' + esc(t.name) + ': ' + go('rows', r) + (t.group && r[t.group] ? ' (' + esc(r[t.group]) + ')' : '') + '</p>';
  const rows = isTeam ? groupRows(p) : st.entries.concat(st.helping, st.viaGroups);
  for (const [s, list] of byDay(rows))      // each under the day it is scheduled on
    h += '<div class="box"><div class="gh">' + (s ? secDot(s.key) + ' ' + esc(s.long || s.label) : 'On no day') + '</div>' + list.map(x => refRow('entries', x.r, statusSel('p', 'entries', x.r), isTeam ? '' : whyOf(x))).join('') + '</div>';
  const bySheet = new Map(), shown = new Set(placed.map(([, r]) => r.id));
  if (st) for (const x of st.rows.concat(st.rowHelps)) if (!shown.has(x.r.id)) bySheet.set(x.t, (bySheet.get(x.t) || []).concat([x]));
  for (const [t, list] of bySheet)      // then their sheet rows, sheet by sheet: those they lead, then those they help on
    h += '<div class="box"><div class="gh"><a class="lnk" href="' + href('t', t.id) + '">' + esc(t.name) + '</a></div>' + list.map(x => '<div class="rr"><div class="who">' + go('rows', x.r) + '<span class="ctx">' + tag(whyOf(x)) + '</span></div></div>').join('') + '</div>';
  return h + (rows.length || bySheet.size ? '' : '<p class="empty">Nothing assigned yet.</p>');
}
/* Why a row is a person's, as markup: they lead it, or what personStats says they are on it. */
const whyOf = x => x.why ? esc(x.why) : '<b>' + esc(W().owner) + '</b>';
/* People on paper: the sheet of everyone, a person's own page, or one page for each person. */
papers.people = p => { const ps = peopleSheet(); if (ps && !p) return sheetPaper(ps.id); if (X.names.includes(p)) return personSheet(p); return sortedNames().map(personSheet).join(''); };
views.people = () => {
  const names = sortedNames(), p = S.arg || '';      // the person whose sheet is open: #/<event>/people/<name>
  const noDri = allEntries().filter(e => hasTitle(e) && !led(lead(e)));
  const ps = peopleSheet();
  const tabs = '<div class="tools">' + findBox('people') + seg('person', [['', 'Guests', names.length]].concat(ps ? [['@work', 'Assignments']] : [], [['@none', 'No ' + W().ownerInText + ' yet', noDri.length]]), names.includes(p) || X.team.has(p) ? '-' : p) + '</div>';
  if (ps && !p) return sheetPage(ps.id, tabs);      // everyone, as the sheet they are kept in
  let h = head('People', { add: newBtn('person', 'New person'), more: printBtn() + (!ps && CW() ? '<button type="button" class="btn" data-act="people-sheet">Keep everyone as a sheet</button>' : '') }) + newForm('person', 'person-new', '<input id="newp" placeholder="Name" aria-label="Name of the new person" autocomplete="off" required>') + tabs;
  if (p === '@none') {
    h += '<div class="box">' + (noDri.map(e => refRow('entries', e, ownerSel('p', 'entries', e), helpersText(e) ? esc(W().Helpers) + ': ' + esc(helpersText(e)) : '')).join('') || '<div class="rr muted">' + esc('Every ' + W().entry + ' has ' + an(W().ownerInText) + '.') + '</div>') + '</div>';
    return h;
  }
  if (names.includes(p) || X.team.has(p)) return h + sheet(p);
  const rows = names.map(n => Object.assign({ name: n, teams: (X.memberOf.get(n) || []).join(', ') }, personSummary(n)));
  if (names.length) h += carry(rows, r => '<button type="button" class="lnk"' + data({ act: 'person', v: r.name }) + '>' + esc(r.name) + '</button>' + rmBtn(data({ act: 'person-ask', v: r.name }), r.name), ['Groups', r => esc(r.teams)], 'people');
  else h += '<p class="empty">Nobody yet.</p>';
  return h;
};
acts.person = d => { S.confirm = null; setView('people', d.v || ''); return false; };
submits['person-new'] = () => {
  const name = $('#newp').value.trim(); if (!name) return false;
  if (taken(name)) { toast(name + ' is already on the list.'); return false; }
  const ps = peopleSheet();
  if (ps) {
    create('rows', blankRow(ps, name), 'Added ' + name);
    S.ui.new = null;
    return;
  }
  const people = peopleCopy();
  savePeople('Added ' + name, { people: people.concat([newPerson(name, people)]) });
  S.ui.new = null;
};
changes['person-name'] = (d, t) => {
  const a = d.v, b = t.value.trim(); if (!b || a === b) return false;
  if (taken(b) && !same(a, b)) { toast(b + ' is already on the list.'); return false; }
  const pr = personRow(a);
  if (pr) { write('rows', pr.id, { [titleField(peopleSheet()).key]: b }); openForm('person/' + b); setView('people', b, true); return false; }
  action('Renamed ' + a + ' to ' + b, () => {
    renameEverywhere(new Map([[a, b]]), peopleCopy().map(p => p.name === a ? Object.assign(p, { name: b }) : p));
  }, PEOPLE_ROW);
  openForm('person/' + b); setView('people', b, true);
  return false;
};
acts['person-del'] = d => { if (rowsNaming(d.v)) { S.confirm = 'person'; return; } return acts['person-del-yes'](d); };      // asks first when rows would lose them
acts['person-ask'] = d => {      // from the list, or the stack: what it asks first is asked by their form
  if (!rowsNaming(d.v)) return acts['person-del-yes'](d);
  openForm('person/' + d.v); S.confirm = 'person';
  if (S.arg !== d.v) { setView('people', d.v); return false; }
};
acts['person-del-yes'] = d => {
  const pr = personRow(d.v);
  if (pr) { remove('rows', pr.id); closeForm(); setView('people', '', true); return false; }
  action('Removed ' + d.v, () => {
    renameEverywhere(new Map([[d.v, null]]), peopleCopy().filter(p => p.name !== d.v));
  }, PEOPLE_ROW);
  closeForm(); setView('people', '', true);
  return false;
};
