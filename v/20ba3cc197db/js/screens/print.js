/* Print: pick a person and print everything they need (their schedule by day, then the rows sheets put on their TODO, Shop and Pack, with boxes to tick by
   hand), everyone at once (one page each, to hand to any organizer), one list alone (a page for each person who has rows on it), or the daily agenda. The browser's own Print makes the paper or the PDF. */
import { STILL } from '../draw/motion.js';
import { esc } from '../base/html.js';
import { S, W, X, acts, changes, chrome } from '../base/state.js';
import { fmtDate, fmtSpan, qtyText } from '../base/format.js';
import { allEntries, byDay, isMine, lead, hasTitle, secOf, sortedNames, titleOf, byTitle } from '../base/rows.js';
import { ALL_LISTS, LISTS, listName } from '../base/model.js';
import { agendaDays, driOf, helpersWord, teamsText } from './agenda.js';
import { count, picker } from '../parts/ui.js';
import { papers } from '../parts/paper.js';
import { NO_STORE, atStore, byLine, rowIsMine, sheetLines, stagesOf, storesIn } from '../base/lists.js';
import { byText } from '../shared/rules.js';

const box = '<span class="tick"></span>';
/* A page: its title, large (who or what it is for), anything more under that (a person's groups, the list's name), and its body. The event's name,
   dates and place are not on it. at: its place among the pages, for the window's way to it. */
const page = (title, body, more = '') => ({ title, body, more });
const heading = (title, more) => '<header class="ph"><h1>' + esc(title) + '</h1>' + (more ? '<p class="psub">' + esc(more) + '</p>' : '') + '</header>';
const sheet = (p, at) => '<div class="sheet"' + (at === undefined ? '' : ' id="pg-' + at + '"') + '>' + (p.title ? heading(p.title, p.more) : '') + p.body + '</div>';
const sheets = pages => pages.map(p => sheet(p)).join('');
const nothing = text => '<p class="pm">' + esc(text) + '</p>';
/* A schedule row on paper: when, its name in bold with its place beside it, and under it its notes as written (its Why first, when it has one), then,
   on the agenda and a day's page, its helpers and teams; at the right, who leads it, or on a person's page what they are on it. */
const notesOf = e => { const n = [e.why, e.notes].map(x => String(x || '').trim()).filter(Boolean).join('\n'); return n ? '<div class="pno">' + esc(n) + '</div>' : ''; };
const item = (e, s, tick, side, helpers) => { const teams = helpers ? teamsText(e) : '';
  return '<tr><td class="pw">' + esc(when(e, s)) + '</td><td>' + (tick ? box : '') + '<b>' + esc(titleOf(e)) + '</b>' + (e.location ? ' <small>' + esc(e.location) + '</small>' : '') + notesOf(e) +
    (teams ? '<div class="pm">' + esc(helpersWord()) + ': ' + esc(teams) + '</div>' : '') + '</td><td class="pd">' + esc(side) + '</td></tr>'; };
const when = (e, s) => s && e.sec === s.key && s.kind === 'day' ? fmtSpan(e.start, e.end) : e.due ? 'Due ' + fmtDate(e.due) : '';
/* The lists on paper: the rows sheets put on them (lists.js), A–Z, each its name and how many (its box filled when it is ticked off), nothing more (not the events it is for, nor who
   else has it); Shop under the store each is bought at when any has one. */
const rli = l => { const q = qtyText(l); return '<li>' + (l.done ? '<span class="tick on"></span>' : box) + esc(l.title) + (q ? ' <span class="pq">' + esc(q) + '</span>' : '') + '</li>'; };
/* A list with stages (stagesOf) prints its planning lines first, then each stage's under its name. */
function rowsBody(k, rows) {
  const run = rows.filter(l => l.when);
  if (!run.length) return storesBody(k, rows);
  const plan = rows.filter(l => !l.when);
  return (plan.length ? '<h3 class="pday">Planning</h3>' + storesBody(k, plan) : '') + stagesOf(k, run).map(s => { const l = run.filter(x => x.when === s); return l.length ? '<h3 class="pday">' + esc(s) + '</h3>' + storesBody(k, l) : ''; }).join('');
}
function storesBody(k, rows) {
  const az = l => '<ul class="pl">' + l.slice().sort(byLine).map(rli).join('') + '</ul>';
  if (k !== 'shopping') return az(rows);
  const stores = storesIn(rows);
  return stores.map(([key, name]) => (stores.length > 1 || key !== NO_STORE ? '<h3 class="pday">' + esc(name) + '</h3>' : '') + az(atStore(rows, key))).join('');
}
/* Every list that has rows, one after another, each under its name and how many it prints. */
const checklist = rows => ALL_LISTS.map(([k, name]) => { const r = rows.filter(x => x.list === k); return r.length ? '<section class="psec plist"><h2>' + esc(name) + ' <small>' + r.length + '</small></h2>' + rowsBody(k, r) + '</section>' : ''; }).join('');
const listBody = (k, rows) => '<section class="psec plist">' + rowsBody(k, rows) + '</section>';
/* One list alone. For one person: their rows on it. For everyone (who ''): a page for each person who has rows on it (a row two people have is on
   both pages), then one for the rows nobody has yet. store: Shop at one store only. */
