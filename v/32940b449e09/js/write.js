/* Saving: one action is one History entry and one batch saved together; Undo and Redo reverse an entry, leaving alone what changed again since. */
import { CW, LOG_MAX, P, S, W, X, acts, hooks, store } from './state.js';
import { fmtDate, fmtTime, money, plural } from './format.js';
import { rowName, secLabel, tableDef, titleOf } from './rows.js';
import { blankEntry, blankItem } from './model.js';
import { bytes, eq, isObj, randomId } from './rules.js';
import { showSaveState, stickyShown, toast } from './notice.js';
import { render } from './render.js';
/* ---------- writing: one action = one History entry = one batch saved together ---------- */
const FIELD = { status: 'Status', kind: 'Kind', title: 'What', start: 'Start', end: 'End', due: 'When', qty: 'Quantity', unit: 'Unit', where: 'Where', cost: 'Cost', notes: 'Notes', location: 'Where', why: 'Why',
  slot: 'Slot', meal: 'Meal', type: 'Type', source: 'Source', sec: 'Section', entry: 'For', decision: 'Decision', topic: 'What', detail: 'Why', name: 'Name', venue: 'Venue', dates: 'Dates', note: 'Note', lines: 'Lines', people: 'People', teams: 'Groups',
  sections: 'Sections', entryTypes: 'Types', itemKinds: 'Checklists', statuses: 'Statuses', tables: 'Sheets', words: 'Wording', format: 'Formats', viewsOff: 'Views', checksOff: 'Checks', boards: 'Overview' };
export const fieldLabel = (c, r, k) => { if (c === 'rows') { const t = tableDef(r.t), f = t && t.fields.find(x => x.key === k); if (f) return f.label; } return k === 'owner' ? W().owner : k === 'helpers' ? W().Helpers : FIELD[k] || k; };
const short = v => {
  if (v == null || v === '') return '—';
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (Array.isArray(v)) return v.every(x => typeof x === 'string') ? (v.join(', ') || '—') : plural(v.length, 'line');
  const t = String(v);
  return t.length > 90 ? t.slice(0, 89) + '…' : t;
};
export const showVal = (k, v) => k === 'start' || k === 'end' ? (fmtTime(v) || '—') : k === 'due' ? (fmtDate(v) || '—') : k === 'cost' && v != null && v !== '' ? money(v) : k === 'sec' ? secLabel(v) : k === 'entry' ? ((X.entries.get(v) || {}).title || '—') : short(v);
export const pathOf = (c, id) => c === 'plan' ? 'plans/' + S.plan : c === 'meta' ? P() + 'meta/' + id : P() + c + '/' + id;
export const curOf = (c, id) => { const d = store.docs.get(pathOf(c, id)); return d ? Object.assign({ id }, d) : null; };
function describe(c, cur, p) {
  const ks = Object.keys(p), k = ks.includes('entry') ? 'entry' : ks[0];
  if (k === 'helpers') {
    const b = cur.helpers || [], a = p.helpers || [], add = a.filter(x => !b.includes(x)), rm = b.filter(x => !a.includes(x));
    return W().Helpers + ': ' + [add.length ? 'added ' + add.join(', ') : '', rm.length ? 'removed ' + rm.join(', ') : ''].filter(Boolean).join(', ');
  }
  if (['notes', 'title', 'decision', 'detail', 'lines', 'topic', 'why'].includes(k) || c === 'meta') return fieldLabel(c, cur, k) + ' edited';
  if (k === 'entry') { const e = X.entries.get(p.entry); return 'Moved to ' + (e ? titleOf(e) : secLabel(p.sec || cur.sec)); }
  if (k === 'sec') return 'Moved to ' + secLabel(p.sec);
  return fieldLabel(c, cur, k) + ': ' + showVal(k, cur[k]) + ' → ' + showVal(k, p[k]);
}
let TX = null;
/** One action: one History entry, one batch saved together. @param {string} label  @param {() => void} fn
 *  @param {{ row?: string, rc?: string, rid?: string, quiet?: boolean, undoOf?: string, from?: 'undo'|'redo' }} [o]  @returns {object|null} */
