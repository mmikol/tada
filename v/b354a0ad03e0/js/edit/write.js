/* Saving changes; Undo and Redo, which reverse one History entry and leave alone what changed again since. */
import { AUDIT_MAX, CW, LOG_MAX, P, S, W, X, hooks } from '../base/state.js';
import { store } from '../data/store.js';
import { keyRefused } from '../data/githubdrive.js';
import { fmtDate, fmtTime, plural } from '../base/format.js';
import { rowName, secLabel, tableDef } from '../base/rows.js';
import { blankEntry } from '../base/model.js';
import { fieldText } from '../base/sheets.js';
import { bytes, eq, isObj, isRefusal, randomId } from '../shared/rules.js';
import { showSaveState, stickyShown, toast } from '../draw/notice.js';
import { render } from '../draw/render.js';
const FIELD = { status: 'Status', kind: 'Kind', title: 'What', start: 'Start', end: 'End', due: 'When', notes: 'Notes', location: 'Where', why: 'Why',
  meal: 'Meal', type: 'Type', source: 'Source', sec: 'Day or list', name: 'Name', venue: 'Venue', dates: 'Dates', note: 'Note', people: 'People', teams: 'Groups',
  sections: 'Days and lists', entryTypes: 'Types', statuses: 'Statuses', tables: 'Sheets', words: 'Wording', format: 'Formats', viewsOff: 'Views', boards: 'Overview', tax: 'Tax' };
const fieldLabel = (c, r, k) => { if (c === 'rows') { const t = tableDef(r.t), f = t && t.fields.find(x => x.key === k); if (f) return f.label; } return k === 'owner' ? W().owner : k === 'helpers' ? W().Helpers : k === 'crew' ? W().Crew : FIELD[k] || k; };
const short = v => {
  if (v == null || v === '') return '—';
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (Array.isArray(v)) return v.every(x => typeof x === 'string') ? (v.join(', ') || '—') : plural(v.length, 'line');
  const t = String(v);
  return t.length > 90 ? t.slice(0, 89) + '…' : t;
};
const showVal = (k, v) => k === 'start' || k === 'end' ? (fmtTime(v) || '—') : k === 'due' ? (fmtDate(v) || '—') : k === 'sec' ? secLabel(v) : short(v);      // a field of a schedule row, or of the event
const pathOf = (c, id) => c === 'plan' ? 'plans/' + S.plan : c === 'meta' ? P() + 'meta/' + id : P() + c + '/' + id;
/* A document as it stands now: inside an action, as what that action has done so far leaves it. */
export const curOf = (c, id) => { const path = pathOf(c, id), d = TX && TX.now.has(path) ? TX.now.get(path) : store.docs.get(path); return d ? Object.assign({ id }, d) : null; };
function describe(c, cur, p) {
  const k = Object.keys(p)[0];
  if (k === 'helpers' || k === 'crew') {
    const b = cur[k] || [], a = p[k] || [], add = a.filter(x => !b.includes(x)), rm = b.filter(x => !a.includes(x));
    return fieldLabel(c, cur, k) + ': ' + [add.length ? 'added ' + add.join(', ') : '', rm.length ? 'removed ' + rm.join(', ') : ''].filter(Boolean).join(', ');
  }
  if (['notes', 'title', 'why'].includes(k) || c === 'meta') return fieldLabel(c, cur, k) + ' edited';
  if (k === 'sec') return 'Moved to ' + secLabel(p.sec);
  const f = c === 'rows' ? ((tableDef(cur.t) || { fields: [] }).fields.find(x => x.key === k)) : null, val = v => f ? short(f.type === 'check' ? !!v : fieldText(f, v)) : showVal(k, v);      // a sheet's cell reads as its column's kind does
  return fieldLabel(c, cur, k) + ': ' + val(cur[k]) + ' → ' + val(p[k]);
}
/* One History entry, as it is stored. Its id starts with the time, so entries sort by when. */
const logId = () => Date.now().toString(36) + randomId(6);
function logEntry(label, ch, { row = '', rc = '', rid = '', undoOf = '' } = {}) {
  const big = bytes(JSON.stringify(ch)) > 200000;      // documents are held to 256 KB: past that, the change still saves, and History names it without the details Undo needs
  return { ms: Date.now(), by: S.me || '', label, row, rc, rid, ch: big ? [] : ch, big, undone: false, undoOf };
}
/* History keeps what Undo needs for the newest LOG_MAX changes, only the words of those before them, and nothing past the newest AUDIT_MAX. */
function trimLog(batch) {
  const path = x => P() + 'log/' + x.id;
  for (const x of X.log.slice(LOG_MAX - 1, AUDIT_MAX - 1)) if ((x.ch || []).length && !S.undo.slim.has(x.id) && store.docs.has(path(x))) { S.undo.slim.add(x.id); batch.set(path(x), Object.assign({}, store.docs.get(path(x)), { ch: [], big: true })); }
  for (const x of X.log.slice(AUDIT_MAX - 1)) if (!S.undo.pruned.has(x.id)) { S.undo.pruned.add(x.id); batch.delete(path(x)); }
}
let TX = null;      // the action under way. ch: its changes; now: each document it changed, as left so far (null: deleted)
/** One action: one History entry, one batch saved together. @param {string} label  @param {() => void} fn
 *  @param {{ row?: string, rc?: string, rid?: string, quiet?: boolean, undoOf?: string, from?: 'undo'|'redo' }} [o]
 *  @returns {{ id: string, say: string, btn: string } | null}  null when fn changed nothing. id: its History entry's. say and btn: what its note at the
 *    foot of the page says once saved, and that note's button, in place of the label and Undo; reverseChange sets them after this returns. */
