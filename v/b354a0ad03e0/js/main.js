/* Start-up and routing. #/ is the list of events and #/~/<view> a view across all of them; #/<event>/<view>/<arg> is one view of one event,
   and #/<event>/go/<kind>/<id> opens that event at one row. */
import { S, blankUndo } from './base/state.js';
import { api, store } from './data/store.js';
import { kept } from './base/device.js';
import { settleInvite } from './screens/sharing.js';
import './screens/welcome.js';
import { goTo } from './parts/navigate.js';
import { takeLeft, toast } from './draw/notice.js';
import { forgetOrigin } from './data/origin.js';
import { closePrint, openPrint } from './screens/print.js';
import { render } from './draw/render.js';
import { isRefusal } from './shared/rules.js';
import { mountShell } from './shell.js';
import { lostAccess } from './edit/write.js';
import './edit/roster.js';      // rows and groups follow a person who is renamed or deleted, whichever screen did it
/* The screens: each adds its views and actions to the registries in state.js. */
import './screens/home.js';
import './screens/about.js';
import './screens/assignments.js';
import './screens/plan.js';
import './screens/listpage.js';
import './sidelist/navedit.js';
import './screens/agenda.js';
import './sheets/tables.js';
import './sheets/master.js';
import './screens/people.js';
import './screens/groups.js';
import './screens/audit.js';
import './screens/settings.js';
import './screens/boards.js';
import './screens/accounting.js';
import './screens/allocate.js';
import './screens/duo.js';
import './screens/run.js';
import { STATIC, spaceInfo, demoOn } from './data/place.js';
import { takeInvite, inviteFailed, askFirst } from './data/invite.js';
import { roleOf, onSpace } from './data/space.js';
import { ownEvents, startRemote } from './data/join.js';

