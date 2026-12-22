/* The side list of an event, drawn.
   Schedule holds the Agenda and the days. Lists holds the lists every event has, which a sheet's row can be put on (TODO, Shop, Pack): each is a
   checklist, and before them come Master, which has them together, and the Run of show, which has what is done on the day itself (once a list's sheets have
   a When); after them come the lists the event has made (lines, each with a tick box and a photo). Sheets holds the sheets, after Master (every sheet in one place). A list or a sheet put in one of the event's
   own sections sits there instead (headings.js). A heading's + adds what goes under it, and every row has a ⋯ menu: what those do is navedit.js.
   The drawer it becomes on a narrow screen, and its width, are drawer.js. */
import { $, data, esc, idOf } from '../base/html.js';
import { CW, S, X, acts, chrome, handlerOf, submits } from '../base/state.js';
import { isTemplate, secDot } from '../base/rows.js';
import { LISTS, VIEWS, isList } from '../base/model.js';
import { hasRun } from '../base/lists.js';
import { kept } from '../base/device.js';
import { EASE, STILL, box, flat, setHTML } from '../draw/motion.js';
import { render } from '../draw/render.js';
import { href } from '../parts/ui.js';
import { headName, navHead, ownHeads, underHead } from './headings.js';
import { mountDrawer, setMenu } from './drawer.js';

/* ---------- which headings are folded ----------
   A heading folds its links away (the page that is open stays in sight), and this device remembers which are folded. */
const NAV_FOLDED = 'app.navFolded', FOLDED_FIRST = ['More'];      // headings that start folded; '!' + heading in the stored list means opened
const rawFolded = () => new Set(kept.list(NAV_FOLDED));
const keepFolded = s => kept.set(NAV_FOLDED, JSON.stringify([...s]));
const markOf = key => FOLDED_FIRST.includes(key) ? '!' + key : key;      // what the stored list holds for a heading that is not as it starts
const isFolded = key => rawFolded().has(markOf(key)) !== FOLDED_FIRST.includes(key);
/* A section renamed or deleted takes its folding with it, so a later section of the old name starts open. */
export function foldMoved(was, now) { const s = rawFolded(); if (!s.delete(was)) return; if (now) s.add(now); keepFolded(s); }

/* ---------- its parts ----------
   Each heading's group and each row keep their own node from one drawing to the next (an id made from the key, one per name), so a redraw never
   hands one's open menu or its motion to another. */
const navId = (pre, key) => pre + (key ? '-' + idOf(key) : '');
const group = (key, inner) => '<div id="' + esc(navId('ng', key)) + '"' + (key && isFolded(key) ? ' class="folded"' : '') + '>' + inner + '</div>';
const foldBtn = (key, label) => '<button type="button" class="nt" data-nav-fold="' + esc(key) + '" aria-expanded="' + !isFolded(key) + '">' + esc(label) + '</button>';
const icon = k => '<span class="ni ni-' + k + '" aria-hidden="true"></span>';      // the lists', Master's and each sheet's (app.css)
const link = (v, arg, inner) => X.off.has(v) ? '' : '<a href="' + href(v, arg) + '"' + (S.view === v && (S.arg || '') === arg ? ' aria-current="page"' : '') + '>' + inner + '</a>';
const item = (label, carries, cls) => '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '"' + data(carries) + '>' + esc(label) + '</button>';
const popup = (sign, say, title, cls, items) => CW() && items ? '<details class="mm nmm' + cls + '"><summary aria-label="' + esc(say) + '" title="' + title + '">' + sign + '</summary><div class="mm-pop">' + items + '</div></details>' : '';
/* k: what a row or a heading stands for, as its handlers read it: "sec:d1" a day or a list, "tbl:rooms" a sheet, "view:people" a page, "head:Vendors" a section. */
const asking = k => S.ui.navAsk && S.ui.navAsk.k === k ? '<div class="nask" role="alert"><span>' + esc(S.ui.navAsk.q) + '</span><span>' +
  '<button type="button" class="btn sm danger"' + data({ act: 'nav-del-yes', k }) + '>Delete</button><button type="button" class="btn sm" data-act="nav-ask-no">Cancel</button></span></div>' : '';
