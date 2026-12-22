/* An event's own Assignments: what each person has, by the kind of thing it is, and one person's things in full. It reads; a row links to where it
   is changed. */
import { esc } from '../base/html.js';
import { findBox } from '../parts/find.js';
import { W, X, views } from '../base/state.js';
import { moneyShort, pct, plural } from '../base/format.js';
import { byDay, lightName, secDot, sortedNames, tone } from '../base/rows.js';
import { go, refRow } from '../parts/fields.js';
import { personSummary } from '../base/stats.js';
import { count, head, href, kpis, shareBar } from '../parts/ui.js';
import { busiest, carry, kindsOf } from '../parts/carry.js';

const num = n => Number(n).toLocaleString('en-US');
const statusOf = ({ c, r }) => c !== 'rows' && r.status ? '<span class="st" data-tone="' + esc(tone(r.status)) + '">' + esc(lightName(r.status)) + '</span>' : '';
function person(name) {
  const s = personSummary(name), st = s.stats, kinds = kindsOf(), has = kinds.filter(x => s.parts[x.k]);
  let h = head(esc(name), { up: 'assignments', upName: 'Assignments', small: true, note: esc((X.memberOf.get(name) || []).join(', ')),
    more: '<a class="btn" href="' + href('people', name) + '">Their page</a>' });
  h += kpis([{ label: 'Has', value: num(s.lead), sub: has.length ? plural(has.length, 'kind') + ' of thing' : 'nothing of their own' }, { label: 'Helps on', value: num(s.help) },
    s.entriesLed ? { label: W().Done, value: pct(s.done, s.entriesLed) + '%', sub: s.done + ' of ' + plural(s.entriesLed, W().entry) } : null, s.money ? { label: 'Money on them', value: moneyShort(s.money), sub: 'planned or paid' } : null]);
  if (!s.lead && !s.help) return h + '<p class="empty">Nothing assigned yet.</p>';
  h += shareBar(has.map(x => ({ name: x.name, v: s.parts[x.k], c: x.c })), 'What ' + name + ' has', num);
  const box = (title, n, body) => n ? '<h3>' + esc(title) + count(n) + '</h3><div class="box">' + body + '</div>' : '';
  const days = rows => byDay(rows).map(([sec, list]) => '<div class="gh">' + (sec ? secDot(sec.key) + ' ' + esc(sec.long || sec.label) : 'On no day') + count(list.length) + '</div>' + list.map(x => refRow(x.c, x.r, statusOf(x))).join('')).join('');
  h += box(W().Entries, st.entries.length, days(st.entries));
  const bySheet = new Map(); for (const { t, r } of st.rows) bySheet.set(t, (bySheet.get(t) || []).concat([r]));
  h += box('Sheet rows', st.rows.length, [...bySheet].map(([t, rows]) => '<div class="gh"><a class="lnk" href="' + href('t', t.id) + '">' + esc(t.name) + '</a>' + count(rows.length) + '</div>' + rows.map(r => '<div class="rr"><div class="who">' + go('rows', r) + '</div></div>').join('')).join(''));
  const helps = st.helping.concat(st.viaGroups, st.rowHelps).map(x => refRow(x.c, x.r, statusOf(x), esc(x.why)));
  return h + box('Helps on', helps.length, helps.join(''));
}
views.assignments = name => {
  if (name && X.names.includes(name)) return person(name);
  const people = sortedNames().map(n => Object.assign({ name: n }, personSummary(n))), shown = busiest(people);
  let h = head('Assignments') + (shown.length > 1 ? '<div class="tools">' + findBox('assignments') + '</div>' : '');
  return h + (shown.length ? carry(shown) : '<p class="empty">Nobody is assigned to anything yet.</p>');
};