function listPages(k, who, store) {
  const title = listName(k), rows = k === 'shopping' ? atStore(sheetLines(k), store) : sheetLines(k), theirs = n => rows.filter(l => rowIsMine(l, n)), none = nothing('Nothing on this list.');
  if (who) return [page(who, theirs(who).length ? listBody(k, theirs(who)) : none, title)];
  const named = rows.flatMap(l => l.who.concat(l.help)).filter(n => !X.team.has(n) || X.names.includes(n)), everyone = [...new Set(sortedNames().concat(named.sort(byText)))];
  const pages = everyone.map(n => [n, theirs(n)]).concat([['No ' + W().owner + ' yet', rows.filter(l => !l.who.length && !l.help.length)]]).filter(([, l]) => l.length).map(([n, l]) => page(n, listBody(k, l), title));
  return pages.length ? pages : [page(title, none)];
}
/* What a person is on a row they are on: its DRI, a helper or its crew, by name or through a group of theirs, which is then named. */
function roleOf(e, name, groups) {
  const w = W(), l = lead(e), helpers = e.helpers || [], crew = e.crew || [], mine = list => list.filter(x => groups.includes(x));
  if (l.who.includes(name)) return w.owner;
  if (mine(l.who).length) return w.owner + ' (' + mine(l.who).join(', ') + ')';
  if (helpers.includes(name)) return w.Helper;
  if (mine(helpers).length) return mine(helpers)[0];
  return crew.includes(name) ? w.Crew : mine(crew).length ? w.Crew + ' (' + mine(crew)[0] + ')' : w.Helper;
}
/* One person's page: what they lead or help on day by day, and the rows on the lists that are theirs, list by list. The rows of sheets they are in (their
   room, what a sheet has them down for) are on their page on screen, not on paper. */
function personPage(name) {
  const groups = X.memberOf.get(name) || [], rows = allEntries().filter(e => hasTitle(e) && isMine(e, name)).map(r => ({ r })), on = sheetLines().filter(l => rowIsMine(l, name));
  const days = byDay(rows).map(([s, list]) => '<section class="psec"><h2>' + esc(s ? s.long || s.label : 'On no day') + '</h2><table class="pt"><tbody>' + list.map(({ r }) => item(r, s, true, roleOf(r, name, groups))).join('') + '</tbody></table></section>').join('');
  return page(name, days + checklist(on) || nothing('Nothing assigned.'), groups.length ? 'In ' + groups.join(', ') : '');
}
export const personSheet = name => sheet(personPage(name));
/* A day or a list on paper: its rows (a day's in time order, a list's A–Z), each with who leads it. */
function sectionPaper(key) {
  const s = secOf(key);
  if (!s) return '';
  const day = s.kind === 'day', rows = (X.bySec[key] || []).filter(hasTitle).slice();
  if (!day) rows.sort(byTitle);
  const h = heading(s.long || s.label, s.note) + '<table class="pt"><tbody>' + rows.map(e => item(e, s, false, driOf(e), true)).join('') + '</tbody></table>';
  return h + (rows.length ? '' : nothing('Nothing yet.'));
}
papers.s = sectionPaper;
papers.agenda = () => sheet(page('Daily agenda', agenda()));
papers.lists = arg => {
  const who = S.ui.listWho, k = LISTS.some(l => l[0] === arg) ? arg : '';
  return sheets(k ? listPages(k, who, S.ui.listStore) : [who ? personPage(who) : page('Lists', checklist(sheetLines()))]);
};
/* The daily agenda: each day's rows in time order, with who leads each and who helps. */
const agenda = () => agendaDays().map(({ s, rows }) => '<section class="psec"><h2>' + esc(s.long || s.label) + (s.note ? ' <small>' + esc(s.note) + '</small>' : '') + '</h2><table class="pt"><tbody>' +
  rows.map(e => item(e, s, false, driOf(e), true)).join('') + '</tbody></table>' + (rows.length ? '' : nothing('Nothing yet.')) + '</section>').join('');
