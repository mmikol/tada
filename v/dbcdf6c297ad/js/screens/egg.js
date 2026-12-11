/* Origami is an easter egg that opens the game (origami/): it is in no list. The app's mark, pressed five
   times quickly, folds itself and opens it; so does typing "fold" anywhere but in a box. Its address works with or without an event open. */
import { S, hooks, views } from '../base/state.js';
import { STILL } from '../draw/motion.js';
import { toast } from '../draw/notice.js';

const HERE = /\/origami$/;
let from = '';      // the page it was opened from, for its × to go back to
const open = () => { if (!HERE.test(location.hash)) from = location.hash || '#/'; location.hash = S.plan ? '#/' + encodeURIComponent(S.plan) + '/origami' : '#/~/origami'; };
const leave = () => {      // back where it was opened, or, come to by its address, to the event or the events
  if (from) { from = ''; history.back(); }
  else location.hash = S.plan ? '#/' + encodeURIComponent(S.plan) : '#/';
};
/* Its page holds only a mark. The game (origami/, which knows nothing of the app) is fetched when the page opens and lies over the whole window, the
   app hidden under it (app.css), so on the Duo its line is on the hinge whatever the app's bar, side list and margins are. */
views.origami = views['~origami'] = () => '<div class="og-host" id="og-host" data-own></div>';      // data-own: a redraw leaves what is inside alone (motion.js)
let game = null;
function shut() { if (game.play) game.play.destroy(); game.layer.remove(); game = null; }
function seat() {
  const on = !!document.getElementById('og-host');
  if (game && !on) shut();
  if (!on || game) return;
  const mine = game = { layer: document.createElement('div'), play: null };
  mine.layer.className = 'og-layer';
  document.body.appendChild(mine.layer);
  import('../origami/origami.js').then(({ mountOrigami }) => { if (game === mine) mine.layer.og = mine.play = mountOrigami(mine.layer, { onClose: leave }); },
    e => { console.error(e); if (game === mine) { toast('Origami could not be loaded.'); leave(); } });
}
let taps = [], typed = '';
function tapped(ev) {
  const m = ev.target.closest && ev.target.closest('.mark, #bar-logo');
  if (!m || document.documentElement.dataset.plain) return;      // none of it on an old web page (plain.css)
  const now = performance.now();
  taps = taps.filter(t => now - t < 2000).concat(now);
  m.style.setProperty('--egg', String(taps.length));      // each press tips it a little further (app.css)
  m.classList.remove('egg-tip'); void m.offsetWidth; m.classList.add('egg-tip');
  if (taps.length < 5) return;
  ev.preventDefault(); taps = [];
  m.classList.remove('egg-tip'); m.classList.add('egg-fold');
  setTimeout(() => { m.classList.remove('egg-fold'); m.style.removeProperty('--egg'); open(); }, STILL.matches ? 0 : 520);
}
function keyed(ev) {
  const t = ev.target;
  if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.key.length !== 1 || (t && (t.closest('input, textarea, select, [contenteditable]')))) { typed = ''; return; }
  typed = (typed + ev.key.toLowerCase()).slice(-4);
  if (typed === 'fold') { typed = ''; open(); }
}
export function mountEgg() {
  hooks.drawn.push(seat);
  window.addEventListener('hashchange', () => { if (!HERE.test(location.hash)) from = ''; });      // left some other way (the browser's Back)
  document.addEventListener('click', tapped, true);
  document.addEventListener('keydown', keyed);
}