const renaming = (k, name) => '<form class="nren"' + data({ act: 'nav-ren', 'nav-ren': k }) + '><input name="name" value="' + esc(name) + '" aria-label="' + esc('New name for ' + name) + '" autocomplete="off" maxlength="60"></form>';
const row = (k, a, name, items) => !a ? '' : S.ui.navRen === k ? renaming(k, name) : '<div class="nrow" id="' + esc(navId('nr', k)) + '">' + a + popup('⋯', 'Options for ' + name, 'Options', '', items) + '</div>' + asking(k);
const moves = (k, x, list) => ['Tables'].concat(ownHeads()).filter(h => h !== navHead(x)).map(h => item('Move to ' + headName(h, list), { act: 'nav-move', k, g: h })).join('');

/* ---------- its rows ---------- */
const PAGE_NAME = Object.fromEntries(VIEWS);      // the pages that can be hidden (Settings, Side list brings one back)
const pageRow = (v, ic, name = PAGE_NAME[v]) => row('view:' + v, link(v, '', (ic ? icon(ic) : '') + esc(name)), name, v in PAGE_NAME ? item('Hide from the side list', { act: 'nav-hide', v }) : '');
function dayRow(s) {
  const k = 'sec:' + s.key;
  return row(k, link('s', s.key, secDot(s.key) + esc(s.label)), s.label, item('Rename', { act: 'nav-ren', k }) + item('Edit day', { act: 'nav-edit', k }) + item('Delete day', { act: 'nav-del', k }, 'danger'));
}
/* A list of the event's schedule, or a sheet; a sheet that is a list has nothing to edit but its name: it is lines. */
function itemRow(x) {
  const t = x.fields ? x : null, k = t ? 'tbl:' + t.id : 'sec:' + x.key, list = !t || isList(t), what = list ? 'list' : 'sheet', name = t ? t.name : x.label;
  const a = t ? link('t', t.id, icon(what) + esc(name)) : link('s', x.key, '<span class="ni ni-list c' + (Number(x.color) || 0) + '" aria-hidden="true"></span>' + esc(name));
  return row(k, a, name, item('Rename', { act: 'nav-ren', k }) + (t && list ? '' : item('Edit ' + what, { act: 'nav-edit', k })) + moves(k, x, list) + item('Delete ' + what, { act: 'nav-del', k }, 'danger'));
}
const rowsUnder = h => { const { lists, sheets } = underHead(h); return lists.concat(sheets).map(itemRow).join(''); };

/* ---------- its headings ----------
   Schedule's + adds the next day at once, Lists' and Sheets' ask for a name; the others open what can go under them (and, for a section of the
   event's own, renaming or deleting it). */
const WHAT = { list: 'list', sheet: 'sheet', head: 'section' };
const formFor = (key, kinds) => {      // the box for a new one's name, when its + was pressed
  const { g, kind } = S.ui.navAdd || {}, what = WHAT[kind];
  return !CW() || g !== key || !kinds.includes(kind) ? '' : '<form class="nform"' + data({ act: 'nav-add', 'nav-form': key, kind }) + '><input name="name" placeholder="' + esc(what[0].toUpperCase() + what.slice(1)) + ' name" aria-label="Name" autocomplete="off" maxlength="60">' +
    '<span><button class="btn sm" type="submit">Add ' + what + '</button><button class="btn sm" type="button"' + data({ act: 'nav-add', g: '' }) + '>Cancel</button></span></form>';
};
const plusBtn = (say, carries) => CW() ? '<button type="button" class="nplus"' + data(carries) + ' aria-label="' + say + '" title="' + say + '">+</button>' : '';
const plusMenu = (key, items = '') => popup('+', 'Add to ' + headName(key), 'Add', ' plus', item('Add a list', { act: 'nav-add', g: key, kind: 'list' }) + item('Add a sheet', { act: 'nav-add', g: key, kind: 'sheet' }) + items);
const heading = (key, plus, links, form = formFor(key, ['list', 'sheet'])) => !links && !CW() ? '' :
  group(key, (S.ui.navRen === 'head:' + key ? renaming('head:' + key, key) : '<span class="nl">' + foldBtn(key, headName(key)) + plus + '</span>') + asking('head:' + key) + form + links);
