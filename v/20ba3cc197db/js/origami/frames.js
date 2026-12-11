/* Frames: at most one per screen refresh, and only while something moves. A job is the one movement under way (a fold, a snap, a flight): each(t) puts
   things where they are t of the way through it, 0 to 1, and then() comes after. */
export const IDLE_MS = 30000;      // untouched this long, nothing moves by itself any more
const SLOW_MS = 31;      // between frames of what moves by itself: 30 a second is plenty

export const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const swing = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;      // a flap lifts slowly, swings over, and lands softly, as paper does
export const back = t => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };      // past the mark and back: a bounce

/* show(now, ms) puts a frame on the screen, ms after the last one. quick(now): something short is moving, at every refresh; alive(now): something keeps
   moving by itself, slowly; held(): a hand is on the paper. */
export function frames({ show, quick, alive, held }) {
  let pending = 0, job = null, last = 0, gone = false;
  const redraw = () => { if (!pending && !gone) pending = requestAnimationFrame(frame); };
  const frame = now => {
    pending = 0;
    const fast = quick(now);
    if (!job && !fast && !held() && alive(now) && now - last < SLOW_MS) { redraw(); return; }
    if (job) {
      const j = job, t = Math.min(1, (now - j.t0) / j.ms);
      j.each(t);
      if (t >= 1) { job = null; if (j.then) j.then(); }
    }
    show(now, last ? now - last : 0);
    last = now;
    if (job || fast || alive(now)) redraw();
  };
  return {
    redraw,
    later: ms => setTimeout(redraw, ms),      // a word comes off the screen, even when nothing else is moving
    run: (ms, each, then, { views = [], folds = false } = {}) => { job = { t0: performance.now(), ms, each, then, views, folds }; redraw(); },      // views: where it moves the paper from and to, moved with the screen; folds: it folds, or lines up for a fold
    stop: () => { job = null; },
    job: () => job,
    waiting: () => !!pending,
    end: () => { gone = true; cancelAnimationFrame(pending); pending = 0; job = null; },
  };
}
