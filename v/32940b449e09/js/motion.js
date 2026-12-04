/* Motion: a new page fades up; on the same page only what differs changes, so a panel that opens grows to its height and one that closes shrinks away. */
import { view } from './html.js';
/* Motion, on every change of state.
   A new page fades up. On the same page the view is not rebuilt: it is changed in place, only where the new drawing differs (morph),
   so every change of state can move: a caret turns, a switch and a picker change colour smoothly, focus and scroll stay put.
   What appears eases in; a panel that opens (a form, a day's entry, a fold) grows to its height, and one that closes shrinks away. */
export const STILL = window.matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.2,.8,.2,1)';
const GROW = '.ed,.ev-b,.nf,.fb,.page-ed,.rm-ed,.newev', FADE = '.ev,.it,.rr,.qa,.team,.rm,.card,.box,.hp,.kpi';
const KEEP = ['arrived', 'enter'];      // classes the page sets on itself while it moves (not .in, which is a padded box)
const sameNode = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && a.id === b.id && (a.id || a.classList[0] === b.classList[0])));
const here = n => n && !(n.nodeType === 1 && n.dataset.gone);
export const box = n => { const cs = getComputedStyle(n); return { height: n.offsetHeight + 'px', paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, marginBottom: cs.marginBottom, opacity: 1 }; };
export const flat = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px', opacity: 0 };
function arrive(n) {
  if (n.nodeType !== 1 || STILL.matches) return;
  const g = n.matches(GROW) ? n : null;
  if (g) { const full = box(g); g.style.overflow = 'hidden'; g.animate([flat, full], { duration: 240, easing: EASE }).onfinish = () => { g.style.overflow = ''; }; }
  else if (n.matches(FADE)) n.classList.add('arrived');
}
function leave(n) {
  if (n.nodeType !== 1 || STILL.matches || !n.matches(GROW)) { n.remove(); return; }
  const full = box(n); n.dataset.gone = '1'; n.style.overflow = 'hidden'; n.style.pointerEvents = 'none';
  n.animate([full, flat], { duration: 180, easing: EASE, fill: 'forwards' }).onfinish = () => n.remove();
}
export function morph(from, to) {
  let a = from.firstChild;
  while (a && !here(a)) a = a.nextSibling;
  for (let b = to.firstChild; b;) {
    const next = b.nextSibling;
    if (a && sameNode(a, b)) { const an = a.nextSibling; patch(a, b); a = an; }
    else if (a && here(a.nextSibling) && sameNode(a.nextSibling, b) && !(b.nodeType === 1 && b.id && !a.id)) {      // one taken out here
      const gone = a;
      a = a.nextSibling;
      leave(gone);
      const an = a.nextSibling;
      patch(a, b);
      a = an;
    }
    else {
      const m = b.nodeType === 1 && b.id ? from.querySelector(':scope > #' + CSS.escape(b.id)) : null;
      if (m && here(m)) { from.insertBefore(m, a); patch(m, b); }      // the same thing, found further on: moved
      else { from.insertBefore(b, a); arrive(b); }
    }
    while (a && !here(a)) a = a.nextSibling;
    b = next;
  }
  while (a) { const an = a.nextSibling; if (here(a)) leave(a); a = an; }
}
function patch(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const typing = a === document.activeElement, tag = a.tagName, val = tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'INPUT' ? b.value : null, on = tag === 'INPUT' ? b.checked : null;
  for (const { name } of [...a.attributes]) if (name !== 'class' && !b.hasAttribute(name) && !(name === 'style' && tag === 'TEXTAREA') && !(name === 'open' && tag === 'DETAILS')) a.removeAttribute(name);      // a menu someone has open stays open through a redraw
  for (const { name, value } of [...b.attributes]) if (name !== 'class' && a.getAttribute(name) !== value) a.setAttribute(name, value);
  const cls = [b.getAttribute('class') || ''].concat(KEEP.filter(c => a.classList.contains(c))).join(' ').trim();
  if ((a.getAttribute('class') || '') !== cls) { if (cls) a.setAttribute('class', cls); else a.removeAttribute('class'); }
  if (tag === 'TEXTAREA') { if (!typing && a.value !== val) a.value = val; return; }
  if (tag === 'INPUT') { if (!typing) { if (a.type === 'checkbox' || a.type === 'radio') a.checked = on; else if (a.type !== 'file' && a.value !== val) a.value = val; } return; }
  morph(a, b);
  if (tag === 'SELECT' && !typing && a.value !== val) a.value = val;
}
export function setHTML(n, html) { const t = document.createElement('template'); t.innerHTML = html; morph(n, t.content); }
/* Nothing typed or chosen is ever cut off: every drop-down shows its value as text that can wrap, and every text box is as tall as its text. */
export const shownOf = s => (s.selectedOptions[0] || {}).textContent || '';
export function dress(root) {                                 // a drop-down a view wrote as a bare <select> gets the same wrapper pick() makes
  for (const s of root.querySelectorAll('select')) {
    if (s.parentElement.classList.contains('pick')) continue;
    const w = document.createElement('span'), v = document.createElement('span');
    w.className = 'pick framed'; if (s.style.cssText) { w.style.cssText = s.style.cssText; s.removeAttribute('style'); }
    v.className = 'pv'; v.setAttribute('aria-hidden', 'true'); v.textContent = shownOf(s);
    s.replaceWith(w); w.append(s, v);
  }
}
/* A sheet's box ends at the foot of the window, so its scrollbars, across and down, are always in sight and its column names stay at its top. It starts
   where it is drawn; when that leaves too little room (an open Edit sheet above it), it takes the window under the top bar and the page scrolls to it.
   On a narrow page a sheet is cards, and only the page scrolls. */
export function fitSheets() {
  const bar = document.querySelector('.bar'), under = bar ? bar.getBoundingClientRect().height : 0;
  for (const x of view().querySelectorAll('.sh-x')) {
    if (getComputedStyle(x).overflowY === 'visible') { x.style.maxHeight = ''; continue; }
    const top = x.getBoundingClientRect().top + window.scrollY, room = window.innerHeight - top - 16;
    x.style.maxHeight = Math.max(room >= 320 ? room : window.innerHeight - under - 16, 240) + 'px';
  }
}
export function fit(only) {
  const list = only ? [only] : [...view().querySelectorAll('textarea')];
  if (!list.length) return;
  for (const t of list) t.style.height = 'auto';
  const hs = list.map(t => t.scrollHeight + t.offsetHeight - t.clientHeight);
  list.forEach((t, i) => { t.style.height = hs[i] + 'px'; });
}
