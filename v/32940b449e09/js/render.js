/* Drawing: the whole page from the state, on every change, and only what differs when the page stays the same. */
import { paperHTML } from './paper.js';
import { $, esc, view } from './html.js';
import { hooks, S, X, acts, appName, buildIndex, chrome, views } from './state.js';
import { isTemplate } from './rows.js';
import { api } from './store.js';
import { dress, fit, fitSheets, morph } from './motion.js';
import { showSaveState } from './notice.js';
let flashT = 0, rafQ = 0, lastKey = '';
/* An event still in one list of things is shown as it will be, and can be changed once it is put back: the first device that can edit it asks for
   that (the server, or the shared plan's own file, does it from what is stored then and the copy kept before the change). */
let reverting = '';
const revert = { failed: '', why: '' };      // the event whose put-back failed, and what was said
function revertSoon() {
  if (!S.plan || !S.ready || reverting === S.plan || revert.failed === S.plan || S.role !== 'edit') return;
  const plan = reverting = S.plan;
  api('api/plans/' + encodeURIComponent(plan) + '/revert', { method: 'POST' }).then(() => { reverting = ''; renderSoon(); }, e => {
    reverting = ''; revert.failed = plan; revert.why = (e && e.message) || ''; renderSoon();
  });
}
acts['revert-retry'] = () => { revert.failed = ''; revertSoon(); };
const putBack = () => '<p class="note" role="status">' + (revert.failed === S.plan ? 'This event could not be put back as it was yet' + (revert.why ? ' (' + esc(revert.why) + ')' : '') + '. Nothing can be changed until then. <button type="button" class="btn sm" data-act="revert-retry">Try again</button>'
  : S.role === 'edit' ? 'Putting this event back as it was before the change to one list…' : 'This event is shown as it was before the change to one list. It is put back the first time someone who can edit it opens it.') + '</p>';
export function render() {
  buildIndex();
  if (X.back && S.screen === 'plan') revertSoon();
  const inPlan = S.screen === 'plan' && S.ready && X.cfg && X.plan, app = appName();      // X.plan goes first when the event is being deleted: nothing of it is drawn from then on
  document.body.dataset.screen = S.screen;
  document.body.classList.toggle('app', S.screen === 'plan' || S.screen === 'home');      // the two screens with the side list and the top bar
  $('#title').textContent = inPlan ? X.plan.name : '';
  $('#sub').textContent = inPlan ? (isTemplate() ? 'Template' : [X.plan.dates, X.plan.venue].filter(Boolean).join('\n')) : '';
  document.title = inPlan ? X.plan.name : app;
  $('#mark').textContent = app;
  const acro = $('#acro'), tada = app.replace(/[^a-z]/gi, '').toUpperCase() === 'TADA';      // the letters spelled out under the name, while the app is called TA-DA
  if (tada && !acro.childElementCount) acro.innerHTML = ['Tasks', 'Assignments', 'Dates', 'Attendees'].map(w => '<span><b>' + w[0] + '</b>' + w.slice(1) + '</span>').join('');
  acro.hidden = !tada;
  const mk = document.querySelector('.mark'); mk.classList.toggle('logo', tada); mk.querySelector('.m-logo').alt = tada ? app : '';      // the TADA logo, while the app is called that; otherwise the small mark and its name
  $('#here').textContent = inPlan ? X.plan.name : S.screen === 'home' ? app : '';
  chrome.nav();
  const act = document.activeElement;
  const keep = act && act.id && view().contains(act) ? { id: act.id, v: act.value, a: act.selectionStart, b: act.selectionEnd, tag: act.tagName } : null;
  const y = window.scrollY, key = S.screen + '|' + S.hv + '|' + S.harg + '|' + S.plan + '|' + S.view + '|' + S.arg + '|' + S.q, drafts = [];
  if (key === lastKey) for (const n of view().querySelectorAll('form input[id], form select[id], form textarea[id]')) if (n.type !== 'file') drafts.push([n.id, n.type === 'checkbox' ? n.checked : n.value]);
  lastKey = key;
  const v = !inPlan ? views[S.screen === 'plan' ? 'loading' : S.screen] : S.q ? views.find : (views[S.view] || views.overview);
  const page = key.replace(/\|[^|]*$/, '|' + (S.q ? 'find' : '')), samePage = page === shownKey;      // typing in Search is the same page
  shownKey = page;
  const html = (inPlan && X.back ? putBack() : '') + (v ? v(S.arg) : '') + (inPlan ? paperHTML() : '');
  const pin = samePage && tapped && view().contains(tapped) ? tapped.getBoundingClientRect().top : null;
  if (samePage) { const t = document.createElement('template'); t.innerHTML = html; dress(t.content); morph(view(), t.content); }      // only what differs changes, so it can move
  else { view().innerHTML = html; dress(view()); view().classList.remove('enter'); void view().offsetWidth; view().classList.add('enter'); }
  const shut = pin != null && tapped.isConnected && closeAbove(tapped);
  for (const [id, val] of drafts) { const n = document.getElementById(id); if (n && n.closest('form')) { if (n.type === 'checkbox') n.checked = val; else n.value = val; } }      // half-typed "add" forms survive a redraw
  fit();
  fitSheets();
  for (const f of hooks.drawn) f();
  if (keep) {
    const n = document.getElementById(keep.id);
    if (n) {      // text, search and textarea are the fields whose caret can be put back
      if (keep.tag !== 'SELECT' && n.type !== 'checkbox' && n.type !== 'file') { n.value = keep.v; if (n.tagName === 'TEXTAREA') fit(n); } n.focus({ preventScroll: true });
      if (keep.a != null && /^(text|search|textarea)$/.test(n.type)) n.setSelectionRange(keep.a, keep.b);
    }
  }
  if (S.jump) {
    const id = S.jump; S.jump = null;
    const n = document.getElementById(id);
    if (n) n.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
    if (S.flash) { clearTimeout(flashT); flashT = setTimeout(() => { S.flash = null; const f = view().querySelector('.flash'); if (f) f.classList.remove('flash'); }, 2500); }
  } else { window.scrollTo(0, y); if (shut) window.scrollBy(0, tapped.getBoundingClientRect().top - pin); }
  showSaveState();
}
let shownKey = '', tapped = null;      // tapped: the control in the view whose press is being drawn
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
    if (S.dragging || a && view().contains(a) && (a.tagName === 'SELECT' || a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|file)$/.test(a.type)))) { S.stale = true; return; } render();
  }, 60);
}
export const pressing = n => { tapped = n; };      // the control being pressed, set by the click listener while its action runs
