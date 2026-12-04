/* The plan itself: one view per day or list, the checklists by person, search. */
import { $, esc } from './html.js';
import { CW, S, W, X, acts, changes, submits, views } from './state.js';
import { an, fmtDate, fmtSpan, money, plural, today } from './format.js';
import { ownerValue, ownersOf } from './indexing.js';
import { allEntries, allItems, byTitle, ctxOf, describe, entryOf, isDone, isMeal, isMine, isTask, itemsByDay, newType, real, secDot, secOf, shown, sortedNames, splitKinds, tableDef, titleOf, typedTitle } from './rows.js';
import { NOBODY, blankItem } from './model.js';
import { secEditor } from './editors.js';
import { ctl, go, ownerSel, refRow, six, sixForm, statusSel, whoEdit } from './fields.js';
import { setView } from './navigate.js';
import { kept } from './device.js';
import { render } from './render.js';
import { askDel, count, delBtn, editBtn, formEnd, head, line, moreMenu, newBtn, newForm, pick } from './ui.js';
import { printBtn } from './paper.js';
import { action, create, curOf, newEntry, newItem, nextSeq, remove, write } from './write.js';

/* ---------- editors ----------
   A day's or a list's row asks the six questions: What, When, Who, Where, Why, Notes. A line item under it is a What, a description and who has it.
   What else a row carries (its type, source, an old checklist or amount) stays as it is, unseen. */
function itemEditor(ctx, it, parent) {
  const id = k => ctx + '-' + it.id + '-' + k;
  return sixForm([
    six('What', id('title'), ctl(ctx, 'items', it, 'title', 'text', ' aria-label="What"') + kindSeg(ctx, it)),
    whoEdit(ctx, 'items', it, parent),
    six('Notes', id('notes'), '<textarea id="' + esc(id('notes')) + '" data-act="describe" data-id="' + esc(it.id) + '" aria-label="Notes"' + (CW() ? '' : ' disabled') + '>' + esc(describe(it)) + '</textarea>'),
    six('Cost', id('cost'), '<input type="number" id="' + esc(id('cost')) + '" class="cost-in" data-c="items" data-id="' + esc(it.id) + '" data-f="cost" data-num step="0.01" min="0" placeholder="Optional" aria-label="Cost" value="' + esc(Number(it.cost) ? String(it.cost) : '') + '"' + (CW() ? '' : ' disabled') + '>'),      // adds into Budget required
  ], formEnd('items/' + it.id, delBtn(' data-act="item-del" data-id="' + esc(it.id) + '"', 'Delete ' + W().item)));
}
/* Task or item: two buttons beside its name; the one it is is pressed. */
const kindSeg = (ctx, it) => '<div class="seg kind" role="group" aria-label="' + esc(W().Task + ' or ' + W().thing) + '">' + [['Task', W().Task, isTask(it)], ['Item', W().Thing, !isTask(it)]].map(([v, label, on]) =>
  '<button type="button" id="' + esc(ctx + '-' + it.id + '-kind-' + v.toLowerCase()) + '" data-act="item-kind" data-id="' + esc(it.id) + '" data-v="' + v + '" aria-pressed="' + on + '"' + (CW() ? '' : ' disabled') + '>' + esc(label) + '</button>').join('') + '</div>';
