/* Moving around: a view of the open event, a row of it, an item on its list. */
import { $, view } from './html.js';
import { S, X, acts } from './state.js';
import { onlyListed, secOfItem } from './rows.js';
import { render } from './render.js';
import { href } from './ui.js';
import { curOf } from './write.js';
/* ---------- moving around ---------- */
export function setView(view, arg, replace) {         // replace: the address being left was only a pointer to a row, not a place to come back to
  const changed = S.view !== view || (S.arg || '') !== (arg || '');
  S.view = view; S.arg = arg || ''; S.confirm = null;
  if (changed && !S.jump) S.jump = '@top';
  const h = href(view, arg);
  if (location.hash !== h) { try { history[replace ? 'replaceState' : 'pushState'](null, '', h); } catch (e) { location.hash = h; } }
  render();
}
export function goTo(c, id, replace) {
  if (c === 'things') c = ['entries', 'items'].find(k => X[k].has(id)) || 'entries';      // a link saved while the event was one list of things: the row kept its id
  const r = curOf(c, id);
  if (!r) { if (replace) setView('overview', '', true); return; }
  S.q = ''; $('#q').value = ''; S.flash = id; S.edit = null;
  if (c === 'rows') { S.jump = 'r-row-' + id; setView('t', r.t, replace); return; }
  if (c === 'items' && onlyListed(r)) { openInList(id, replace); return; }
  S.jump = c === 'entries' ? 'row-' + id : 'i-row-' + id;
  setView('s', c === 'entries' ? r.sec : secOfItem(r), replace);
}
/* A line item on no day or list, opened on the Checklists page with its form open. */
export function openInList(id, replace) {
  if (!curOf('items', id)) { if (replace) setView('overview', '', true); return; }
  S.q = ''; $('#q').value = ''; S.ui.listWho = ''; S.flash = id; S.edit = 'items/' + id; S.jump = 'l-row-' + id;      // everyone's checklist, so the item shows
  setView('lists', '', replace);
}
acts.go = d => { goTo(d.c, d.id); return false; };
acts.view = d => { setView(d.v, d.arg); return false; };
