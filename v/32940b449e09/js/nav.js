/* The side list of an event: its days, lists and sheets under their headings, each with a menu; the drawer it becomes on a narrow screen. */
import { $, esc } from './html.js';
import { CW, S, X, acts, chrome, submits } from './state.js';
import { isTemplate, secDot } from './rows.js';
import { VIEWS, isList } from './model.js';
import { kept } from './device.js';
import { EASE, STILL, box, flat, setHTML } from './motion.js';
import { setView } from './navigate.js';
import { render } from './render.js';
import { href } from './ui.js';
/* The side list.
   Schedule holds the days. Everything else is a list (lines, each with a tick box and a photo) or a sheet (columns of its own), and sits under Lists & Sheets
   unless it was put in one of the event's own sections. Every row has a ⋯ menu: rename in place, open its form, move it to
   another section, delete it (asking first when rows would go with it); a built-in page can be hidden (Settings, Views brings it back). A heading's ⋯ adds
   what goes under it. A heading's key is what a list's or a sheet's settings store (nav), kept from its first name, so "Tables", "Sheets" and "Lists" land
   in the same place; anything once put under Schedule now sits under Lists & Sheets. */
const plain = o => Object.assign(Object.create(null), o);      // a name typed by someone ("constructor", "toString") is never mistaken for one of these
export const HEADS = plain({ Plan: 'Schedule', Tables: 'Lists & Sheets', 'Follow up': 'People', More: 'More' });
const HEAD_OF = plain({ plan: 'Tables', schedule: 'Tables', tables: 'Tables', sheets: 'Tables', lists: 'Tables', 'follow up': 'Follow up', people: 'Follow up', more: 'More' });
const headKey = name => { const k = String(name || '').trim(); return HEAD_OF[k.toLowerCase()] || k; };
/* The event's own sections, in the order they were made: those added from the side list (navHeads), then any a list's or a sheet's settings name.
   One section whatever the case it is written in ("Vendors", "vendors"), under the spelling it was first given. */
export const ownHeads = () => {
  const seen = new Map(), names = X.cfg.navHeads.concat(X.cfg.tables.concat(X.cfg.sections.filter(s => s.kind !== 'day')).map(x => x.nav || ''));
  for (const n of names) { const k = headKey(n); if (k && !(k in HEADS) && !/^(event|template)$/i.test(k) && !seen.has(k.toLowerCase())) seen.set(k.toLowerCase(), k); }
  return [...seen.values()];
};
export const navHead = x => { const k = headKey(x.nav); if (!k) return 'Tables'; if (k in HEADS) return k; const l = k.toLowerCase(); return ownHeads().find(h => h.toLowerCase() === l) || k; };
export const sameHead = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
export const splitK = k => { const at = String(k).indexOf(':'); return [k.slice(0, at), k.slice(at + 1)]; };      // "sec:d1" -> ["sec", "d1"]
const HIDEABLE = new Set(VIEWS.map(v => v[0])), VIEW_NAME = Object.fromEntries(VIEWS);
/* A heading in the side list folds its links away (the page that is open stays in sight), and this device remembers which are folded. */
const NAV_FOLDED = 'app.navFolded';
const rawFolded = () => new Set(kept.list(NAV_FOLDED));
const FOLDED_FIRST = ['More'];      // headings that start folded; '!' + heading in the stored list means opened
const navFolded = () => { const s = rawFolded(); for (const h of FOLDED_FIRST) if (!s.delete('!' + h)) s.add(h); return s; };
/* Each heading's group and each row keep their own node from one drawing to the next (an id made from the key, one per name), so a redraw never
   hands one's open menu or its motion to another. */
