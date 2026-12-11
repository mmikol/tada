/* Hands and keys. One finger drags the paper, two also turn it and size it. A mouse or a pen drags the paper to move it, and drags the table around it
   (or drags with the right button, or with Shift) to turn it about its middle; the pointer's look says which. A Mac's trackpad is two fingers on
   the glass: they slide the paper along, size it and twist it, about the pointer. Their pinch comes as a wheel with Ctrl (never the page's zoom),
   and in Safari, which alone tells of a twist, as a gesture; everywhere else two fingers turn it with Shift or Alt held. A mouse's wheel sizes it
   about the pointer; with Shift or Alt, or tipped sideways, it turns it (a Mac sends Shift's wheel sideways). On the finished model the same hands turn it any way and size it, and a tap or a click makes it jump.
   Keys, while the game is up: the arrows move it, Q and E or [ and ] turn it, + and - size it, F or Space folds, ⌘Z or Ctrl+Z undoes a fold, Esc leaves.
   They are the game's own, never the app's behind it (⌘Z does not undo the app's last change). */
import { clamp } from './solid.js';

const TAP_MS = 350, TAP_PX = 8;      // a press shorter than this, that moved less, is a tap
const DEG = Math.PI / 180;
const STREAM_MS = 200, REST_MS = 350;      // wheels closer together than this are one movement; two fingers still for this long have let go
const wrapRad = a => Math.atan2(Math.sin(a), Math.cos(a));      // an angle, −π…π
const bearing = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const apart = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/* What two fingers did from one move to the next: how far the middle between them went (by) and where it is (about), how far they turned, and how much
   further apart they are (size). */
