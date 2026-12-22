/* A row's fields as the forms and rows show them: who has it, its status, a field that saves itself, the six questions. */
import { esc, data } from '../base/html.js';
import { CW, W, acts, changes } from '../base/state.js';
import { ownerValue, ownersOf } from '../base/indexing.js';
import { ctxOf, isMeal, lead, leadNames, lightName, rowName, sortedNames, titleOf, tone, sortedGroups } from '../base/rows.js';
import { NOBODY, STOPLIGHT } from '../base/model.js';
import { line, options, pick, tag, chip, addPick, openForm } from './ui.js';
import { an } from '../base/format.js';
import { curOf, write } from '../edit/write.js';
/* Who has a row, as one plain drop-down: everyone A–Z, then each group A–Z, then "No one needed".
   Choosing names the one lead (a row keeps its helpers); "Several…" opens the row's form, where more leads and helpers are added (whoEdit).
   The value is written over the picker with a person mark (app.css .who). */
const asGroup = g => [g, g + ' (group)'];
/* Everyone a row can be given to, as a picker's choices: the people A–Z, the groups, and nobody on purpose. */
export const whoOpts = () => sortedNames().concat(sortedGroups().map(asGroup), [NOBODY]);
/* Whose rows a page shows: everyone's, or one person's or group's. of: what their name is followed by ("Ana’s shopping list"). */
export const whosePick = (act, label, names, who, of) => !names.length ? ''
  : pick('<select class="s"' + data({ act, v: who }) + ' aria-label="' + esc(label) + '">' + options(names, who, 'Everyone') + '</select>', who ? who + (of ? '’s' + of : '') : 'Everyone', 'framed who');
