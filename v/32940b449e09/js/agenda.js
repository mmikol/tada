/* The daily agenda: each day's rows in time order, with who leads each one and the teams on it. The meal plan on the Overview and the printed
   agenda read the same rows through these helpers. */
import { printBtn } from './paper.js';
import { esc } from './html.js';
import { W, X, views } from './state.js';
import { fmtDate, fmtSpan, lettersOnly } from './format.js';
import { ownersOf } from './indexing.js';
import { daySecs, dayKey, holders, lead, real, secDot, titleOf } from './rows.js';
import { NOBODY } from './model.js';
import { go } from './fields.js';
import { head } from './ui.js';

const isGroup = n => X.team.has(n) && !X.names.includes(n);
/* Who helps on a row, and the teams on it: its helpers (people or groups) and any group named as its DRI, then the groups that have its line items,
   each with the items it has. */
export function teamsOn(e) {
  const out = new Map(), add = (n, what) => { if (!out.has(n)) out.set(n, []); if (what) out.get(n).push(what); };
  for (const n of ownersOf(e).filter(isGroup).concat((e.helpers || []).filter(n => !ownersOf(e).includes(n)))) add(n);
  const own = new Set(out.keys());
  for (const it of X.kids.get(e.id) || []) for (const n of holders(it)) if (isGroup(n) && !own.has(n)) add(n, it.title);
  return [...out].map(([name, what]) => ({ name, what }));
}
/* Who leads a row, as text: its DRIs, or with none a group helping on it; empty when nobody is (its helpers are listed beside it). */
export const driOf = e => { const l = lead(e); return l.how === 'nobody' ? NOBODY : l.who.join(' + '); };
/* A meal's crew: who has the line item named by the event's crew word ("cleanup" finds "Meal cleanup" and "Clean up"). */
export const crewOf = e => {
  const word = lettersOnly(W().crew);
  if (!word) return '';
  return [...new Set((X.kids.get(e.id) || []).filter(it => lettersOnly(it.title).includes(word)).flatMap(it => holders(it, e)))].join(', ');
};
/* Each day and its rows: a day's own, in time order, then the rows of a list that are due that day. */
export const agendaDays = () => daySecs().map(s => {
  const own = (X.bySec[s.key] || []).filter(real), due = Object.values(X.bySec).flat().filter(e => real(e) && e.sec !== s.key && dayKey('entries', e) === s.key);
  return { s, rows: own.concat(due) };
});
export const helpersWord = () => W().Helpers + ' and teams';
const when = (e, s) => e.sec === s.key ? fmtSpan(e.start, e.end) : 'Due ' + fmtDate(e.due);
const cell = (k, v, none) => '<span class="ag-c"><span class="k">' + esc(k) + '</span>' + (v ? esc(v) : '<span class="' + (none ? 'bad' : 'muted') + '">' + esc(none || '—') + '</span>') + '</span>';
/* Helpers and teams as one line: one on the row itself by name; a team on its line items only, with what it has (the first two, then how many more). */
export const teamsText = e => teamsOn(e).map(t => t.name + (t.what.length ? ' (' + t.what.slice(0, 2).join(', ') + (t.what.length > 2 ? ' and ' + (t.what.length - 2) + ' more' : '') + ')' : '')).join('; ');
/* Column names over a list of rows, on a wide page only: a narrow one names each value where it stands. */
export const agHead = cols => '<div class="ag ag-h" aria-hidden="true">' + cols.map(c => '<span>' + esc(c) + '</span>').join('') + '</div>';
export const agendaRow = (e, s, link) => {
  const teams = teamsText(e);
  return '<div class="ag"><span class="time">' + esc(when(e, s)) + '</span><span class="ag-w">' + (link ? go('entries', e) : '<b>' + esc(titleOf(e)) + '</b>') + '</span>' +
    cell(W().owner, driOf(e), 'No ' + W().owner) + cell(helpersWord(), teams) + '</div>';
};
views.agenda = () => {
  const days = agendaDays();
  let h = head('Agenda', { actions: printBtn() });
  if (!days.length) return h + '<p class="empty">No days yet.</p>';
  for (const { s, rows } of days)
    h += '<div class="box"><div class="gh">' + secDot(s.key) + ' ' + esc(s.long || s.label) + (s.note ? ' <span class="gx">' + esc(s.note) + '</span>' : '') + '</div>' + (rows.length ? agHead(['When', 'What', W().owner, helpersWord()]) : '') +
      (rows.map(e => agendaRow(e, s, true)).join('') || '<p class="empty">Nothing planned yet.</p>') + '</div>';
  return h;
};
