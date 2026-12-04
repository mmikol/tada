/* A row's fields as the forms and rows show them: who has it, its status, a field that saves itself, the six questions. */
import { esc } from './html.js';
import { CW, S, W, X, acts, changes } from './state.js';
import { ownerValue, ownersOf } from './indexing.js';
import { ctxOf, entryOf, holders, lead, lightName, rowName, sortedNames, titleOf, tone } from './rows.js';
import { NOBODY, STOPLIGHT } from './model.js';
import { line, pick, tag } from './ui.js';
import { an } from './format.js';
import { curOf, write } from './write.js';
import { render } from './render.js';
/* Who has a row, as one plain drop-down: everyone A–Z, then each group A–Z, then "No one needed"; an event's starts with who has its line items.
   Choosing names the one DRI (a row keeps its helpers); "Several…" opens the row's form, where more DRIs and helpers are added (whoEdit).
   The value is written over the picker with a person mark (app.css .who). */
const alpha = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
export const ownerSel = (ctx, c, r, parent) => {
  const l = lead(r, parent), names = holders(r, parent), item = c === 'items', people = sortedNames(), groups = X.teams.map(g => g.name).filter(g => !people.includes(g)).sort(alpha);
  const cur = l.how === 'via' || l.how === 'none' || (l.how === 'help' && !item) ? '' : l.how === 'nobody' ? NOBODY : names.join(' + ');      // an event's helpers are shown beside it, not as its DRI
  const blank = l.how === 'via' ? '↳ ' + (l.nobody ? NOBODY : l.who.join(' + ')) : item ? 'No one yet' : 'No ' + W().owner;
  const opt = (v, label, on) => '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>';
  let o = opt('', blank, !cur);
  if (cur && cur !== NOBODY && !people.includes(cur) && !groups.includes(cur)) o += opt('@keep', cur, true);      // several, or a name no longer on the list
  const lines = item ? [] : [...new Set((X.kids.get(r.id) || []).flatMap(it => holders(it)))].filter(n => n !== cur).sort(alpha);      // an event offers first who already has its line items
  if (lines.length) o += '<option disabled>— on its lines —</option>' + lines.map(n => opt(n, groups.includes(n) ? n + ' (group)' : n, false)).join('') + '<option disabled>— everyone —</option>';
  o += people.map(n => opt(n, n, n === cur)).join('') + groups.map(g => opt(g, g + ' (group)', g === cur)).join('') + opt(NOBODY, NOBODY, cur === NOBODY) + (CW() ? opt('@more', 'Several…', false) : '');
  const label = (item ? 'Who has ' : W().owner + ' for ') + (titleOf(r) || 'this row');
  return pick('<select id="' + esc(ctx + '-' + r.id + '-owner') + '" class="s" data-act="who-pick" data-c="' + esc(c) + '" data-id="' + esc(r.id) + '" data-v="' + esc(cur) + '" aria-label="' + esc(label) + '"' +
    (l.how === 'via' ? ' data-via="1"' : '') + (CW() ? '' : ' disabled') + '>' + o + '</select>', cur || blank, 'who' + (cur ? '' : item ? ' open' : ' none'));
};
changes['who-pick'] = (d, t) => {
  const v = t.value;
  const r = curOf(d.c, d.id);
  if (v === '@keep' || !r) return false;
  if (v === '@more') { S.edit = d.c + '/' + d.id; S.confirm = null; S.ui.new = null; return; }      // its form, where Add a DRI is
  write(d.c, d.id, d.c === 'items' ? { owner: v, helpers: [] } : { owner: v, helpers: (r.helpers || []).filter(x => x !== v) });
};
/* A row's status: a stoplight. Red not started, amber in progress, green GTG (good to go); the colour is a dot beside the word (app.css .light). */
export const statusSel = (ctx, c, r) => {
  const cur = lightName(r.status), label = 'Status of ' + (titleOf(r) || 'this row');
  return pick('<select id="' + esc(ctx + '-' + r.id + '-status') + '" class="s" data-c="' + esc(c) + '" data-id="' + esc(r.id) + '" data-f="status" data-v="' + esc(r.status || '') + '" aria-label="' + esc(label) + '"' + (CW() ? '' : ' disabled') + '>' +
    STOPLIGHT.map(x => '<option' + (x.name === cur ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>', cur, 'light ' + tone(r.status));
};
export const go = (c, r, label) => '<button type="button" class="lnk" data-act="go" data-c="' + c + '" data-id="' + esc(r.id) + '">' + esc(label || (c === 'entries' && !r.title && r.slot ? r.slot + ' (nothing yet)' : rowName(c, r))) + '</button>';
export function refRow(c, r, ctl, extra) {
  return '<div class="rr"><div class="who">' + go(c, r) + '<span class="ctx">' + esc(ctxOf(c, r)) + (extra ? tag(extra) : '') + '</span></div><div class="ctl">' + (ctl || '') + '</div></div>';
}
/* One field of a row, without its label: it saves itself as it is changed. */
export function ctl(ctx, c, r, f, type, attrs) {
  const id = esc(ctx + '-' + r.id + '-' + f), v = r[f] == null ? '' : r[f];
  const common = ' id="' + id + '" data-c="' + c + '" data-id="' + esc(r.id) + '" data-f="' + esc(f) + '"' + (attrs || '') + (CW() ? '' : ' disabled');
  return type === 'textarea' ? '<textarea' + common + '>' + esc(v) + '</textarea>' : type === 'text' ? line(common, v) : '<input type="' + type + '" value="' + esc(v) + '"' + common + '>';
}
/* The forms ask the same six questions of every row, Who, What, When, Where, Why and Notes:
   six(label, id of the box the label names, what goes beside it). */
export const six = (label, forId, inner) => '<div class="f6">' + (forId ? '<label class="k" for="' + esc(forId) + '">' : '<span class="k">') + esc(label) + (forId ? '</label>' : '</span>') + '<div class="v">' + inner + '</div></div>';
export const sixForm = (fields, end) => '<div class="ed"><div class="six">' + fields.join('') + '</div>' + end + '</div>';
/* Who, in a row's form: its DRIs, any number, and on a day's or a list's row its helpers, any number. Each is a person or a group, added from a
   plain drop-down and taken off with its ×. A line item has DRIs only; with none it follows its event (shown, not stored). */
const alphaOf = list => list.slice().sort(alpha);
export function whoEdit(ctx, c, r, parent) {
  const item = c === 'items', l = lead(r, parent), people = sortedNames(), groups = alphaOf(X.teams.map(g => g.name).filter(g => !people.includes(g)));
  const dris = item ? (l.how === 'own' || l.how === 'grp' || l.how === 'help' ? holders(r, parent) : []) : ownersOf(r);      // an item's old helpers read as its DRIs, as its picker shows them
  const helpers = item ? [] : (r.helpers || []).filter(n => !dris.includes(n)), on = dris.concat(helpers), addId = ctx + '-' + r.id + '-addw';
  const chips = (list, role) => list.map(n => '<span class="hp">' + esc(n) + (groups.includes(n) ? ' <small>group</small>' : '') + (CW() ? '<button type="button" data-act="who-rm" data-role="' + role + '" data-c="' + c + '" data-id="' + esc(r.id) + '" data-v="' + esc(n) + '" aria-label="' + esc('Remove ' + n + ' as ' + (role === 'dri' ? W().owner : W().helper)) + '">×</button>' : '') + '</span>').join('');
  const add = (id, role, first, nobody) => !CW() ? '' : '<select id="' + esc(id) + '" class="auto-w" data-act="who-add" data-role="' + role + '" data-c="' + c + '" data-id="' + esc(r.id) + '" aria-label="' + esc(first) + '"><option value="">' + esc('+ ' + first) + '</option>' +
    people.filter(n => !on.includes(n)).map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') + groups.filter(n => !on.includes(n)).map(n => '<option value="' + esc(n) + '">' + esc(n + ' (group)') + '</option>').join('') +
    (nobody ? '<option value="' + esc(NOBODY) + '">' + esc(NOBODY) + '</option>' : '') + '</select>';
  const none = l.how === 'nobody' ? NOBODY : l.how === 'via' ? '↳ ' + (l.nobody ? NOBODY : l.who.join(' + ')) + ' (from the ' + W().entry + ')' : l.how === 'grp' && !item ? '↳ ' + l.who.join(' + ') + ' (helping, so it has it)' : '';
  const driLine = '<div class="hps">' + chips(dris, 'dri') + (!dris.length && none ? '<span class="muted">' + esc(none) + '</span>' : '') + add(addId, 'dri', dris.length ? 'Add another ' + W().owner : 'Add ' + an(W().owner), !dris.length && l.how !== 'nobody') + '</div>';
  if (item) return six('Who', CW() ? addId : '', driLine);
  const helpLine = '<div class="hps">' + chips(helpers, 'helper') + add(ctx + '-' + r.id + '-addh', 'helper', 'Add ' + an(W().helper === W().helper.toUpperCase() ? W().helper : W().helper.toLowerCase()), false) + '</div>';
  return six('Who', CW() ? addId : '', '<div class="wl"><span class="wk">' + esc(W().owner) + '</span>' + driLine + '</div><div class="wl"><span class="wk">' + esc(W().Helpers) + '</span>' + helpLine + '</div>');
}
/* A line item's description is its notes; an amount saved before Dec 3 is shown in front of them, and is folded into them once they are changed. */
changes.describe = (d, t) => { if (!curOf('items', d.id)) return false; write('items', d.id, { notes: t.value.trim(), qty: null, unit: '' }); setTimeout(render, 350); return false; };
acts.set = d => { write(d.c, d.id, { [d.f]: d.v }); };
/* Take a name off a row: off its DRIs or its helpers (data-role), or, with neither said (a group's page), off both. */
acts['who-rm'] = d => {
  const r = curOf(d.c, d.id), p = {}, item = d.c === 'items';
  if (!r) return;
  const dris = item ? holders(r, entryOf(r)) : ownersOf(r);
  if (d.role !== 'helper' && dris.includes(d.v)) { p.owner = ownerValue(dris.filter(x => x !== d.v)); if (item) p.helpers = []; }
  if (d.role !== 'dri' && (r.helpers || []).includes(d.v)) p.helpers = r.helpers.filter(x => x !== d.v);
  if (Object.keys(p).length) write(d.c, d.id, p);
};
/* Add a name to a row: as one more DRI, or as a helper. A name is one or the other, never both; "No one needed" says nobody, on purpose. */
changes['who-add'] = (d, t) => {
  const r = curOf(d.c, d.id), v = t.value, item = d.c === 'items';
  if (!r || !v) return;
  if (v === NOBODY) return write(d.c, d.id, item ? { owner: NOBODY, helpers: [] } : { owner: NOBODY });
  if (d.role === 'helper') return write(d.c, d.id, { helpers: (r.helpers || []).filter(x => x !== v).concat([v]), owner: ownerValue(ownersOf(r).filter(x => x !== v)) });
  const dris = item ? holders(r, entryOf(r)).filter(() => ['own', 'grp', 'help'].includes(lead(r, entryOf(r)).how)) : ownersOf(r);
  write(d.c, d.id, item ? { owner: ownerValue(dris.concat([v])), helpers: [] } : { owner: ownerValue(dris.concat([v])), helpers: (r.helpers || []).filter(x => x !== v) });
};
acts['helper-rm'] = d => { const r = curOf(d.c, d.id); if (r) write(d.c, d.id, { helpers: (r.helpers || []).filter(x => x !== d.v) }); };
