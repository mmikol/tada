/* Moving around: a view of the open event, or a row of it. */
import { S, acts } from '../base/state.js';
import { render } from '../draw/render.js';
import { href } from './ui.js';
import { curOf } from '../edit/write.js';
export function setView(view, arg, replace) {         // replace: the address being left was only a pointer to a row, not a place to come back to
  const changed = S.view !== view || (S.arg || '') !== (arg || '');
  S.view = view; S.arg = arg || ''; S.confirm = null;
  if (changed && !S.jump) S.jump = '@top';
  const h = href(view, arg);
  if (location.hash !== h) { try { history[replace ? 'replaceState' : 'pushState'](null, '', h); } catch (e) { location.hash = h; } }
  render();
}
export function goTo(c, id, replace) {
  if (c === 'things') c = 'entries';      // a link saved while the event was one list of things: the row kept its id
  const r = curOf(c, id);
  if (!r) { if (replace) setView('overview', '', true); return; }
  S.flash = id; S.edit = null;
  if (c === 'rows') { S.jump = 'r-row-' + id; setView('t', r.t, replace); return; }
  if (c !== 'entries') { if (replace) setView('overview', '', true); return; }
  S.jump = 'row-' + id;
  setView('s', r.sec, replace);
}
acts.go = d => { goTo(d.c, d.id); return false; };
acts.view = d => { setView(d.v, d.arg); return false; };
