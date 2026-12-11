/* The side list as a part of the page: the drawer it is on a narrow window, put away or brought back on a wide one, and its width. What is in it is
   nav.js. */
import { $ } from '../base/html.js';
import { kept } from '../base/device.js';
/* ---------- open and closed ----------
   On a narrow screen the list of views is a drawer that slides out from under the top bar, and Menu turns into the X that closes it (app.css).
   Opening it puts focus on the page that is open in it; closing it puts focus back on Menu if it was inside. */
let movingT = 0;
const moving = () => {      // the side list slides only while it is being opened or closed
  const b = document.body;
  b.classList.add('side-moving');
  clearTimeout(movingT);
  movingT = setTimeout(() => b.classList.remove('side-moving'), 400);
};
const isOpen = () => document.body.classList.contains('nav-open');
export function setMenu(on) {
  const was = isOpen(), inside = $('.side').contains(document.activeElement);
  if (on !== was) moving();
  document.body.classList.toggle('nav-open', on); $('#menu').setAttribute('aria-expanded', String(on));
  if (on && !was) { const a = $('#nav a[aria-current="page"]') || $('#nav a'); if (a) a.focus({ preventScroll: true }); }
  else if (!on && was && inside) $('#menu').focus({ preventScroll: true });
}
/* On a wide screen the side list can be put away for more room, and brought back with Menu; this device remembers which. */
const WIDE = '(min-width:760px) and (min-height:480px)';      // the same line as in app.css: the side list beside the page, or behind Menu
const wide = () => window.matchMedia(WIDE).matches;
export const BOOK = '(pointer:coarse) and (min-width:760px) and (max-width:1050px) and (min-height:480px) and (max-height:760px)';      // the same line as in app.css: the iPhone Duo held open
function sideOff(on) {
  const b = document.body;
  setMenu(false);
  if (b.classList.contains('side-hidden') !== on) moving();
  b.classList.toggle('side-hidden', on);
  kept.set('app.sideOff', on ? '1' : '');
  sayMenu();
  if (!on && $('#side-off').offsetWidth) $('#side-off').focus({ preventScroll: true });      // where Menu stays in sight it keeps the focus
}
/* Show or hide the side list: beside the page on a wide window, the drawer on a narrow one. ⌘\ (Ctrl+\) or ⌃⌘S, as in Apple's apps. */
const toggleSide = () => { if (wide()) sideOff(!document.body.classList.contains('side-hidden')); else setMenu(!isOpen()); };
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), KEY = MAC ? '⌘\\' : 'Ctrl+\\';
const sayMenu = () => { $('#menu').title = (wide() && !document.body.classList.contains('side-hidden') ? 'Hide' : 'Show') + ' the side list (' + KEY + ')'; };
function toggleKey(ev) {
  if (ev.altKey || ev.shiftKey) return;
  const k = ev.key === '\\' && (MAC ? ev.metaKey && !ev.ctrlKey : ev.ctrlKey && !ev.metaKey), s = (ev.key === 's' || ev.key === 'S') && ev.metaKey && ev.ctrlKey;
  if (k || s) { ev.preventDefault(); toggleSide(); }
}
/* ---------- its width ----------
   Drag its edge, or use the arrow keys on it (Shift for bigger steps); a double-click puts back the usual width. This device remembers it, and
   first.js puts it back before the page is drawn. */
const SIDE_W = 'app.sideW';
let grip = null;      // the edge, found when the page is wired
const sideW = () => Math.round($('.side').getBoundingClientRect().width);
function setSideW(px, keep) {
  const root = document.documentElement.style;
  if (px == null) { root.removeProperty('--side-w'); kept.drop(SIDE_W); }
  else {
    const most = Math.max(200, Math.min(520, Math.round(window.innerWidth * 0.45))), w = Math.round(Math.max(160, Math.min(most, px)));
    root.setProperty('--side-w', w + 'px');
    if (keep) kept.set(SIDE_W, w);
  }
  grip.setAttribute('aria-valuenow', String(sideW()));
}
let drag = null;      // the edge being dragged: { from: the width it had, tuck: whether it is almost at the window's side, so letting go puts the side list away }
function startDrag(ev) {
  if (ev.button) return;
  ev.preventDefault();
  drag = { from: sideW(), tuck: false };
  grip.setPointerCapture(ev.pointerId); document.body.classList.add('resizing');
}
function moveDrag(ev) {
  if (!drag) return;
  drag.tuck = ev.clientX < 96;
  document.body.classList.toggle('tucking', drag.tuck); setSideW(ev.clientX);
}
function endDrag() {
  if (!drag) return;
  const { from, tuck } = drag;
  drag = null; document.body.classList.remove('resizing', 'tucking');
  setSideW(tuck ? from : sideW(), true);
  if (tuck) sideOff(true);
}
function widthKey(ev) {
  const step = ev.shiftKey ? 64 : 16, w = sideW(), to = { ArrowLeft: w - step, ArrowRight: w + step, Home: 0, End: 9999 }[ev.key];
  if (to !== undefined) { ev.preventDefault(); setSideW(to, true); }
}
/* Called once, by mountNav(). */
export function mountDrawer() {
  const off = kept.get('app.sideOff');      // never set: put away on an iPhone Duo held open (app.css, the book), where each half of the screen is a page
  if (off === '1' || (off == null && window.matchMedia(BOOK).matches)) document.body.classList.add('side-hidden');
  window.matchMedia(WIDE).addEventListener('change', () => setMenu(false));      // the drawer belongs to a narrow window only
  window.addEventListener('hashchange', () => setMenu(false));
  $('#menu').addEventListener('click', toggleSide);
  $('#side-off').addEventListener('click', () => { sideOff(true); $('#menu').focus({ preventScroll: true }); });
  $('#shade').addEventListener('click', () => setMenu(false));
  $('#side-off').title = 'Hide the side list (' + KEY + ')'; sayMenu();
  document.addEventListener('keydown', toggleKey);
  new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', $('.bar').offsetHeight + 'px')).observe($('.bar'));      // the drawer opens under the top bar
  new ResizeObserver(() => document.documentElement.style.setProperty('--head-w', $('.bar-a').offsetWidth + 'px')).observe($('.bar-a'));      // and is wide enough for Menu, the logo and the event's name
  grip = $('#side-grip');
  grip.addEventListener('pointerdown', startDrag);
  grip.addEventListener('pointermove', moveDrag);
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(k, endDrag);
  grip.addEventListener('dblclick', () => setSideW(null));
  grip.addEventListener('keydown', widthKey);
  grip.setAttribute('aria-valuenow', String(sideW()));
}