export function action(label, fn, o) {
  o = o || {};
  const tx = { label, ch: [], now: new Map(), batch: store.batch(), row: o.row || '', rc: o.rc || '', rid: o.rid || '', say: '', btn: '', id: '', replay: !!o.undoOf };      // replay: an undo or redo, which puts back every change the first time made, what followed from it included
  const outer = TX;
  TX = tx; try { fn(); if (!tx.replay) for (const h of hooks.stepped) h(tx.ch); } catch (e) { tx.batch.drop(); throw e; } finally { TX = outer; }      // half a change is no change
  if (!tx.ch.length) return null;
  const id = tx.id = logId();
  tx.batch.set(P() + 'log/' + id, logEntry(label, tx.ch, { row: tx.row, rc: tx.rc, rid: tx.rid, undoOf: o.undoOf }));
  if (o.undoOf && store.docs.has(P() + 'log/' + o.undoOf)) tx.batch.update(P() + 'log/' + o.undoOf, { undone: true });
  trimLog(tx.batch);
  const redo = S.undo.future;      // what could be redone: a change that is refused puts it back
  if (!o.undoOf) { S.undo.past.push(id); S.undo.future = []; }
  const plan = S.plan, undo = S.undo, saving = S.saving;      // another event may be open by the time the answer comes: it is this one's
  tx.batch.commit().then(() => {
    if (!stickyShown()) saving.failed = false;
    saving.at = Date.now(); showSaveState();
    if (!o.quiet) toast(tx.say || label, S.plan === plan ? { act: () => { reverseChange(id); render(); }, label: tx.btn || 'Undo' } : {});
  }, e => {
    undo.past = undo.past.filter(x => x !== id); undo.future = undo.future.filter(x => x !== id); saving.failed = true; saving.failedAt = Date.now();
    if (o.undoOf) { undo.undone.delete(o.undoOf); (o.from === 'redo' ? undo.future : undo.past).push(o.undoOf); }      // the undo did not save: it can be tried again
    else if (!undo.future.length) undo.future = redo;
    showSaveState();
    refused(e, 'Not saved', e.partial ? '' : (e.code === 'network' || e.code === 'unwell') ? ' It may have got there after all: if so, it shows again once the connection is back.' : ' Nothing was changed.');      // by the code alone, since a status means different things in the two editions: 'network' or 'unwell' is no answer, which is not a no; a partial save says so in its own message; any other code is a refusal
  });
  showSaveState();
  return tx;
}
/* Change some fields of one document. snap: the document as this screen drew it, when the new value was built from that (a whole list of teams,
   a settings list). A list or a set of settings goes up saying what it was, so the far side lays only this person's change onto what is stored now. */
