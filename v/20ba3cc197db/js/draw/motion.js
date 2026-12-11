/* Motion, on every change of state.
   A new page fades up. On the same page the view is not rebuilt: it is changed in place, only where the new drawing differs (morph),
   so every change of state can move: a caret turns, a switch and a picker change colour smoothly, focus and scroll stay put.
   What appears eases in; a panel that opens (a form, a day's entry, a fold) grows to its height, and one that closes shrinks away. */
import { view } from '../base/html.js';
let calm = null;      // asked for at the first move, so the module can be read with no page
export const STILL = { get matches() { return (calm ||= window.matchMedia('(prefers-reduced-motion: reduce)')).matches || !!document.documentElement.dataset.plain; } }, EASE = 'cubic-bezier(.2,.8,.2,1)';
/* The spring app.css moves by, for what moves from here: a plain curve, which every browser can move off the main thread. */
export const SPRING = 'cubic-bezier(.3,1.3,.55,1)';
const GROW = '.ed,.ev-b,.nf,.fb,.page-ed,.newev,.lfull', FADE = '.ev,.rr,.team,.card,.box,.hp,.kpi';
const KEEP = ['arrived', 'enter', 'lens-out', 'lg-lit', 'lg-rel'];      // classes the page sets on itself while it moves or is pointed at (not .in, which is a padded box)
const kind = n => [...n.classList].find(c => !KEEP.includes(c));      // its first class of its own: what it is
const sameNode = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && a.id === b.id && (a.id || a.classList[0] === b.classList[0] || kind(a) === kind(b))));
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
/* Gliding: what a change of the page moves (a row added above, a line ticked off that sinks under the rest, a row deleted) slides from where it was
   to where it now is, instead of jumping. Where everything was is taken as the page starts to change, where it is now just before it is drawn,
   and each moves by the difference (transform only). A row is known by what it shows (its id, or the row its controls are for), so it is followed
   even when the page reuses the box it was drawn in for another; a card or box is known by itself. A move that the window's scroll made, or one
   longer than most of the window, is left as it is; so is anything off screen before and after. */
const ROWS = '.ev,.rr,.card,.cfg,.hp,.ll>li,.lgd>li,.kpi', BOXES = '.box,.wg,.evl,.kpis,.cards';
const MARKS = ['act', 'c', 'id', 'f', 'l', 'k', 'v', 'arg'], BLANK = MARKS.map(() => '').join('|');      // what a control is for, and the key of one that says nothing
const keyOf = n => n.id ? '#' + n.id : MARKS.map(k => n.dataset[k] || '').join('|') + (n.getAttribute('href') || '');
const glideKey = n => {
  if (!n.matches(ROWS)) return n;
  if (n.id) return '#' + n.id;
  const d = n.matches('[data-id],[data-arg],a[href]') ? n : n.querySelector('[data-id],[data-arg],a[href]'), k = d && keyOf(d);
  return k && k !== BLANK ? k : n;
};
const gliders = () => [...view().querySelectorAll(ROWS + ',' + BOXES)].filter(n => !n.dataset.gone && !n.closest('.sh'));
let before = null;
function snap() {
  const at = new Map(), twice = new Set();
  for (const n of gliders()) { const k = glideKey(n); if (at.has(k)) twice.add(k); at.set(k, n.getBoundingClientRect()); }
  for (const k of twice) at.delete(k);      // shown twice: not known well enough to follow
  return { at, y: window.scrollY, x: window.scrollX };
}
function glide() {
  const was = before; before = null;
  if (!was || STILL.matches || Math.abs(window.scrollY - was.y) > 1 || Math.abs(window.scrollX - was.x) > 1) return;
  const list = gliders();
  for (const n of list) for (const a of n.getAnimations()) if (a.id === 'glide') a.cancel();
  const now = list.map(n => [n, n.getBoundingClientRect(), was.at.get(glideKey(n))]), moved = new Map(), H = window.innerHeight, W = window.innerWidth, root = view();
  let count = 0;
  for (const [n, r, old] of now) {
    if (!old || count > 80) continue;
    let dx = old.left - r.left, dy = old.top - r.top;
    const total = [dx, dy];
    for (let p = n.parentElement; p && p !== root; p = p.parentElement) { const o = moved.get(p); if (o) { dx -= o[0]; dy -= o[1]; break; } }      // what its box already carries it by
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    if (Math.abs(dy) > H * 0.8 || Math.abs(dx) > W * 0.8) continue;
    if ((r.bottom < 0 && old.bottom < 0) || (r.top > H && old.top > H)) continue;
    moved.set(n, total); count++;
    n.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 320, easing: SPRING, id: 'glide' });
  }
}
/* A box ticked pops, and on a list its line is struck through from left to right as it fades back and glides, unhurried, under the rest: its
   timing is settled, and is not to be changed. The page is drawn again as the box changes, perhaps with the line somewhere else, so the
   box is found again by what it is for, just before the page is drawn. */