/* Print is a window over the list it is opened from: Master, TODO, Shop and Pack each open it, set to themselves. Whose (everyone on one page,
   everyone a page each, or one person), which list, and for Shop which store; the pages as they will print, a way to each, and Print. */
export const printing = () => !!S.ui.printOpen;
export function openPrint(who, list, store) { S.ui.printWho = who; S.ui.printList = list; S.ui.printStore = store; S.ui.printOpen = true; }
export function closePrint() { S.ui.printOpen = false; }
chrome.layers.push(() => printing() ? printModal() : '');
/* Everyone's rows on one page: of one list, or of every list, each under its name. */
function everything(k, store) {
  const all = sheetLines(k || undefined), rows = k === 'shopping' ? atStore(all, store) : all;
  return page(k ? listName(k) : 'Lists', !rows.length ? nothing('Nothing on it.') : k ? listBody(k, rows) : checklist(rows));
}
function printModal() {
  const names = sortedNames(), who = ['', '@each'].includes(S.ui.printWho) || names.includes(S.ui.printWho) ? S.ui.printWho : '';
  const choose = (id, act, label, opts, v) => picker(' id="' + id + '" data-act="' + act + '" aria-label="' + label + '"', opts, v);
  const k = LISTS.some(l => l[0] === S.ui.printList) ? S.ui.printList : '';
  const stores = k === 'shopping' ? storesIn(sheetLines(k)) : [], st = stores.some(s => s[0] === S.ui.printStore) ? S.ui.printStore : '';
  const tools = choose('po-who', 'print-who', 'Whose', [['', 'Everyone, on one page'], ['@each', 'Everyone, a page each']].concat(names.map(n => [n, n])), who) +
    choose('po-list', 'print-list', 'Which list', [['', 'Every list']].concat(LISTS), k) + (stores.length > 1 ? choose('po-store', 'print-store', 'Which store', [['', 'Every store']].concat(stores), st) : '');
  const pages = who === '@each' ? k ? listPages(k, '', st) : names.length ? names.map(personPage) : [page('', nothing('Nobody yet.'))]
    : who ? k ? listPages(k, who, st) : [personPage(who)] : [everything(k, st)];
  const jump = pages.length > 1 ? '<nav class="pjump" aria-label="Pages"><div class="gh">Pages' + count(pages.length) + '</div><ol>' + pages.map((p, i) => '<li><button type="button" class="lnk" data-act="print-jump" data-v="pg-' + i + '">' + esc(p.title) + '</button></li>').join('') + '</ol></nav>' : '';
  return '<div class="pmodal" role="dialog" aria-modal="true" aria-labelledby="pm-t"><div class="pm-bg" data-act="print-close"></div><div class="pm-panel">' +
    '<header class="pm-head"><h2 id="pm-t">Print</h2><div class="tools pm-tools">' + tools + '</div><span class="pm-go"><button type="button" class="btn pri" data-act="print-now">Print</button>' +
    '<button type="button" class="pm-x" data-act="print-close" aria-label="Close" title="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></span></header>' +
    '<div class="pm-body"><div class="pgw' + (pages.length > 1 ? ' many' : '') + '">' + (jump ? '<aside class="prail noprint">' + jump + '</aside>' : '') + '<div class="paper pages">' + pages.map(sheet).join('') + '</div></div></div></div></div>';
}
acts['print-close'] = closePrint;
acts['print-now'] = () => { window.print(); return false; };
acts['print-jump'] = d => { const p = document.getElementById(d.v); if (p) p.scrollIntoView({ behavior: STILL.matches ? 'auto' : 'smooth', block: 'start' }); return false; };
changes['print-who'] = (d, t) => { S.ui.printWho = t.value; };
changes['print-list'] = (d, t) => { S.ui.printList = t.value; };
changes['print-store'] = (d, t) => { S.ui.printStore = t.value; };
