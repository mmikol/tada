/* The width of a sheet's column: the edge of its name is dragged to change it, for everyone, and double-clicked to let it fit its text again. */
import { view } from '../base/html.js';
import { render } from '../draw/render.js';
import { saveCfg } from '../edit/write.js';
import { listOf } from '../edit/structure.js';

const edgeOf = ev => ev.target.closest && ev.target.closest('.rz'), tableOf = th => th.closest('table.sh');
let held = null;      // the edge being dragged: its column (tb, k), where it was taken hold of (x), how wide the column was (w) and is now (now)
function grab(ev) {
  const edge = edgeOf(ev);
  if (!edge || ev.button !== 0) return;
  ev.preventDefault(); ev.stopPropagation();
  const th = edge.closest('th');
  edge.setPointerCapture(ev.pointerId);
  held = { tb: tableOf(th), k: th.dataset.k, x: ev.clientX, w: th.getBoundingClientRect().width, pid: ev.pointerId, now: 0 };
}
function drag(ev) {
  if (!held || ev.pointerId !== held.pid) return;
  held.now = Math.max(56, Math.round(held.w + ev.clientX - held.x));
  for (const n of held.tb.querySelectorAll('[data-k="' + CSS.escape(held.k) + '"]')) n.style.width = n.style.minWidth = n.style.maxWidth = held.now + 'px';
}
function drop(ev) {
  if (!held || ev.pointerId !== held.pid) return;
  const { tb, k, w, now } = held;
  held = null;
  if (now && Math.abs(now - w) >= 2) setWidth(tb.dataset.t, k, Math.round(now / parseFloat(getComputedStyle(document.documentElement).fontSize) * 8) / 8);
}
function setWidth(tid, k, w) {                         // w: in rem, so it grows with the page's text; null lets it fit
  const L = listOf('fields:' + tid), f = L.list.find(x => x.key === k);
  if (!f || f.w === w || (w == null && f.w == null)) return;
  if (w == null) delete f.w; else f.w = w;
  saveCfg(L.table.name + ': ' + f.label + (w == null ? ' fits its text again' : ' made wider or narrower'), () => L.save());
  render();
}
export function mountWidths() {
  const v = view();
  v.addEventListener('pointerdown', grab);
  v.addEventListener('pointermove', drag);
  v.addEventListener('pointerup', drop);
  v.addEventListener('pointercancel', () => { held = null; });
  v.addEventListener('dblclick', ev => { const edge = edgeOf(ev); if (edge) { const th = edge.closest('th'); setWidth(tableOf(th).dataset.t, th.dataset.k, null); } });
}
