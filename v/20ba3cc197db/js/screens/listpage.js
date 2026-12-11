/* TODO, Shop and Pack as pages, and the parts of one the run sheet is made of too (run.js): a line, its tick box, its editing and its blank row.
   TODO, Shop and Pack are made from sheets (lists.js): the rows each sheet puts on them, by who has them, each opening its row on its sheet,
   where it is changed. Whose lists narrows them to one person's or group's; All is every list, one after another. Printing a list is Print's job.
   Each line has a box to tick it off as it is bought, packed or done, live: it sets the row's own status on its sheet (lists.js doneCol), so
   everyone's lists and the sheet change with it, and the lines ticked off sink, struck through, under the rest. */
import { esc, data } from '../base/html.js';
import { CW, changes, acts, S, W, X, submits, views } from '../base/state.js';
import { byLine, listHome, stagesOf, storesIn, storeKey, NO_STORE, byPerson, sheetLines, rowIsMine, atStore, untickTo } from '../base/lists.js';
import { cellEdit } from '../parts/cells.js';
import { qtyText } from '../base/format.js';
import { go, whosePick } from '../parts/fields.js';
import { rowAsk } from '../sheets/tables.js';
import { swipes } from '../parts/swipe.js';
import { ALL_LISTS, listName, LISTS } from '../base/model.js';
import { count, picker, href, head } from '../parts/ui.js';
import { blankRow } from '../edit/structure.js';
import { asKept } from '../base/calc.js';
import { create, curOf, write } from '../edit/write.js';
import { render } from '../draw/render.js';
import { everyone, tableDef } from '../base/rows.js';
import { findBox } from '../parts/find.js';
import { setView } from '../parts/navigate.js';
import { openPrint } from './print.js';

export const tickBox = l => l.tick ? '<input type="checkbox" class="ltk"' + data({ act: 'line-tick', id: l.r.id, l: l.list }) + (l.done ? ' checked' : '') + (CW() ? '' : ' disabled') + ' aria-label="' + esc(l.title) + '">' : '';
/* Sort, beside Whose, orders the lines in each box, A–Z unless another is picked; the lines ticked off stay under the rest. */
const SORTS = [['az', 'A–Z'], ['za', 'Z–A'], ['qty', 'Most first'], ['new', 'Newest first']], many = l => Number(l.qty) || 0;
const ORDER = { az: byLine, za: (a, b) => byLine(b, a), qty: (a, b) => many(b) - many(a) || byLine(a, b), new: (a, b) => (b.r.seq || 0) - (a.r.seq || 0) || byLine(a, b) };
let sortBy = 'az';
const doneLast = (a, b) => a.done - b.done || (ORDER[sortBy] || byLine)(a, b);
changes['list-sort'] = (d, t) => { sortBy = t.value; };
/* A line is its name, its notes and how many: nothing about the sheet it came from or the row's other columns. Shop goes store by store when
   any of its lines names a store; a line says who has it where its box does not.
   The count at its end is always what it comes to (How many × its events, when it is per event).
   Edit, beside Print, turns editing on for every list and the run sheet: each line's quantity, unit and (on Shop) store are boxes, each under
   its column's name, changed in place on the row; a line's name opens its whole row, and each box starts with a line to add to it. Off, a list is for reading and ticking off. */
