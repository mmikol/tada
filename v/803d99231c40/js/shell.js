/* Wiring the page once, at start: one set of listeners for every view, the side list, Undo and Redo, the keys (/ goes to the page's own Search) and
   the note at the foot. Nothing is wired on import; main.js calls mountShell() before the first drawing. */
import { $, view, isTextBox } from './base/html.js';
import { S, acts, changes, handlerOf, submits } from './base/state.js';
import { store } from './data/store.js';
import { mountDrag } from './sheets/drag.js';
import { mountSwipe } from './parts/swipe.js';
import { mountBubble } from './parts/bubble.js';
import { mountGrid } from './sheets/grid.js';
import { mountWidths } from './sheets/colwidth.js';
import { mountFill } from './sheets/fill.js';
import { fit, fitSheets, mountMotion, shownOf } from './draw/motion.js';
import { mountWhimsy } from './parts/whimsy.js';
import { mountDropdowns } from './parts/dropdown.js';
import { mountFind } from './parts/find.js';
import { mountEgg } from './screens/egg.js';
import { slid } from './screens/devicebox.js';
import { mountAssistant } from './assistant/assistant.js';
import { mountPaper } from './parts/paper.js';
import { mountStack, stopDeleting } from './parts/stack.js';
import { closePrint, printing } from './screens/print.js';
import { mountNav } from './sidelist/nav.js';
import { setMenu } from './sidelist/drawer.js';
import { showSaveState, toastPressed } from './draw/notice.js';
import { pressing, render, renderSoon } from './draw/render.js';
import { redoLast, undoLast, write } from './edit/write.js';
/* A row whose name opens something (a row of the meal plan or the agenda, a row in a list of rows, a line of a sheet of figures) opens it wherever
   it is pressed, not only on its name: the press is passed to the name. Never from a control in the row, with a key held to open it elsewhere, or
   when the press was the end of selecting its text. */
const PRESSED_ROWS = '.ag, .rr, table.meter tbody tr', ROW_NAME = 'a.lnk, button.lnk[data-act="go"]';
function rowLink(ev) {
  if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.target.closest('a, button, input, select, textarea, label, summary, .pick')) return null;
  const row = ev.target.closest(PRESSED_ROWS), sel = window.getSelection ? String(window.getSelection()) : '';
  return row && !sel ? row.querySelector(ROW_NAME) : null;
}
/* ---------- typing ---------- */
function typed(ev) {
  const t = ev.target;
  if (t.type === 'range') slid(t);
  if (t.tagName !== 'TEXTAREA') return;
  if (t.classList.contains('line') && /[\r\n]/.test(t.value)) { const at = t.selectionStart; t.value = t.value.replace(/\s*[\r\n]+\s*/g, ' '); t.setSelectionRange(at, at); }
  fit(t);
}
function finishLine(ev) {                              // a one-line box: Enter finishes it, and the keyboard stays where it was
  const t = ev.target;
  if (ev.key !== 'Enter' || ev.isComposing || t.tagName !== 'TEXTAREA' || !t.classList.contains('line')) return;
  ev.preventDefault(); t.blur();
  const n = t.id && document.getElementById(t.id);
  if (n) n.focus({ preventScroll: true });
}
/* ---------- a press, a change, a form sent ---------- */
function pressed(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) { const l = rowLink(ev); if (l) l.click(); return; }
  if (['SELECT', 'FORM', 'INPUT', 'TEXTAREA'].includes(b.tagName)) return;      // these are answered as they change or are sent
  const fn = handlerOf(acts, b.dataset.act);
  pressing(b);
  try { if (fn && fn(b.dataset, b) !== false) render(); } finally { pressing(null); }
}
function changed(ev) {
  const t = ev.target, d = t.dataset;
  if (t.tagName === 'SELECT' && t.nextElementSibling && t.nextElementSibling.classList.contains('pv')) t.nextElementSibling.textContent = shownOf(t);
  if (d.act) { const fn = handlerOf(changes, d.act); if (fn && fn(d, t) !== false) render(); return; }
  if (!d.f || !d.c) return;                            // else it is one field of one row, saved as it stands
  const num = v => v === '' || Number.isNaN(Number(v)) ? null : Number(v);
  write(d.c, d.id, { [d.f]: t.type === 'checkbox' ? t.checked : d.num !== undefined ? num(t.value) : t.value.trim() });
  if (t.tagName === 'SELECT' || t.type === 'checkbox') render(); else setTimeout(render, 350);
}
function sent(ev) {
  ev.preventDefault();
  const f = ev.target, fn = handlerOf(submits, f.dataset.act);
  if (fn && fn(f.dataset, f) !== false) { f.reset(); render(); }
}
/* ---------- the readout ----------
   One small readout for anything that carries data-tip (a chart's bars): shown on hover and on keyboard focus, never the only place a number lives. */
