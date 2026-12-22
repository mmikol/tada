/* Whimsy: play that answers something done, as much as this device chose (Settings, This device: Whimsy Off, Some or Lots; first.js puts it on <html>).
   A line ticked off, or a row set to GTG, throws a little paper confetti from its box, dots, hoops and snips in the event's colours (Lots: more,
   and it tumbles); the box whose every line is then done gives a happy wobble, and a page whose every line is done a shower. A mark of something
   finished appearing (All assigned, All have …) wobbles too; a stage of the Run of show all done is stamped, the stamp coming down hard, and a figure that
   reaches all of it turns its ring into a seal. A pill
   pressed jiggles; glass under the pointer or finger catches the light; the wallpaper's washes shift as the page changes (Lots: they drift, slowly,
   and rest while the tab is hidden: glass.css). Each sparkle, wobble and jiggle is transform and opacity only, plays once and is gone, and never
   takes a press: a list is ticked as fast with it as without. None of it for a device that asks for less motion. */
import { view } from '../base/html.js';
import { STILL, TICK, redrawn } from '../draw/motion.js';
import { S, X, hooks } from '../base/state.js';

const root = () => document.documentElement, scales = () => window.CSS && CSS.supports('scale', '1');      // scales: a part of a transform alone, so it adds to a glide or a press
const whim = () => STILL.matches || root().dataset.whimsy === 'off' ? '' : root().dataset.whimsy || 'some';
let fx = null, live = 0, acted = 0;
const layer = () => { if (!fx || !fx.isConnected) { fx = document.createElement('div'); fx.className = 'lg-fx'; fx.setAttribute('aria-hidden', 'true'); document.body.append(fx); } return fx; };
const hues = () => {      // the event's day colours, softened on a light page; a tint's own where one is chosen
  const cs = getComputedStyle(root()), v = n => cs.getPropertyValue(n).trim(), { tint, theme } = root().dataset, dark = theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  const three = [1, 2, 3].map(i => { if (tint && tint !== 'clear') return v('--g-c' + i); const c = v('--w' + i) || v('--c' + i); return c && !dark ? 'color-mix(in oklab, ' + c + ' 62%, #fff)' : c; });
  return three.concat(v('--accent')).filter(Boolean).concat(['#ffcc00', '#34c759', '#ff6fae']);
};
const rnd = (a, b) => a + Math.random() * (b - a);
function bit(x, y, cls, color, frames, ms, easing) {
  const b = document.createElement('i');
  b.className = 'lg-bit ' + cls; b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.color = color;
  layer().append(b); live++;
  const a = b.animate(frames, { duration: ms, easing, fill: 'forwards' });
  a.onfinish = a.oncancel = () => { b.remove(); live--; };
}
/* A burst from the middle of el (or of the place r): paper bits that fly out and fade, and in Lots confetti that arcs out and falls. far: how far it flies. */
function burst(el, n, far = 1, r = el.getBoundingClientRect()) {
  const H = window.innerHeight;
  if ((!r.width && !r.height) || r.bottom < 0 || r.top > H) return;
  const x = r.left + r.width / 2, y = r.top + r.height / 2, cols = hues(), lots = whim() === 'lots', start = rnd(0, 6.28);
  for (let i = 0; i < n && live < 90; i++) {
    const a = start + (i / n) * 6.283 + rnd(-.3, .3), d = rnd(16, 34) * far, dx = Math.cos(a) * d, dy = Math.sin(a) * d, c = cols[i % cols.length];
    if (lots && i % 3) bit(x, y, 'lg-conf', c, [
      { transform: 'translate(0,0) rotate(0deg) scale(.3)', opacity: 1 },
      { transform: 'translate(' + dx * 1.3 + 'px,' + (dy * 1.3 - 14 * far) + 'px) rotate(' + rnd(-200, 200) + 'deg) scale(1)', opacity: 1, offset: .4 },
      { transform: 'translate(' + dx * 1.6 + 'px,' + (dy * 1.2 + 26 * far) + 'px) rotate(' + rnd(-420, 420) + 'deg) scale(.8)', opacity: 0 }], rnd(1900, 2500), 'cubic-bezier(.2,.65,.35,1)');
    else bit(x, y, 'lg-spark' + (i % 3 === 1 ? ' lg-hoop' : i % 3 === 2 ? ' lg-snip' : ''), c, [
      { transform: 'translate(0,0) rotate(0deg) scale(0)', opacity: 1 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(70deg) scale(1)', opacity: 1, offset: .45 },
      { transform: 'translate(' + dx * 1.2 + 'px,' + dy * 1.2 + 'px) rotate(140deg) scale(0)', opacity: 0 }], rnd(1350, 1800), 'cubic-bezier(.2,.8,.3,1)');
  }
}
/* A shower over the whole window, for a page all done: confetti from above in Lots, a burst from its title in Some. */
function shower() {
  if (whim() !== 'lots') { const h = view().querySelector('h1,h2'); if (h) burst(h, 14, 2.2); return; }
  const W = window.innerWidth, H = window.innerHeight, cols = hues();
  for (let i = 0; i < 44 && live < 120; i++) {
    const x = rnd(0, W), fall = rnd(H * .45, H * .8);
    bit(x, -12, 'lg-conf', cols[i % cols.length], [
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
      { transform: 'translate(' + rnd(-40, 40) + 'px,' + fall * .6 + 'px) rotate(' + rnd(-300, 300) + 'deg)', opacity: 1, offset: .6 },
      { transform: 'translate(' + rnd(-70, 70) + 'px,' + fall + 'px) rotate(' + rnd(-600, 600) + 'deg)', opacity: 0 }], rnd(1100, 1700), 'cubic-bezier(.25,.5,.5,1)');
  }
}
/* A happy wobble: a box tips one way and the other as it settles; its heading hops. */
function wobble(el, big) {
  if (!scales() || !el.isConnected) return;
  const k = big ? 1 : .6;
  el.animate([{ rotate: '0deg', scale: '1' }, { rotate: -1.2 * k + 'deg', scale: 1 + .02 * k + '' }, { rotate: .9 * k + 'deg', scale: 1 - .005 * k + '' }, { rotate: -.45 * k + 'deg', scale: '1' }, { rotate: '0deg', scale: '1' }], { duration: 640, easing: 'ease-in-out' });
}
const hop = el => { if (scales() && el && el.isConnected) el.animate([{ translate: '0 0', scale: '1' }, { translate: '0 -.375rem', scale: '1.06' }, { translate: '0 .0625rem', scale: '.98' }, { translate: '0 0', scale: '1' }], { duration: 520, easing: 'ease-out' }); };
/* Everything in it done: each of its lines ticked off (a list's box, a checklist's line, a Done column), each of its stoplights green. */
const DONE = '.ltk,.ll>li>input[type=checkbox],input[type=checkbox][data-f="done"]';
function allDone(g) {
  const ticks = [...g.querySelectorAll(DONE)], lights = [...g.querySelectorAll('.pick.light')];
  return ticks.length + lights.length > 0 && ticks.every(c => c.checked) && lights.every(p => p.classList.contains('green'));
}
function cheer(el, at) {
  const w = whim();
  if (!w || !el.isConnected || !view().contains(el)) return;
  burst(el, w === 'lots' ? 15 : 8, 1, at || undefined);
  const g = el.closest('.box,.evl,.ll,section');
  if (!g || !allDone(g)) return;
  const head = g.querySelector('.gh,h3,h4') || g.previousElementSibling;
  wobble(g, w === 'lots'); hop(head);
  setTimeout(() => { if (!head || !head.isConnected) return; const r = head.getBoundingClientRect(); burst(head, w === 'lots' ? 22 : 10, 1.6, { left: r.left, top: r.top, width: Math.min(r.width, 160), height: r.height, bottom: r.bottom }); }, 120);      // from its name, at its start
  if (allDone(view()) && view().querySelectorAll(DONE + ',.pick.light').length > 2) setTimeout(shower, 260);
}
/* A stamp coming down: from above the page, hard, with a little bounce, then its stage wobbles and the bits fly. Every stage stamped: a shower. */
function stamp(m) {
  if (!scales() || !m.isConnected) return;
  m.animate([{ scale: '2.4', opacity: 0 }, { scale: '.9', opacity: 1, offset: .5 }, { scale: '1.05', offset: .72 }, { scale: '1', opacity: 1 }], { duration: 520, easing: 'ease-out' });
  const g = m.closest('.box'), lots = whim() === 'lots';
  setTimeout(() => { if (g && g.isConnected) wobble(g, lots); burst(m, lots ? 14 : 8, 1.2); }, 250);
  if (!view().querySelector('.run-s:not(.done)')) setTimeout(shower, 420);
}
/* A ring become a seal: it turns in, a little too far, and settles. */
function seal(m) {
  if (!scales() || !m.isConnected) return;
  m.animate([{ scale: '.4', rotate: '-40deg' }, { scale: '1.25', rotate: '10deg', offset: .5 }, { scale: '1', rotate: '0deg' }], { duration: 560, easing: 'ease-out' });
  burst(m, whim() === 'lots' ? 14 : 8, 1.1);
}
/* A mark of something finished that has just appeared, after a change made here (not someone else's, nor a new page). */
const FIN = '.good,.run-stamp,.kpi.full>.kr';
let marks = null;
function watchMarks() { if (!marks && whim()) { marks = new Set(view().querySelectorAll(FIN)); requestAnimationFrame(marked); } }
function marked() {
  const was = marks; marks = null;
  if (!was || !whim() || performance.now() - acted > 2000) return;
  for (const m of view().querySelectorAll(FIN)) if (!was.has(m)) {
    if (m.matches('.run-stamp')) stamp(m);
    else if (m.matches('.kr')) seal(m);
    else { const at = m.parentElement || m; wobble(at, false); hop(m); burst(m, whim() === 'lots' ? 12 : 6); }
  }
}
/* A pill pressed jiggles like jelly as it is let go. */
const PILLS = '.btn,.lseg a,.seg button,.seg a,.eb,.nav a,.menu,.mm>summary,.nmm>summary,.nplus,.kpi-b,.chip';
function jiggle(ev) {
  const p = scales() && whim() && ev.target instanceof Element ? ev.target.closest(PILLS) : null;
  if (!p || p.disabled) return;
  const k = whim() === 'lots' ? 1.6 : 1;
  p.animate([{ scale: '1' }, { scale: 1 + .07 * k + ' ' + (1 - .07 * k) }, { scale: 1 - .04 * k + ' ' + (1 + .04 * k) }, { scale: 1 + .015 * k + ' ' + (1 - .015 * k) }, { scale: '1' }], { duration: 420, easing: 'ease-out' });
}
/* Glass catches the light where the pointer is over it, or a finger on it: a soft glow that follows (glass.css draws it, from --lx and --ly).
   Not where a bubble marks what is chosen (bubble.js): there nothing else does. */
const SHINE = '.btn,.card,.kpi,.menu,.mm>summary,.eb,.nplus';
let lit = null, pend = null, raf = 0;
function light(el, ev) {
  if (el !== lit) {
    if (lit) lit.classList.remove('lg-lit', 'lg-rel');
    lit = el;
    if (el) el.classList.add('lg-lit', getComputedStyle(el).position === 'static' ? 'lg-rel' : 'lg-lit');
  }
  if (el) { const r = el.getBoundingClientRect(); el.style.setProperty('--lx', (ev.clientX - r.left).toFixed(1) + 'px'); el.style.setProperty('--ly', (ev.clientY - r.top).toFixed(1) + 'px'); }
}
const shineAt = ev => { pend = ev; if (!raf) raf = requestAnimationFrame(() => { raf = 0; const e = pend; light(whim() && e.target instanceof Element ? e.target.closest(SHINE) : null, e); }); };
/* The paper bits are in the open event's day colours, in the order of its days; across events they keep the last event's, or the accent's. */
let washed = null;
function wash() {
  const secs = S.plan && S.ready ? X.secs : [], days = secs.filter(s => s.kind === 'day'), cs = [...new Set((days.length ? days : secs).map(s => Number(s.color) || 0).filter(n => n > 0 && n < 8))];
  const key = cs.join(',');
  if (key === washed) return;
  washed = key;
  for (let i = 0; i < 4; i++) if (cs.length) root().style.setProperty('--w' + (i + 1), 'var(--c' + cs[i % cs.length] + ')'); else root().style.removeProperty('--w' + (i + 1));
}
export function mountWhimsy() {
  const on = (names, fn, how) => { for (const e of names) document.addEventListener(e, fn, how); }, GLIDE = { passive: true };
  on(['pointerdown', 'keydown', 'change', 'drop'], () => { acted = performance.now(); }, true);
  on(['change'], ev => {      // a line ticked off, or a row's status set to the green one (GTG)
    const t = ev.target, tick = t.matches(TICK) && t.checked;
    if (!whim() || (!tick && !t.matches('select[data-f="status"]'))) return;
    const at = (t.closest('.pick') || t).getBoundingClientRect();      // where it was pressed: the sparkles come from under the finger, wherever the line then goes
    redrawn(t, tick ? TICK : 'select', n => {
      const p = n && (tick ? n : n.closest('.pick'));
      if (p && (tick ? p.checked && p.matches(DONE) : p.classList.contains('green'))) cheer(p, at);
    });
  }, true);
  on(['click'], jiggle, true);
  on(['pointermove'], ev => { if (ev.pointerType !== 'touch' || ev.buttons) shineAt(ev); }, GLIDE);
  on(['pointerdown'], ev => { if (ev.pointerType === 'touch') shineAt(ev); }, GLIDE);
  on(['pointerup', 'pointercancel'], ev => { if (ev.pointerType === 'touch') setTimeout(() => light(null), 200); }, GLIDE);
  on(['pointerout'], ev => { if (!ev.relatedTarget) light(null); }, GLIDE);
  on(['visibilitychange'], () => { if (document.hidden) root().dataset.away = '1'; else delete root().dataset.away; });      // in Lots the washes drift, and rest while no one can see them
  window.addEventListener('hashchange', () => { if (whim()) root().dataset.wash = String(((Number(root().dataset.wash) || 0) + 1) % 4); });      // the washes behind the glass move a little with each new page
  hooks.drawing.push(watchMarks);
  hooks.drawn.push(wash);
}
