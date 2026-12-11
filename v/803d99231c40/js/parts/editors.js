/* The forms several pages share: a settings list (days and lists, types), one column's settings, and the form of a day or list and of the event.
   Each saves itself as it is changed. */
import { data, esc, idOf } from '../base/html.js';
import { CW, S, W, X, acts, changes } from '../base/state.js';
import { isMoney, moneyRole } from '../base/indexing.js';
import { plural } from '../base/format.js';
import { isTemplate } from '../base/rows.js';
import { COLORS, LISTS, dayLabel, dayLong, givenDay, isDate } from '../base/model.js';
import { eq, idFor, same } from '../shared/rules.js';
import { setView } from './navigate.js';
import { toast, okOrSay } from '../draw/notice.js';
import { askDel, delBtn, formEnd, line, moreFields, options, closeForm } from './ui.js';
import { refused, saveCfg, setArchived } from '../edit/write.js';
import { api } from '../data/store.js';
import { valuesIn } from '../edit/retype.js';
import { listOf, renameSection, setChoices, renameColumn, carryWord, carryChoice, syncDates, carryColumn, nextDay, rowsIn, removeSection, nameFault } from '../edit/structure.js';
export const TYPE_NAMES = { text: 'Text', number: 'Number', money: 'Currency', date: 'Date', time: 'Time', choice: 'Dropdown', check: 'Checkbox', person: 'Person', people: 'People', photo: 'Photo', link: 'Link to a sheet', formula: 'Formula' };
/* What each settings list asks of its items: [key, what it is called, the kind of box]; options: a drop-down's choices; when: which items it applies to;
   is: what the item counts as now, where that is more than what is stored; says: its line in History, where "edited" would say too little. */
const T = (k, label, t, more) => Object.assign({ k, label, t: t || 'text' }, more);
const of = (...types) => ({ when: f => types.includes(f.type) }), notOf = type => ({ when: f => f.type !== type }), ELSEWHERE = { when: () => false };      // ELSEWHERE: set on the column's own line (columns.js)
const PROPS = {
  sections: [T('label', 'Short name'), T('long', 'Name'), T('date', 'Date', 'date', { when: s => s.kind === 'day' }),
    T('note', 'Note'), T('color', 'Colour', 'color')],
  entryTypes: [T('name', 'Name'), T('general', 'For lists, not days', 'check', { when: () => X.secs.some(s => s.kind !== 'day') })],
  fields: [T('label', 'Name'), T('type', 'Type', 'choice', Object.assign({ options: [] }, ELSEWHERE)), T('options', 'Choices', 'list', of('choice')),
    T('title', 'Shown as the row’s name', 'check', notOf('people')), T('sum', 'Totalled', 'check', notOf('people')),
    T('counts', 'Counts as', 'choice', { options: [['', 'Not money in or out'], ['spent', 'Money spent'], ['planned', 'Money planned'], ['in', 'Money coming in']], when: isMoney, is: moneyRole,      // guessed from its name until it is set
      says: (f, v) => f.label + ' counts as ' + ({ spent: 'money spent', planned: 'money planned', in: 'money coming in' }[v] || 'neither') }),
    T('attention', 'Flag when', 'list', notOf('people')),
    T('out', 'Left out when', 'list', of('choice')),      // the answers that leave a row out of what is still to place
    T('lists', 'Puts its row on TODO, Shop or Pack', 'check', of('choice')),      // its answers name the lists its rows are on
    T('then', 'Ticks off', 'choice', Object.assign(of('check'), { options: [['', 'Nothing on a list']].concat(LISTS.flatMap(([a, an]) => LISTS.filter(([b]) => b !== a).map(([b, bn]) => [a + '>' + b, 'What is done on ' + an + ', on ' + bn]))) })),      // ticks rows off on a second list: shopped, then on Pack
    T('to', 'Rows of', 'choice', Object.assign({ options: [] }, ELSEWHERE)), T('many', 'More than one', 'check', ELSEWHERE), T('formula', 'Formula', 'text', ELSEWHERE), T('fmt', 'Shown as', 'choice', Object.assign({ options: [['', 'Worked out'], ['money', 'Currency']] }, ELSEWHERE)),
    T('once', 'Each person in one row only', 'check', of('people'))],
};
export const listKindTitle = kind => ({ sections: 'Days and lists', entryTypes: W().Entry + ' types' })[kind];      // a settings list by its kind
const listTitle = L => listKindTitle(L.kind) || L.table.name + ' fields';
const rowKey = (row, i) => idOf(row.key != null ? 'k' + row.key : row.id != null ? 'i' + row.id : row.name != null ? 'n' + row.name : 'x' + i);      // a box's id follows its item, not its place
/* One item of a settings list as a form: the same boxes whether it is shown in Settings or on its own page (a day, a table, a list). */
export function rowFields(l, i, keys) {      // keys: only these, in this order
  const { kind, list } = listOf(l), row = list[i], dis = CW() ? '' : ' disabled', id = l.replace(/[^a-z0-9]/gi, '-');
  let h = '';
  for (const p of keys ? keys.map(k => PROPS[kind].find(x => x.k === k)) : PROPS[kind]) {
    const eid = 'cf-' + id + '-' + rowKey(row, i) + '-' + p.k, at = ' id="' + eid + '"' + data({ act: 'cfg', l, i, k: p.k }) + dis, v = row[p.k];
    if (p.when && !p.when(row)) continue;
    if (p.t === 'color') h += '<div><span class="lab">' + esc(p.label) + '</span><div class="sw">' + Array.from({ length: COLORS }, (x, c) => '<button type="button" class="c' + c + '"' + data({ act: 'cfg-color', l, i, v: c }) + ' aria-pressed="' + ((Number(v) || 0) === c) + '" aria-label="Colour ' + (c + 1) + '"' + dis + '></button>').join('') + '</div></div>';
    else if (p.t === 'check') h += '<label class="chk" for="' + eid + '"><input type="checkbox"' + at + (v ? ' checked' : '') + '> ' + esc(p.label) + '</label>';
    else if (p.t === 'choice') h += '<label for="' + eid + '">' + esc(p.label) + '<select' + at + '>' + options(p.options, p.is ? p.is(row) : v || '', null) + '</select></label>';
    else h += '<label for="' + eid + '"' + (p.t === 'list' ? ' class="wide2"' : '') + '>' + esc(p.label) + (p.t === 'date' ? '<input type="date" value="' + esc(v == null ? '' : v) + '"' + at + '>' : line(at + (p.t === 'list' ? ' placeholder="Separate with commas"' : ''), Array.isArray(v) ? v.join(', ') : v)) + '</label>';
  }
  return h;
}
export function listEditor(l) {
  const { list } = listOf(l);
  let h = CW() ? '<div class="pad"><button type="button" class="btn sm"' + data({ act: 'cfg-add', l }) + ' style="margin:0.5rem 0">Add</button></div>' : '';
  list.forEach((row, i) => {
    h += '<div class="cfg"><div class="ed">' + rowFields(l, i);
    h += '</div>' + (CW() ? '<div class="cfg-b"><button type="button" class="more"' + data({ act: 'cfg-up', l, i }) + ' aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="more"' + data({ act: 'cfg-del', l, i }) + ' aria-label="Remove ' + esc(row.name || row.label || '') + '">×</button></div>' : '') + '</div>';
  });
  return h;
}
/* Properties that do more than take the value typed, by list and property. Each lays the value on the item and may answer with what follows from it,
   run in the same change once the list is saved; false: nothing is to be saved here. */