let editing = false;
export const listEditing = () => CW() && editing;
export const editToggle = () => CW() ? '<button type="button" class="btn' + (editing ? ' pri' : '') + '" data-act="list-edit" aria-pressed="' + editing + '">' + (editing ? 'Done' : 'Edit') + '</button>' : '';
acts['list-edit'] = () => { editing = !editing; S.ui.lineOpen = ''; };
const lineEdits = l => {
  const box = (f, c) => f ? '<label class="le ' + c + '"><span class="lel">' + esc(f.label) + '</span>' + cellEdit(l.t, l.r, f, f.label) + '</label>' : '';
  const boxes = box(l.qtyCol, 'lq') + box(l.unitCol, 'lu') + (l.list === 'shopping' ? box(l.whereCol, 'ls') : '');
  return boxes && '<span class="ledit">' + boxes + '</span>';
};
const rowLine = (l, store, showWho) => {
  const ed = listEditing(), open = lineIsOpen(l), edits = ed && !open && !l.from ? lineEdits(l) : '', qty = qtyText(l), who = store === 'who' || showWho ? l.who.join(', ') : '';
  const name = ed || open ? lineName(l, open) : CW() ? '<span class="lname">' + esc(l.title) + '</span>' : go('rows', l.r);
  return '<div class="rr ln' + (edits ? ' led' : '') + (l.done ? ' ldone' : '') + (open ? ' lopen' : '') + '"' + lineSwipes(l) + '>' + tickBox(l) + '<div class="who">' + name + (l.notes ? '<span class="lnote">' + esc(l.notes) + '</span>' : '') + '</div>' +
    (qty || who ? '<div class="lend">' + (qty ? '<span class="lqty">' + esc(qty) + '</span>' : '') + (who ? '<span class="lwho">' + esc(who) + '</span>' : '') + '</div>' : '') + edits + (open ? lineAll(l) : '') + rowAsk(l.r.id, l.title, l.list) + '</div>';
};
/* A line's name pressed opens the whole row under it, every column changed in place, as on its sheet; pressed again, it closes. Swiped right
   (swipe.js) a line opens so with Edit off too, its name then the button that closes it; swiped left it asks to delete its row. */
export const lineIsOpen = l => CW() && S.ui.lineOpen === l.list + ':' + l.r.id;
export const lineName = (l, open) => '<button type="button" class="lnk"' + data({ act: 'line-open', id: l.r.id, l: l.list }) + ' aria-expanded="' + open + '">' + esc(l.title) + '</button>';
export const lineSwipes = l => swipes('line-open', 'row-ask', { id: l.r.id, l: l.list });
export const lineAll = l => '<div class="lfull">' + l.t.fields.map(f => '<div class="lf"><span class="lfl">' + esc(f.label) + '</span>' + cellEdit(l.t, l.r, f) + '</div>').join('') +
  '<div class="lf lgo">' + go('rows', l.r, 'Open on ' + l.t.name) + '</div></div>';
acts['line-open'] = d => { const k = d.l + ':' + d.id; S.ui.lineOpen = S.ui.lineOpen === k ? '' : k; };      // by list too: a row shopped is on Shop and on Pack
/* Each box starts with a line to add to it, as a sheet's groups do: typed there, a row is added to the sheet the list is made from (listHome), put
   on this list, and given what the box it was typed in stands for (its store; who has it), and whose lists are shown.
   Pressed, it shows boxes for the sheet's quantity and unit too (when it has them) and an Add button; Enter in any of them adds it, and so does leaving them. */
const NONE = () => 'No ' + W().owner + ' yet';
/* k: the list; gi: the box's place on the page, for the id. at: what the box stands for, each of them or ''. */
/** @param {string} k  @param {string|number} gi  @param {{ hint: string, person?: string, store?: string, when?: string, day?: string }} at */
export const listAdd = (k, gi, { hint, person = '', store = '', when = '', day = '' }) => {
  const home = listEditing() && listHome(k, !!when);
  if (!home) return '';
  const id = 'ladd-' + k + '-' + gi, { qin, as } = home.c, say = 'Add to ' + (listName(k) || 'the list') + (store && ' at ' + store) + (person && ' for ' + person);
  const typed = ' data-act="list-add-left" autocomplete="off" enterkeyhint="done"', more = (f, c) => f ? '<input class="ga-x ' + c + '" data-x="' + c + '"' + typed + ' placeholder="' + esc(f.label) + '" aria-label="' + esc(f.label) + '"' + (f.type === 'number' ? ' inputmode="decimal"' : '') + '>' : '';
  return '<div class="ladd"><form class="ga add"' + data({ act: 'list-add', l: k, p: person, s: store, w: when, d: day }) + '><label class="ga-i" for="' + esc(id) + '" aria-hidden="true">+</label>' +
    '<input id="' + esc(id) + '" class="ga-n"' + typed + ' placeholder="' + esc(hint) + '" aria-label="' + esc(say) + '">' + more(qin, 'ga-q') + more(as.unit, 'ga-u') + '<button type="submit" class="ga-x ga-go">Add</button></form></div>';
};
/* TODO is by who has each line. OPORD, on Master, is a box for each When in its order (Day before, Day of, During), each line saying who has it, and
   each box adding lines with that When; its own page is run.js. Shop or Pack from a sheet with a When comes in both parts. */
