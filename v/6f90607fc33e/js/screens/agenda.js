/* The daily agenda: each day's rows in time order, with who leads each one and the teams on it. The meal plan on the Overview and the printed
   agenda read the same rows through these helpers. */
import { findBox } from '../parts/find.js';
import { printBtn } from '../parts/paper.js';
import { data, esc } from '../base/html.js';
import { W, X, views } from '../base/state.js';
import { fmtDate, fmtSpan } from '../base/format.js';
import { ownersOf } from '../base/indexing.js';
import { daySecs, dayKey, lead, leadNames, hasTitle, secDot, titleOf } from '../base/rows.js';
import { go } from '../parts/fields.js';
import { head, rmBtn } from '../parts/ui.js';

const isGroup = n => X.team.has(n) && !X.names.includes(n);
/* Who helps on a row, and the teams on it: its helpers (people or groups) and any group named as its lead, then its crew, each with its
   crew's name in brackets. */
function teamsOn(e) {
  const out = new Map(), add = (n, what) => { if (!out.has(n)) out.set(n, []); if (what) out.get(n).push(what); };
  for (const n of ownersOf(e).filter(isGroup).concat((e.helpers || []).filter(n => !ownersOf(e).includes(n)))) add(n);
  const job = W().crew.charAt(0).toUpperCase() + W().crew.slice(1);
  for (const n of e.crew || []) add(n, job);
  return [...out].map(([name, what]) => ({ name, what }));
}
/* Who leads a row, as text: its leads, or with none a group helping on it; empty when nobody is (its helpers are listed beside it). */
export const driOf = e => leadNames(lead(e));
/* A meal's crew: who is on it. */
export const crewOf = e => [...new Set(e.crew || [])].join(', ');
/* Each day and its rows: a day's own, in time order, then the rows of a list that are due that day. */
export const agendaDays = () => daySecs().map(s => {
  const own = (X.bySec[s.key] || []).filter(hasTitle), due = Object.values(X.bySec).flat().filter(e => hasTitle(e) && e.sec !== s.key && dayKey(e) === s.key);
  return { s, rows: own.concat(due) };
});
export const helpersWord = () => W().Helpers + ' and teams';
/* When a row is, its end apart from its start: a narrow card puts one under the other. */
function whenOf(e, s) {
  const span = e.sec === s.key ? fmtSpan(e.start, e.end) : 'Due ' + fmtDate(e.due), start = fmtSpan(e.start);
  return e.sec === s.key && start && span !== start ? esc(start) + '<i><s>–</s>' + esc(fmtSpan(e.end)) + '</i>' : esc(span);
}
/* A value with its column's name, for a narrow page. none: who leads it, and what it says in red when nobody does. */
export const agCell = (k, v, none) => '<span class="ag-c' + (none ? ' who' + (v ? '' : ' none') : '') + '"><span class="k">' + esc(k) + '</span>' + (v ? esc(v) : '<span class="' + (none ? 'bad' : 'muted') + '">' + esc(none || '—') + '</span>') + '</span>';
/* Helpers and teams as one line: each by name, a crew with what it does (the first two jobs, then how many more). */
export const teamsText = e => teamsOn(e).map(t => t.name + (t.what.length ? ' (' + t.what.slice(0, 2).join(', ') + (t.what.length > 2 ? ' and ' + (t.what.length - 2) + ' more' : '') + ')' : '')).join('; ');
/* Column names over a list of rows, on a wide page only: a narrow one names each value where it stands. */
export const agHead = cols => '<div class="ag ag-h" aria-hidden="true">' + cols.map(c => '<span>' + esc(c) + '</span>').join('') + '</div>';
const agendaRow = (e, s, i) => {
  const teams = teamsText(e), when = whenOf(e, s);
  return '<div class="ag' + (i && !when ? ' on' : '') + '"><span class="time">' + when + '</span><span class="ag-w">' + go('entries', e) + rmBtn(data({ act: 'entry-del', id: e.id }), titleOf(e)) + '</span>' +
    agCell(W().owner, driOf(e), 'No ' + W().ownerInText) + agCell(helpersWord(), teams) + '</div>';
};
views.agenda = () => {
  const days = agendaDays();
  let h = head('Agenda', { pen: days.map(d => d.s.color), more: printBtn() });
  if (!days.length) return h + '<p class="empty">No days yet.</p>';
  h += '<div class="tools">' + findBox('the agenda') + '</div>';
  for (const { s, rows } of days)
    h += '<div class="box agb agd"><div class="gh">' + secDot(s.key) + ' ' + esc(s.long || s.label) + (s.note ? ' <span class="gx">' + esc(s.note) + '</span>' : '') + '</div>' + (rows.length ? agHead(['When', 'What', W().owner, helpersWord()]) : '') +
      (rows.map((e, i) => agendaRow(e, s, i)).join('') || '<p class="empty">Nothing planned yet.</p>') + '</div>';
  return h;
};
