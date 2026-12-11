/* The screen the paper lies on, { W, H, left, dpr, seam }: the canvas's size and where it begins on the page, the device's pixels to one of the page's,
   and the seam. The seam is the gap between two screens side by side, in the page's own pixels ({ l, r }; as wide as the hinge, or nothing for a screen
   that folds without one). It comes from the Viewport Segments API (window.viewport.segments, or the older getWindowSegments), else from the CSS
   env(viewport-segment-*) values, which place a hidden mark (the probe) over the gap; a Duo held open that reports neither has its hinge at the
   window's middle, a gap of nothing. Read again whenever the screen or the phone's posture changes. */

/* The iPhone Duo held open: a touch screen about a tablet wide and a phone tall (the same box as the app's own book layout). An iPad is taller or
   wider, and keeps its Fold button. */
const DUO = '(pointer:coarse) and (min-width:700px) and (max-width:1050px) and (min-height:480px) and (max-height:760px)';
const OUTER = 700;      // a window narrower than this is the closed phone's outer screen
const isDuo = () => window.matchMedia(DUO).matches;

export const segments = (probe, win = window) => {
  const v = win.viewport && win.viewport.segments, segs = v && v.length ? v : typeof win.getWindowSegments === 'function' ? win.getWindowSegments() : null;
  if (segs && segs.length === 2) return Math.abs(segs[0].top - segs[1].top) < 2 && segs[1].left >= segs[0].right - 1 ? { l: segs[0].right, r: segs[1].left } : null;      // one above the other: no hinge to fold across
  const p = probe.getBoundingClientRect();
  return p.width > 0 && p.left > 0 ? { l: p.left, r: p.right } : null;
};
export const measure = (cv, probe) => {
  const r = cv.getBoundingClientRect(), middle = window.innerWidth / 2;
  return { W: r.width, H: r.height, left: r.left, dpr: Math.min(window.devicePixelRatio || 1, 2), seam: segments(probe) || (isDuo() ? { l: middle, r: middle } : null) };      // past 2× a phone cannot show the difference, and pays for it
};
export const hingeX = ({ W, left, dpr, seam }) => seam ? Math.round((seam.l + seam.r) / 2 * dpr) / dpr - left : W / 2;      // the middle of the gap, on a whole device pixel so the line is sharp, in the canvas's own pixels; else the line down the middle
export const stage = screen => screen.seam ? (screen.seam.r - screen.left + screen.W) / 2 : hingeX(screen);      // where the finished model stands: beside the gap, never in it

/* Tells when the phone is closed and opened: by its posture (the Device Posture API) where the browser has it, and by the screen narrowing as it
   closes and widening as it opens. changed() measures the screen again. Gives back what stops the watching. */
export function watchPhone({ probe, changed, closed, opened }) {
  const spans = () => !!segments(probe) || isDuo();
  const posture = navigator.devicePosture, folded = window.matchMedia('(device-posture: folded)');
  let wide = spans();
  const onPosture = () => { changed(); if ((posture && posture.type === 'folded') || folded.matches) closed('hinge'); else opened(); };
  const onResize = () => {      // the wide screen gives way to the outer one, or the other way
    const was = wide; wide = spans();
    if (was && window.innerWidth < OUTER) closed('closed'); else if (!was && wide) opened();
    changed();
  };
  const watched = [[window.matchMedia(DUO), changed], [window.matchMedia('(horizontal-viewport-segments: 2)'), changed], [posture, onPosture], [folded, onPosture]]      // and the page coming to span two screens, or leaving one
    .filter(([q]) => q && q.addEventListener);
  window.addEventListener('resize', onResize);
  for (const [q, f] of watched) q.addEventListener('change', f);
  return () => { window.removeEventListener('resize', onResize); for (const [q, f] of watched) q.removeEventListener('change', f); };
}