export const ownerSel = (ctx, c, r) => {
  const people = sortedNames(), groups = sortedGroups();
  const cur = leadNames(lead(r));      // a row's helpers are shown beside it, not as its lead
  const blank = 'No ' + W().ownerInText, keep = cur && cur !== NOBODY && !people.includes(cur) && !groups.includes(cur);      // keep: several, or a name no longer on the list
  const o = options([['', blank]].concat(keep ? [['@keep', cur]] : [], whoOpts(), CW() ? [['@more', 'Several…']] : []), keep ? '@keep' : cur);
  const label = W().owner + ' for ' + (titleOf(r) || 'this row');
  return pick('<select id="' + esc(ctx + '-' + r.id + '-owner') + '" class="s"' + data({ act: 'who-pick', c, id: r.id, v: cur }) + ' aria-label="' + esc(label) + '"' +
    (CW() ? '' : ' disabled') + '>' + o + '</select>', cur || blank, 'who' + (cur ? '' : ' none'));
};
changes['who-pick'] = (d, t) => {
  const v = t.value;
  const r = curOf(d.c, d.id);
  if (v === '@keep' || !r) return false;
  if (v === '@more') { openForm(d.c + '/' + d.id); return; }      // its form, where Add a lead is
  write(d.c, d.id, { owner: v, helpers: (r.helpers || []).filter(x => x !== v) });
};
/* A row's status: a stoplight. Red not started, amber in progress, green GTG (good to go); the colour is a dot beside the word (app.css .light). */
export const statusSel = (ctx, c, r) => {
  const cur = lightName(r.status), label = 'Status of ' + (titleOf(r) || 'this row');
  return pick('<select id="' + esc(ctx + '-' + r.id + '-status') + '" class="s"' + data({ c, id: r.id, f: 'status', v: r.status || '' }) + ' aria-label="' + esc(label) + '"' + (CW() ? '' : ' disabled') + '>' +
    STOPLIGHT.map(x => '<option' + (x.name === cur ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>', cur, 'light ' + tone(r.status));
};
export const go = (c, r, label) => '<button type="button" class="lnk"' + data({ act: 'go', c, id: r.id }) + '>' + esc(label || (c === 'entries' && !r.title && r.slot ? r.slot + ' (nothing yet)' : rowName(c, r))) + '</button>';
/* A row as one line of a list of rows: its name, which opens it, when it is, and what can be changed there. ctl, extra: markup. */
export function refRow(c, r, ctl, extra) {
  return '<div class="rr"><div class="who">' + go(c, r) + '<span class="ctx">' + esc(ctxOf(c, r)) + (extra ? tag(extra) : '') + '</span></div><div class="ctl">' + (ctl || '') + '</div></div>';
}
/* One field of a schedule row, without its label: it saves itself as it is changed. say: its name, where no label on the page names it. */
export function ctl(ctx, e, f, { type = 'text', say = '' } = {}) {
  const v = e[f] == null ? '' : e[f], at = ' id="' + esc(ctx + '-' + e.id + '-' + f) + '"' + data({ c: 'entries', id: e.id, f }) + (say ? ' aria-label="' + esc(say) + '"' : '') + (CW() ? '' : ' disabled');
  return type === 'textarea' ? '<textarea' + at + '>' + esc(v) + '</textarea>' : type === 'text' ? line(at, v) : '<input type="' + type + '" value="' + esc(v) + '"' + at + '>';
}
/* The forms ask the same six questions of every row, Who, What, When, Where, Why and Notes:
   six(label, id of the box the label names, what goes beside it). */
export const six = (label, forId, inner) => '<div class="f6">' + (forId ? '<label class="k" for="' + esc(forId) + '">' : '<span class="k">') + esc(label) + (forId ? '</label>' : '</span>') + '<div class="v">' + inner + '</div></div>';
export const sixForm = (fields, end) => '<div class="ed"><div class="six">' + fields.join('') + '</div>' + end + '</div>';
/* Who, in a row's form: its leads, any number, and on a day's or a list's row its helpers, any number, and on a meal its crew (the event's crew
   word: Cleanup crew). Each is a person or a group, added from a plain drop-down and taken off with its ×. A name is a lead or a helper, never both;
   the crew is its own job, so anyone can be on it. */
export function whoEdit(ctx, c, r) {
  const l = lead(r), people = sortedNames(), groups = sortedGroups();
  const dris = ownersOf(r);
  const helpers = (r.helpers || []).filter(n => !dris.includes(n)), on = dris.concat(helpers), addId = ctx + '-' + r.id + '-addw';
  const chips = (list, role) => list.map(n => chip(esc(n) + (groups.includes(n) ? ' <small>group</small>' : ''), CW() && data({ act: 'who-rm', role, c, id: r.id, v: n }), 'Remove ' + n + ' as ' + { dri: W().owner, helper: W().helper, crew: W().Crew }[role])).join('');
  const add = (id, role, first, nobody, taken = on) => !CW() ? '' : addPick(id, data({ act: 'who-add', role, c, id: r.id }), first, people.filter(n => !taken.includes(n)).concat(groups.filter(n => !taken.includes(n)).map(asGroup), nobody ? [NOBODY] : []), '+ ' + first, 'auto-w');
  const none = l.how === 'nobody' ? NOBODY : l.how === 'grp' ? '↳ ' + l.who.join(' + ') + ' (helping, so it has it)' : '';
  const driLine = '<div class="hps">' + chips(dris, 'dri') + (!dris.length && none ? '<span class="muted">' + esc(none) + '</span>' : '') + add(addId, 'dri', dris.length ? 'Add another ' + W().ownerInText : 'Add ' + an(W().ownerInText), !dris.length && l.how !== 'nobody') + '</div>';
  const helpLine = '<div class="hps">' + chips(helpers, 'helper') + add(ctx + '-' + r.id + '-addh', 'helper', 'Add ' + an(W().helper === W().helper.toUpperCase() ? W().helper : W().helper.toLowerCase()), false) + '</div>';
  const crew = r.crew || [], crewLine = isMeal(r) || crew.length ? '<div class="wl"><span class="wk">' + esc(W().Crew) + '</span><div class="hps">' + chips(crew, 'crew') +
    add(ctx + '-' + r.id + '-addc', 'crew', 'Add to the ' + W().Crew.toLowerCase(), false, crew) + '</div></div>' : '';
  return six('Who', CW() ? addId : '', '<div class="wl"><span class="wk">' + esc(W().owner) + '</span>' + driLine + '</div><div class="wl"><span class="wk">' + esc(W().Helpers) + '</span>' + helpLine + '</div>' + crewLine);
}
acts.set = d => { write(d.c, d.id, { [d.f]: d.v }); };
/* Take a name off a row: off its leads, its helpers or its crew (data-role), or, with none said (a group's page), off all three. */
acts['who-rm'] = d => {
  const r = curOf(d.c, d.id), p = {};
  if (!r) return;
  if ((!d.role || d.role === 'crew') && (r.crew || []).includes(d.v)) p.crew = r.crew.filter(x => x !== d.v);
  if (d.role === 'crew') { if (p.crew) write(d.c, d.id, p); return; }
  const dris = ownersOf(r);
  if (d.role !== 'helper' && dris.includes(d.v)) p.owner = ownerValue(dris.filter(x => x !== d.v));
  if (d.role !== 'dri' && (r.helpers || []).includes(d.v)) p.helpers = r.helpers.filter(x => x !== d.v);
  if (Object.keys(p).length) write(d.c, d.id, p);
};
/* Add a name to a row: as one more lead, as a helper, or to its crew. A name is a lead or a helper, never both; "No one needed" says nobody, on purpose. */
changes['who-add'] = (d, t) => {
  const r = curOf(d.c, d.id), v = t.value;
  if (!r || !v) return;
  if (d.role === 'crew') return write(d.c, d.id, { crew: (r.crew || []).filter(x => x !== v).concat([v]) });
  if (v === NOBODY) return write(d.c, d.id, { owner: NOBODY });
  if (d.role === 'helper') return write(d.c, d.id, { helpers: (r.helpers || []).filter(x => x !== v).concat([v]), owner: ownerValue(ownersOf(r).filter(x => x !== v)) });
  write(d.c, d.id, { owner: ownerValue(ownersOf(r).concat([v])), helpers: (r.helpers || []).filter(x => x !== v) });
};