export function action(label, fn, o) {
  o = o || {};
  const tx = { label, ch: [], batch: store.batch(), row: o.row || '', rc: o.rc || '', rid: o.rid || '', say: '', btn: '', id: '', replay: !!o.undoOf };      // replay: an undo or redo, which puts back every change the first time made, what followed from it included
  const outer = TX;
  TX = tx; try { fn(); } finally { TX = outer; }
  if (!tx.ch.length) return null;
  const id = tx.id = Date.now().toString(36) + randomId(6);      // time first, so History entries sort by when
  const big = bytes(JSON.stringify(tx.ch)) > 200000;      // documents are held to 256 KB: past that, the change still saves, and History names it without the details Undo needs
  tx.batch.set(P() + 'log/' + id, { ms: Date.now(), by: S.me || '', label, row: tx.row, rc: tx.rc, rid: tx.rid, ch: big ? [] : tx.ch, big, undone: false, undoOf: o.undoOf || '' });
  if (o.undoOf && store.docs.has(P() + 'log/' + o.undoOf)) tx.batch.update(P() + 'log/' + o.undoOf, { undone: true });
  for (const x of X.log.slice(LOG_MAX - 1)) if (!S.undo.pruned.has(x.id)) { S.undo.pruned.add(x.id); tx.batch.delete(P() + 'log/' + x.id); }      // keep the newest LOG_MAX
  if (!o.undoOf) { S.undo.past.push(id); S.undo.future = []; }
  tx.batch.commit().then(() => {
    if (!stickyShown()) S.saving.failed = false;
    S.saving.at = Date.now(); showSaveState();
    if (!o.quiet) toast(tx.say || label, { act: () => { reverseChange(id); render(); }, label: tx.btn || 'Undo' });
  }, e => {
    S.undo.past = S.undo.past.filter(x => x !== id); S.undo.future = S.undo.future.filter(x => x !== id); S.saving.failed = true; S.saving.failedAt = Date.now();
    if (o.undoOf) { S.undo.undone.delete(o.undoOf); (o.from === 'redo' ? S.undo.future : S.undo.past).push(o.undoOf); showSaveState(); }      // the undo did not save: it can be tried again
    refused(e, 'Not saved', e && e.partial ? '' : e && (e.code === 'network' || e.code === 'unwell' || e.status >= 502) ? ' It may have got there after all: if so, it shows again once the connection is back.' : ' Nothing was changed.');      // no answer is not a no; a 500 from the server was rolled back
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
  const was = {};
  for (const k in p) {
    const seen = snap ? snap[k] : b[k], none = seen == null || seen === '';      // a field the document did not have counts as empty
    if (Array.isArray(p[k]) && (Array.isArray(seen) || none)) was[k] = none ? [] : seen;
    else if (Array.isArray(p[k]) && typeof seen === 'string') was[k] = [seen];      // one DRI is a list of one, so a change made meanwhile is merged, not overwritten
    else if (isObj(p[k]) && (isObj(seen) || none)) was[k] = none ? {} : seen;
  }
  TX.batch.update(pathOf(c, id), p, Object.keys(was).length ? was : null);
  if (!(TX && TX.replay)) for (const h of hooks.wrote) h(c, cur, p);      // what follows from it goes in the same change, and Undo takes it all back
}
const body = r => { const o = Object.assign({}, r); delete o.id; return o; };
/** @param {string} c  @param {object} data  @param {string} [label]  @param {string} [wantId]  @returns {string} the new row's id */
export function create(c, data, label, wantId) {
  if (!TX) { let id = ''; action(label || 'Added “' + rowName(c, data) + '”', () => { id = create(c, data, null, wantId); }, { row: rowName(c, data), rc: c }); return id; }
  const id = wantId || Date.now().toString(36) + randomId(7);
  TX.ch.push({ c, id, b: null, a: data });
  if (!TX.rid) TX.rid = id;
  TX.batch.set(pathOf(c, id), data);
  return id;
}
export function restore(c, r) {
  if (!TX) { action('Brought back “' + rowName(c, r) + '”', () => restore(c, r), { row: rowName(c, r), rc: c, rid: r.id }); return; }
  TX.ch.push({ c, id: r.id, b: null, a: body(r) });
  TX.batch.set(pathOf(c, r.id), body(r));
}
/** @param {string} c  @param {string} id */
export function remove(c, id) {
  const cur = curOf(c, id);
  if (!cur) return;
  if (!TX) { action('Deleted “' + rowName(c, cur) + '”', () => remove(c, id), { row: rowName(c, cur), rc: c, rid: id }); return; }
  TX.ch.push({ c, id, b: body(cur), a: null });
  TX.batch.delete(pathOf(c, id));
  if (!(TX && TX.replay)) for (const h of hooks.removed) h(c, cur);
}
/* An undo that would take away a section or a table still holding rows leaves it in place, as deleting it in Settings would. */
function inUse(k, now, was) {
  if ((k !== 'sections' && k !== 'tables') || !Array.isArray(now)) return false;
  const id = x => x && (k === 'sections' ? x.key : x.id), kept = new Set((Array.isArray(was) ? was : []).map(id));
  const gone = new Set(TX ? TX.ch.filter(c => c.a == null).map(c => c.c + '/' + c.id) : []), left = (c, list) => list.filter(r => !gone.has(c + '/' + r.id)).length;      // rows the same undo takes away do not count
  return now.some(x => !kept.has(id(x)) && (k === 'sections' ? left('entries', X.bySec[id(x)] || []) + left('items', X.loose[id(x)] || []) : left('rows', X.byTable.get(id(x)) || [])));
}
export function reverseChange(eid) {                      // reverses one History entry; undoing an undo is a redo
  const e = X.log.find(x => x.id === eid) || curOf('log', eid);
  const drop = () => { S.undo.past = S.undo.past.filter(x => x !== eid); S.undo.future = S.undo.future.filter(x => x !== eid); showSaveState(); };      // so Undo moves on to the change before
  if (!e) { drop(); toast('That change is no longer in the history.'); return; }
  if (e.undone || S.undo.undone.has(eid)) { drop(); toast('That change was already undone.'); return; }
  const base = e.label.replace(/^(Undo|Redo): /, ''), redo = /^Undo: /.test(e.label), wasRedo = S.undo.future.includes(eid);
  let skipped = 0;
  const tx = action((redo ? 'Redo: ' : 'Undo: ') + base, () => {
    for (const ch of e.ch.slice().reverse()) {
      const cur = curOf(ch.c, ch.id);
      if (ch.b == null) {                              // it was added: take it away again
        if (!cur) continue;
        if (ch.c === 'entries' && [...store.docs].some(([p, d]) => d.entry === ch.id && p.startsWith(P() + 'items/'))) { skipped++; continue; }      // items were added under it since
        remove(ch.c, ch.id);
      } else if (ch.a == null) {                       // it was deleted: bring it back
        if (cur) continue;
        restore(ch.c, Object.assign({ id: ch.id }, ch.b));
      } else {                                         // fields changed: put back only what has not changed again since
        if (!cur) { skipped++; continue; }
        const p = {}, snap = {};
        for (const k in ch.a) {
          if (ch.c === 'meta' && ch.id === 'config' && inUse(k, ch.a[k], ch.b[k])) { skipped++; continue; }      // never take away a day or a table that has rows in it now
          const a = ch.a[k], b = ch.b[k], list = Array.isArray(a) && (b == null || Array.isArray(b)), set = isObj(a) && (b == null || isObj(b));
          if (list || set) { p[k] = b == null ? (list ? [] : {}) : b; snap[k] = a; }      // a list or a set of settings: only this change's own part is taken back, through the same merge, whatever others changed in it since
          else if (eq(cur[k], a)) { p[k] = b; snap[k] = cur[k]; } else skipped++;
        }
        if (Object.keys(p).length) write(ch.c, ch.id, p, snap);
      }
    }
  }, { undoOf: eid, from: wasRedo ? 'redo' : 'undo', row: e.row, rc: e.rc, rid: e.rid });
  S.undo.past = S.undo.past.filter(x => x !== eid); S.undo.future = S.undo.future.filter(x => x !== eid);
  if (!tx) { toast(skipped ? 'Left alone: it has been changed again since.' : 'Nothing to undo: it is already as it was.'); showSaveState(); return; }
  S.undo.undone.add(eid);
  tx.say = (redo ? 'Redone: ' : 'Undone: ') + base + (skipped ? ' (' + skipped + ' left alone: changed again since)' : '');
  tx.btn = redo ? 'Undo' : 'Redo';
  (wasRedo ? S.undo.past : S.undo.future).push(tx.id);
  showSaveState();
}
/* Inside an action: what its note at the foot of the page says once it is saved, in place of its History label. */
export function sayAs(msg) { if (TX && msg) TX.say = msg; }
export function undoLast() { const id = S.undo.past[S.undo.past.length - 1]; if (id && CW()) { reverseChange(id); render(); } }
export function redoLast() { const id = S.undo.future[S.undo.future.length - 1]; if (id && CW()) { reverseChange(id); render(); } }
export const nextSeq = list => [...list].reduce((a, r) => Math.max(a, r.seq || 0), 0) + 10;
/** A new item: under an entry, loose on a section, or (neither) on its checklist alone. @param {{ entry?: string, sec?: string, title: string, kind?: string }} o */
export const newItem = ({ entry = '', sec = '', title, kind = '' }, label) => create('items', blankItem({ entry, sec: entry ? '' : sec, seq: nextSeq(X.items.values()), kind, title }), label);
/** A new entry. @param {{ sec: string, title: string, type?: string, slot?: string, meal?: boolean, start?: string, due?: string, status?: string }} o */
export const newEntry = ({ sec, title, type = '', slot = '', meal = false, start = '', due = '', status = '' }, label) => create('entries', blankEntry({ sec, seq: nextSeq(X.entries.values()), type, slot, meal, title, start, due, status }), label);
/* A write that was refused, however it was sent (a change, a delete, an import, a photo): lost access changes this page the same way every time,
   and anything that is not a plain refusal is logged for whoever looks into it. tail: what to add to the message, if anything. */
/* The event's setup is changed one way everywhere: written against the setup as stored (cfgRaw, not as read with its implied switches filled in),
   as one History entry under Settings. snap: another "what it was", when the screen shows a stand-in (a board nobody has arranged yet). */
export const putCfg = (patch, snap) => write('meta', 'config', patch, snap || X.cfgRaw);
export const saveCfg = (label, fn) => action(label, fn, { row: 'Settings', rc: 'meta', rid: 'config' });
export function refused(e, what, tail) {
  if (e && e.status === 401) {      // the key or the passcode stopped being accepted
    S.role = 'none';
    S.screen = 'login';
    S.plan = null;
    S.ready = false;
    S.why = e.message || S.why;
    toast(what + '. This device is no longer let in.', { stay: true });
  }
  else if (e && e.status === 403) { S.role = 'view'; S.why = e.message || S.why; toast(what + '. You can view this event but not edit it.', { stay: true }); }
  else { if (!e || (!e.code && !e.status)) console.error(e); toast(what + ' (' + ((e && e.message) || 'error') + ').' + (tail || ''), { stay: true }); }
  render();
}
acts['history-reverse'] = d => { reverseChange(d.id); };
