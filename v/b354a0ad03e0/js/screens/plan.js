/* The plan itself: one view per day or list of the schedule, each row with its form. The lists made from sheets are listpage.js. */
import { $, data, esc } from '../base/html.js';
import { CW, S, W, X, acts, changes, submits, views } from '../base/state.js';
import { fmtDate, fmtSpan, today } from '../base/format.js';
import { ownersOf } from '../base/indexing.js';
import { byTitle, isDone, isMeal, secDot, secOf, shown, titleOf, typedTitle, endLabel } from '../base/rows.js';
import { secEditor } from '../parts/editors.js';
import { ctl, ownerSel, six, sixForm, statusSel, whoEdit } from '../parts/fields.js';
import { delBtn, editBtn, formEnd, head, line, newBtn, newForm, options, rmBtn, closeForm } from '../parts/ui.js';
import { findBox } from '../parts/find.js';
import { printBtn } from '../parts/paper.js';
import { action, create, curOf, newEntry, nextSeq, remove, write } from '../edit/write.js';
import { eventSheets } from '../sheets/onevent.js';

/* ---------- a row's form ----------
   A day's or a list's row asks the six questions: What, When, Who, Where, Why, Notes; under them, the rows of sheets that are For it (onevent.js).
   What else a row carries (its type, source, an old checklist) stays as it is, unseen. */
function entryEditor(ctx, e) {
  const s = secOf(e.sec), day = s && s.kind === 'day', id = k => ctx + '-' + e.id + '-' + k;
  const secs = '<select id="' + esc(id('sec')) + '"' + data({ c: 'entries', id: e.id, f: 'sec' }) + ' aria-label="Day"' + (CW() ? '' : ' disabled') + '>' + options(X.secs.map(x => [x.key, x.long || x.label]), e.sec) + '</select>';
  const meal = day || isMeal(e) ? '<label class="chk meal"><input type="checkbox" id="' + esc(id('meal')) + '"' + data({ act: 'meal-tick', id: e.id }) + (isMeal(e) ? ' checked' : '') + (CW() ? '' : ' disabled') + '> Meal</label>' : '';      // which meal it is goes in its name
  const what = line(' id="' + esc(id('title')) + '"' + data({ act: 'retitle', id: e.id }) + ' aria-label="What"' + (CW() ? '' : ' disabled'), typedTitle(e));
  return sixForm([
    six('What', id('title'), what + meal),
    six('When', id('sec'), secs + (day ? '<span class="tm">' + ctl(ctx, e, 'start', { type: 'time', say: 'From' }) + '<span class="muted">to</span>' + ctl(ctx, e, 'end', { type: 'time', say: 'Until' }) + '</span>' : ctl(ctx, e, 'due', { type: 'date', say: 'By' }))),
    whoEdit(ctx, 'entries', e),
    six('Where', id('location'), ctl(ctx, e, 'location')),
    six('Why', id('why'), ctl(ctx, e, 'why')),
    six('Notes', id('notes'), ctl(ctx, e, 'notes', { type: 'textarea' })),
  ], eventSheets(e) + formEnd('entries/' + e.id, !CW() ? '' : dupBtn(e) + delBtn(data({ act: 'entry-del', id: e.id }), 'Delete ' + W().entry), askDup(e)));
}
/* Duplicate: a row copied onto any number of days at once (a breakfast that is the same every morning), or onto any number of lists when it is
   on a list. Each copy starts not done. */
const dupSecs = e => { const s = secOf(e.sec), day = !!s && s.kind === 'day'; return X.secs.filter(x => (x.kind === 'day') === day); };
const dupBtn = e => '<button type="button" class="btn"' + data({ act: 'entry-dup', id: e.id, ic: 'dup' }) + '>Duplicate…</button>';
function askDup(e) {
  if (!CW() || S.confirm !== 'dup/' + e.id) return '';
  const on = S.ui.dup || [];
  return '<span class="ask dup"><span>Copy it to</span>' + dupSecs(e).map(s => '<label class="chk"><input type="checkbox" id="' + esc('dup-' + e.id + '-' + s.key) + '"' + data({ act: 'dup-tick', v: s.key }) + (on.includes(s.key) ? ' checked' : '') + '> ' + esc(s.label) + '</label>').join('') +
    '<button type="button" class="btn pri"' + data({ act: 'entry-dup-yes', id: e.id }) + (on.length ? '' : ' disabled') + '>' + esc(on.length > 1 ? 'Make ' + on.length + ' copies' : 'Duplicate') + '</button><button type="button" class="btn" data-act="cancel-confirm">Cancel</button></span>';
}
acts['entry-dup'] = d => { S.confirm = 'dup/' + d.id; S.ui.dup = []; };
changes['dup-tick'] = (d, t) => { const l = (S.ui.dup || []).filter(k => k !== d.v); if (t.checked) l.push(d.v); S.ui.dup = l; };
acts['entry-dup-yes'] = d => {
  const r = curOf('entries', d.id), to = r ? dupSecs(r).filter(s => (S.ui.dup || []).includes(s.key)) : [];
  if (!to.length) return false;
  const bare = ({ id, ...doc }) => doc, name = titleOf(r);
  let seq = nextSeq(X.entries.values());
  action('Duplicated “' + name + '” to ' + to.map(s => s.label).join(', '), () => {
    for (const s of to) { create('entries', Object.assign(bare(r), { sec: s.key, seq, status: '' })); seq += 10; }
  }, { row: name, rc: 'entries', rid: d.id });
  S.confirm = null; S.ui.dup = [];
};
changes.retitle = (d, t) => { const r = curOf('entries', d.id); if (!r) return false; write('entries', d.id, endLabel(r, { title: t.value.trim() })); };
changes['meal-tick'] = (d, t) => { const r = curOf('entries', d.id); if (!r) return false; write('entries', d.id, endLabel(r, { meal: t.checked })); };