const ownHeading = h => heading(h, plusMenu(h, '<hr class="mm-sep">' + item('Rename section', { act: 'nav-ren', k: 'head:' + h }) + item('Delete section', { act: 'nav-del', k: 'head:' + h }, 'danger')), rowsUnder(h));

/* ---------- the whole of it ---------- */
function eventNav() {
  const tpl = isTemplate(), top = underHead('Tables'), days = X.secs.filter(s => s.kind === 'day');
  const lists = row('view:lists', link('lists', '', icon('master') + 'Master'), 'Master', '') + (hasRun() ? pageRow('run', 'run') : '') + LISTS.map(([k, label]) => row('view:lists/' + k, link('lists', k, icon(k) + esc(label)), label, '')).join('');
  return group('', '<a class="back" href="#/' + (tpl ? '~/templates' : '') + '">' + (tpl ? 'Templates' : 'All events') + '</a>' + link('overview', '', 'Overview')) +
    heading('Plan', plusBtn('Add a day', { act: 'nav-add-day' }), pageRow('agenda') + days.map(dayRow).join(''), '') +
    heading('Lists', plusBtn('Add a list', { act: 'nav-add', g: 'Tables', kind: 'list' }), lists + top.lists.map(itemRow).join(''), formFor('Tables', ['list'])) +
    heading('Tables', plusBtn('Add a sheet', { act: 'nav-add', g: 'Tables', kind: 'sheet' }), (X.cfg.tables.some(t => t.id !== X.cfg.peopleSheet) ? pageRow('sheets', 'master') : '') + top.sheets.map(itemRow).join(''), formFor('Tables', ['sheet'])) +
    ownHeads().map(ownHeading).join('') +
    heading('Follow up', plusMenu('Follow up'), pageRow('people') + pageRow('teams') + pageRow('assignments') + rowsUnder('Follow up')) +
    heading('Records', plusMenu('Records'), pageRow('accounting') + pageRow('audit', '', 'Audit trail') + rowsUnder('Records')) +
    heading('More', plusMenu('More'), pageRow('settings', '', 'Settings') + pageRow('about', '', 'About') + rowsUnder('More')) +      // the pages used now and then, folded away
    (CW() ? '<div class="nend">' + (formFor('@head', ['head']) || '<button type="button" class="nsec"' + data({ act: 'nav-add', g: '@head', kind: 'head' }) + '>Add section</button>') + '</div>' : '');
}
function homeNav() {                                   // every event at once
  const a = (v, label) => '<a href="#/' + (v && '~/' + v) + '"' + ((S.hv === 'events' ? '' : S.hv) === v ? ' aria-current="page"' : '') + '>' + label + '</a>';
  return group('', a('', 'Events')) + group('Setup', '<span class="nl">' + foldBtn('Setup', 'Setup') + '</span>' + a('templates', 'Templates') + a('settings', 'Settings') + a('about', 'About'));
}
const formKey = input => input.form.dataset.navForm + '|' + input.form.dataset.kind;
/* focus: the box to put the cursor in once it is drawn, the one a menu just opened. */
export function renderNav(focus) {
  const nav = $('#nav'), was = nav.querySelector('.nform input'), typed = was && { key: formKey(was), v: was.value, held: document.activeElement === was };
  setHTML(nav, S.screen === 'home' ? homeNav() : S.plan && S.ready && X.cfg ? eventNav() : '');
  const now = nav.querySelector('.nform input'), n = focus && nav.querySelector(focus);
  if (now && typed && formKey(now) === typed.key) { now.value = typed.v; if (typed.held) now.focus(); }      // a half-typed name survives a redraw of the same form
  if (n) { n.focus(); n.select(); }
}
/* Folding or opening a heading: the links that go shrink away and the links that come grow in, all at once, so what is below slides
   once, never one after another. */