const navId = (pre, key) => pre + (key ? '-' + String(key).replace(/[^A-Za-z0-9-]/g, c => '_' + c.charCodeAt(0).toString(16) + '_') : '');
const groupOpen = (key, folded) => '<div id="' + esc(navId('ng', key)) + '"' + (folded ? ' class="folded"' : '') + '>';
const foldBtn = (key, label, open) => '<button type="button" class="nt" data-nav-fold="' + esc(key) + '" aria-expanded="' + open + '">' + esc(label) + '</button>';
/* A section renamed or deleted takes its folding with it, so a later section of the old name starts open. */
export function foldMoved(was, now) { const s = rawFolded(); if (!s.delete(was)) return; if (now) s.add(now); kept.set(NAV_FOLDED, JSON.stringify([...s])); }
let navFocus = '';      // a field to put the cursor in once the side list is drawn: the one a menu just opened
export function renderNav() {
  const nav = $('#nav'), folded = navFolded(), grp = (label, links) => links ? groupOpen(label, label && folded.has(label)) + (label ? '<span class="nl">' + foldBtn(label, label, !folded.has(label)) + '</span>' : '') + links + '</div>' : '';
  if (S.screen === 'home') {                           // every event at once
    const h = (v, label) => '<a href="#/' + (v ? '~/' + v : '') + '"' + ((S.hv === 'events' ? '' : S.hv) === v && !S.q ? ' aria-current="page"' : '') + '>' + label + '</a>';
    setHTML(nav, grp('', h('', 'Events')) + grp('Across events', h('assignments', 'Assignments') + h('insights', 'Insights')) + grp('Setup', h('templates', 'Templates') + h('settings', 'Settings') + h('about', 'About')));
    return;
  }
  if (!S.plan || !S.ready || !X.cfg) { setHTML(nav, ''); return; }
  const here = v => S.view === v;
  const a = (v, arg, label) => X.off.has(v) ? '' : '<a href="' + href(v, arg) + '"' + (here(v) && (S.arg || '') === (arg || '') && !S.q ? ' aria-current="page"' : '') + '>' + label + '</a>';
  const cw = CW(), last = isTemplate() ? 'Template' : 'Event', tabs = X.cfg.tables || [], lists = X.secs.filter(s => s.kind !== 'day'), own = ownHeads();
  const is = (x, h) => { const n = navHead(x); return n === h || (h === last && /^(event|template)$/i.test(n)); };
  const was = nav.querySelector('.nform input'), wasFor = was ? [was.form.dataset.navForm, was.form.dataset.kind] : null, draft = was ? was.value : '', held = was && document.activeElement === was;
  const menu = (name, items) => cw && items ? '<details class="mm nmm"><summary aria-label="' + esc('Options for ' + name) + '" title="Options">⋯</summary><div class="mm-pop">' + items + '</div></details>' : '';
  const mi = (label, attrs, cls) => '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '"' + attrs + '>' + label + '</button>';
  const ask = k => S.ui.navAsk && S.ui.navAsk.k === k ? '<div class="nask" role="alert"><span>' + esc(S.ui.navAsk.q) + '</span><span><button type="button" class="btn sm danger" data-act="nav-del-yes" data-k="' + esc(k) + '">Delete</button><button type="button" class="btn sm" data-act="nav-ask-no">Cancel</button></span></div>' : '';
  const ren = (k, cur) => '<form class="nren" data-nav-ren="' + esc(k) + '"><input name="name" value="' + esc(cur) + '" aria-label="' + esc('New name for ' + cur) + '" autocomplete="off" maxlength="60"></form>';
  const row = (k, link, name, items) => !link ? '' : S.ui.navRen === k ? ren(k, name) : '<div class="nrow" id="' + esc(navId('nr', k)) + '">' + link + menu(name, items) + '</div>' + ask(k);
  const act = (what, k) => ' data-act="nav-' + what + '" data-k="' + esc(k) + '"';
  const moveTo = (k, x) => ['Tables'].concat(own).filter(h => h !== navHead(x)).map(h => mi('Move to ' + esc(HEADS[h] || h), act('move', k) + ' data-g="' + esc(h) + '"')).join('');
  const dayRow = s => { const k = 'sec:' + s.key; return row(k, a('s', s.key, secDot(s.key) + esc(s.label)), s.label, mi('Rename', act('ren', k)) + mi('Edit day', act('edit', k)) + mi('Delete day', act('del', k), 'danger')); };
  const listRow = s => { const k = 'sec:' + s.key; return row(k, a('s', s.key, '<span class="ni ni-list c' + (Number(s.color) || 0) + '" aria-hidden="true"></span>' + esc(s.label)), s.label, mi('Rename', act('ren', k)) + mi('Edit list', act('edit', k)) + moveTo(k, s) + mi('Delete list', act('del', k), 'danger')); };
  const sheetRow = t => {                              // a list has nothing to edit but its name: it is lines
    const k = 'tbl:' + t.id, l = isList(t);
    return row(k, a('t', t.id, '<span class="ni ' + (l ? 'ni-list' : 'ni-sheet') + '" aria-hidden="true"></span>' + esc(t.name)), t.name,
      mi('Rename', act('ren', k)) + (l ? '' : mi('Edit sheet', act('edit', k))) + moveTo(k, t) + mi(l ? 'Delete list' : 'Delete sheet', act('del', k), 'danger'));
  };
  const page = (v, label) => row('view:' + v, a(v, '', esc(label || VIEW_NAME[v])), label || VIEW_NAME[v], HIDEABLE.has(v) ? mi('Hide from the side list', ' data-act="nav-hide" data-v="' + v + '"') : '');
  const under = h => lists.filter(s => is(s, h)).map(listRow).join('') + tabs.filter(t => isList(t) && is(t, h)).map(sheetRow).join('') + tabs.filter(t => !isList(t) && is(t, h) && t.id !== X.cfg.peopleSheet).map(sheetRow).join('');      // lists first, then sheets
  /* A heading adds with +, not ⋯: Schedule's adds the next day
     at once; the others open what can go under them (and, for a section of the event's own, renaming or deleting it). */
  const plus = (name, items) => cw && items ? '<details class="mm nmm plus"><summary aria-label="' + esc('Add to ' + name) + '" title="Add">+</summary><div class="mm-pop">' + items + '</div></details>' : '';
  const head = (key, items) => S.ui.navRen === 'head:' + key ? ren('head:' + key, key) : '<span class="nl">' + foldBtn(key, HEADS[key] || key, !folded.has(key)) + (items.startsWith('<button type="button" class="nplus"') ? (cw ? items : '') : plus(HEADS[key] || key, items)) + '</span>';
  const adds = key => mi('Add a list', ' data-act="nav-add" data-g="' + esc(key) + '" data-kind="list"') + mi('Add a sheet', ' data-act="nav-add" data-g="' + esc(key) + '" data-kind="sheet"');
  const { g: addG, kind: addKind } = S.ui.navAdd || {}, WHAT = { list: 'list', sheet: 'sheet', head: 'section' }, what = WHAT[addKind] || 'list';
  const form = key => !cw || addG !== key ? '' : '<form class="nform" data-nav-form="' + esc(key) + '" data-kind="' + esc(addKind) + '"><input name="name" placeholder="' + esc(what[0].toUpperCase() + what.slice(1)) + ' name" aria-label="Name" autocomplete="off" maxlength="60">' +
    '<span><button class="btn sm" type="submit">Add ' + what + '</button><button class="btn sm" type="button" data-act="nav-add" data-g="">Cancel</button></span></form>';
  const sect = (key, items, links) => links || cw ? groupOpen(key, folded.has(key)) + head(key, items) + ask('head:' + key) + links + form(key) + '</div>' : '';
  setHTML(nav, grp('', '<a class="back" href="#/' + (isTemplate() ? '~/templates' : '') + '">' + (isTemplate() ? 'Templates' : 'All events') + '</a>' + a('overview', '', 'Overview')) +
    sect('Plan', '<button type="button" class="nplus" data-act="nav-add-day" aria-label="Add a day" title="Add a day">+</button>', page('agenda') + X.secs.filter(s => s.kind === 'day').map(dayRow).join('')) +
    sect('Tables', adds('Tables'), under('Tables')) +
    own.map(h => sect(h, adds(h) + '<hr class="mm-sep">' + mi('Rename section', act('ren', 'head:' + h)) + mi('Delete section', act('del', 'head:' + h), 'danger'), under(h))).join('') +
    sect('Follow up', adds('Follow up'), page('people') + page('teams') + page('lists') + under('Follow up')) +
    sect('More', adds('More'), page('print', 'Print') + page('settings', 'Settings') + under('More') + under(last)) +      // the pages used now and then, folded away
    (cw ? '<div class="nend">' + (addG === '@head' ? form('@head') : '<button type="button" class="nsec" data-act="nav-add" data-g="@head" data-kind="head">Add section</button>') + '</div>' : ''));
  const now = nav.querySelector('.nform input');
  if (now && wasFor && S.ui.navAdd && wasFor[0] === S.ui.navAdd.g && wasFor[1] === S.ui.navAdd.kind) { now.value = draft; if (held) now.focus(); }      // a half-typed name survives a redraw of the same form
  if (navFocus) { const n = nav.querySelector(navFocus); navFocus = ''; if (n) { n.focus(); if (n.select) n.select(); } }
}
/* On a narrow screen the list of views is a drawer that slides out from under the top bar, and Menu turns into the X that closes it (app.css).
   Opening it puts focus on the page that is open in it; closing it puts focus back on Menu if it was inside. */