/* ---------- a row ---------- */
function entryRow(e) {
  const day = (secOf(e.sec) || {}).kind === 'day', ed = S.edit === 'entries/' + e.id;
  if (!shown(e)) return '';
  const when = day ? fmtSpan(e.start, e.end) : (e.due ? 'Due ' + fmtDate(e.due) : '');
  const help = (e.helpers || []).filter(n => !ownersOf(e).includes(n));      // its leads are in the picker beside it
  const facts = [help.length && '<span><b>' + esc(W().Helpers) + ':</b> ' + esc(help.join(', ')) + '</span>', e.location && '<span><b>Where:</b> ' + esc(e.location) + '</span>', e.why && '<span><b>Why:</b> ' + esc(e.why) + '</span>', e.notes && '<span>' + esc(e.notes) + '</span>'].filter(Boolean).join('');
  return '<article class="ev' + (S.flash === e.id ? ' flash' : '') + '" id="row-' + esc(e.id) + '"><div class="ev-h"><div class="tg">' +
    '<span class="time' + (!day && e.due && e.due < today() && !isDone(e) ? ' bad' : '') + '">' + esc(when) + '</span>' +
    '<span><span class="nm">' + esc(titleOf(e) || 'Untitled') + '</span></span></div>' +
    '<div class="ctl">' + ownerSel('e', 'entries', e) + statusSel('e', 'entries', e) + '</div>' + editBtn('entries/' + e.id, titleOf(e)) + rmBtn(data({ act: 'entry-del', id: e.id }), titleOf(e)) + '</div>' +      // Edit beside the pickers, so on a phone it stays on their line
    '<div class="ev-b">' + (ed ? entryEditor('e', e) : facts ? '<p class="facts">' + facts + '</p>' : '') + '</div></article>';
}

/* ---------- a day or a list ---------- */
views.s = key => {
  const s = secOf(key);
  if (!s) return '<p class="empty">No such section.</p>';
  const day = s.kind === 'day', evs = (day ? X.bySec[key] || [] : (X.bySec[key] || []).slice().sort(byTitle)).filter(shown);      // a day in time order; a list A–Z
  let h = head(esc(s.long || s.label), { dot: secDot(key), pen: day ? [s.color] : null, note: esc(s.note || ''), add: newBtn('entry', 'New ' + W().entry), edit: editBtn('sec/' + key, s.long || s.label, day ? 'Edit day' : 'Edit list'), more: printBtn() });
  if (evs.length > 1) h += '<div class="tools">' + findBox(s.label) + '</div>';
  if (S.edit === 'sec/' + key) h += secEditor(key);
  if (S.ui.new === 'entry' && CW()) {
    h += newForm('entry', 'entry-new',      // What and its time; on a day, whether it is a meal (which meal goes in its name)
      '<input id="newev-t" placeholder="What" aria-label="What" autocomplete="off" required>' +
      (day ? '<label class="chk meal"><input type="checkbox" id="newev-m"> Meal</label>' +
        '<input id="newev-s" type="time" aria-label="When: start time">' : '<input id="newev-s" type="date" aria-label="When: date">'), ' data-sec="' + esc(key) + '"');
  }
  return h + (evs.length ? '<div class="evl">' + evs.map(entryRow).join('') + '</div>' : '<p class="empty">Nothing here yet.</p>');
};
acts['entry-del'] = d => { if (curOf('entries', d.id)) { remove('entries', d.id); closeForm(); } };
submits['entry-new'] = d => {
  const title = $('#newev-t').value.trim(); if (!title) return false;
  const meal = !!($('#newev-m') || {}).checked, when = $('#newev-s').value, day = (secOf(d.sec) || {}).kind === 'day';
  const id = newEntry({ sec: d.sec, title, meal, start: day ? when : '', due: day ? '' : when });
  $('#newev-t').value = ''; $('#newev-s').value = ''; if ($('#newev-m')) $('#newev-m').checked = false;      // the form stays open for the next row, and the page where it is
  S.flash = id;
  setTimeout(() => { const t = $('#newev-t'); if (t) t.focus({ preventScroll: true }); });
};