const NAV_ROWS = ':scope>:is(a,.nrow,.nask,.nren,.nform)', drawn = n => n.getClientRects().length > 0;
function foldNav(k) {
  const find = () => { const b = [...$('#nav').querySelectorAll('[data-nav-fold]')].find(x => x.dataset.navFold === k); return b && b.closest('#nav>div'); };
  const g0 = find(), rows0 = g0 ? [...g0.querySelectorAll(NAV_ROWS)] : [];
  for (const n of rows0) { for (const a of n.getAnimations()) a.cancel(); n.style.display = n.style.overflow = ''; }      // one still moving from a quick second press starts again from where it rests
  const was = rows0.filter(drawn).map(n => [n, getComputedStyle(n).display, box(n)]), s = rawFolded(), key = markOf(k);
  if (!s.delete(key)) s.add(key);
  keepFolded(s);
  renderNav();
  const g = find();
  if (g) g.querySelector('[data-nav-fold]').focus({ preventScroll: true });
  if (!g || STILL.matches) return;
  const stay = new Set(was.map(w => w[0]));
  for (const n of g.querySelectorAll(NAV_ROWS)) if (drawn(n) && !stay.has(n)) { n.style.overflow = 'hidden'; n.animate([flat, box(n)], { duration: 220, easing: EASE }).onfinish = () => { n.style.overflow = ''; }; }
  for (const [n, display, full] of was) if (n.isConnected && !drawn(n)) {
    n.style.display = display; n.style.overflow = 'hidden';      // still drawn while it shrinks, then folded away
    n.animate([full, flat], { duration: 180, easing: EASE }).onfinish = () => { n.style.display = n.style.overflow = ''; };
  }
}
/* ---------- wired ---------- */
function pressed(ev) {
  const f = ev.target.closest('[data-nav-fold]'), b = ev.target.closest('[data-act]');
  if (f) { foldNav(f.dataset.navFold); return; }
  if (b) { const fn = b.tagName !== 'FORM' && handlerOf(acts, b.dataset.act); if (fn && fn(b.dataset, b, ev) !== false) render(); return; }      // a form's data-act names its submit handler
  if (ev.target.closest('a')) setMenu(false);
}
function sent(ev) {
  ev.preventDefault();
  const f = ev.target, act = f.dataset.act;
  if (act === 'nav-ren' && S.ui.navRen !== f.dataset.navRen) return;      // only the rename still open, so Enter and then leaving the field send it once
  const fn = handlerOf(submits, act);
  if (fn && fn(f.dataset, f) !== false) render();
  if (act === 'nav-add' && !S.ui.navAdd) setMenu(false);
}
/* Called once, by mountShell(). */
export function mountNav() {
  const nav = $('#nav');
  chrome.nav = () => renderNav();
  mountDrawer();
  nav.addEventListener('click', pressed);
  nav.addEventListener('submit', sent);
  /* A name being changed in the side list is kept when the cursor leaves it, and Escape puts the old one back. */
  nav.addEventListener('focusout', ev => { const f = ev.target.closest && ev.target.closest('.nren'); if (f && !f.contains(ev.relatedTarget) && S.ui.navRen === f.dataset.navRen) f.requestSubmit(); });
  nav.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || !(S.ui.navAdd || S.ui.navRen || S.ui.navAsk)) return;
    ev.stopPropagation(); S.ui.navAdd = S.ui.navRen = S.ui.navAsk = null; renderNav();
  });
}