const sinking = () => window.CSS && CSS.supports('animation-timing-function', 'linear(0, 1)') ? 'linear(0, 0.021 3%, 0.099 7%, 0.274 13%, 0.603 23.5%, 0.766 30%, 0.886 36.5%, 0.97 43.5%, 1.022 52%, 1.038 64%, 1)' : SPRING;      // how a ticked line sinks
function ticked(cb) {
  cb.animate([{ transform: 'scale(.5)' }, { transform: 'scale(1.28)', offset: .4 }, { transform: 'scale(.94)', offset: .7 }, { transform: 'none' }], { duration: 950, easing: 'ease-out' });
  const line = cb.closest('.rr,.ll>li'), text = line && line.querySelector(':scope>.who>.lnk,:scope>.who>.lname,:scope>.who>.run-t,:scope>.who>a,:scope>.lt,:scope>textarea');
  if (line) for (const a of line.getAnimations()) if (a.id === 'glide') a.effect.updateTiming({ duration: 1000, easing: sinking() });
  const who = line && line.querySelector(':scope>.who');
  if (who) who.animate([{ opacity: 1 }, { opacity: getComputedStyle(who).opacity }], { duration: 1500, easing: 'ease-in' });
  if (!text || getComputedStyle(text).textDecorationLine.indexOf('line-through') < 0) return;
  const cs = getComputedStyle(text), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25, one = text.tagName !== 'TEXTAREA' && text.getClientRects().length === 1 && text.offsetHeight < lh * 1.6;
  if (!one) { text.animate([{ textDecorationColor: 'transparent' }, { textDecorationColor: cs.textDecorationColor }], { duration: 1000, easing: 'ease-out' }); return; }
  const s = text.style, keep = s.cssText;
  Object.assign(s, { textDecorationColor: 'transparent', backgroundImage: 'linear-gradient(currentColor,currentColor)', backgroundRepeat: 'no-repeat', backgroundPosition: '0 58%' });
  text.animate([{ backgroundSize: '0% 0.08em' }, { backgroundSize: '100% 0.08em' }], { duration: 1000, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => { if (text.style.backgroundImage) text.style.cssText = keep; };
}

/* A box or a drop-down just changed here, once the page has been drawn again for it: fn(the one that now stands for it, or undefined). */
export function redrawn(t, sel, fn) {
  const k = keyOf(t);
  requestAnimationFrame(() => fn(t.isConnected && keyOf(t) === k ? t : k !== BLANK ? [...document.querySelectorAll(sel)].find(x => keyOf(x) === k) : undefined));
}
export const TICK = 'input[type=checkbox]';
export function mountMotion() {
  document.addEventListener('change', ev => {
    const t = ev.target;
    if (!STILL.matches && t.matches(TICK) && t.checked) redrawn(t, TICK, cb => { if (cb && cb.checked) ticked(cb); });
  }, true);
}

let depth = 0;
export function morph(from, to) {
  if (!depth && !before && !STILL.matches && from === view()) { before = snap(); requestAnimationFrame(glide); }
  depth++;
  try { step(from, to); } finally { depth--; }
}
function step(from, to) {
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
  if (a.hasAttribute('data-own') && b.hasAttribute('data-own')) return;      // it draws its own inside (the origami game)
  const typing = a === document.activeElement, tag = a.tagName, val = tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'INPUT' ? b.value : null, on = tag === 'INPUT' ? b.checked : null;
  const other = tag === 'INPUT' && ['id', 'data-id', 'data-l', 'data-f'].some(k => a.getAttribute(k) !== b.getAttribute(k));      // the box just pressed, reused for another line: it shows that line's tick, not the one pressed
  for (const { name } of [...a.attributes]) if (name !== 'class' && !b.hasAttribute(name) && !(name === 'style' && (tag === 'TEXTAREA' || a.classList.contains('sh-x'))) && !(name === 'open' && tag === 'DETAILS')) a.removeAttribute(name);      // a menu someone has open stays open through a redraw; the height the page gives a text box or a sheet's box stays, so the sheet keeps its place
  for (const { name, value } of [...b.attributes]) if (name !== 'class' && a.getAttribute(name) !== value) a.setAttribute(name, value);
  const cls = [b.getAttribute('class') || ''].concat(KEEP.filter(c => a.classList.contains(c))).join(' ').trim();
  if ((a.getAttribute('class') || '') !== cls) { if (cls) a.setAttribute('class', cls); else a.removeAttribute('class'); }
  if (tag === 'TEXTAREA') { if (!typing && a.value !== val) a.value = val; return; }
  if (tag === 'INPUT') { if (a.type === 'checkbox' || a.type === 'radio') { if (!typing || other) a.checked = on; } else if (!typing && a.type !== 'file' && a.value !== val) a.value = val; return; }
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
/* A sheet's page does not scroll: only the sheet does. Its box runs from where it is drawn to the foot of the window, its scrollbars, across and
   down, in sight and its column names at its top; the room kept at the page's foot goes. A sheet with fewer rows is as tall as they are. Only when
   that would leave the box under MIN (an open Edit sheet above it) does the page scroll too, to a box as tall as the window under the top bar, as on a
   page of several sheets. On a narrow page a sheet is cards, and only the page scrolls. */
const MIN = 260;      // about six rows
export function fitSheets() {
  const bar = document.querySelector('.bar'), under = bar ? bar.getBoundingClientRect().height : 0, wrap = view().closest('.wrap');
  const all = [...view().querySelectorAll('.sh-x')], boxes = all.filter(x => getComputedStyle(x).overflowY !== 'visible');
  for (const x of all) if (!boxes.includes(x)) x.style.maxHeight = '';
  if (wrap) wrap.classList.toggle('fill', boxes.length === 1);
  const tall = Math.max(window.innerHeight - under - 16, 240) + 'px';
  if (boxes.length !== 1) { for (const x of boxes) x.style.maxHeight = tall; return; }
  const x = boxes[0], room = window.innerHeight - (x.getBoundingClientRect().top + window.scrollY) - 16;
  if (room < MIN) { x.style.maxHeight = tall; return; }
  x.style.maxHeight = room + 'px';
  const over = document.documentElement.scrollHeight - window.innerHeight;
  if (over > 0 && room - over >= MIN) x.style.maxHeight = room - over + 'px';
}
export function fit(only) {
  const list = only ? [only] : [...view().querySelectorAll('textarea')];
  if (!list.length) return;
  for (const t of list) t.style.height = 'auto';
  const hs = list.map(t => t.scrollHeight + t.offsetHeight - t.clientHeight);
  list.forEach((t, i) => { t.style.height = hs[i] + 'px'; });
}