acts['item-kind'] = d => { const r = curOf('items', d.id); if (r && isTask(r) !== (d.v === 'Task')) write('items', d.id, { kind: d.v }); };
/* A row's lines: its tasks, then its items, each A–Z under its own heading (a heading only when there is something under it). */
function linesOf(list, draw) {
  const [tasks, things] = splitKinds(list), group = (word, l, k) => l.length ? '<div class="lines ' + k + '"><div class="lh">' + esc(word) + '</div>' + l.map(draw).join('') + '</div>' : '';
  return group(W().Tasks, tasks, 'tasks') + group(W().Things, things, 'things');
}
const kindsCount = list => { const [t, i] = splitKinds(list), cost = list.reduce((n, x) => n + (Number(x.cost) || 0), 0); return [t.length && plural(t.length, W().task), i.length && plural(i.length, W().thing)].filter(Boolean).join(', ') + (cost ? ' · ' + money(cost) : ''); };
function entryEditor(ctx, e) {
  const n = (X.kids.get(e.id) || []).length, s = secOf(e.sec), day = s && s.kind === 'day', id = k => ctx + '-' + e.id + '-' + k;
  const secs = '<select id="' + esc(id('sec')) + '" data-c="entries" data-id="' + esc(e.id) + '" data-f="sec" aria-label="Day"' + (CW() ? '' : ' disabled') + '>' + X.secs.map(x => '<option value="' + esc(x.key) + '"' + (e.sec === x.key ? ' selected' : '') + '>' + esc(x.long || x.label) + '</option>').join('') + '</select>';
  const meal = day || isMeal(e) ? '<label class="chk meal"><input type="checkbox" id="' + esc(id('meal')) + '" data-act="meal-tick" data-id="' + esc(e.id) + '"' + (isMeal(e) ? ' checked' : '') + (CW() ? '' : ' disabled') + '> Meal</label>' : '';      // which meal it is goes in its name
  const what = line(' id="' + esc(id('title')) + '" data-act="retitle" data-id="' + esc(e.id) + '" aria-label="What"' + (CW() ? '' : ' disabled'), typedTitle(e));
  return sixForm([
    six('What', id('title'), what + meal),
    six('When', id('sec'), secs + (day ? '<span class="tm">' + ctl(ctx, 'entries', e, 'start', 'time', ' aria-label="From"') + '<span class="muted">to</span>' + ctl(ctx, 'entries', e, 'end', 'time', ' aria-label="Until"') + '</span>' : ctl(ctx, 'entries', e, 'due', 'date', ' aria-label="By"'))),
    whoEdit(ctx, 'entries', e),
    six('Where', id('location'), ctl(ctx, 'entries', e, 'location', 'text')),
    six('Why', id('why'), ctl(ctx, 'entries', e, 'why', 'text')),
    six('Notes', id('notes'), ctl(ctx, 'entries', e, 'notes', 'textarea')),
  ], formEnd('entries/' + e.id, !CW() ? '' : S.confirm === e.id ? askDel('Delete it and its ' + plural(n, W().item) + '?', ' data-act="entry-del-yes" data-id="' + esc(e.id) + '"')
    : askUnder(e) || underSel(e) + delBtn(' data-act="entry-del" data-id="' + esc(e.id) + '"', 'Delete ' + W().entry)));
}
/* Put under: a row becomes a line under another row of the same day or list (a dessert under its dinner). It keeps its name, its DRIs and its
   notes, and its own lines move with it; a line has no time, place, why, status or helpers, so those are left behind, and it asks first. */
const underOf = e => (X.bySec[e.sec] || []).filter(x => x.id !== e.id && real(x));
const underName = x => [x.start && fmtSpan(x.start, ''), titleOf(x)].filter(Boolean).join(' ');
function underSel(e) {
  const list = underOf(e);
  if (!list.length) return '';
  return pick('<select id="e-' + esc(e.id) + '-under" class="s" data-act="put-under" data-id="' + esc(e.id) + '" aria-label="Put it under another row, as a line"><option value="">Put under…</option>' +
    list.map(x => '<option value="' + esc(x.id) + '">' + esc(underName(x)) + '</option>').join('') + '</select>', 'Put under…', 'framed');
}
function askUnder(e) {
  const m = /^under\/([^/]+)\/(.+)$/.exec(S.confirm || ''), t = m && m[1] === e.id && curOf('entries', m[2]);
  if (!t) return '';
  const gone = [e.start && 'time', e.location && 'place', e.why && 'why', (e.helpers || []).length && W().helpers].filter(Boolean);
  return '<span class="ask"><span>' + esc('Make it a line under “' + titleOf(t) + '”?' + (gone.length ? ' Its ' + gone.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' will be left behind.' : '')) + '</span>' +
    '<button type="button" class="btn pri" data-act="put-under-yes" data-id="' + esc(e.id) + '" data-v="' + esc(t.id) + '">Put under</button><button type="button" class="btn" data-act="cancel-confirm">Cancel</button></span>';
}
changes['put-under'] = (d, t) => { if (t.value) S.confirm = 'under/' + d.id + '/' + t.value; };
acts['put-under-yes'] = d => {
  const r = curOf('entries', d.id), t = curOf('entries', d.v);
  if (!r || !t) return;
  const kids = [...X.items.values()].filter(i => i.entry === r.id), title = r.title || r.slot || 'Untitled';
  let id = '';
  action('Put “' + title + '” under “' + titleOf(t) + '”', () => {
    id = create('items', blankItem({ entry: t.id, seq: nextSeq(X.items.values()), title, owner: r.owner === NOBODY ? NOBODY : ownerValue(ownersOf(r)), notes: r.notes || '' }));
    for (const k of kids) write('items', k.id, { entry: t.id });
    remove('entries', r.id);
  }, { row: title, rc: 'items' });
  S.edit = null; S.confirm = null; S.flash = id; S.jump = 'row-' + t.id;
};
/* A row's name, and whether it is a meal. A name saved with a meal label in front (Dec 3) is saved as one name when it is changed; untick Meal
   and the label goes into the name, so nothing typed is lost. */