/** @param {string} c  @param {string} id  @param {object} patch  @param {object} [snap]  what the screen showed, when the patch was built from it */
export function write(c, id, patch, snap) {
  const cur = curOf(c, id);
  if (!cur) return;
  const p = {}, b = {};
  for (const k in patch) if (!eq(cur[k], patch[k])) {      // what it was, as this screen showed it: History and Undo work from that
    p[k] = patch[k] === undefined ? null : patch[k];
    const bv = snap && snap[k] !== undefined ? snap[k] : cur[k];
    b[k] = bv === undefined ? null : bv;
  }
  if (!Object.keys(p).length) return;
  if (!TX) { action(describe(c, cur, p), () => write(c, id, p, snap), { row: rowName(c, cur), rc: c, rid: id }); return; }
  TX.ch.push({ c, id, b, a: p });
  TX.now.set(pathOf(c, id), Object.assign(body(cur), p));
  const was = {};
  for (const k in p) {
    const seen = snap ? snap[k] : b[k], none = seen == null || seen === '';      // a field the document did not have counts as empty
    if (Array.isArray(p[k]) && (Array.isArray(seen) || none)) was[k] = none ? [] : seen;
    else if (Array.isArray(p[k]) && typeof seen === 'string') was[k] = [seen];      // one lead is a list of one, so a change made meanwhile is merged, not overwritten
    else if (isObj(p[k]) && (isObj(seen) || none)) was[k] = none ? {} : seen;
  }
  TX.batch.update(pathOf(c, id), p, Object.keys(was).length ? was : null);
  if (!TX.replay) for (const h of hooks.wrote) h(c, cur, p);      // what follows from it goes in the same change, and Undo takes it all back
}
const body = r => { const o = Object.assign({}, r); delete o.id; return o; };
/** @param {string} c  @param {object} data  @param {string} [label]  @param {string} [wantId]  @returns {string} the new row's id */
export function create(c, data, label, wantId) {
  if (!TX) { let id = ''; action(label || 'Added “' + rowName(c, data) + '”', () => { id = create(c, data, undefined, wantId); }, { row: rowName(c, data), rc: c }); return id; }
  const id = wantId || Date.now().toString(36) + randomId(7);
  TX.ch.push({ c, id, b: null, a: data });
  if (!TX.rid) TX.rid = id;
  TX.now.set(pathOf(c, id), data);
  TX.batch.set(pathOf(c, id), data);
  return id;
}
export function restore(c, r) {
  if (!TX) { action('Brought back “' + rowName(c, r) + '”', () => restore(c, r), { row: rowName(c, r), rc: c, rid: r.id }); return; }
  TX.ch.push({ c, id: r.id, b: null, a: body(r) });
  TX.now.set(pathOf(c, r.id), body(r));
  TX.batch.set(pathOf(c, r.id), body(r));
}
/** @param {string} c  @param {string} id */
export function remove(c, id) {
  const cur = curOf(c, id);
  if (!cur) return;
  if (!TX) { action('Deleted “' + rowName(c, cur) + '”', () => remove(c, id), { row: rowName(c, cur), rc: c, rid: id }); return; }
  TX.ch.push({ c, id, b: body(cur), a: null });
  TX.now.set(pathOf(c, id), null);
  TX.batch.delete(pathOf(c, id));
}
const isCfg = ch => ch.c === 'meta' && ch.id === 'config';
/* An undo that would take away a section or a table still holding rows leaves it in place, as deleting it in Settings would. */
function inUse(k, now, was) {
  if ((k !== 'sections' && k !== 'tables') || !Array.isArray(now)) return false;
  const id = x => x && (k === 'sections' ? x.key : x.id), kept = new Set((Array.isArray(was) ? was : []).map(id));
  const gone = new Set(TX ? TX.ch.filter(c => c.a == null).map(c => c.c + '/' + c.id) : []), left = (c, list) => list.filter(r => !gone.has(c + '/' + r.id)).length;      // rows the same undo takes away do not count
  return now.some(x => !kept.has(id(x)) && (k === 'sections' ? left('entries', X.bySec[id(x)] || []) : left('rows', X.byTable.get(id(x)) || [])));
}
/* One change of a History entry put back. dayStays: a day it added has rows by now and stays, so the event's dates do too. Returns how many of its
   parts were left alone, having changed again since. */
