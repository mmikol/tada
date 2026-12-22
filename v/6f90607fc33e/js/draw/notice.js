/* What the page says about saving: the state beside Undo, and the short note at its foot. */
import { $ } from '../base/html.js';
import { CW, S } from '../base/state.js';
import { store } from '../data/store.js';
import { clock, stamp } from '../base/format.js';
import { STILL } from './motion.js';
import { demoOn } from '../data/place.js';
import { tab } from '../base/device.js';

/* The ring at the top of the stack: there while something is being sent, and long enough to be seen when that takes no time. */
const SEEN = 700;
let ringAt = 0, ringT = 0;
function ring(el, on) {
  const left = on ? 0 : ringAt + SEEN - Date.now();
  clearTimeout(ringT);
  if (on && !el.classList.contains('busy')) ringAt = Date.now();
  if (left > 0 && el.dataset.s === 'ok') ringT = setTimeout(() => el.classList.remove('busy'), left); else el.classList.toggle('busy', on);
}
export function showSaveState() {
  const el = $('#save'), inPlan = S.screen === 'plan' && S.ready;
  $('#undo').disabled = !CW() || !S.undo.past.length; $('#redo').disabled = !CW() || !S.undo.future.length;
  if (!inPlan) { el.textContent = ''; ring(el, false); return; }
  if (S.connection.offline) { el.dataset.s = 'view'; el.textContent = S.connection.until > Date.now() ? 'Paused until ' + clock(S.connection.until) : 'Offline' + (S.connection.since ? ', as of ' + stamp(S.connection.since) : ''); }
  else if (S.role !== 'edit') { el.dataset.s = 'view'; el.textContent = 'View only'; }
  else if (!store.online) { el.dataset.s = 'view'; el.textContent = 'Retrying…'; }
  else if (store.held) { el.dataset.s = 'held'; el.textContent = 'Paused until ' + clock(store.held); }      // GitHub asked for a pause: the changes wait and then go
  else if (store.busy) { el.dataset.s = 'saving'; el.textContent = 'Saving…'; }
  else if (S.saving.failed) { el.dataset.s = 'view'; el.textContent = S.saving.at > (S.saving.failedAt || 0) ? 'Saved, but one change failed' : 'Last change not saved'; }
  else if (demoOn()) { el.dataset.s = 'demo'; el.textContent = 'Demo'; }      // always in sight, so nobody takes the made-up event for a real one
  else { el.dataset.s = 'ok'; el.textContent = S.saving.at ? 'Saved ' + clock(S.saving.at) : 'Saved'; }
  ring(el, el.dataset.s === 'saving');
}
let toastT = 0, toastFn = null, staying = false, sticky = null;
/* A short note at the foot of the page. stay: it is about something that went wrong, so it stays until it is dismissed. A milder note that comes
   meanwhile ("Saved", "Sending the photo…") shows for its few seconds and then gives way to it again, so neither is lost. */
/** @param {string} msg  @param {{ act?: Function, label?: string, stay?: boolean }} [o]  act: what its button does (Undo, by default named so) */
export function toast(msg, o = {}) { const { act, label, stay } = o; if (stay) sticky = { msg, fn: act || null, label: label || 'OK' }; showToast(msg, act, label, stay); }
/* A note left for after the page has started again (later), and taken up then (takeLeft): { msg, stay }, or null. */
const LEFT = 'app.flash';
export const later = (msg, { stay = false } = {}) => tab.set(LEFT, JSON.stringify({ msg, stay }));
export function takeLeft() { const left = tab.json(LEFT, null); tab.drop(LEFT); return left && left.msg ? left : null; }
let outT = 0;
const hideToast = () => {      // it sinks away
  const t = $('#toast');
  if (t.hidden || t.classList.contains('out')) return;
  if (STILL.matches) { t.hidden = true; return; } t.classList.add('out');
  outT = setTimeout(() => { t.hidden = true; t.classList.remove('out'); }, 180);
};
function showToast(msg, fn, label, stay) {
  clearTimeout(outT); $('#toast').classList.remove('out');      // a new message while the last one sinks: it stays up
  $('#toast-t').textContent = msg; toastFn = fn || null; staying = !!stay; $('#toast-b').hidden = !fn && !stay; $('#toast-b').textContent = label || (stay ? 'OK' : 'Undo'); $('#toast').hidden = false;
  clearTimeout(toastT); if (!stay) toastT = setTimeout(() => { toastFn = null; if (sticky) showToast(sticky.msg, sticky.fn, sticky.label, true); else hideToast(); }, fn ? 9000 : 4000);
}
/* The note's button: Undo, Reload, or OK on a note that stays. */
export function toastPressed() {
  const f = toastFn;
  toastFn = null;
  if (staying) { sticky = null; S.saving.failed = false; showSaveState(); hideToast(); }
  else if (sticky) showToast(sticky.msg, sticky.fn, sticky.label, true); else hideToast();
  if (f) f();
}
export const stickyShown = () => !!sticky;      // a note about something that went wrong is still up
/* Whether what was asked was done. An answer with a why (structure.js) was not, and says so at the foot of the page. */
export const okOrSay = r => { if (r.why) toast(r.why); return !r.why; };