changes.retitle = (d, t) => { const r = curOf('entries', d.id); if (!r) return false; write('entries', d.id, Object.assign({ title: t.value.trim() }, r.slot ? { slot: '', meal: true } : {})); };
changes['meal-tick'] = (d, t) => { const r = curOf('entries', d.id); if (!r) return false; write('entries', d.id, t.checked ? { meal: true } : { meal: false, slot: '', title: typedTitle(r) }); };

/* ---------- line items and rows ---------- */
export function itemRow(ctx, it, parent, withCtx) {
  const d = describe(it), editing = S.edit === 'items/' + it.id;
  return '<div class="it' + (S.flash === it.id ? ' flash' : '') + '" id="' + ctx + '-row-' + esc(it.id) + '"><div class="it-t"><span class="ttl">' + esc(it.title) + '</span>' + (d ? '<span class="desc">' + esc(d) + '</span>' : '') + (Number(it.cost) ? '<span class="cost num">' + esc(money(it.cost)) + '</span>' : '') +
    (withCtx ? '<span class="ctx">' + go('items', it, ctxOf('items', it)) + '</span>' : '') + '</div>' +
    (editing ? itemEditor(ctx, it, parent) : '<div class="ctl">' + ownerSel(ctx, 'items', it, parent) + editBtn('items/' + it.id, it.title) + '</div>') + '</div>';      // its form has Who and Done
}
const itemsOf = list => list.slice().sort(byTitle);      // line items read A–Z
/* Two boxes to add a line: one adds a task, the other an item. */
function addItemForm(entryId, sec) {
  if (!CW()) return '';
  const key = entryId || '@' + sec, one = (kind, id, word) => '<form class="add" data-act="item-new" data-kind="' + kind + '" data-entry="' + esc(entryId) + '" data-sec="' + esc(sec) + '">' +
    '<input id="add-' + esc(key) + '-' + id + '" placeholder="' + esc('+ Add ' + an(word)) + '" aria-label="' + esc('What: a new ' + word) + '" autocomplete="off" required><button class="btn" type="submit">Add</button></form>';
  return '<div class="adds">' + one('Task', 'task', W().task) + one('Item', 't', W().thing) + '</div>';
}
/* Folding: a row's lines can be put away, leaving its name and how many lines it has. This device remembers which, per event; a row opens
   by itself when one of its lines is gone to (from search or a checklist) or being edited. */