function putBack(ch, dayStays) {
  const cur = curOf(ch.c, ch.id);
  if (ch.b == null) { if (cur) remove(ch.c, ch.id); return 0; }                                           // it was added: take it away again
  if (ch.a == null) { if (!cur) restore(ch.c, Object.assign({ id: ch.id }, ch.b)); return 0; }            // it was deleted: bring it back
  if (!cur) return 1;
  const p = {}, snap = {};
  let left = 0;
  for (const k in ch.a) {
    const a = ch.a[k], b = ch.b[k], list = Array.isArray(a) && (b == null || Array.isArray(b)), set = isObj(a) && (b == null || isObj(b));
    if (isCfg(ch) ? inUse(k, a, b) : dayStays && ch.c === 'plan' && k === 'dates') left++;
    else if (list || set) { p[k] = b == null ? (list ? [] : {}) : b; snap[k] = a; }      // a list or a set of settings: only this change's own part is taken back, through the same merge, whatever others changed in it since
    else if (eq(cur[k], a)) { p[k] = b; snap[k] = cur[k]; }
    else left++;
  }
  if (Object.keys(p).length) write(ch.c, ch.id, p, snap);
  return left;
}
function reverseChange(eid) {                      // reverses one History entry; undoing an undo is a redo
  const e = X.log.find(x => x.id === eid) || curOf('log', eid), wasRedo = S.undo.future.includes(eid);
  const forget = () => { S.undo.past = S.undo.past.filter(x => x !== eid); S.undo.future = S.undo.future.filter(x => x !== eid); };      // so Undo moves on to the change before
  const cannot = !e ? 'That change is no longer in the history.' : e.undone || S.undo.undone.has(eid) ? 'That change was already undone.' : e.big || !(e.ch || []).length ? 'That change cannot be undone: the log keeps only what it was.' : '';
  if (cannot) { forget(); showSaveState(); toast(cannot); return; }
  const base = e.label.replace(/^(Undo|Redo): /, ''), redo = /^Undo: /.test(e.label);
  let skipped = 0;
  const dayStays = e.ch.some(ch => isCfg(ch) && ch.a && ch.b && inUse('sections', ch.a.sections, ch.b.sections));
  const tx = action((redo ? 'Redo: ' : 'Undo: ') + base, () => {
    for (const ch of e.ch.slice().reverse()) skipped += putBack(ch, dayStays);
    sayAs((redo ? 'Redone: ' : 'Undone: ') + base + (skipped ? ' (' + skipped + ' left alone: changed again since)' : ''), redo ? 'Undo' : 'Redo');
  },
    { undoOf: eid, from: wasRedo ? 'redo' : 'undo', row: e.row, rc: e.rc, rid: e.rid });
  forget();
  if (tx) {
    S.undo.undone.add(eid);
    (wasRedo ? S.undo.past : S.undo.future).push(tx.id);
  } else toast(skipped ? 'Left alone: it has been changed again since.' : 'Nothing to undo: it is already as it was.');
  showSaveState();
}
/* An event put under Archived on the list of events, or back on it: from its own Settings, or from that list, where no event is open. In its History either way. */
export function setArchived(id, on) {
  const name = (store.docs.get('plans/' + id) || {}).name || '', label = (on ? 'Archived “' : 'Unarchived “') + name + '”', say = on ? 'Archived. It is under Archived on the list of events.' : 'Back on the list of events.';
  if (S.plan === id) { action(label, () => { write('plan', id, { archived: on }); sayAs(say); }, { row: name, rc: 'plan', rid: id }); return; }
  const b = store.batch();
  b.update('plans/' + id, { archived: on });
  b.set('p/' + id + '/log/' + logId(), logEntry(label, [{ c: 'plan', id, b: { archived: !on }, a: { archived: on } }], { row: name, rc: 'plan', rid: id }));
  b.commit().then(() => toast(say), e => refused(e, on ? 'Not archived' : 'Not unarchived'));
}
/* Inside an action: what its note at the foot of the page says once it is saved, in place of its History label, and the note's button if not Undo. */
export function sayAs(msg, btn) { if (TX && msg) Object.assign(TX, { say: msg }, btn ? { btn } : {}); }
export function undoLast() { const id = S.undo.past[S.undo.past.length - 1]; if (id && CW()) { reverseChange(id); render(); } }
export function redoLast() { const id = S.undo.future[S.undo.future.length - 1]; if (id && CW()) { reverseChange(id); render(); } }
export const nextSeq = list => [...list].reduce((a, r) => Math.max(a, r.seq || 0), 0) + 10;
/** A new entry. @param {{ sec: string, title: string, meal?: boolean, start?: string, due?: string }} o */
export const newEntry = ({ sec, title, meal = false, start = '', due = '' }) => create('entries', blankEntry({ sec, seq: nextSeq(X.entries.values()), meal, title, start, due }));
/* The event's setup is changed one way everywhere: written against the setup as stored (cfgRaw, not as read with its implied switches filled in),
   as one History entry under Settings. snap: another "what it was", when the screen shows a stand-in (a board nobody has arranged yet). */
export const putCfg = (patch, snap) => write('meta', 'config', patch, snap || X.cfgRaw);
export const saveCfg = (label, fn) => action(label, fn, { row: 'Settings', rc: 'meta', rid: 'config' });
/* This device is no longer let in: nothing stays open, and the screen that takes a new passcode or link shows next. why: what that screen says. */
export function lostAccess(why) { S.role = 'none'; S.screen = 'login'; S.plan = null; S.ready = false; S.why = why; }
/* A write that was refused, however it was sent (a change, a delete, an import, a photo): lost access changes this page the same way every time,
   and anything that is not a plain refusal is logged for whoever looks into it. tail: what to add to the message, if anything. */
export function refused(e, what, tail) {
  if (e.status === 401 || keyRefused(e)) {      // the passcode or the key stopped being accepted
    lostAccess(e.message || S.why);
    toast(what + '. This device is no longer let in.', { stay: true });
  }
  else if (e.code === 'forbidden') { S.role = 'view'; S.why = e.message || S.why; toast(what + '. You can view this event but not edit it.', { stay: true }); }
  else { if (!isRefusal(e)) console.error(e); toast(what + ' (' + e.message + ').' + (tail || ''), { stay: true }); }
  render();
}