export const pinch = ([a0, b0], [a1, b1]) => {
  const m0 = [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2], about = [(a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2];
  return { by: [about[0] - m0[0], about[1] - m0[1]], about, turn: bearing(a1, b1) - bearing(a0, b0), size: (apart(a1, b1) || 1) / (apart(a0, b0) || 1) };
};
/* Whether a wheel is two fingers on a trackpad (or one on a Magic Mouse), which no browser says: they go by whole pixels. A mouse's wheel goes by lines,
   by odd parts of a pixel (a Mac), or by notches, 120 of the old wheelDelta each. ratio: the screen's pixels to one of the page's, for a page zoomed. */
export const byTrackpad = ({ deltaMode, deltaX, deltaY, wheelDeltaX, wheelDeltaY }, ratio = 1) => {
  const whole = d => [d, d * ratio].some(v => Math.abs(v - Math.round(v)) < 1e-4), notch = (d, old) => !!old && old % 120 === 0 && old !== -3 * d;
  return deltaMode === 0 && whole(deltaX) && whole(deltaY) && !notch(deltaX, wheelDeltaX) && !notch(deltaY, wheelDeltaY);
};
/* How far along a fold, from a to b, a finger at p is, 0 to 1; null when it is further off than tol. */
export const alongFold = ([a, b], p, tol) => {
  const d = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(d[0], d[1]) || 1, t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (n * n);
  const off = Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / n;
  return off <= tol && t >= -tol / n && t <= 1 + tol / n ? clamp(t, 0, 1) : null;
};

export function pointerHands({ cv, box, pick, g, screen, loop, paper, folding, solid, touched, tapped, changed }) {
  const pointers = new Map();      // where each finger, or the mouse while a button is down, was last
  let gesture = '';      // what the press is doing: 'move' the paper, once it has moved, or 'crease' a fold
  let round = null;      // a mouse's press turning the paper: the point it turns about
  let tap = null;      // a press that may be a tap yet: { t, x, y }
  let shift = false, over = null;      // Shift is held; where the pointer last was over the paper, for its look when Shift is pressed or let go
  let look = '';
  const setLook = l => { if (l !== look) { look = l; cv.dataset.look = l; } };
  const hover = (p = over) => { over = p; setLook(!p || !g.model || loop.job() || g.fresh ? '' : solid.up() ? 'grab' : shift || !paper.onPaper(p) ? 'turn' : 'grab'); };

  const along = p => { const e = folding.edge(); return e && alongFold(e, p, Math.max(26, Math.min(screen.W, screen.H) * 0.07)); };
  const crease = p => {      // the finger slid to p
    if (folding.press(along(p)) && navigator.vibrate) navigator.vibrate(12);
    loop.redraw();
  };
  const onDown = e => {
    const p = [e.offsetX, e.offsetY], fine = e.pointerType !== 'touch';
    if (fine && e.button !== 0 && e.button !== 2) return;      // the middle button does nothing
    cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, p); touched(); solid.hold();
    gesture = ''; round = null; folding.lift();
    tap = pointers.size === 1 && e.button === 0 ? { t: performance.now(), x: p[0], y: p[1] } : null;
    if (g.fresh && !g.anim && pointers.size === 1 && along(p) != null) { gesture = 'crease'; crease(p); return; }
    if (!fine) return;
    if (!solid.up() && (e.button === 2 || e.shiftKey || !paper.onPaper(p))) round = paper.middle();
    setLook(round ? 'turn' : 'grabbing');
  };
  const onMove = e => {
    const p = [e.offsetX, e.offsetY];
    if (!pointers.has(e.pointerId)) { if (e.pointerType !== 'touch') hover(p); return; }
    if (e.pointerType === 'mouse' && !e.buttons) { onUp(e); return; }      // let go where the page could not see it (a menu, another window)
    const before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    const after = [...pointers.values()], two = after.length > 1, by = [after[0][0] - before[0][0], after[0][1] - before[0][1]];
    touched();
    if (tap && Math.hypot(p[0] - tap.x, p[1] - tap.y) > TAP_PX) tap = null;
    if (solid.up()) {
      if (two) { const { turn, size } = pinch(before, after); solid.turn(-turn, 0, size); } else solid.turn(by[0] * 0.009, -by[1] * 0.009);
      loop.redraw(); return;
    }
    if (loop.job()) return;
    if (gesture === 'crease') { if (!two && g.fresh) crease(p); return; }
    if (round) {      // as far as the pointer went round it, unless it is too near to tell
      const far = apart(round, p) > 12 && apart(round, before[0]) > 12;
      paper.move({ about: round, turn: far ? wrapRad(bearing(round, p) - bearing(round, before[0])) : 0 });
    } else if (two) { const { by: along, about, turn, size } = pinch(before, after); paper.move({ by: along, about, turn: wrapRad(turn), size: clamp(size, 0.5, 2) }); }
    else paper.move({ by });
    gesture = 'move'; loop.redraw();      // drawn at the next refresh, however many moves come before it
  };
  const onUp = e => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    round = null;
    if (e.pointerType !== 'touch') hover([e.offsetX, e.offsetY]);
    if (solid.up()) { if (tap && performance.now() - tap.t < TAP_MS) tapped(); tap = null; return; }
    const was = gesture; gesture = '';
    if (was === 'crease') { folding.lift(); loop.redraw(); }
    else if (was && g.fresh) loop.redraw();
    else if (was) paper.snap(() => { changed(); hover(); });
  };
  /* Two fingers on a trackpad. No browser says when they let go of it: once they are still, a crease near the line slides onto it, as it does when a
     finger lifts. */
  let wheels = { at: -Infinity, pad: false }, twist = null, resting = 0;      // the wheel's movement: when it last moved, and whether a trackpad makes it; a twist under way: how far it has turned and sized
  const rest = () => {
    clearTimeout(resting);
    resting = setTimeout(() => { if (g.model && !twist && !pointers.size && !g.fresh && !g.anim && !solid.up() && !loop.job()) paper.snap(() => { changed(); hover(); }); }, REST_MS);
  };
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onWheel = e => {
    if (e.ctrlKey) e.preventDefault();
    if (!g.model || !pick.hidden) return;
    e.preventDefault(); touched();
    if (twist && e.ctrlKey) return;      // the same pinch, told twice
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? screen.H : 1, dx = e.deltaX * unit, dy = e.deltaY * unit, across = Math.abs(dx) > Math.abs(dy);      // a wheel counts in pixels, lines or pages
    wheels = { at: e.timeStamp, pad: e.timeStamp - wheels.at < STREAM_MS ? wheels.pad : byTrackpad(e, window.devicePixelRatio) };
    const slides = wheels.pad && !e.ctrlKey && !e.shiftKey && !e.altKey;
    const turns = !e.ctrlKey && (e.shiftKey || e.altKey || across), turn = across ? dx : dy, size = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015));
    if (solid.up()) { if (slides) solid.turn(-dx * 0.009, dy * 0.009); else if (turns) solid.turn(turn * 0.004); else solid.turn(0, 0, size); solid.hold(); }
    else if (!loop.job()) {
      paper.move(slides ? { by: [-dx, -dy] } : turns ? { about: paper.middle(), turn: turn * 0.003 } : { about: at(e), size });
      if (wheels.pad || e.ctrlKey) rest();
    }
    loop.redraw();
  };
  const onTwist = e => {      // Safari's gesturestart, gesturechange and gestureend: e.rotation and e.scale since it began. A phone's fingers are pointers already
    if (pointers.size) return;
    e.preventDefault();
    if (!g.model || !pick.hidden) return;
    const was = e.type === 'gesturestart' ? null : twist, now = { turn: e.rotation * DEG, size: e.scale || 1 };
    touched(); twist = e.type === 'gestureend' ? null : now;
    if (was) {
      const turn = now.turn - was.turn, size = now.size / was.size;
      if (solid.up()) solid.turn(-turn, 0, size);
      else if (!loop.job()) { const p = at(e); paper.move({ about: paper.onPaper(p) ? p : paper.middle(), turn, size: clamp(size, 0.5, 2) }); }
    }
    if (solid.up()) solid.hold(); else if (!twist) rest();
    loop.redraw();
  };

  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', () => { if (!pointers.size) over = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());      // the right button turns the paper
  box.addEventListener('wheel', onWheel, { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) box.addEventListener(t, onTwist, { passive: false });
  return { held: () => pointers.size > 0, look: () => look, shifted(on) { if (on || shift) { shift = on; hover(); } } };
}

