import { $, view } from './html.js';
import { S, acts, changes, store, submits } from './state.js';
import { mountDrag } from './drag.js';
import { mountGrid } from './grid.js';
import { fit, fitSheets, shownOf } from './motion.js';
import { mountNav, setMenu } from './nav.js';
import { showSaveState, toastPressed } from './notice.js';
import { pressing, render, renderSoon } from './render.js';
import { redoLast, undoLast, write } from './write.js';
/* Wire the page once, at start: one set of listeners for every view, the side list, Undo and Redo, the keys, Search and the note at the foot.
   Nothing is wired on import; main.js calls this before the first drawing. */
export function mountShell() {
  mountNav();
  mountDrag();
  mountGrid();
  $('#toast-b').addEventListener('click', toastPressed);
  document.addEventListener('click', e => { for (const d of document.querySelectorAll('details.mm[open]')) if (!d.contains(e.target) || e.target.closest('.mm-pop')) d.open = false; });
  let fitW = 0;
  new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w !== fitW) { fitW = w; fit(); } }).observe(view());
  window.addEventListener('resize', fitSheets);      // a taller or shorter window: the sheet's box follows      // a different width wraps the text differently
  view().addEventListener('input', ev => {
    const t = ev.target;
    if (t.tagName !== 'TEXTAREA') return;
    if (t.classList.contains('line') && /[\r\n]/.test(t.value)) { const at = t.selectionStart; t.value = t.value.replace(/\s*[\r\n]+\s*/g, ' '); t.setSelectionRange(at, at); }
    fit(t);
  });
  view().addEventListener('keydown', ev => {                 // a one-line box: Enter finishes it, and the keyboard stays where it was
    const t = ev.target;
    if (ev.key !== 'Enter' || ev.isComposing || t.tagName !== 'TEXTAREA' || !t.classList.contains('line')) return;
    ev.preventDefault(); t.blur();
    const n = t.id && document.getElementById(t.id);
    if (n) n.focus({ preventScroll: true });
  });
  /* One small readout for anything that carries data-tip (the bars in Insights): shown on hover and on keyboard focus, never the only place a number lives. */
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  function showTip(n, x, y) {
    if (!n) { tip.hidden = true; return; }
    tip.textContent = n.dataset.tip; tip.hidden = false;
    const r = n.getBoundingClientRect(), w = tip.offsetWidth, left = Math.max(8, Math.min(window.innerWidth - w - 8, (x == null ? r.left + r.width / 2 : x) - w / 2));
    tip.style.left = left + 'px'; tip.style.top = Math.max(8, (y == null ? r.top : y) - tip.offsetHeight - 10) + 'px';
  }
  view().addEventListener('pointermove', ev => { const n = ev.target.closest('[data-tip]'); showTip(n, ev.clientX, n ? n.getBoundingClientRect().top : 0); });
  view().addEventListener('pointerleave', () => showTip(null));
  view().addEventListener('focusin', ev => showTip(ev.target.closest('[data-tip]')));
  view().addEventListener('focusout', () => showTip(null));
  window.addEventListener('scroll', () => showTip(null), { passive: true });
  /* ---------- one set of listeners for every view ---------- */
  view().addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'FORM' || b.tagName === 'INPUT' || b.tagName === 'TEXTAREA') return;
    const fn = acts[b.dataset.act];
    pressing(b);
    try { if (fn && fn(b.dataset, b, ev) !== false) render(); } finally { pressing(null); }
  });
  view().addEventListener('change', ev => {
    const t = ev.target, d = t.dataset;
    if (t.tagName === 'SELECT' && t.nextElementSibling && t.nextElementSibling.classList.contains('pv')) t.nextElementSibling.textContent = shownOf(t);
    if (d.act && changes[d.act]) { if (changes[d.act](d, t) !== false) render(); return; }
    if (!d.f || !d.c) return;
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (d.num !== undefined) { v = v === '' ? null : Number(v); if (v != null && Number.isNaN(v)) v = null; }
    else if (typeof v === 'string') v = v.trim();
    const patch = { [d.f]: v };
    write(d.c, d.id, patch);
    if (t.tagName === 'SELECT' || t.type === 'checkbox') render(); else setTimeout(render, 350);
  });
  view().addEventListener('focusout', () => { if (S.stale) { S.stale = false; renderSoon(); } });
  view().addEventListener('submit', ev => {
    ev.preventDefault();
    const fn = submits[ev.target.dataset.act];
    if (fn && fn(ev.target.dataset, ev.target) !== false) { ev.target.reset(); render(); }
  });
  $('#undo').addEventListener('click', undoLast);
  $('#redo').addEventListener('click', redoLast);
  document.addEventListener('keydown', ev => {
    const typing = ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'SELECT' || ev.target.isContentEditable);
    if (ev.key === 'Escape') { setMenu(false); if (ev.target === $('#q') && S.q) { $('#q').value = ''; S.q = ''; render(); } return; }
    if (ev.key === '/' && !typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey && (S.screen === 'plan' || S.screen === 'home')) { ev.preventDefault(); $('#q').focus(); return; }
    if (!(ev.metaKey || ev.ctrlKey) || ev.altKey) return;
    const k = (ev.key || '').toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;   // inside a text box the box's own undo applies
    ev.preventDefault();
    if (k === 'y' || ev.shiftKey) redoLast(); else undoLast();
  });
  let qT = 0;
  $('#find').addEventListener('submit', ev => ev.preventDefault());
  $('#q').addEventListener('input', ev => {      // an invitation pasted here is taken as one, never searched for
    clearTimeout(qT);
    const v = ev.target.value.trim();
    if (/join=/.test(v)) return;
    qT = setTimeout(() => { S.q = v; S.jump = '@top'; render(); }, 140);
  });
  store.on(ev => { if (ev.status) showSaveState(); if (ev.remote) renderSoon(); });
}
