/* Who carries what, drawn one way wherever it is shown (Assignments, People, the Overview): a bar for each person in parts, one part
   for each kind of thing they have, with a column of figures for each kind beside it. */
import { esc } from '../base/html.js';
import { W } from '../base/state.js';
import { pct } from '../base/format.js';
import { ALL_LISTS } from '../base/model.js';
import { href, meter, partsBar, partsLegend } from './ui.js';
import { byText } from '../shared/rules.js';

/* The kinds of thing a person can have, in one order and one colour each wherever they are drawn: the rows of the schedule (by the event's own
   word for them), a sheet row on each list, and a sheet row on none. */
export const kindsOf = () => [['entries', W().Entries, 's1']].concat(ALL_LISTS.map((l, i) => [l[0], l[1], 's' + (i + 2)]), [['rows', 'Sheet rows', 's6']]).map(([k, name, c]) => ({ k, name, c }));
const personLink = p => '<a class="lnk" href="' + href('assignments', p.name) + '">' + esc(p.name) + '</a>';
/* The people with something on them, the most first. */
export const busiest = people => people.filter(p => p.lead || p.help).sort((a, b) => b.lead - a.lead || b.help - a.help || byText(a.name, b.name));
const inWords = (p, kinds) => kinds.filter(x => p.parts[x.k]).map(x => p.parts[x.k] + ' ' + x.name.toLowerCase()).join(', ');
/* people: [{ name, lead, parts, entriesLed, done, help }] (personSummary). A kind nobody shown has any of gets no column and no place in the key.
   link: what a person's name is, as markup; extra: one more column, [heading, person => markup]; cls: a class for the table. */
export function carry(people, link = personLink, extra, cls = '') {
  const kinds = kindsOf().filter(x => people.some(p => p.parts[x.k])), max = Math.max(1, ...people.map(p => p.lead)), ww = W();
  return partsLegend(kinds.map(x => [x.c, x.name])) + meter(['Person', 'What they have'].concat(kinds.map(x => x.name), ['All', ww.Done, 'Helps'], extra ? [extra[0]] : []),
    people.map(p => [link(p), partsBar(kinds.map(x => [x.c, p.parts[x.k], x.name]), max, p.name + ': ' + (inWords(p, kinds) || 'nothing of their own'))]
      .concat(kinds.map(x => String(p.parts[x.k] || '')), [String(p.lead || ''), p.entriesLed ? pct(p.done, p.entriesLed) + '%' : '', String(p.help || '')], extra ? [extra[1](p)] : [])), 'carry wide' + (cls ? ' ' + cls : ''));
}