const free = (L, row, v, k) => okOrSay({ why: nameFault(L.list, v, row, x => x[k]) });
const SET = {
  'sections.label': (L, row, v) => { okOrSay(renameSection(row.key, v)); return false; },      // which saves it
  'sections.date': (L, row, v) => {      // a day still named by its date is named by the new one
    const was = row.date;
    row.date = v;
    if (isDate(v)) { if (!was || row.label === dayLabel(was) || givenDay(row.label)) row.label = dayLabel(v); if (!was || row.long === dayLong(was) || givenDay(row.long)) row.long = dayLong(v); }
    return () => syncDates(L.list);
  },
  'entryTypes.name': (L, row, v) => { const was = row.name; if (!free(L, row, v, 'name')) return false; row.name = v; return () => carryWord('entries', 'type', [was, v]); },
  'fields.label': (L, row, v) => free(L, row, v, 'label') && renameColumn(L.tables, L.table, row, v),
  'fields.options': (L, row, v) => { const one = setChoices(row, v); return () => carryChoice(L.table, row, one); },      // one choice renamed: the rows that hold it follow
  'fields.type': (L, row, v) => { const was = Object.assign({}, row); row.type = v; if (v === 'choice' && !(row.options || []).length) row.options = valuesIn(L.table, was).slice(0, 60); },      // a column that becomes a dropdown offers what it already holds
};
const EMPTY = { list: [], check: false };
changes.cfg = (d, t) => {
  const L = listOf(d.l), row = L.list[+d.i], p = PROPS[L.kind].find(x => x.k === d.k);
  if (!row || !p) return;
  const v = p.t === 'check' ? t.checked : p.t === 'list' ? [...new Set(t.value.split(',').map(x => x.trim()).filter(Boolean))] : t.value.trim(), now = p.is ? p.is(row) : row[d.k];
  if (eq(now == null ? EMPTY[p.t] ?? '' : now, v)) return;
  const was = Object.assign({}, row), set = SET[L.kind + '.' + d.k] || (() => { row[d.k] = v; }), after = set(L, row, v);
  if (after === false) return;
  saveCfg(p.says ? L.table.name + ': ' + p.says(row, v) : listTitle(L) + ': ' + (row.label || row.name || '') + ' edited', () => {
    L.save(L.list);
    if (after) after();
    if (L.kind === 'fields') carryColumn(L.table, row, was);
  });
};
acts['cfg-add'] = d => {
  const L = listOf(d.l);
  if (L.kind === 'sections') { const s = nextDay(L.list); L.list.push(s); S.jump = 'cf-sections-' + rowKey(s) + '-label'; }      // the next day goes after the last
  else { let name = 'New type'; for (let i = 2; L.list.some(x => same(x.name, name)); i++) name = 'New type ' + i; L.list.unshift({ id: idFor(name, L.list), name }); }
  saveCfg(listTitle(L) + ': added one', () => { L.save(L.list); if (L.kind === 'sections') syncDates(L.list); });      // a new day has a date, so the event's date line follows
};
acts['cfg-del'] = d => {
  const L = listOf(d.l), row = L.list[+d.i];
  if (!row) return;
  if (L.kind === 'sections') { const n = (X.bySec[row.key] || []).length; if (n) { toast('Move or delete its ' + plural(n, 'row') + ' first.'); return false; } }
  L.list.splice(+d.i, 1);
  saveCfg(listTitle(L) + ': removed ' + (row.name || row.label || ''), () => L.save(L.list));
};
acts['cfg-color'] = d => {
  const L = listOf(d.l), row = L.list[+d.i];
  if (!row || (Number(row.color) || 0) === +d.v) return;
  row.color = +d.v;
  saveCfg(listTitle(L) + ': ' + row.label + ' colour changed', () => L.save(L.list));
};
acts['cfg-up'] = d => { const L = listOf(d.l), i = +d.i; if (i < 1) return; L.list.splice(i - 1, 0, L.list.splice(i, 1)[0]); saveCfg(listTitle(L) + ': order changed', () => L.save(L.list)); };
/* A day or section, a table, a list and the event itself are changed and deleted from their own pages, the same way as a row:
   Edit beside the title opens this form,
   and Delete and Done stand over the stack of controls. Settings keeps the same forms for every one at once. */
