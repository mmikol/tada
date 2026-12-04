/* What the page says about saving: the state beside Undo, and the short note at its foot. */
import { $ } from './html.js';
import { CW, S, store } from './state.js';
import { clock, stamp } from './format.js';
import { STILL } from './motion.js';

export function showSaveState() {
  const el = $('#save'), inPlan = S.screen === 'plan' && S.ready;
  $('#undo').disabled = !CW() || !S.undo.past.length; $('#redo').disabled = !CW() || !S.undo.future.length;
  if (!inPlan) { el.textContent = ''; return; }
  if (S.link.offline) { el.dataset.s = 'view'; el.textContent = S.link.until > Date.now() ? 'Paused until ' + clock(S.link.until) : 'Offline' + (S.link.since ? ', as of ' + stamp(S.link.since) : ''); }
  else if (S.role !== 'edit') { el.dataset.s = 'view'; el.textContent = 'View only'; }
  else if (!store.online) { el.dataset.s = 'view'; el.textContent = 'Reconnecting…'; }
  else if (store.held) { el.dataset.s = 'saving'; el.textContent = 'Paused until ' + clock(store.held); }      // GitHub asked for a pause: the changes wait and then go
  else if (store.busy) { el.dataset.s = 'saving'; el.textContent = 'Saving…'; }
  else if (S.saving.failed) { el.dataset.s = 'view'; el.textContent = S.saving.at > (S.saving.failedAt || 0) ? 'Saved, but one change failed' : 'Last change not saved'; }
  else { el.dataset.s = 'ok'; el.textContent = S.saving.at ? 'Saved ' + clock(S.saving.at) : 'Saved'; }
}
let toastT = 0, toastFn = null, shown = false, sticky = null;
/* A short note at the foot of the page. stay: it is about something that went wrong, so it stays until it is dismissed. A milder note that comes
   meanwhile ("Saved", "Sending the photo…") shows for its few seconds and then gives way to it again, so neither is lost. */
/** @param {string} msg  @param {{ act?: Function, label?: string, stay?: boolean }} [o]  act: what its button does (Undo, by default named so) */
export function toast(msg, o = {}) { const { act, label, stay } = o; if (stay) sticky = { msg, fn: act || null, label: label || 'OK' }; showToast(msg, act, label, stay); }
let outT = 0;
const hideToast = () => {      // it sinks away
  const t = $('#toast');
  if (t.hidden || t.classList.contains('out')) return;
  if (STILL.matches) { t.hidden = true; return; } t.classList.add('out');
  outT = setTimeout(() => { t.hidden = true; t.classList.remove('out'); }, 180);
};
function showToast(msg, fn, label, stay) {
  clearTimeout(outT); $('#toast').classList.remove('out');      // a new message while the last one sinks: it stays up
  $('#toast-t').textContent = msg; toastFn = fn || null; shown = !!stay; $('#toast-b').hidden = !fn && !stay; $('#toast-b').textContent = label || (stay ? 'OK' : 'Undo'); $('#toast').hidden = false;
  clearTimeout(toastT); if (!stay) toastT = setTimeout(() => { toastFn = null; if (sticky) showToast(sticky.msg, sticky.fn, sticky.label, true); else hideToast(); }, fn ? 9000 : 4000);
}
/* The note's button: Undo, Reload, or OK on a note that stays. */
export function toastPressed() {
  const f = toastFn;
  toastFn = null;
  if (shown) { sticky = null; S.saving.failed = false; showSaveState(); hideToast(); }
  else if (sticky) showToast(sticky.msg, sticky.fn, sticky.label, true); else hideToast();
  if (f) f();
}
export const stickyShown = () => !!sticky;      // a note about something that went wrong is still up