const box = (name, l, add, line) => '<div class="box ckd"><div class="gh">' + esc(name) + count(l.length) + '</div>' + add + l.slice().sort(doneLast).map(line).join('') + '</div>';
const addHint = (who, k) => who ? 'Add for ' + who : 'Add to ' + listName(k);
const emptyBox = (k, who, gi) => listEditing() && listHome(k) ? '<div class="box ckd">' + listAdd(k, gi, { person: who, hint: addHint(who, k) }) + '</div>' : '';      // a list with nothing on it: somewhere to add the first line
const rowsBy = (rows, who, k) => {
  const st = stagesOf(k, rows);
  if (!st.length || k === 'todo') return groupsBy(rows, who, k);
  const plan = rows.filter(l => !l.when), run = rows.filter(l => l.when), part = (label, n, body) => body ? '<h4 class="lpart">' + esc(label) + count(n) + '</h4>' + body : '';
  const stages = st.map((s, i) => { const l = run.filter(x => x.when === s), add = listAdd(k, 'w' + i, { person: who, when: s, hint: 'Add to ' + s }); return l.length || add ? box(s, l, add, x => rowLine(x, '', !who)) : ''; });
  if (k === 'run') return stages.join('');
  return part('Planning', plan.length, plan.length ? groupsBy(plan, who, k) : emptyBox(k, who, 'p')) + part('Operational', run.length, stages.join(''));
};
/* A list's lines in boxes: Shop's by store when any line names one, else by who has them (one person's in a box of theirs). */
const groupsBy = (rows, who, k) => {
  if (k === 'shopping' && rows.some(l => l.where))
    return storesIn(rows).map(([key, name], gi) => box(name, rows.filter(l => storeKey(l) === key), listAdd(k, gi, { store: key === NO_STORE ? '' : name, person: who, hint: 'Add to ' + name }), x => rowLine(x, who ? 'own' : 'who'))).join('');
  return (who ? [[who, rows]] : byPerson(rows, NONE())).map(([name, l], gi) => { const person = name === NONE() ? '' : name; return box(name, l, listAdd(k, gi, { person, hint: addHint(person, k) }), x => rowLine(x, '')); }).join('');
};
const takes = (f, v) => f.type !== 'choice' || (f.options || []).includes(v);      // a dropdown takes only its own choices
function addFrom(form) {
  const at = form.dataset, home = listHome(at.l, !!at.w), typed = c => { const i = form.querySelector(c); return i ? i.value.trim() : ''; }, name = typed('.ga-n');
  if (!name || !home || !CW()) return false;
  const { t, c, opt } = home, { where, unit, when, day } = c.as, row = blankRow(t, name), put = (f, v) => { if (f && v && takes(f, v)) row[f.key] = v; }, dri = c.dri[0], many = Number(typed('.ga-q').replace(',', '.'));
  row[c.lc.key] = opt;
  if (dri && (X.names.includes(at.p) || X.team.has(at.p))) row[dri.key] = asKept(dri, at.p);
  put(where, at.s); put(when, at.w); put(day, at.d); put(unit, typed('.ga-u'));
  if (c.qin && typed('.ga-q') && !Number.isNaN(many)) row[c.qin.key] = many;
  for (const i of form.querySelectorAll('input')) i.value = '';
  create('rows', row);
  return true;
}
/* Leaving the boxes for somewhere else adds what was typed; moving between them does not. */
changes['list-add-left'] = (d, n) => { const f = n.form; setTimeout(() => { if (f && f.isConnected && !f.contains(document.activeElement) && addFrom(f)) render(); }); return false; };
submits['list-add'] = (d, form) => { const ok = addFrom(form), n = form.querySelector('.ga-n'); if (n) n.focus(); return ok; };
views.lists = arg => {
  const names = everyone(), who = names.includes(S.ui.listWho) ? S.ui.listWho : '';
  const L = LISTS.find(l => l[0] === arg), word = L ? L[2] : 'lists', all = sheetLines().filter(l => !who || rowIsMine(l, who)), onIt = all.filter(l => !L || l.list === L[0]);
  const stores = L && L[0] === 'shopping' ? storesIn(onIt) : [], st = stores.some(s => s[0] === S.ui.listStore) ? S.ui.listStore : '', stName = st ? stores.find(s => s[0] === st)[1] : '';      // Shop narrowed to one store
  const rows = atStore(onIt, st), storeSel = stores.length > 1 || st ? picker(' data-act="list-store" aria-label="Which store"', stores, st, { blank: 'Every store' }) : '';
  const whoSel = whosePick('list-who', 'Whose lists', names, who, ' ' + word), sortSel = picker(' data-act="list-sort" aria-label="Sort"', SORTS, sortBy, { name: 'Sort' });
  const tab = (k, label) => '<a href="' + href('lists', k) + '"' + ((arg || '') === k ? ' aria-current="true"' : '') + '>' + esc(label) + count(all.filter(l => !k || l.list === k).length) + '</a>';
  const h = head((who ? esc(who) + '’s ' + esc(word) : L ? esc(L[1]) : 'Master') + (stName ? ' at ' + esc(stName) : ''), { note: L && L[0] === 'todo' ? 'Planning' : '', edit: editToggle(), more: '<button type="button" class="btn"' + data({ act: 'list-print', v: who, l: (L ? L[0] : ''), s: st }) + '>Print</button>' }) +
    '<div class="tools">' + findBox('lists') + whoSel + storeSel + sortSel + '<nav class="lseg" aria-label="Lists">' + tab('', 'All') + LISTS.map(l => tab(l[0], l[1])).join('') + '</nav></div>';
  if (!rows.length) return h + (L ? emptyBox(L[0], who, 0) : '') + '<p class="empty">' + (L ? 'Nothing on ' + esc(L[1]) : 'Nothing yet') + (who ? ' for ' + esc(who) : '') + '.</p>';
  return h + (L ? rowsBy(rows, who, L[0]) : ALL_LISTS.map(([k, name]) => { const l = rows.filter(x => x.list === k); return l.length ? '<h3 class="lst">' + esc(name) + count(l.length) + '</h3>' + rowsBy(l, who, k) : ''; }).join(''));
};
changes['list-who'] = (d, t) => { S.ui.listWho = t.value; };
changes['list-store'] = (d, t) => { S.ui.listStore = t.value; };
const tickWas = new Map();      // what a row's status was before it was ticked here, to put back if it is unticked
changes['line-tick'] = (d, n) => {
  const r = curOf('rows', d.id), t = r && tableDef(r.t), l = t && sheetLines().find(x => x.r.id === d.id && (!d.l || x.list === d.l)), dc = l && l.tick;
  if (!dc || !CW()) return false;
  const w = d.l + ':' + d.id;
  if (n.checked) { tickWas.set(w, r[dc.f.key]); write('rows', d.id, { [dc.f.key]: dc.on }); } else { write('rows', d.id, { [dc.f.key]: untickTo(dc, tickWas.get(w)) }); tickWas.delete(w); }
};
acts['lists-whose'] = d => { S.ui.listWho = d.v; setView('lists'); return false; };
acts['list-print'] = d => openPrint(d.v || '@each', d.l || '', d.s || '');
