/* The bank above a sheet that places people or things: what is in no row yet, put in one by picking it. */
import { X, CW, changes } from '../base/state.js';
import { esc, data } from '../base/html.js';
import { options, pick, chip } from '../parts/ui.js';
import { rowTitle } from '../base/rows.js';
import { backOf, linkTo, addPerson } from '../parts/cells.js';
import { linkRows } from '../base/calc.js';
import { outWhy, unplaced, twice, outNames, peopleIn, hasName } from '../base/sheets.js';
import { byText } from '../shared/rules.js';
/* A bank: what is still to place, each a chip that is put in a row by picking the row. What its
   own sheet leaves out (a dropdown column's "Left out when": an RSVP of No) is not waiting and is not shown, unless it is in a row all the same.
   With nothing left to place it says All assigned. say: the bank's name · chips · notes: what is wrong. */
function bank(say, chips, notes) {
  return '<section class="bank free' + (chips.length ? ' todo' : '') + '" aria-label="' + esc(say) + '"><p class="bk-h">' +
    (chips.length ? esc(say) + ' <b class="bk-n">' + chips.length + '</b>' : '<span class="good" aria-hidden="true">✓</span> All assigned') + '</p>' +
    (chips.length ? '<div class="bk-c">' + chips.join('') + '</div>' : '') + notes + '</section>';
}
const intoOpts = (t, n) => options(X.byTable.get(t.id).filter(r => hasName(t, r)).map(r => [r.id, rowTitle(t, r) + ' (' + n(r) + ')']), '', 'Put in…');
/* One still to place: picking a row (opts) puts it there. */
const bankChip = (t, name, id, carries, opts) => !CW() ? chip(esc(name)) : pick('<select id="' + esc(id) + '"' + carries + ' aria-label="' + esc('Put ' + name + ' in a row of ' + t.name) + '">' + opts + '</select>', name, 'bk-p');
/* One that should not be in the rows it is in, and a way out of each. */
const astray = (say, outs) => '<p class="warn bk-x">' + esc(say) + (CW() ? outs.map(([carries, what]) => ' <button type="button" class="lnk"' + carries + ' aria-label="' + esc(what) + '">Take out</button>').join('') : '') + '</p>';
/* For a sheet with a column that lists the rows linking to each of its rows: the rows of the other sheet that link to none yet (the people with no room). */
export function backFree(t) {
  for (const f of t.fields) {
    const b = backOf(t, f);
    if (!b) continue;
    const name = x => rowTitle(b.src, x), at = x => linkRows(b.lf, x[b.lf.key]), why = x => outWhy(b.src, x), all = X.byTable.get(b.src.id).filter(x => hasName(b.src, x)).sort((x, y) => byText(name(x), name(y)));
    if (!all.length) return '';
    const here = new Map();
    for (const x of all) for (const r of at(x)) here.set(r.id, (here.get(r.id) || 0) + 1);
    const free = all.filter(x => !at(x).length), opts = intoOpts(t, r => here.get(r.id) || 0);
    const chips = free.filter(x => !why(x)).map(x => bankChip(t, name(x), 'bk-' + x.id, data({ act: 'bank-put', id: x.id, f: b.lf.key }), opts));
    const stray = all.filter(x => at(x).length && why(x)).map(x => astray(name(x) + ' is in ' + at(x).map(r => rowTitle(t, r)).join(', ') + ', with ' + why(x) + '.',
      at(x).map(r => [data({ act: 'back-rm', id: x.id, f: b.lf.key, v: r.id }), 'Take ' + name(x) + ' out of ' + rowTitle(t, r)]))).join('');
    return bank('No ' + b.lf.label.toLowerCase() + ' yet', chips, stray);
  }
  return '';
}
changes['bank-put'] = (d, n) => n.value ? linkTo(d.id, d.f, n.value) : false;
export function freeLine(t) {                                  // who is still in no row, for a sheet that places each person once
  const f = t.fields.find(f => f.type === 'people' && f.once);
  if (!f || !X.names.length) return '';
  const free = unplaced(t, f), two = twice(t, f), out = outNames(), opts = intoOpts(t, r => peopleIn(r, f).length);
  const chips = free.filter(n => !out.has(n)).map((n, i) => bankChip(t, n, 'bk-' + t.id + '-' + i, data({ act: 'bank-name', f: f.key, v: n }), opts));
  const stray = X.byTable.get(t.id).flatMap(r => peopleIn(r, f).filter(n => out.has(n)).map(n => astray(n + ' is in ' + rowTitle(t, r) + ', with ' + out.get(n) + '.', [[data({ act: 'people-rm', id: r.id, f: f.key, v: n }), 'Take ' + n + ' out of ' + rowTitle(t, r)]]))).join('');
  return bank('Not placed yet', chips, stray +
    two.map(([n, rs]) => '<p class="bad bk-x">' + esc(n + ' is in ' + rs.length + ' rows at once: ' + rs.map(r => rowTitle(t, r)).join(', ') + '. Take them out of all but one.') + '</p>').join(''));
}
changes['bank-name'] = (d, n) => n.value ? addPerson(n.value, d.f, d.v) : false;
