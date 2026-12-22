/* This device's own settings (Settings, and the app's settings): your name and how the app looks here. What is kept and
   what it does to the page is first.js's deviceLook(), which puts it in place before the page is drawn and again as each is changed. */
import { esc } from '../base/html.js';
import { S, changes } from '../base/state.js';
import { kept } from '../base/device.js';
import { options } from '../parts/ui.js';
const THEMES = [['', 'Match this device'], ['light', 'Light'], ['dark', 'Dark']], TINTS = [['clear', 'Clear'], ['ocean', 'Ocean'], ['sunset', 'Sunset'], ['mint', 'Mint'], ['lilac', 'Lilac']];
/* What goes from less to more is a slider, its stops in order, each [what is kept, what it says]. Everything is measured in one size, so that one scales
   the whole page. Whimsy ends in the app as an old web page (plain.css). */
const STOPS = {
  ui: [0.875, 0.9375, 1, 1.0625, 1.125, 1.1875, 1.25].map(n => [String(n), Math.round(n * 100) + '%']),
  glass: [['off', 'Off'], ['subtle', 'Subtle'], ['full', 'Full']],
  whimsy: [['plain', '1990s'], ['off', 'Off'], ['some', 'Some'], ['lots', 'Lots']],
};
const off = no => no ? ' disabled' : '';
const pick = (id, label, opts, cur, no) => '<label for="' + id + '">' + label + '<select id="' + id + '" data-act="look"' + off(no) + '>' + options(opts, cur) + '</select></label>';
const slide = (id, label, cur, no) => {
  const stops = STOPS[id], at = Math.max(0, stops.findIndex(([v]) => v === cur)), says = stops[at][1];
  return '<label class="slide" for="' + id + '"><span>' + label + '<output>' + says + '</output></span><span class="sl" style="--at:' + at / (stops.length - 1) + '">' + '<i></i>'.repeat(stops.length) +
    '<input type="range" id="' + id + '" data-act="look" min="0" max="' + (stops.length - 1) + '" value="' + at + '" aria-label="' + label + '" aria-valuetext="' + says + '"' + off(no) + '></span></label>';
};
export function slid(t) {      // under the finger: it says where it is, and takes effect when let go of
  const stops = STOPS[t.id], says = stops[t.value][1];
  t.setAttribute('aria-valuetext', says); t.closest('label').querySelector('output').textContent = says;
  t.parentNode.style.setProperty('--at', t.value / (stops.length - 1));
}
export function deviceBox() {      // as an old web page, the colours and the glass wait, as they were chosen, until it is one no more
  const l = window.deviceLook();
  return '<div class="box"><div class="pad"><div class="ed beside gap-above"><label for="me">Your name, saved with each change<input id="me" data-act="me" value="' + esc(S.me) + '" autocomplete="name"></label>' +
    pick('theme', 'Colours', THEMES, l.theme, l.plain) + slide('ui', 'Size of text and controls', String(l.ui)) + slide('glass', 'Glass', l.glass, l.plain) +
    pick('tint', 'Glass tint', TINTS, l.tint, l.plain || l.glass === 'off') + slide('whimsy', 'Whimsy', l.plain ? 'plain' : l.whimsy) + '</div></div></div>';
}
changes.look = (d, t) => {      // the usual choice is kept by keeping nothing
  const k = t.id, v = STOPS[k] ? STOPS[k][t.value][0] : t.value, plain = window.deviceLook().plain;
  if (k === 'whimsy' && v === 'plain') kept.set('app.plain', '1');
  else {
    if (k === 'whimsy') kept.drop('app.plain');
    if (v === String(window.deviceLook.usual[k])) kept.drop('app.' + k); else kept.set('app.' + k, v);
  }
  return k === 'glass' || window.deviceLook().plain !== plain ? undefined : false;      // these two redraw the box: what can be chosen depends on them
};
changes.me = (d, t) => { S.me = t.value.trim(); kept.set('app.me', S.me); return false; };
