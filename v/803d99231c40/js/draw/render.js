/* Drawing: the whole page from the state, on every change, and only what differs when the page stays the same. */
import { $, view, isTextBox } from '../base/html.js';
import { hooks, S, X, buildIndex, chrome, views } from '../base/state.js';
import { isTemplate } from '../base/rows.js';
import { store } from '../data/store.js';
import { dress, fit, fitSheets, morph } from './motion.js';
import { showSaveState } from './notice.js';
let flashT = 0, rafQ = 0, lastKey = '';
export const appName = () => String((store.docs.get('app/settings') || {}).name || '').trim() || S.app;
export const isTada = () => appName().replace(/[^a-z]/gi, '').toUpperCase() === 'TADA';      // the logo, and the letters spelled out on About, are only for that name
/* What is open: the plan's own documents are there to draw. X.plan goes first when the event is being deleted: nothing of it is drawn from then on. */
const inPlan = () => !!(S.screen === 'plan' && S.ready && X.cfg && X.plan);
export function render() {
  buildIndex(store.docs);
  drawFrame();
  chrome.nav();
  const key = [S.screen, S.hv, S.harg, S.plan, S.view, S.arg].join('|'), samePage = key === lastKey;
  lastKey = key;
  const box = boxInUse(), typed = samePage ? halfTyped() : [], y = window.scrollY;
  const shut = drawPage(samePage);
  for (const put of typed) put();
  fit();
  fitSheets();
  for (const f of hooks.drawn) f();
  if (box) box();
  place(y, shut);
  if (S.flash) { clearTimeout(flashT); flashT = setTimeout(() => { S.flash = null; const f = view().querySelector('.flash'); if (f) f.classList.remove('flash'); }, 2500); }      // a row just added or opened shows where it is for a moment, whether or not the page went to it
  showSaveState();
}
/* What stands around the page: the names over the side list and in the top bar, and the app's mark. */
function drawFrame() {
  const open = inPlan(), app = appName(), name = open ? X.plan.name : '';
  document.body.dataset.screen = S.screen;
  document.body.classList.toggle('app', S.screen === 'plan' || S.screen === 'home');      // the two screens with the side list and the top bar
  $('#title').textContent = open ? name : S.screen === 'home' ? app : '';      // the side list's title: the event, or across events the app's name
  $('#sub').textContent = !open ? '' : isTemplate() ? 'Template' : [X.plan.dates, X.plan.venue].filter(Boolean).join('\n');
  $('#here').textContent = name;      // across events the logo beside it says the app's name
  document.title = name || app;
  $('#mark').textContent = app;
  const logo = isTada();      // otherwise the small mark and its name
  const mark = document.querySelector('.mark'), bar = $('#bar-logo').firstChild, src = logo ? 'logo.png' : 'mark.png';
  mark.classList.toggle('logo', logo);
  mark.querySelector('.m-logo').alt = logo ? app : '';
  if (bar.getAttribute('src') !== src) bar.setAttribute('src', src);
  bar.alt = app;
}
/* The page itself. On the same page only what differs changes, so it can move. Where a fold closed above the control pressed, answers what tells how
   far that moved it. */
function drawPage(samePage) {
  const open = inPlan(), name = !open ? S.screen : views[S.view] ? S.view : 'overview', draw = views[name === 'plan' ? 'loading' : name];
  if (open && S.view && !views[S.view]) console.error('No view named', S.view, views);
  const html = (draw ? draw(S.arg) : '') + (open ? chrome.layers.map(f => f()).join('') : '');
  view().dataset.v = name;      // which page it is, for the layouts that differ by page (app.css)
  if (!samePage) { view().innerHTML = html; dress(view()); view().classList.remove('enter'); void view().offsetWidth; view().classList.add('enter'); return null; }
  const held = tapped && view().contains(tapped) ? tapped : null, was = held && held.getBoundingClientRect().top;
  for (const f of hooks.drawing) f();
  const t = document.createElement('template');
  t.innerHTML = html;
  dress(t.content);
  morph(view(), t.content);
  return held && held.isConnected && closeAbove(held) ? () => held.getBoundingClientRect().top - was : null;
}
/* Half-typed "add" forms survive a redraw. */
function halfTyped() {
  return [...view().querySelectorAll('form :is(input,select,textarea)[id]')].filter(n => n.type !== 'file').map(({ id, type, checked, value }) => () => {
    const n = document.getElementById(id);
    if (n && n.closest('form')) { if (type === 'checkbox') n.checked = checked; else n.value = value; }
  });
}
/* The box in use keeps its place, what is typed in it and its caret. */
function boxInUse() {
  const was = document.activeElement;
  if (!was || !was.id || !view().contains(was)) return null;
  const { id, value, selectionStart: a, selectionEnd: b } = was;
  return () => {
    const n = document.getElementById(id);
    if (!n) return;
    if (was.tagName !== 'SELECT' && n.type !== 'checkbox' && n.type !== 'file') { n.value = value; if (n.tagName === 'TEXTAREA') fit(n); }
    n.focus({ preventScroll: true });
    if (a != null && /^(text|search|textarea)$/.test(n.type)) n.setSelectionRange(a, b);      // the fields whose caret can be put back
  };
}
/* Where the page stands once drawn: at the row asked for, at the top for a new page, or where it was. */
function place(y, shut) {
  if (S.jump) {
    const n = document.getElementById(S.jump);
    S.jump = null;
    if (n) n.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
    return;
  }
  window.scrollTo(0, y);
  if (shut) window.scrollBy(0, shut());
}
let tapped = null;      // the control in the view whose press is being drawn
/* One fold open at a time: opening one closes the one before. Were that one above, shrinking away while this one grows, the heading just
   pressed would slide up the page under the finger. So a panel closing above it goes at once, and the page scrolls by what it took, so the
   heading stays where it was pressed and only its own panel moves. */
function closeAbove(n) {
  let any = false;
  for (const g of view().querySelectorAll('[data-gone]')) if (g.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING && !g.contains(n)) {
    for (const a of g.getAnimations()) a.cancel();
    g.remove();
    any = true;
  }
  return any;
}
export function renderSoon() {                         // for changes arriving from elsewhere: never rebuild under an open dropdown or a box being typed in
  if (rafQ) return;
  rafQ = setTimeout(() => {      // a redraw would put back typed text by script, and the browser never saves that on leaving the box
    rafQ = 0;
    const a = document.activeElement;
    if (S.dragging || a && view().contains(a) && (a.tagName === 'SELECT' || isTextBox(a))) { S.stale = true; return; }
    render();
  }, 60);
}
export const pressing = n => { tapped = n; };      // the control being pressed, set by the click listener while its action runs
/* While something is held (a row dragged, a block filled, a line swiped) the page stands still: what arrives from elsewhere is drawn once it is let
   go, as is what letting go changed. */
export const hold = () => { S.dragging = true; };
export function release(changed) { S.dragging = false; if (changed || S.stale) { S.stale = false; render(); } }