/* Another event (or none) is opening: what was open, typed, undoable or fetched for the last one goes. */
function resetPlanState() {
  S.edit = null; S.confirm = null; S.ui = {};
  S.undo = blankUndo(); S.saving = { at: 0, failed: false, failedAt: 0 };
  forgetOrigin();
}
/* Addresses of pages since dropped, and where each leads now. */
const MOVED = { plan: 'overview', gaps: 'overview', decisions: 'overview', history: 'overview', insights: 'overview', list: 'lists', origami: 'overview' };
const MOVED_HOME = { everyone: 'events', assignments: 'events', insights: 'events', origami: 'events' };      // origami: the game's old address, kept by a device that was on it
const decoded = x => { try { return decodeURIComponent(x); } catch (e) { return x; } };
/* Each change of address is a turn. Opening an event takes a while, and a turn that another has replaced by then draws nothing. */
let routing = 0;
async function route() {
  if (STATIC && /^#join=/.test(location.hash)) return joined();
  const [first = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decoded), turn = ++routing, current = () => turn === routing;
  try {
    if (!first || first === '~') await openHome(rest, current);
    else if (await openEvent(first, current)) openView(rest);
  } catch (e) {
    if (!isRefusal(e)) console.error(e);      // before the return, so a route that was replaced still reports it
    if (current()) await cannotOpen(e, current);
  }
}
/* An invitation pasted into the address bar of a page that is already open. */
async function joined() {
  const r = await takeInvite().catch(() => null);
  if (/^#join=/.test(location.hash)) return;           // the address could not be cleaned by rewriting it, so it was changed, and that brings this back round
  settleInvite(r);
  if (!r || inviteFailed(r)) route();
}
async function openHome([name = 'events', ...arg], current) {
  const hv = MOVED_HOME[name] || name, harg = arg.join('/');
  if (S.plan || S.screen !== 'home') resetPlanState();
  if (hv !== S.hv || harg !== S.harg) { S.jump = '@top'; S.confirm = null; }
  Object.assign(S, { screen: 'home', plan: null, ready: false, hv, harg, fresh: true });
  await store.use(['root']);
  if (current()) render();
}
/* Answers whether the event is open: not when there is none by that id, or when another address was opened meanwhile. */
async function openEvent(plan, current) {
  if (plan === S.plan && S.ready) return true;
  Object.assign(S, { plan, ready: false, screen: 'plan' });
  resetPlanState();
  render();
  await store.use(['root', 'p/' + plan]);
  if (!current()) return false;
  S.ready = store.docs.has('plans/' + plan);
  if (S.ready) return true;
  const unshared = STATIC && !spaceInfo();
  S.plan = null;
  toast(unshared ? 'There is no such event on this device. If it is in a shared plan, open the invitation link you were sent first.' : 'That event does not exist.', { stay: unshared });
  location.hash = '#/';
  return false;
}
function openView([name = 'overview', ...rest]) {
  const arg = rest.join('/'), show = (view, arg = '') => { S.view = view; S.arg = arg; };
  S.confirm = null;
  closePrint();      // Print is a window over the page it was opened on, and closes when another page opens
  if (name === 'go') { show('overview'); render(); goTo(rest[0] || '', rest.slice(1).join('/'), true); return; }
  if (name === 'print') { show('lists'); openPrint('', '', ''); render(); return; }      // Print was a page: the lists, with Print over them
  show(MOVED[name] || name, name === 'list' ? '' : arg);
  if (!S.jump) S.jump = '@top';
  render();
}
async function cannotOpen(e, current) {
  const me = await api('api/me').catch(() => null);
  if (!current()) return;
  if (me && me.role === 'none') lostAccess(me.why || S.why); else failed(e);
  S.plan = null; S.ready = false;
  render();
}
function failed(e) { S.screen = 'failed'; S.failed = (e && e.message) || ''; }
/* The shared plan's state as /api/me or the space reports it: out of reach (and since when, or paused until when), view-only, and why. */
function noteConnection(st) { S.connection = { offline: !!st.offline, until: st.until || 0, since: st.since || 0, readonly: !!st.readonly, checked: !!st.checked }; S.why = st.why || ''; }
/* The shared plan went out of reach or came back, turned out to be view-only, or stopped taking this device's key. */
function spaceSays(st) {
  if (st.denied) { lostAccess(st.denied.message || ''); render(); return; }
  if (S.role === 'none') return;
  noteConnection(st); S.role = roleOf(st);
  render();
}
/* The published app keeps its own files, so the page still opens with no connection or a poor one. */
function keepFiles() {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('A newer version of the app is ready.', { act: () => location.reload(), label: 'Reload', stay: true }); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
/* From here on what others change arrives by itself; not for long, though, while the page is out of sight. */
function listen() {
  store.on(ev => {
    if (ev.gone && S.plan && S.ready && ev.gone === 'p/' + S.plan) { toast('This was deleted.'); location.hash = '#/'; }
    if (ev.denied && S.role !== 'none') { lostAccess(ev.denied); render(); }
  });
  let idle = 0;
  document.addEventListener('visibilitychange', () => { clearTimeout(idle); if (document.visibilityState === 'hidden') idle = setTimeout(() => store.pause(), store.idleMs); else store.resume(); });
  if (!STATIC) return;
  onSpace(spaceSays);
  window.addEventListener('beforeunload', ev => { if (store.busy) { ev.preventDefault(); ev.returnValue = ''; } });      // here a save takes seconds: leaving in the middle of one would drop it
  if (spaceInfo() && !demoOn()) ownEvents().then(l => { S.own = l; if (l.length && S.screen === 'home' && store.loaded) render(); });      // events made on this device before it joined
}
async function boot() {
  S.app = document.querySelector('meta[name="apple-mobile-web-app-title"]').content;      // until the plan says what it is called here
  mountShell();
  startRemote();
  const early = () => { if (/^#join=/.test(location.hash)) location.reload(); };      // an invitation pasted into the address bar while one of the screens below is up
  window.addEventListener('hashchange', early);
  if (STATIC && navigator.serviceWorker) keepFiles();      // first, so no update is missed
  S.me = kept.get('app.me', '');
  const left = takeLeft();
  const inv = await takeInvite().catch(() => null);      // arriving through an invitation: remember the shared plan it names
  await openApp(inv, early);
  if (left) toast(left.msg, { stay: left.stay });
}
async function openApp(inv, early) {
  if (askFirst(inv)) { settleInvite(inv); return; }      // asked first: another plan, or a link that only looks
  let me;
  try { me = await api('api/me'); } catch (e) { failed(e); render(); return; }
  S.app = me.app; S.role = me.role; S.locked = me.locked; noteConnection(me);
  if (me.role === 'none') { S.screen = 'login'; render(); }
  else {
    window.removeEventListener('hashchange', early);
    window.addEventListener('hashchange', route);
    listen();
    window.app = { store, S };      // for the browser tests
    await route();
  }
  if (inviteFailed(inv)) settleInvite(inv);
}
boot();
