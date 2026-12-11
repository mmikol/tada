/* Swiping a line or a row with a finger: right edits it, left asks to delete it. A shortcut beside its buttons, never in place of them.
   Anything drawn with swipes() takes part: it names the act a swipe each way runs, and carries the data that act reads. Where a layout
   takes swipes is the stylesheet's to say: an element swipes only where app.css gives it touch-action pan-y (a sheet's row only as a card).
   The line follows the finger over its action, the accent and a pencil for edit on its left, red and a bin for delete on its right; let go
   past a third of its width (or 5rem, if less) the act runs, short of that nothing happens, and either way it springs back. The first 10px
   decide: mostly up or down is the page scrolling, and the swipe never starts. A mouse never swipes. */
import { data, view } from '../base/html.js';
import { CW, S, acts } from '../base/state.js';
import { SPRING, STILL } from '../draw/motion.js';
import { hold, release } from '../draw/render.js';

/* The attributes that let a line or a row be swiped: the act each way runs (right, left), and its data (id, l, k), passed to the act as its dataset. */
export const swipes = (right, left, carries) => !CW() ? '' : data({ 'sw-r': right, 'sw-l': left, ...Object.fromEntries(Object.entries(carries).filter(([, v]) => v)) });
/* Where a swipe never starts: a tick box, a drop-down, a button, a grip, a box being typed in. A line's name, drawn as a link, is the line; so is a
   text box no one is typing in, as a list's line and a card's cells are mostly text boxes, and a finger moved across one never types. */
const SWIPED = '[data-sw-r]', OFF = 'input:is([type=checkbox],[type=radio],[type=file],[type=range]), select, button:not(.lnk), a:not(.lnk), label, summary, .grip, .pick, .hp';
const typing = n => { const t = n.closest('input, textarea, [contenteditable]'); return !!t && t === document.activeElement; };
const EDGE = 24, DECIDE = 10;
let sw = null, quiet = 0;      // the swipe under way: its element, where the finger went down and is now, whether it has started; quiet: a click until then is the swipe's own
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const far = el => Math.min(el.getBoundingClientRect().width / 3, 5 * rem());
function down(ev) {
  if (sw) { stop(false); return; }      // a second finger: a pinch, not a swipe
  if (ev.pointerType !== 'touch' || !ev.isPrimary || S.dragging || !CW()) return;
  const el = ev.target.closest && ev.target.closest(SWIPED);
  if (!el || !view().contains(el) || ev.target.closest(OFF) && el.contains(ev.target.closest(OFF)) || typing(ev.target)) return;
  if (ev.clientX < EDGE || ev.clientX > window.innerWidth - EDGE || !/pan-y/.test(getComputedStyle(el).touchAction)) return;      // the edges are the phone's own back and forward
  sw = { el, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: 0, on: false, back: null };
}
/* The colour and the mark behind the line, under it exactly, in its parent, for as long as it is held. */
function behind(el) {
  const b = document.createElement('div'), r = el.getBoundingClientRect();
  b.className = 'sw-back'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i></i>';
  el.before(b);
  const o = b.getBoundingClientRect();      // where its box starts, wherever the parent's is
  Object.assign(b.style, { left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  return b;
}
function move(ev) {
  if (!sw || ev.pointerId !== sw.pid) return;
  const dx = ev.clientX - sw.x0, dy = ev.clientY - sw.y0;
  if (!sw.on) {
    if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return;
    if (Math.abs(dy) >= Math.abs(dx)) { sw = null; return; }      // up or down: the page scrolls
    sw.on = true; hold();
    try { sw.el.setPointerCapture(sw.pid); } catch (e) { /* the finger already lifted */ }
    sw.el.classList.add('swiping');
    sw.el.parentElement.classList.add('sw-host');
    sw.back = behind(sw.el);
  }
  const w = sw.el.getBoundingClientRect().width;
  sw.dx = Math.max(-w, Math.min(w, dx));
  const dir = sw.dx > 0 ? 'r' : 'l', past = Math.abs(sw.dx) >= far(sw.el);
  sw.back.className = 'sw-back sw-' + dir + (past ? ' past' : '');
  sw.el.classList.toggle('sw-r', dir === 'r'); sw.el.classList.toggle('sw-l', dir === 'l'); sw.el.classList.toggle('sw-go', past);
  if (!STILL.matches) sw.el.style.transform = 'translateX(' + sw.dx + 'px)';
}
/* Let go (or taken away by the browser): past the mark its act runs at once, while the finger is still the page's (a text box it puts the caret
   in then brings up the keyboard); the line springs back, and the page is drawn again once it is home. */
function stop(go) {
  const s = sw;
  sw = null;
  if (!s || !s.on) return;
  quiet = Date.now() + 400;
  const el = s.el, back = s.back, act = go && Math.abs(s.dx) >= far(el) ? acts[el.dataset[s.dx > 0 ? 'swR' : 'swL']] : null;
  const drawn = !!act && act(Object.assign({}, el.dataset), el) !== false;
  const home = () => {
    el.style.transform = ''; el.classList.remove('swiping', 'sw-r', 'sw-l', 'sw-go');
    if (el.parentElement) el.parentElement.classList.remove('sw-host');
    back.remove();
    release(drawn);
  };
  if (STILL.matches || !s.dx) { home(); return; }
  const from = 'translateX(' + s.dx + 'px)';
  el.style.transform = '';
  back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
  el.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: SPRING }).onfinish = home;
}
const up = ev => { if (sw && ev.pointerId === sw.pid) stop(ev.type === 'pointerup'); };
/* Wire the swipes once, at start (shell.js). */
export function mountSwipe() {
  document.addEventListener('pointerdown', down);
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('click', ev => { if (Date.now() < quiet) { ev.stopPropagation(); ev.preventDefault(); } }, true);      // a swipe is never also a press
}