const TURN_SOLID = { ArrowLeft: [-0.1], q: [-0.1], Q: [-0.1], '[': [-0.1], ArrowRight: [0.1], e: [0.1], E: [0.1], ']': [0.1], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1], '+': [0, 0, 1.15], '=': [0, 0, 1.15], '-': [0, 0, 1 / 1.15], _: [0, 0, 1 / 1.15] };
const MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const TURN = { q: -1, Q: -1, '[': -1, '{': -1, e: 1, E: 1, ']': 1, '}': 1 }, SIZE = { '+': 1.1, '=': 1.1, '-': 1 / 1.1, _: 1 / 1.1 };

/* Gives back what stops the keys. */
export function keyHands({ g, loop, paper, folding, solid, hands, touched, tapped, undo, onClose }) {
  const onKey = e => {
    const t = e.target, k = e.key, mod = e.metaKey || e.ctrlKey, own = () => { e.preventDefault(); e.stopPropagation(); };
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    if (k === 'Shift') { hands.shifted(true); return; }
    if (mod && !e.altKey && /^[zy]$/i.test(k)) { own(); if (/z/i.test(k) && !e.shiftKey) undo(); return; }
    if (mod || e.altKey) return;      // the browser's own keys (find, zoom) stay the browser's
    if (k === 'Escape' && onClose) { own(); onClose(); return; }
    if (!g.model) return;
    const button = t && t.closest && t.closest('button');      // Space on a button pressed by keyboard presses it
    touched();
    if (solid.up()) {
      if ((k === ' ' || k === 'Enter') && !button) { own(); tapped(); }      // the keyboard's tap
      else if (TURN_SOLID[k]) { own(); solid.turn(...TURN_SOLID[k]); solid.hold(); loop.redraw(); }
      return;
    }
    if (k === 'f' || k === 'F' || (k === ' ' && !button)) { own(); folding.ask('key'); return; }
    if (!MOVE[k] && !TURN[k] && !SIZE[k]) return;
    own();
    if (loop.job()) return;
    const far = e.shiftKey ? 30 : 8, by = MOVE[k] && MOVE[k].map(d => d * far);
    paper.move(by ? { by } : { about: paper.middle(), turn: (TURN[k] || 0) * (e.shiftKey ? 15 : 3) * DEG, size: SIZE[k] });
    loop.redraw();
  };
  const onKeyUp = e => { if (e.key === 'Shift') hands.shifted(false); };
  const onBlur = () => hands.shifted(false);
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKeyUp, true); window.addEventListener('blur', onBlur);
  return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKeyUp, true); window.removeEventListener('blur', onBlur); };
}