const SHUT = 'app.rowsShut', shutSet = () => new Set(kept.list(SHUT)), shutKey = id => S.plan + ':' + id;
const saveShut = s => kept.set(SHUT, JSON.stringify([...s].slice(-3000)));
function isShut(e, kids) {
  const s = shutSet(), k = shutKey(e.id);
  if (!kids.length || !s.has(k)) return false;
  if (!kids.some(it => it.id === S.flash || S.edit === 'items/' + it.id)) return true;
  s.delete(k); saveShut(s);      // gone to one of its lines: it opens, and stays open
  return false;
}
acts['row-fold'] = d => { const s = shutSet(), k = shutKey(d.id); if (!s.delete(k)) s.add(k); saveShut(s); };
acts['rows-fold-all'] = d => { const s = shutSet(); for (const e of X.bySec[d.v] || []) if ((X.kids.get(e.id) || []).length) { if (d.k === 'shut') s.add(shutKey(e.id)); else s.delete(shutKey(e.id)); } saveShut(s); };
function foldAll(key, evs) {
  const withKids = evs.filter(e => (X.kids.get(e.id) || []).length);
  if (!withKids.length) return '';
  const anyOpen = withKids.some(e => !isShut(e, X.kids.get(e.id)));
  return '<button type="button" class="btn" data-act="rows-fold-all" data-v="' + esc(key) + '" data-k="' + (anyOpen ? 'shut' : 'open') + '">' + (anyOpen ? 'Collapse all' : 'Expand all') + '</button>';
}
function entryRow(e) {
  const kids = itemsOf(X.kids.get(e.id) || []), day = (secOf(e.sec) || {}).kind === 'day', ed = S.edit === 'entries/' + e.id;
  if (!shown(e)) return '';
  const shut = isShut(e, kids);
  const when = day ? fmtSpan(e.start, e.end) : (e.due ? 'Due ' + fmtDate(e.due) : '');
  const help = (e.helpers || []).filter(n => !ownersOf(e).includes(n));      // its DRIs are in the picker beside it
  const facts = [help.length && '<span><b>' + esc(W().Helpers) + ':</b> ' + esc(help.join(', ')) + '</span>', e.location && '<span><b>Where:</b> ' + esc(e.location) + '</span>', e.why && '<span><b>Why:</b> ' + esc(e.why) + '</span>', e.notes && '<span>' + esc(e.notes) + '</span>'].filter(Boolean).join('');
  return '<article class="ev' + (S.flash === e.id ? ' flash' : '') + (shut ? ' shut' : '') + '" id="row-' + esc(e.id) + '"><div class="ev-h">' +
    (kids.length ? '<button type="button" class="tg" id="fold-' + esc(e.id) + '" data-act="row-fold" data-id="' + esc(e.id) + '" aria-expanded="' + !shut + '" aria-label="' + esc((shut ? 'Show the lines of ' : 'Hide the lines of ') + (titleOf(e) || 'this row')) + '">' : '<div class="tg">') +
    '<span class="time' + (!day && e.due && e.due < today() && !isDone(e) ? ' bad' : '') + '">' + esc(when) + '</span>' +
    '<span><span class="caret' + (kids.length ? '' : ' off') + '"></span><span class="nm">' + esc(titleOf(e) || 'Untitled') + '</span>' + (shut ? '<span class="cnt">' + esc(kindsCount(kids)) + '</span>' : '') + '</span>' + (kids.length ? '</button>' : '</div>') +
    '<div class="ctl">' + ownerSel('e', 'entries', e) + statusSel('e', 'entries', e) + '</div>' + editBtn('entries/' + e.id, titleOf(e)) + '</div>' +      // Edit beside the pickers, so on a phone it stays on their line
    '<div class="ev-b">' + (ed ? entryEditor('e', e) : facts ? '<p class="facts">' + facts + '</p>' : '') +
    (shut ? '' : linesOf(kids, it => itemRow('i', it, e)) + addItemForm(e.id, e.sec)) + '</div></article>';
}

/* ---------- a day or a list ---------- */
views.s = key => {
  const s = secOf(key);
  if (!s) return '<p class="empty">No such section.</p>';
  const day = s.kind === 'day', evs = (day ? X.bySec[key] || [] : (X.bySec[key] || []).slice().sort(byTitle)).filter(shown), loose = itemsOf(X.loose[key] || []);      // a day in time order; a list A–Z
  let h = head(esc(s.long || s.label), { dot: secDot(key), note: esc(s.note || ''), actions: foldAll(key, evs) + newBtn('entry', 'New ' + W().entry) + editBtn('sec/' + key, s.long || s.label, day ? 'Edit day' : 'Edit list') + moreMenu(printBtn()) });
  if (S.edit === 'sec/' + key) h += secEditor(key);
  if (S.ui.new === 'entry' && CW()) {
    h += newForm('entry', 'entry-new',      // What and its time; on a day, whether it is a meal (which meal goes in its name)
      '<input id="newev-t" placeholder="What" aria-label="What" autocomplete="off" required>' +
      (day ? '<label class="chk meal"><input type="checkbox" id="newev-m"> Meal</label>' +
        '<input id="newev-s" type="time" aria-label="When: start time">' : '<input id="newev-s" type="date" aria-label="When: date">'), ' data-sec="' + esc(key) + '"');
  }
  h += (evs.map(entryRow).join('') || '<p class="empty">Nothing here yet.</p>');
  return h + (loose.length ? '<h3>Other ' + esc(W().items) + '</h3><div class="box">' + linesOf(loose, it => itemRow('i', it, null)) + '</div>' : '');
};
acts['item-del'] = d => { if (curOf('items', d.id)) { remove('items', d.id); S.edit = null; } };
acts['entry-del'] = d => {
  const r = curOf('entries', d.id), kids = [...X.items.values()].filter(i => i.entry === d.id);
  if (r && kids.length) S.confirm = d.id;
  else if (r) { remove('entries', d.id); S.edit = null; }
};
acts['entry-del-yes'] = d => {
  const r = curOf('entries', d.id), kids = [...X.items.values()].filter(i => i.entry === d.id);
  if (r) {
    action('Deleted “' + titleOf(r) + '” and ' + plural(kids.length, W().item), () => { for (const k of kids) remove('items', k.id); remove('entries', d.id); }, { row: titleOf(r), rc: 'entries', rid: d.id });
    S.edit = null;
    S.confirm = null;
  }
};
submits['item-new'] = d => {
  const key = d.entry || '@' + d.sec, box = 'add-' + key + '-' + (d.kind === 'Task' ? 'task' : 't'), t = document.getElementById(box), title = t.value.trim();
  if (!title) return false;
  const id = newItem({ entry: d.entry, sec: d.sec, title, kind: d.kind === 'Task' ? 'Task' : 'Item' }); S.flash = id; t.value = ''; render();
  const n = document.getElementById(box); if (n) n.focus();
  return false;
};
submits['entry-new'] = d => {
  const title = $('#newev-t').value.trim(); if (!title) return false;
  const meal = !!($('#newev-m') || {}).checked, when = $('#newev-s').value, day = (secOf(d.sec) || {}).kind === 'day';
  const id = newEntry({ sec: d.sec, title, type: newType(day, meal), meal, start: day ? when : '', due: day ? '' : when });
  S.ui.new = null; S.flash = id; S.jump = 'row-' + id;
};

