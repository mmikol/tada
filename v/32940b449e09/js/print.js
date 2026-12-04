/* Print: pick a person and print everything they need (their schedule by day, then their checklist A–Z with boxes to tick by hand), everyone
   at once (one page each, to hand to any organizer), or the daily agenda. The browser's own Print makes the paper or the PDF. */
import { esc } from './html.js';
import { S, W, X, acts, changes, views } from './state.js';
import { fmtDate, fmtSpan, money } from './format.js';
import { allEntries, allItems, byDay, describe, entryOf, isMine, itemsByDay, lead, real, rowTitle, secOf, sortedNames, splitKinds, titleOf } from './rows.js';
import { agendaDays, driOf, helpersWord, teamsText } from './agenda.js';
import { placements } from './sheets.js';
import { head as viewHead, pick } from './ui.js';
import { papers } from './paper.js';

const box = '<span class="tick"></span>';
/* A page's heading: who or what it is for, large; the event, its dates and place under it; then anything more (a person's groups). */
const head = (title, more) => '<header class="ph"><h1>' + esc(title) + '</h1><p>' + esc([X.plan.name, X.plan.dates, X.plan.venue].filter(Boolean).join(' · ')) + '</p>' + (more ? '<p class="psub">' + esc(more) + '</p>' : '') + '</header>';
const when = (e, s) => s && e.sec === s.key && s.kind === 'day' ? fmtSpan(e.start, e.end) : e.due ? 'Due ' + fmtDate(e.due) : '';
/* A checklist on paper: by day, then by the row each line is under (rows by time), its tasks and then its items A–Z, a box to tick by each. */
function checklist(items) {
  const li = i => { const d = describe(i); return '<li>' + box + esc(i.title) + (d ? ' — ' + esc(d) : '') + (Number(i.cost) ? ' <small>' + esc(money(i.cost)) + '</small>' : '') + '</li>'; };
  return itemsByDay(items).map(([s, groups]) => '<h3 class="pday">' + esc(s ? s.long || s.label : 'On no day') + '</h3>' + groups.map(g => {
    const [tasks, things] = splitKinds(g.list), at = g.e && g.e.start && (secOf(g.e.sec) || {}).kind === 'day' ? fmtSpan(g.e.start, '') : '';
    return '<div class="pg"><p class="pe"><b>' + esc(g.e ? titleOf(g.e) : 'Other ' + W().items) + '</b>' + (at ? ' <small>' + esc(at) + '</small>' : '') + '</p>' +
      [[W().Tasks, tasks], [W().Things, things]].filter(([, l]) => l.length).map(([word, l]) => '<p class="pkind">' + esc(word) + '</p><ul class="pl">' + l.map(li).join('') + '</ul>').join('') + '</div>';
  }).join('')).join('');
}
/* One person's page: where they are placed (their room), what they lead or help on day by day, and every line item that is theirs, by day and row. */
export function personSheet(name) {
  const groups = X.memberOf.get(name) || [], mine = r => isMine(r, name);
  const rows = allEntries().filter(e => real(e) && mine(e)).map(e => ['entries', e]);
  const items = allItems().filter(i => isMine(i, name, entryOf(i)));
  let h = '<div class="sheet">' + head(name, groups.length ? 'In ' + groups.join(', ') : '');
  for (const [t, r] of placements(name)) h += '<p class="pm"><b>' + esc(t.name) + '</b> ' + esc(rowTitle(t, r) + (t.group && r[t.group] ? ', ' + r[t.group] : '')) + '</p>';
  for (const [s, list] of byDay(rows))
    h += '<section class="psec"><h2>' + esc(s ? s.long || s.label : 'On no day') + '</h2><table class="pt"><tbody>' + list.map(([, e]) => {
      const l = lead(e), role = l.who.includes(name) ? W().owner : l.who.some(w => groups.includes(w)) ? W().owner + ' (' + l.who.filter(w => groups.includes(w)).join(', ') + ')' : (e.helpers || []).find(x => groups.includes(x)) || W().Helper;
      return '<tr><td class="pw">' + esc(when(e, s)) + '</td><td>' + box + '<b>' + esc(titleOf(e)) + '</b>' + (e.location ? ' <small>' + esc(e.location) + '</small>' : '') + '</td><td class="pd">' + esc(role) + '</td></tr>';
    }).join('') + '</tbody></table></section>';
  if (items.length) h += '<section class="psec"><h2>Checklist <small>' + items.length + '</small></h2>' + checklist(items) + '</section>';
  return h + (rows.length || items.length ? '' : '<p class="pm">Nothing assigned.</p>') + '</div>';
}
/* A day or a list on paper: its rows (a day's in time order, a list's A–Z), each with who leads it and its line items to tick by hand. */
function sectionPaper(key) {
  const s = secOf(key);
  if (!s) return '';
  const day = s.kind === 'day', rows = (X.bySec[key] || []).filter(real).slice(), loose = X.loose[key] || [];
  if (!day) rows.sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
  const li = i => { const d = describe(i); return '<li>' + box + esc(i.title) + (d ? ' — ' + esc(d) : '') + '</li>'; };
  let h = head(s.long || s.label, s.note || '') + '<table class="pt"><tbody>' + rows.map(e => {
    const its = X.kids.get(e.id) || [], teams = teamsText(e);
    return '<tr><td class="pw">' + esc(when(e, s)) + '</td><td><b>' + esc(titleOf(e)) + '</b>' + (e.location ? ' <small>' + esc(e.location) + '</small>' : '') +
      (teams ? '<div class="pm">' + esc(helpersWord()) + ': ' + esc(teams) + '</div>' : '') + (its.length ? '<ul class="pl">' + its.map(li).join('') + '</ul>' : '') + '</td><td class="pd">' + esc(driOf(e)) + '</td></tr>';
  }).join('') + '</tbody></table>';
  if (loose.length) h += '<h2>Other ' + esc(W().items) + '</h2><ul class="pl">' + loose.map(li).join('') + '</ul>';
  return h + (rows.length || loose.length ? '' : '<p class="pm">Nothing yet.</p>');
}
papers.s = sectionPaper;
papers.agenda = () => agenda();
papers.lists = () => { const who = S.ui.listWho; return who ? personSheet(who) : '<div class="sheet">' + head('Checklists') + checklist(allItems()) + '</div>'; };
/* The daily agenda: each day's rows in time order, with who leads each and who helps. */
function agenda() {
  let h = head('Daily agenda');
  for (const { s, rows } of agendaDays())
    h += '<section class="psec"><h2>' + esc(s.long || s.label) + (s.note ? ' <small>' + esc(s.note) + '</small>' : '') + '</h2><table class="pt"><tbody>' + rows.map(e => {
      const teams = teamsText(e);
      return '<tr><td class="pw">' + esc(when(e, s)) + '</td><td><b>' + esc(titleOf(e)) + '</b>' + (teams ? '<div class="pm">' + esc(helpersWord()) + ': ' + esc(teams) + '</div>' : '') + '</td><td class="pd">' + esc(driOf(e)) + '</td></tr>';
    }).join('') + '</tbody></table>' + (rows.length ? '' : '<p class="pm">Nothing yet.</p>') + '</section>';
  return h;
}
views.print = () => {
  const names = sortedNames(), who = S.ui.printWho === '@agenda' || names.includes(S.ui.printWho) ? S.ui.printWho : '@all';
  const opts = [['@all', 'Everyone, one page each'], ['@agenda', 'Daily agenda']].concat(names.map(n => [n, n]));
  const sel = pick('<select id="po-who" class="s" data-act="print-who" aria-label="What to print">' + opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === who ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>', opts.find(x => x[0] === who)[1], 'framed who');
  const paper = who === '@agenda' ? agenda() : who === '@all' ? names.map(personSheet).join('') || '<p class="pm">Nobody yet.</p>' : personSheet(who);
  return '<div class="noprint">' + viewHead('Print') + '<div class="tools">' + sel + '<button type="button" class="btn pri" data-act="print-now">Print</button></div></div><div class="paper">' + paper + '</div>';
};
acts['print-now'] = () => { window.print(); return false; };
changes['print-who'] = (d, t) => { S.ui.printWho = t.value; };