function mountTip() {
  const tip = document.createElement('div'), v = view();
  tip.className = 'tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  const show = (n, x) => {
    if (!n) { tip.hidden = true; return; }
    tip.textContent = n.dataset.tip; tip.hidden = false;
    const r = n.getBoundingClientRect(), w = tip.offsetWidth, left = Math.max(8, Math.min(window.innerWidth - w - 8, (x == null ? r.left + r.width / 2 : x) - w / 2));
    tip.style.left = left + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 10) + 'px';
  };
  v.addEventListener('pointermove', ev => show(ev.target.closest('[data-tip]'), ev.clientX));
  v.addEventListener('focusin', ev => show(ev.target.closest('[data-tip]')));
  v.addEventListener('pointerleave', () => show(null));
  v.addEventListener('focusout', () => show(null));
  window.addEventListener('scroll', () => show(null), { passive: true });
}
/* ---------- keys ---------- */
function key(ev) {
  if (ev.key === 'Escape') {      // what is open over the page closes, the topmost only: a list or a menu that had it has said so (preventDefault)
    if (ev.defaultPrevented) return;
    if (printing()) { closePrint(); render(); } else if (!stopDeleting()) setMenu(false);
    return;
  }
  const typing = isTextBox(ev.target), cmd = ev.metaKey || ev.ctrlKey, find = document.getElementById('pf'), k = (ev.key || '').toLowerCase();
  if (typing || ev.altKey) return;                     // inside a text box the box's own undo applies
  if (k === '/' && !cmd && find && ev.target.tagName !== 'SELECT') { ev.preventDefault(); find.focus(); }      // the page's own Search
  if (!cmd || (k !== 'z' && k !== 'y')) return;
  ev.preventDefault();
  if (k === 'y' || ev.shiftKey) redoLast(); else undoLast();
}
export function mountShell() {
  mountNav();
  mountDrag();
  mountBubble(); mountSwipe();
  mountGrid();
  mountWidths();
  mountFill();
  mountMotion();
  mountWhimsy();
  mountDropdowns();
  mountFind();
  mountPaper(printing);
  mountEgg();
  mountAssistant();
  mountStack();
  mountTip();
  const v = view();
  let fitW = 0;
  new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w !== fitW) { fitW = w; fit(); } }).observe(v);      // a different width wraps the text differently
  window.addEventListener('resize', fitSheets);      // a taller or shorter window: the sheet's box follows
  v.addEventListener('input', typed);
  v.addEventListener('keydown', finishLine);
  v.addEventListener('click', pressed);
  v.addEventListener('change', changed);
  v.addEventListener('submit', sent);
  v.addEventListener('focusout', () => { if (S.stale) { S.stale = false; renderSoon(); } });
  document.addEventListener('click', e => { for (const d of document.querySelectorAll('details.mm[open]')) if (!d.contains(e.target) || e.target.closest('.mm-pop')) d.open = false; });
  document.addEventListener('keydown', key);
  $('#toast-b').addEventListener('click', toastPressed);
  store.on(ev => { if (ev.status) showSaveState(); if (ev.remote) renderSoon(); });
}