let movingT = 0;
const moving = () => {      // the side list slides only while it is being opened or closed
  const b = document.body;
  b.classList.add('side-moving');
  clearTimeout(movingT);
  movingT = setTimeout(() => b.classList.remove('side-moving'), 400);
};
export const setMenu = on => {
  const was = document.body.classList.contains('nav-open'), inside = $('.side').contains(document.activeElement);
  if (on !== was) moving();
  document.body.classList.toggle('nav-open', on); $('#menu').setAttribute('aria-expanded', String(on));
  if (on && !was) { const a = $('#nav a[aria-current="page"]') || $('#nav a'); if (a) a.focus({ preventScroll: true }); }
  else if (!on && was && inside) $('#menu').focus({ preventScroll: true });
};
/* On a wide screen the side list can be put away for more room, and brought back with Menu; this device remembers which. */
const WIDE = '(min-width:760px) and (min-height:480px)';      // the same line as in app.css: the side list beside the page, or behind Menu
const wide = () => window.matchMedia(WIDE).matches;
const sideOff = on => {
  const b = document.body;
  setMenu(false);
  if (b.classList.contains('side-hidden') !== on) moving();
  b.classList.toggle('side-hidden', on);
  kept.set('app.sideOff', on ? '1' : '');
  if (!on) { const x = $('#side-off'); if (x) x.focus({ preventScroll: true }); }
};
/* The side list's width: drag its edge, or use the arrow keys on it (Shift for bigger steps); a double-click puts back the usual width. This device remembers it. */
const SIDE_W = 'app.sideW';
let grip = null;      // the side list's edge, found when the page is wired
const sideW = () => Math.round($('.side').getBoundingClientRect().width);
const setSideW = (px, keep) => {
  const root = document.documentElement.style;
  if (px == null) { root.removeProperty('--side-w'); kept.drop(SIDE_W); }
  else {
    const hi = Math.max(200, Math.min(520, Math.round(window.innerWidth * 0.45)));
    px = Math.round(Math.max(160, Math.min(hi, px)));
    root.setProperty('--side-w', px + 'px');
    if (keep) kept.set(SIDE_W, px);
  }
  grip.setAttribute('aria-valuenow', String(sideW()));
};
let dragging = false, tuck = false, startW = 0;      // tuck: the edge was dragged almost to the window's side, so letting go puts the side list away
const endDrag = () => {
  if (!dragging) return;
  dragging = false; document.body.classList.remove('resizing', 'tucking');
  if (tuck) { tuck = false; setSideW(startW, true); sideOff(true); return; }
  setSideW(sideW(), true);
};
/* Show or hide the side list: beside the page on a wide window, the drawer on a narrow one. ⌘\ (Ctrl+\) or ⌃⌘S, as in Apple's apps. */
export const toggleSide = () => { if (wide()) sideOff(!document.body.classList.contains('side-hidden')); else setMenu(!document.body.classList.contains('nav-open')); };
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), KEY = MAC ? '⌘\\' : 'Ctrl+\\';
/* Folding or opening a heading: the links that go shrink away and the links that come grow in, all at once, so what is below slides
   once, never one after another. */
