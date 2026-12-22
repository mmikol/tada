/* Search, page by page, not across the whole app. A page with things to look through has its own Search box above them. What is typed hides, on that page alone, the
   rows that do not have it (in their words or in the values of their fields), and the boxes and day headings left with none. Each page keeps its
   own until another event opens: a redraw keeps it, and so does going to another page and back. Escape empties it. */
import { esc, view } from '../base/html.js';
import { S, hooks } from '../base/state.js';

/* What counts as a row, whichever page draws it: a line, a day's row, a sheet's, the Agenda's, a card, a person's bar (carry.js), money by person. */
const ITEMS = '.rr, .ev, table.sh tbody tr:not(.add-row), .ag:not(.ag-h), .cards .card, table.meter tbody tr, .acct tbody tr, .ll>li';
const pageKey = () => S.screen + '|' + (S.plan || '') + '|' + (S.plan ? S.view + '/' + (S.arg || '') : S.hv + '/' + (S.harg || ''));
const typed = () => ((S.ui.found || {})[pageKey()] || '');
const GLASS = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14"/></svg>';
/* The box: what it searches, in a word or two ("Search lists"). */
export const findBox = what => '<label class="findbox" for="pf">' + GLASS + '<input type="search" id="pf" data-find placeholder="Search' + (what ? ' ' + esc(what) : '') + '" aria-label="Search' + (what ? ' ' + esc(what) : '') +
  '" value="' + esc(typed()) + '" autocomplete="off" enterkeyhint="search"></label>';

/* A row's words: its text, and what its fields hold (a menu's choice, not every choice in it) */
const SKIP = /^(SELECT|OPTION|DATALIST|SCRIPT|STYLE|TEMPLATE|svg)$/;
function textIn(n) {
  let s = '';
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT, { acceptNode: t => { for (let p = t.parentNode; p && p !== n; p = p.parentNode) if (SKIP.test(p.nodeName)) return NodeFilter.FILTER_REJECT; return NodeFilter.FILTER_ACCEPT; } });
  for (let t = w.nextNode(); t; t = w.nextNode()) s += t.nodeValue + ' ';
  return s;
}
const words = n => (textIn(n) + ' ' + [...n.querySelectorAll('input:not([type=checkbox]):not([type=file]), textarea, select')].map(x => x.tagName === 'SELECT' ? (x.selectedOptions[0] || {}).text || '' : x.value).join(' ')).toLowerCase();
function applyFind() {
  const v = view();
  for (const n of v.querySelectorAll('[data-fh]')) { n.hidden = false; n.removeAttribute('data-fh'); }
  for (const n of v.querySelectorAll('.fnone')) n.remove();
  const box = v.querySelector('[data-find]'), q = typed().trim().toLowerCase();
  if (!box || !q) return;
  const hide = n => { if (!n.hidden) { n.hidden = true; n.setAttribute('data-fh', ''); } };
  const items = [...v.querySelectorAll(ITEMS)].filter(n => !n.closest('.findbox, .noprint .ptools'));
  let shown = 0;
  for (const n of items) { if (words(n).includes(q)) shown++; else hide(n); }
  const allGone = c => { const its = [...c.querySelectorAll(ITEMS)]; return its.length && its.every(n => n.hidden); };
  for (const g of v.querySelectorAll('.gh')) {      // a day's heading inside a box, with the rows under it till the next heading
    let n = g.nextElementSibling, any = false, has = false;
    const run = [];
    for (; n && !n.classList.contains('gh'); n = n.nextElementSibling) { run.push(n); if (n.matches(ITEMS)) { has = true; if (!n.hidden) any = true; } }
    if (has && !any) { hide(g); run.forEach(hide); }      // its column names too
  }
  for (const c of v.querySelectorAll('.box, .cards, section')) if (allGone(c)) {
    hide(c);
    const h = c.previousElementSibling;
    if (h && /^H[2-4]$/.test(h.tagName)) hide(h);
  }
  if (!shown) box.closest('.findbox').insertAdjacentHTML('afterend', '<p class="empty fnone">No match.</p>');
}
let t = 0;
export function mountFind() {
  hooks.drawn.push(applyFind);
  view().addEventListener('input', ev => {
    if (!ev.target.matches('[data-find]')) return;
    S.ui.found = Object.assign({}, S.ui.found, { [pageKey()]: ev.target.value });
    clearTimeout(t); t = setTimeout(applyFind, 90);
  });
  view().addEventListener('keydown', ev => { if (ev.key === 'Escape' && ev.target.matches('[data-find]') && ev.target.value) { ev.target.value = ''; S.ui.found = Object.assign({}, S.ui.found, { [pageKey()]: '' }); applyFind(); ev.preventDefault(); } });
}
