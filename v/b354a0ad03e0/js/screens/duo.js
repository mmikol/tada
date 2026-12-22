/* The iPhone Duo held open, the book (app.css): a paper airplane crosses the fold when something is done. */
import { hooks } from '../base/state.js';
import { isDone } from '../base/rows.js';
import { STILL } from '../draw/motion.js';
import { BOOK } from '../sidelist/drawer.js';

const PLANE = '<svg viewBox="0 0 64 40" width="64" height="40"><path d="M2 20 62 2 40 38 30 24Z" fill="#fff" stroke="#556" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 62 2" stroke="#556" stroke-width="1.2"/><path d="M30 24 34 34 40 38" fill="#dfe3ea" stroke="#556" stroke-width="1.2" stroke-linejoin="round"/></svg>';
hooks.wrote.push((c, cur, p) => {      // a row done: on the Duo a paper airplane crosses from one page to the other
  if (!('status' in p) || !isDone({ status: p.status }) || isDone(cur) || !window.matchMedia(BOOK).matches || STILL.matches) return;
  const n = document.createElement('div');
  n.className = 'duo-plane'; n.setAttribute('aria-hidden', 'true'); n.innerHTML = PLANE;
  n.addEventListener('animationend', () => n.remove());
  document.body.appendChild(n);
});