const NAV_ROWS = ':scope>:is(a,.nrow,.nask,.nren,.nform)', drawn = n => n.getClientRects().length > 0;
function foldNav(k) {
  const group = () => { const b = [...$('#nav').querySelectorAll('[data-nav-fold]')].find(x => x.dataset.navFold === k); return b && b.closest('#nav>div'); };
  const g0 = group(), rows0 = g0 ? [...g0.querySelectorAll(NAV_ROWS)] : [];
  for (const n of rows0) { for (const a of n.getAnimations()) a.cancel(); n.style.display = n.style.overflow = ''; }      // one still moving from a quick second press starts again from where it rests
  const was = rows0.filter(drawn).map(n => [n, getComputedStyle(n).display, box(n)]);
  const s = rawFolded(), key = FOLDED_FIRST.includes(k) ? '!' + k : k;
  if (s.has(key)) s.delete(key); else s.add(key);
  kept.set(NAV_FOLDED, JSON.stringify([...s]));
  renderNav();
  const g = group();
  if (g) g.querySelector('[data-nav-fold]').focus({ preventScroll: true });
  if (!g || STILL.matches) return;
  const stay = new Set(was.map(w => w[0]));
  for (const n of g.querySelectorAll(NAV_ROWS)) if (drawn(n) && !stay.has(n)) { n.style.overflow = 'hidden'; n.animate([flat, box(n)], { duration: 220, easing: EASE }).onfinish = () => { n.style.overflow = ''; }; }
  for (const [n, display, full] of was) if (n.isConnected && !drawn(n)) {
    n.style.display = display; n.style.overflow = 'hidden';      // still drawn while it shrinks, then folded away
    n.animate([full, flat], { duration: 180, easing: EASE }).onfinish = () => { n.style.display = n.style.overflow = ''; };
  }
}
/* A name being changed in the side list is kept when the cursor leaves it, and Escape puts the old one back. */
acts['nav-add'] = d => {
  const was = S.ui.navAdd, want = d.g ? { g: d.g, kind: d.kind || 'list' } : null;
  S.ui.navAdd = want && !(was && was.g === want.g && was.kind === want.kind) ? want : null;
  S.ui.navRen = null;
  S.ui.navAsk = null;
  if (S.ui.navAdd) navFocus = '.nform input';
  renderNav();
  return false;
};
acts['nav-ren'] = d => { S.ui.navRen = d.k; S.ui.navAdd = null; S.ui.navAsk = null; navFocus = '.nren input'; renderNav(); return false; };
acts['nav-ask-no'] = () => { S.ui.navAsk = null; renderNav(); return false; };
acts['nav-edit'] = d => {      // the page, with its form open
  const [kind, id] = splitK(d.k);
  setView(kind === 'sec' ? 's' : 't', id);
  S.edit = (kind === 'sec' ? 'sec/' : 'table/') + id;
  setMenu(false);
};
/* Wire the side list, the drawer and the edge that sets its width. Called once, by mountShell(). */
export function mountNav() {
  grip = $('#side-grip');
  chrome.nav = renderNav;
  if (kept.get('app.sideOff')) document.body.classList.add('side-hidden');
  window.matchMedia(WIDE).addEventListener('change', () => setMenu(false));      // the drawer belongs to a narrow window only
  $('#menu').addEventListener('click', () => { if (wide()) sideOff(false); else setMenu(!document.body.classList.contains('nav-open')); });
  $('#side-off').addEventListener('click', () => { sideOff(true); $('#menu').focus({ preventScroll: true }); });
  $('#shade').addEventListener('click', () => setMenu(false));
  new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', $('.bar').offsetHeight + 'px')).observe($('.bar'));      // the drawer opens under the top bar
  grip.addEventListener('pointerdown', ev => { if (ev.button) return; ev.preventDefault(); dragging = true; tuck = false; startW = sideW(); grip.setPointerCapture(ev.pointerId); document.body.classList.add('resizing'); });
  grip.addEventListener('pointermove', ev => { if (!dragging) return; tuck = ev.clientX < 96; document.body.classList.toggle('tucking', tuck); setSideW(ev.clientX); });
  for (const [id, say] of [['side-off', 'Hide the side list'], ['menu', 'Show the side list']]) { const b = $('#' + id); if (b) b.title = say + ' (' + KEY + ')'; }
  document.addEventListener('keydown', ev => {
    if (ev.altKey || ev.shiftKey) return;
    const k = ev.key === '\\' && (MAC ? ev.metaKey && !ev.ctrlKey : ev.ctrlKey && !ev.metaKey), s = (ev.key === 's' || ev.key === 'S') && ev.metaKey && ev.ctrlKey;
    if (k || s) { ev.preventDefault(); toggleSide(); }
  });
  grip.addEventListener('pointerup', endDrag); grip.addEventListener('pointercancel', endDrag); grip.addEventListener('lostpointercapture', endDrag);
  grip.addEventListener('dblclick', () => setSideW(null));
  grip.addEventListener('keydown', ev => {
    const step = ev.shiftKey ? 64 : 16, w = sideW(), to = ev.key === 'ArrowLeft' ? w - step : ev.key === 'ArrowRight' ? w + step : ev.key === 'Home' ? 0 : ev.key === 'End' ? 9999 : undefined;
    if (to === undefined) return;
    ev.preventDefault(); setSideW(to, true);
  });
  grip.setAttribute('aria-valuenow', String(sideW()));
  $('#nav').addEventListener('click', ev => {
    const f = ev.target.closest('[data-nav-fold]');
    if (f) { foldNav(f.dataset.navFold); return; }
    const b = ev.target.closest('[data-act]');
    if (b) { const fn = acts[b.dataset.act]; if (fn && fn(b.dataset, b, ev) !== false) render(); return; }
    if (ev.target.closest('a')) setMenu(false);
  });
  $('#nav').addEventListener('submit', ev => {
    ev.preventDefault();
    const f = ev.target;
    if (f.dataset.navRen) {
      if (S.ui.navRen !== f.dataset.navRen) return;
      const fn = submits['nav-ren'];
      S.ui.navRen = null;
      if (fn) fn({ k: f.dataset.navRen, name: f.elements.name.value });
      render();
      return;
    }
    const fn = submits['nav-add'];
    if (fn && fn({ g: f.dataset.navForm, kind: f.dataset.kind, name: f.elements.name.value }) !== false) render();
    if (!S.ui.navAdd) setMenu(false);
  });
  $('#nav').addEventListener('focusout', ev => { const f = ev.target.closest && ev.target.closest('.nren'); if (f && !f.contains(ev.relatedTarget) && S.ui.navRen === f.dataset.navRen) f.requestSubmit(); });
  $('#nav').addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || !(S.ui.navAdd || S.ui.navRen || S.ui.navAsk)) return;
    ev.stopPropagation(); S.ui.navAdd = null; S.ui.navRen = null; S.ui.navAsk = null; renderNav();
  });
  window.addEventListener('hashchange', () => setMenu(false));
}
