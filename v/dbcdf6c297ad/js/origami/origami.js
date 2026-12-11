/* Duogami: origami for any screen, and for a folding phone most of all. It fills the box it is given; the app gives it the whole window, so on the
   iPhone Duo held open the line down the middle lies on the hinge (hinge.js). Across that gap the words, the buttons and the picker's papers keep to
   either side.
   The paper folds along the line down the middle, wherever it lies (game.js). Each step draws its crease as a dashed line; lined up with that line it
   turns green, FOLD! shows, and a fold there is the step's. A fold anywhere else is a free one, and the step waits; a blank sheet has no steps, only
   those, and two buttons of its own: Preview shows it in 3D and gives it back to fold on, Done ends it. The hands and keys that move the paper are in hands.js; the paper never leaves the screen: some of it always stays in sight.
   Two ways to fold. The Fold button, or F or Space; and on the iPhone Duo held open, and only there, the hinge is the button, so Fold is hidden: closing
   the phone folds. Done, a burst of paper bits, and the model opens up in 3D and does its own thing (finish.js).
   Drawing is light on the processor: at most one frame per screen refresh, only while something moves; nothing runs while it is still, and the few
   things that keep moving on their own (a spin, steam, water, a beat) slow to 30 frames a second and stop after half a minute untouched. With reduced
   motion asked for, none of the extra movement plays: no bits, no bounce, no sway.
   Self-contained: it uses nothing of the app around it, so it can become an app of its own.
   mountOrigami(element, { onFinish, onClose, onStep }) → { destroy, test }; onClose given, a × (and Esc) calls it. */
import { MODELS } from './models.js';
import { clamp } from './solid.js';
import { IDLE_MS, frames } from './frames.js';
import { hingeX, measure, stage, watchPhone } from './hinge.js';
import { extent, paperOnTable } from './view.js';
import { deal, folds, newGame, takeBack } from './game.js';
import { drawCrease, drawFlat, drawFold, drawHinge, drawUncreased, dropping, paperOf } from './drawing.js';
import { flatMarks } from './marks.js';
import { finishOf, solidModel } from './finish.js';
import { paperBits } from './bits.js';
import { cardHtml, cueOf, showWord, spoken, tapWord } from './words.js';
import { fillToyBox } from './toybox.js';
import { keyHands, pointerHands } from './hands.js';

const CSS = new URL('./origami.css', import.meta.url).href;
const DEAL_MS = 560;      // a sheet dropping onto the table
const markup = close => '<div class="og"><canvas class="og-c" aria-label="The paper"></canvas>' +
  '<div class="og-card"></div><div class="og-cue" hidden></div><div class="og-quip" hidden></div><p class="og-sr" aria-live="polite"></p>' +
  (close ? '<button type="button" class="og-b og-x" data-og="close" aria-label="Close" title="Close (Esc)">×</button>' : '') +
  '<div class="og-bar"><span><button type="button" class="og-b" data-og="models">Models</button><button type="button" class="og-b" data-og="back" title="Undo (⌘Z)" aria-keyshortcuts="Meta+Z Control+Z">Undo</button>' +
  '<button type="button" class="og-b" data-og="again">Start over</button></span><span><button type="button" class="og-b" data-og="peek" hidden>Preview</button><button type="button" class="og-b" data-og="done" hidden>Done</button>' +
  '<button type="button" class="og-b og-go" data-og="fold" title="Fold (F or Space)" aria-keyshortcuts="F Space">Fold</button></span></div>' +
  '<div class="og-pick" hidden></div><i class="og-probe" aria-hidden="true"></i></div>';
