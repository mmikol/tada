/* The words on the screen: the model and its step in a corner, the one big word up top, what a finished model says when tapped; and what a screen
   reader hears, where each step is said in full. */
const CREASE = 'Slide a finger along the fold to crease it, or open the phone and it springs back.';
const ANYWHERE = 'A blank sheet. It folds wherever the line down the middle is.';
const FORTUNES = ['You will fold something wonderful.', 'A surprise is on its way.', 'Someone is glad you are here.', 'Today is a good day for cake.',
  'You will laugh before bedtime.', 'A paper plane will find you.', 'Your next idea is a good one.', 'Somebody will hug you soon.'];

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* A word put on the screen, popping in, or taken off it (''). The same word again changes nothing. */
export const showWord = (node, text) => {
  if (node.textContent === text) return;
  node.textContent = text; node.hidden = !text; node.classList.remove('pop');
  if (text) { void node.offsetWidth; node.classList.add('pop'); }
};
/* The one word on the screen: lined up, fold; folded by the phone, crease. The steps themselves are not written there: the crease's line and the word say
   enough, and a finished model needs none. */
export const cueOf = ({ fresh, anim }, lined) => fresh && !anim ? 'Crease!' : lined ? 'FOLD!' : '';
/* What a finished model says when tapped, and for how long: a frog's ribbit, a fortune teller's fortune; null for the others, which say nothing. */
export const tapWord = kind => kind === 'fortune' ? { text: FORTUNES[Math.floor(Math.random() * FORTUNES.length)], ms: 4200 } : kind === 'hop' ? { text: 'Ribbit!', ms: 1200 } : null;

export const cardHtml = ({ model, step, done }) => !model ? '' : '<p class="og-k"><i class="og-sw" aria-hidden="true"></i>' + esc(model.name) + (done || !model.steps.length ? '' : ' <span class="og-of">' + Math.min(step + 1, model.steps.length) + '/' + model.steps.length + '</span>') + '</p>';
export const spoken = ({ model, step, done, fresh }) => !model ? '' : done ? model.done : fresh ? CREASE : !model.steps.length ? ANYWHERE : 'Step ' + (step + 1) + ' of ' + model.steps.length + '. ' + model.steps[step].text;
