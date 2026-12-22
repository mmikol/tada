/* A long drop-down searches. Pressing a <select> of more than
   LONG choices opens them in a list with a search box: typing narrows the list, the arrows move, Enter or a press picks, Escape or a press elsewhere
   closes it. The select takes the value and fires input and change as if picked by hand, so the code that listens to it is the same everywhere.
   From the keyboard the browser's own select stays (it types ahead); Alt+Down or F4 opens this list instead. Short drop-downs stay as they are. */
import { esc } from '../base/html.js';
import { hooks } from '../base/state.js';

const LONG = 8;
let pop = null, picking = false;
const isLong = s => !!s && s.tagName === 'SELECT' && !s.disabled && !s.multiple && s.options.length > LONG;
const longAt = ev => { const s = ev.target && ev.target.closest ? ev.target.closest('select') : null; return isLong(s) ? s : null; };

function close() { if (pop) { pop.remove(); pop = null; } }
function place() {
  if (!pop) return;
  const s = pop.sel, r = s.isConnected ? s.getBoundingClientRect() : null;
  if (!r || r.bottom < 0 || r.top > window.innerHeight) { close(); return; }
  if (window.innerWidth < 600) { pop.classList.add('seek-sheet'); return; }      // a phone: across the top, clear of the keyboard
  const w = Math.max(r.width, pop.offsetWidth), below = window.innerHeight - r.bottom, up = below < 260 && r.top > below;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
  pop.style.minWidth = r.width + 'px';
  pop.style.maxHeight = Math.max(160, (up ? r.top : below) - 16) + 'px';
  pop.style.top = up ? '' : r.bottom + 4 + 'px';
  pop.style.bottom = up ? window.innerHeight - r.top + 4 + 'px' : '';
}
function open(s, touch) {
  close();
  pop = document.createElement('div');
  pop.className = 'seek'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', s.getAttribute('aria-label') || 'Choose');
  pop.innerHTML = '<input type="search" class="seek-q" placeholder="Search" aria-label="Search the choices" autocomplete="off" enterkeyhint="done"><div class="seek-l" role="listbox"></div>';
  pop.sel = s;
  document.body.appendChild(pop);
  const q = pop.querySelector('.seek-q'), list = pop.querySelector('.seek-l');
  const items = [...s.querySelectorAll('option')].filter(o => !o.hidden).map(o => ({ v: o.value, t: o.textContent.trim(), g: o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '', off: o.disabled }));
  let shown = [], hi = -1;
  const mark = () => list.querySelectorAll('.seek-o').forEach(b => { const on = Number(b.dataset.i) === hi; b.classList.toggle('hi', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
  const draw = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    shown = items.filter(x => words.every(w => x.t.toLowerCase().includes(w)));      // the names only: a heading (Families) is not a match
    let g = null, h = '';
    shown.forEach((x, i) => {
      if (x.g !== g) { g = x.g; if (g) h += '<div class="seek-g">' + esc(g) + '</div>'; }
      h += '<button type="button" role="option" class="seek-o' + (x.v === s.value ? ' on' : '') + '" data-i="' + i + '"' + (x.off ? ' disabled' : '') + ' aria-selected="' + (x.v === s.value) + '">' + esc(x.t || '—') + '</button>';
    });
    list.innerHTML = h || '<p class="seek-none">No match</p>';
    hi = words.length ? shown.findIndex(x => !x.off) : shown.findIndex(x => x.v === s.value && !x.off);
    mark();
  };
  const choose = x => {
    if (!x || x.off) return;
    close();
    if (s.value !== x.v) { picking = true; s.value = x.v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); picking = false; }
    if (!touch && s.isConnected) s.focus({ preventScroll: true });
  };
  q.addEventListener('input', draw);
  q.addEventListener('keydown', ev => {
    const step = d => { let i = hi; do { i += d; } while (shown[i] && shown[i].off); if (shown[i]) { hi = i; mark(); } };
    if (ev.key === 'ArrowDown') { ev.preventDefault(); step(1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); step(-1); }
    else if (ev.key === 'Enter') { ev.preventDefault(); choose(shown[hi]); }
    else if (ev.key === 'Escape') { ev.preventDefault(); close(); if (s.isConnected) s.focus({ preventScroll: true }); }
    else if (ev.key === 'Tab') close();
  });
  list.addEventListener('click', ev => { const b = ev.target.closest('.seek-o'); if (b) choose(shown[Number(b.dataset.i)]); });
  draw(); place();
  q.focus({ preventScroll: true });
}

export function mountDropdowns() {
  document.addEventListener('pointerdown', ev => {
    if (pop && !pop.contains(ev.target)) { if (ev.target.closest && ev.target.closest('select') === pop.sel) { ev.preventDefault(); close(); return; } close(); }
    const s = longAt(ev); if (!s || ev.button) return;
    ev.preventDefault();      // no native list: this one instead
    open(s, ev.pointerType === 'touch');
  }, true);
  document.addEventListener('mousedown', ev => { if (longAt(ev)) ev.preventDefault(); }, true);
  document.addEventListener('touchend', ev => { if (longAt(ev)) ev.preventDefault(); }, { capture: true, passive: false });      // iOS opens its wheel on the tap's end
  document.addEventListener('click', ev => { if (longAt(ev)) ev.preventDefault(); }, true);
  document.addEventListener('keydown', ev => {
    const s = longAt(ev);
    if (s && ((ev.altKey && ev.key === 'ArrowDown') || ev.key === 'F4')) { ev.preventDefault(); ev.stopPropagation(); open(s, false); }
  }, true);
  document.addEventListener('change', ev => { if (pop && !picking && ev.target === pop.sel) close(); }, true);      // set some other way: the list is out of date
  window.addEventListener('resize', () => place());
  window.addEventListener('scroll', () => place(), true);
  window.addEventListener('hashchange', close);
  hooks.drawn.push(() => { if (pop && !pop.sel.isConnected) close(); });
}