const addStyles = () => {
  if (document.querySelector('link[data-origami]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; l.dataset.origami = ''; document.head.appendChild(l);
};

export function mountOrigami(root, opts = {}) {
  addStyles();
  root.innerHTML = markup(opts.onClose);
  const box = root.firstChild, [cv, card, pick, cue, quip, sr, probe, foldB, backB, peekB, doneB] = ['.og-c', '.og-card', '.og-pick', '.og-cue', '.og-quip', '.og-sr', '.og-probe', '[data-og="fold"]', '[data-og="back"]', '[data-og="peek"]', '[data-og="done"]'].map(s => box.querySelector(s));
  const ctx = cv.getContext('2d'), calmQ = window.matchMedia('(prefers-reduced-motion: reduce)'), calm = () => calmQ.matches;
  const g = newGame(), screen = { W: 0, H: 0, left: 0, dpr: 1, seam: null };
  const touched = () => { g.touchedAt = performance.now(); };

  /* What is still moving, by itself or for a moment, and the frames it asks for. */
  let dealtAt = -1e9;      // when a new sheet was put on the table
  const awake = now => !document.hidden && now - g.touchedAt < IDLE_MS;
  const quick = now => awake(now) && (bits.falling(now) || solid.leaping(now) || (!!g.model && now - dealtAt < DEAL_MS));
  const alive = now => awake(now) && g.done && solid.lively();
  const loop = frames({ quick, alive, held: () => hands.held(), show: (now, ms) => { if (!hands.held()) solid.spin(ms); show(now); } });
  const stop = () => { loop.stop(); g.anim = null; };      // a fold, a snap or a flight still going belongs to what is being left

  /* The words. Where the crease is says one of them, so they are read again wherever the picture is: at each frame, before it is drawn. */
  let said = { text: '', until: 0 };      // what a tap on the finished model said
  const say = () => {      // the card, the buttons and the screen reader, when a step is folded or undone, or a model begun or done
    card.innerHTML = cardHtml(g); sr.textContent = spoken(g);
    if (!g.model) return;      // the picker lies over the buttons
    backB.disabled = !g.history.length; foldB.hidden = g.done || !!g.fresh;      // done, or a fold to crease first: nothing to fold
    peekB.hidden = doneB.hidden = !!g.model.steps.length || (g.done && !g.peek); peekB.disabled = doneB.disabled = !g.history.length; peekB.textContent = g.peek ? 'Fold more' : 'Preview';
  };
  const changed = () => { say(); loop.redraw(); };
  const show = (now = performance.now()) => {
    if (!screen.W) return;
    const at = g.anim || g.fresh ? null : paper.crease();
    showWord(cue, cueOf(g, !!at && at.ok)); showWord(quip, now < said.until ? said.text : '');
    draw(now, at);
  };

  const paper = paperOnTable({ g, screen, loop, calm }), bits = paperBits(ctx), solid = solidModel({ ctx, g, screen, loop, calm, touched });
  const finish = () => {      // a look in 3D is the same, without the paper bits; Done after it finds the solid there
    g.done = true; g.doneAt = performance.now(); g.finish = finishOf(g.model, g.facets); touched();
    if (g.peek) { solid.show(); return; }
    if (!calm()) bits.burst(paper.middle(), paperOf(g.model), performance.now());
    if (!solid.up()) solid.show();
    if (opts.onFinish) opts.onFinish(g.model.id);
  };
  const folding = folds({ g, screen, loop, paper, finish, changed, onStep: opts.onStep });

  /* The picture. at: where the step's crease is (creaseAt), when there is one to fold. */
  const drawPaper = (now, at) => {
    if (g.anim) drawFold(ctx, g.anim, g.view, screen, paperOf(g.model)); else drawFlat(ctx, g.facets, g.view, paperOf(g.model));
    if (g.done) { flatMarks(ctx, g.finish, g.view, now); return; }
    const edge = !g.anim && folding.edge();
    if (edge) drawUncreased(ctx, edge, g.fresh.pressed); else if (at) drawCrease(ctx, at, paper.step(), g.view);
  };
  const draw = (now, at) => {
    const plain = () => { ctx.setTransform(screen.dpr, 0, 0, screen.dpr, 0, 0); ctx.globalAlpha = 1; };
    plain(); ctx.clearRect(0, 0, screen.W, screen.H);
    if (solid.up()) solid.draw(now);
    else {
      drawHinge(ctx, hingeX(screen), screen.H);
      if (!g.model) return;
      const k = calm() ? 1 : clamp((now - dealtAt) / DEAL_MS, 0, 1);
      if (k < 1) dropping(ctx, g.facets, g.view, k);
      drawPaper(now, at); plain();
    }
    bits.draw(now, screen.dpr);
  };

  /* The screen, measured again whenever it changes. The paper keeps its place against the hinge, and a move under way goes to the same place. */
  const spread = () => {      // across a seam, nothing that matters sits in the gap; on the Duo held open the hinge folds, and the Fold button goes
    const { seam } = screen, split = box.classList.contains('og-seam');
    box.classList.toggle('og-duo', !!seam); box.classList.toggle('og-seam', !!seam);
    if (seam) { const x = box.getBoundingClientRect().left; box.style.setProperty('--og-gap-l', (seam.l - x) + 'px'); box.style.setProperty('--og-gap-r', (seam.r - x) + 'px'); }
    if (split !== !!seam && !pick.hidden) fillToyBox(pick, !!seam);
  };
  const resize = () => {
    const { W, H } = screen, hx = W ? hingeX(screen) : 0;
    Object.assign(screen, measure(cv, probe));
    const w = Math.round(screen.W * screen.dpr), h = Math.round(screen.H * screen.dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (W && H) {
      const dx = hingeX(screen) - hx, dy = (screen.H - H) / 2, job = loop.job();
      for (const v of [g.view, ...(job ? job.views : [])]) { v.x += dx; v.y += dy; }
      if (!job) paper.tidy(true);
    }
    spread(); show();
  };

  const clear = () => { stop(); solid.clear(); bits.clear(); };
  const choose = () => { clear(); g.model = null; g.fresh = null; g.done = false; said = { text: '', until: 0 }; pick.hidden = false; changed(); fillToyBox(pick, !!screen.seam); };
  const start = id => {
    clear(); deal(g, MODELS.find(m => m.id === id)); said = { text: '', until: 0 };
    box.style.setProperty('--og-paper', paperOf(g.model).front);
    pick.hidden = true; paper.fit(); dealtAt = performance.now(); touched(); changed();
  };
  const undo = () => { if (g.anim || !g.history.length) return; clear(); takeBack(g); paper.tidy(true); changed(); };
  const tapped = () => {      // the finished model, tapped
    const now = performance.now(), word = tapWord(g.finish.kind);
    if (word) { said = { text: word.text, until: now + word.ms }; loop.later(word.ms + 50); loop.redraw(); }
    if (!calm()) { solid.leap(now); touched(); loop.redraw(); }
  };

  const hands = pointerHands({ cv, box, pick, g, screen, loop, paper, folding, solid, touched, tapped, changed });
  const stopKeys = keyHands({ g, loop, paper, folding, solid, hands, touched, tapped, undo, onClose: opts.onClose });
  const press = { models: choose, again: () => { if (g.model) start(g.model.id); }, back: undo, fold: () => folding.ask('button'), peek: () => { if (g.peek) undo(); else folding.show(true); }, done: () => folding.show(false), close: () => opts.onClose() };
  box.addEventListener('click', e => { const b = e.target.closest('[data-og], [data-og-m]'); if (b) { if (b.dataset.ogM) start(b.dataset.ogM); else press[b.dataset.og](); } });
  box.addEventListener('mousedown', e => { if (e.target.closest('.og-b')) e.preventDefault(); });      // a button clicked keeps no focus, so Space still folds
  const onVisible = () => { if (!document.hidden) loop.redraw(); };
  const ro = new ResizeObserver(resize);
  document.addEventListener('visibilitychange', onVisible); ro.observe(cv);
  resize(); choose();
  const stopPhone = watchPhone({ probe, changed: resize, closed: folding.closed, opened: folding.opened });

  return {
    destroy() { loop.end(); solid.end(); ro.disconnect(); stopKeys(); stopPhone(); document.removeEventListener('visibilitychange', onVisible); root.innerHTML = ''; },
    test: testHooks({ cv, g, screen, loop, paper, folding, solid, hands, say, show, touched, tapped }),
  };
}

/* For the tests: line the crease up as a hand would, and read where things are, on the page. */
function testHooks({ cv, g, screen, loop, paper, folding, solid, hands, say, show, touched, tapped }) {
  const onPage = p => { const r = cv.getBoundingClientRect(); return [r.left + p[0], r.top + p[1]]; };
  const nudge = (dx, dr = 0) => { g.view.x += dx; g.view.r += dr; say(); show(); };
  return {
    nudge,
    align() { const l = paper.crease(); if (!l) return; g.view.r += l.lean * Math.PI / 180; nudge(-paper.crease().off); },
    state: () => ({ model: g.model && g.model.id, step: g.step, done: g.done, peek: g.peek, facets: g.facets.length, lined: !!(paper.crease() || {}).ok, busy: !!loop.job(), view3: solid.up(), spinning: solid.spinning(), looping: loop.waiting(), crease: !!g.fresh, free: !!(g.fresh && g.fresh.free), duo: !!screen.seam, look: hands.look() }),
    paper() {      // its box, its middle, its turn and size
      if (!g.facets.length) return null;
      const [l, r, t, b] = extent(g.view, g.facets), [x0, y0] = onPage([l, t]), [x1, y1] = onPage([r, b]);
      return { x0, x1, y0, y1, mid: onPage(paper.middle()), r: g.view.r, s: g.view.s };
    },
    edge: () => { const e = folding.edge(); return e ? e.map(onPage) : null; },      // the fold to crease
    crease: () => { const l = paper.crease(); return l ? [l.a, l.b].map(onPage) : null; },      // the step's crease
    hinge: () => ({ x: hingeX(screen), page: hingeX(screen) + screen.left, seam: screen.seam, duo: !!screen.seam, stage: stage(screen) + screen.left }),      // where the crease goes, in the canvas and on the page
    turn(dyaw, dpitch, zoom) { if (!solid.up()) return; solid.turn(dyaw || 0, dpitch || 0, zoom || 1); solid.hold(); touched(); show(); },
    idle() { g.touchedAt = -IDLE_MS; },      // as if untouched for half a minute
    fold: why => folding.ask(why || 'key'),      // as F would, on any screen
    tap() { if (solid.up()) tapped(); },      // a tap on the finished model
    models: () => MODELS.map(m => m.id),
  };
}