/* ---------- checklists ----------
   Every line item, by day and then by the row it is under (rows by time), its tasks and then its items A–Z, each with who has it.
   Whose checklist narrows it to one person's or group's lines. Printing one person's list is Print's job; here it is read and assigned. */
views.lists = () => {
  const names = sortedNames().concat(X.teams.map(g => g.name).filter(g => !X.names.includes(g)).sort()), who = names.includes(S.ui.listWho) ? S.ui.listWho : '';
  const its = allItems().filter(i => !who || isMine(i, who, entryOf(i)));
  const whoSel = names.length ? pick('<select class="s" data-act="list-who" data-v="' + esc(who) + '" aria-label="Whose checklist">' + '<option value="">Everyone</option>' + names.map(x => '<option' + (x === who ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>', who ? who + '’s checklist' : 'Everyone', 'framed who') : '';
  let h = head(who ? esc(who) + '’s checklist' : 'Checklists', { actions: '<button type="button" class="btn" data-act="list-print" data-v="' + esc(who) + '">Print</button>' }) + '<div class="tools">' + whoSel + '</div>';
  if (!its.length) return h + '<p class="empty">' + (who ? 'Nothing for ' + esc(who) + ' yet.' : 'No line items yet. Add them under a row of a day or a list.') + '</p>';
  for (const [s, groups] of itemsByDay(its))
    h += '<div class="box ckd"><div class="gh">' + (s ? secDot(s.key) + ' ' + esc(s.long || s.label) : 'On no day') + count(groups.reduce((n, g) => n + g.list.length, 0)) + '</div>' +
      groups.map(g => '<div class="ckg"><div class="ckh">' + (g.e ? (g.e.start && (secOf(g.e.sec) || {}).kind === 'day' ? '<span class="time">' + esc(fmtSpan(g.e.start, '')) + '</span>' : '') + go('entries', g.e) : '<span class="muted">' + esc('Other ' + W().items) + '</span>') + '</div>' +
        linesOf(g.list, it => itemRow('l', it, g.e, false)) + '</div>').join('') + '</div>';
  return h;
};
changes['list-who'] = (d, t) => { S.ui.listWho = t.value; };
acts['lists-whose'] = d => { S.ui.listWho = d.v; setView('lists'); return false; };
acts['list-print'] = d => { S.ui.printWho = d.v || '@all'; setView('print'); return false; };

/* ---------- search ---------- */
views.find = () => {
  const q = S.q.toLowerCase(), has = v => v != null && String(v).toLowerCase().includes(q);
  const hit = r => [r.title, r.notes, r.owner, (r.helpers || []).join(' '), r.location, r.slot].some(has);
  const ev = allEntries().filter(hit), it = allItems().filter(hit), rows = [...X.rows.values()].filter(r => { const t = tableDef(r.t); return t && t.fields.some(f => f.type !== 'photo' && has(r[f.key])); });
  let h = head('Results for “' + esc(S.q) + '”') + '<div class="box">';
  h += ev.slice(0, 60).map(e => refRow('entries', e, ownerSel('s', 'entries', e) + statusSel('s', 'entries', e))).join('') + it.slice(0, 140).map(i => refRow('items', i, ownerSel('s', 'items', i, entryOf(i)))).join('') +
    rows.slice(0, 80).map(r => refRow('rows', r, '')).join('');
  return h + ((ev.length + it.length + rows.length) ? '' : '<p class="empty">No match.</p>') + '</div>';
};
