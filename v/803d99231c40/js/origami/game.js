/* The game as it stands, and its folds. The paper folds where the line down the middle is, wherever it lies, as paper would, whoever asks (the Fold
   button, F, Space, the phone closed): with the step's crease lined up, the step's fold; anywhere else a free fold, and the step waits. A fold the phone
   made must then be creased, a finger slid along it; the phone opened again first, the paper springs back open. Any other fold stays. */
import { apply, crossAll, fold, freeFold, stepOn, unfolded } from './folding.js';
import { back, swing } from './frames.js';
import { hingeX } from './hinge.js';
import { toPaper, toScreen } from './view.js';

const FOLD_MS = 650, TWICE_MS = 900;      // TWICE: the hinge is read twice (its posture, then the screen), and folds once
export const CREASED = 0.6;      // how much of a fold a finger slides along to crease it

export const newGame = () => ({
  model: null, step: 0, facets: [], history: [], view: { x: 0, y: 0, r: 0, s: 1 },      // history: what there was before each fold, to undo to
  anim: null,      // a fold on its way over: { res, t, kind }, res what fold() gave, t how far over
  fresh: null,      // a fold the phone made, not yet creased: { res, kind, free, pressed }; free: a free fold; pressed: how much of it a finger has slid along, { lo, hi }
  done: false, peek: false, doneAt: 0, finish: null, touchedAt: 0,      // peek: a blank sheet only looked at in 3D, to be folded on; finish: what the model does, once done (finishOf); touchedAt: when a hand or a key last did something
});
/* A model's sheet, unfolded. */
export const deal = (g, model) => Object.assign(g, { model, step: 0, facets: unfolded(model), history: [], anim: null, fresh: null, done: false, peek: false });
/* Back to before the last fold, or to the folding a look in 3D, or a blank sheet's Done, left. */
export const takeBack = g => { const { facets, view, step } = g.history.pop(); Object.assign(g, { facets, view, step, anim: null, fresh: null, done: false, peek: false }); };

/* finish(): folded to the end; changed(): the words say something else now; onStep(step, why): a step is folded. */
export function folds({ g, screen, loop, paper, finish, changed, onStep }) {
  let lastFold = 0, shut = false;      // shut: the phone is closed
  const remember = () => g.history.push({ facets: g.facets, view: { ...g.view }, step: g.step });
  const turnOver = (ms, res, kind, how, then) => loop.run(ms, t => { g.anim = { res, kind, t: how(t) }; }, () => { g.anim = null; then(); }, { folds: true });
  const uncreased = (res, kind, free) => { g.fresh = { res, kind, free, pressed: null }; if (!shut) setTimeout(springOpen); };      // the phone open again already: it springs back at once
  const ended = () => g.step >= g.model.steps.length;      // asked after a step's fold: a free one never ends a model

  /* The step is folded, and with it any next one whose layers came along and left it nothing to fold. */
  const stepped = more => { const { steps } = g.model; do g.step++; while (more && !ended() && !stepOn(g.facets, steps[g.step])); };
  const make = (st, why, phone) => {
    const before = g.facets, i = g.step, res = fold(before, st, i);
    remember();
    turnOver(FOLD_MS, res, st.kind, t => !st.unfold ? swing(t) : t < 0.5 ? swing(t * 2) : swing(2 - t * 2), () => {
      g.facets = apply(before, st, i); stepped(res.more);
      if (phone && !st.unfold) uncreased(res, st.kind, false); else if (ended()) finish();
      changed(); if (onStep) onStep(g.step, why);
      paper.tidy();      // all of it in sight: on a phone, and on the outer screen to crease
    });
  };
  /* Along the hinge, every layer; of two parts alike the step's turns over, or the right one. False when the hinge misses the paper. */
  const makeFree = (st, phone) => {
    const i = g.model.steps.length ? g.step - 0.5 : g.history.length + 0.5;      // a blank sheet's folds are numbered as they come, so each can open by itself
    const hx = hingeX(screen), at = (x, y) => toPaper(g.view, [x, y]);
    const res = freeFold(g.facets, [at(hx, 0), at(hx, 1)], st ? st.move : at(hx + 1, 0), i);
    if (!res) return false;
    remember();
    turnOver(FOLD_MS, res, 'valley', swing, () => { g.facets = res.all; if (phone) uncreased(res, 'valley', true); changed(); paper.tidy(); });
    return true;
  };
  /* Creased, or pressed flat by the next fold: the fold stays. */
  const settle = () => { if (!g.fresh) return; const { free } = g.fresh; g.fresh = null; if (!free && ended()) finish(); changed(); };
  /* A finger on the uncreased fold, t of the way along it (0 to 1), or off it (null), where creasing starts over. True once that creased it. */
  const press = t => {
    const was = g.fresh.pressed, now = g.fresh.pressed = t == null ? null : was ? { lo: Math.min(was.lo, t), hi: Math.max(was.hi, t) } : { lo: t, hi: t };
    if (!now || now.hi - now.lo < CREASED) return false;
    settle();
    return true;
  };
  const lift = () => { if (g.fresh) g.fresh.pressed = null; };      // the finger is up: creasing starts over
  const springOpen = () => {
    if (!g.fresh || g.anim) return;
    const { res, kind } = g.fresh, { facets, step } = g.history[g.history.length - 1];
    g.fresh = null;
    turnOver(FOLD_MS * 0.8, res, kind, t => 1 - back(t) * 0.97 - 0.03 * t, () => { g.history.pop(); Object.assign(g, { facets, step }); changed(); paper.tidy(); });      // a little past flat and back
  };
  const ask = why => {      // why: 'button' and 'key', or the phone's 'hinge' and 'closed'; false when nothing folds
    const phone = why === 'hinge' || why === 'closed', job = loop.job();
    if (g.anim || (job && job.folds) || (phone && (g.fresh || Date.now() - lastFold < TWICE_MS))) return false;      // one fold at a time
    settle();      // Fold asked for while the last fold is uncreased presses that one flat first
    if (!g.model || g.done) return false;
    const st = paper.step(), lined = !!st && paper.crease().ok;
    if (!lined && !makeFree(st, phone)) return false;
    if (lined) paper.snap(() => make(st, why, phone), true);
    lastFold = Date.now();
    return true;
  };
  /* A blank sheet is done when the hand says so. Seen in 3D first (peek), it can be folded on; either is undone as a fold is. False with nothing folded. */
  const show = peek => {
    if (g.peek && !peek) { g.peek = false; finish(); changed(); return true; }
    const job = loop.job();
    if (!g.model || g.model.steps.length || g.done || g.anim || (job && job.folds) || !g.history.length) return false;
    settle(); remember(); g.peek = peek; finish(); changed();
    return true;
  };
  return {
    ask, settle, press, lift, show,
    edge: () => { const e = g.fresh && crossAll(g.facets, g.fresh.res.line); return e ? e.map(q => toScreen(g.view, q)) : null; },      // where the uncreased fold lies on the screen
    closed(why) { shut = true; ask(why); },
    opened() { shut = false; springOpen(); },
  };
}
