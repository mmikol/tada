/* The toy box, where a model is picked: a blank sheet, then every model on its own paper, tipped a little, the finished thing drawn on it. */
import { MODELS } from './models.js';
import { bounds, play } from './folding.js';
import { COLORS, outline, paperOf, shadow } from './drawing.js';
import { esc } from './words.js';

const TILT = [-2, 1.5, -1, 2, -1.5, 1, 2.5, -2.5, 0.5, -0.5];

const tile = (m, i) => {
  const p = paperOf(m);
  return '<button type="button" class="og-m" data-og-m="' + esc(m.id) + '" style="--paper:' + esc(p.front) + ';--back:' + esc(p.back) + ';--i:' + i + ';--tilt:' + TILT[i % TILT.length] + 'deg"><canvas width="160" height="160"></canvas><span>' + esc(m.name) + '</span>' + (m.steps.length ? '<small>' + m.steps.length + ' folds</small>' : '') + '</button>';
};
const thumb = (cv, m) => {      // folded here and now
  const ctx = cv.getContext('2d'), facets = play(m), b = bounds(facets), s = Math.min(118 / (b.x1 - b.x0), 118 / (b.y1 - b.y0)), paper = paperOf(m);
  const outlines = facets.map(f => f.pts.map(q => [80 + s * (q[0] - (b.x0 + b.x1) / 2), 80 + s * (q[1] - (b.y0 + b.y1) / 2)]));
  shadow(ctx, outlines, [[5, 0.08], [2.5, 0.08]]);
  facets.forEach((f, i) => { outline(ctx, outlines[i]); ctx.fillStyle = f.up ? paper.front : paper.back; ctx.fill(); ctx.strokeStyle = COLORS.edge; ctx.stroke(); });
};
/* split: the screen is two side by side, with half the papers on each and none in the gap. */
export function fillToyBox(pick, split) {
  const head = '<h2><span class="og-plane" aria-hidden="true"></span>Duogami</h2>', tiles = MODELS.map(tile), half = Math.floor(tiles.length / 2), papers = list => '<div class="og-ms">' + list.join('') + '</div>';
  pick.innerHTML = split ? '<div class="og-two"><div>' + head + papers(tiles.slice(0, half)) + '</div>' + papers(tiles.slice(half)) + '</div>' : head + papers(tiles);
  pick.querySelectorAll('.og-m').forEach((b, i) => thumb(b.querySelector('canvas'), MODELS[i]));
}