const card = (inner, k, ends, ask) => '<div class="box page-ed"><div class="ed beside">' + inner + formEnd(k, ends, ask) + '</div></div>';
export function secEditor(key) {
  const secsNow = X.cfg.sections, i = secsNow.findIndex(s => s.key === key), s = secsNow[i];
  if (!s || !CW()) return '';
  const what = s.kind === 'day' ? 'day' : 'list', n = rowsIn(key);
  return card(rowFields('sections', i, ['long', 'date', 'note']) + moreFields(rowFields('sections', i, ['label', 'color'])), 'sec/' + key, delBtn(data({ act: 'sec-del', k: key }), 'Delete ' + what),
    S.confirm === 'sec-' + key ? askDel('Delete ' + (s.long || s.label) + ' and ' + plural(n, 'row') + ' in it?', data({ act: 'sec-del-yes', k: key })) : '');
}
/* A day or a list deleted, with its rows: from its own form or the side list. */
export function deleteSection(key) {
  removeSection(key);
  closeForm();
  if (S.view === 's' && S.arg === key) { setView('overview'); return false; }      // deleted from its own page
}
acts['sec-del'] = d => {
  if (X.cfg.sections.length < 2) { toast('An event needs at least one day or list.'); return false; }
  if (rowsIn(d.k)) { S.confirm = 'sec-' + d.k; return; }
  deleteSection(d.k);
};
acts['sec-del-yes'] = d => deleteSection(d.k);
/* How the open event ends, at the foot of its form and in Settings. An event is never deleted, only archived: it leaves the list of events for Archived,
   with everything in it kept, and comes back with Unarchive. A template is deleted, once asked. */
const endBtn = () => isTemplate() ? delBtn(' data-act="plan-del"', 'Delete template') :
  '<button type="button" class="btn"' + data({ act: 'plan-archive', v: X.plan.archived ? '0' : '1', ic: 'archive' }) + '>' + (X.plan.archived ? 'Unarchive' : 'Archive') + ' event</button>';
const endAsk = () => isTemplate() && S.confirm === 'plan' ? askDel('Delete “' + X.plan.name + '” for everyone?', ' data-act="plan-del-yes"') : '';
export const eventEnd = () => endAsk() || endBtn();
acts['plan-archive'] = d => {
  const on = d.v === '1';
  setArchived(S.plan, on);
  if (on) location.hash = '#/';
  return false;
};
acts['plan-del'] = () => { S.confirm = 'plan'; };
acts['plan-del-yes'] = () => {
  if (!isTemplate()) return false;
  api('api/plans/' + S.plan, { method: 'DELETE' }).then(() => { location.hash = '#/~/templates'; }, e => refused(e, 'Not deleted'));
  return false;
};
export function eventEditor() {
  if (!CW()) return '';
  const p = X.plan, tpl = isTemplate();
  const pf = (k, label, cls) => '<label class="' + (cls || '') + '" for="ev-' + k + '">' + label + line(' id="ev-' + k + '"' + data({ c: 'plan', id: S.plan, f: k }), p[k] || '') + '</label>';
  return card(pf('name', 'Name', 'wide') + (tpl ? '' : pf('dates', 'Dates') + pf('venue', 'Venue', 'wide2')) + pf('note', tpl ? 'What it is for' : 'Note', 'wide'), 'event', endBtn(), endAsk());
}
