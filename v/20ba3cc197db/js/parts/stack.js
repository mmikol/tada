/* The stack of controls above the assistant's button (app.css): ⋯ with what a page does now and then, Edit, Undo, Redo and +, the same on every page,
   dim where a page has no use for one. A page's own are in its head (ui.js head()), marked for what they are and not shown; each in the stack
   presses the one it stands for. While a form is open, what ends it stands over them. Wired by shell.js. */
import { $, data, esc, view } from '../base/html.js';
import { S, hooks } from '../base/state.js';
import { STILL, setHTML } from '../draw/motion.js';
import { redoLast, undoLast } from '../edit/write.js';

const pageNew = () => view().querySelector('[data-for=add]>*'), pageEdit = () => view().querySelector('[data-for=edit]>*');
const others = () => [...view().querySelectorAll('[data-for]>*')].filter(x => x !== pageNew() && x !== pageEdit());      // a person's own, too, under the page's
const addBox = () => view().querySelector('#ms-what,:is(.add-row,.ladd,.ln-add) input:not([type=hidden],.ga-x)');      // Add a row, on a page that names no New of its own

/* What ⋯ holds. Of two that read the same the second says whose it is: a person's own Print, under the page's, is Print - Ana. */
function menuWords() {
  const said = others().map(n => n.textContent);
  return others().map((n, i) => said.indexOf(said[i]) === i ? said[i] : said[i] + ' - ' + n.closest('.vh').querySelector('h2').textContent);
}
function standIn(b, n, label) {
  b.hidden = S.screen === 'plan' ? S.role !== 'edit' : !n;
  b.disabled = !n;
  b.title = label;
  b.setAttribute('aria-label', n?.getAttribute('aria-label') || label);
  b.setAttribute('aria-pressed', String(n?.getAttribute('aria-pressed') === 'true' || n?.getAttribute('aria-expanded') === 'true'));
}
function draw() {
  const n = pageNew(), e = pageEdit(), words = menuWords(), more = $('#more'), pop = more.lastElementChild;
  standIn($('#edit'), e, e ? e.textContent : 'Edit');
  standIn($('#new'), n || addBox(), n ? n.textContent : 'Add');
  $('#new').dataset.k = n ? n.dataset.k : '';
  more.inert = !words.length;
  if (words.join('\n') === [...pop.children].map(x => x.textContent).join('\n')) return;
  more.open = false;
  pop.replaceChildren(...words.map(textContent => Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent })));
}
const toTop = () => window.scrollTo({ top: 0, behavior: STILL.matches ? 'auto' : 'smooth' });
function pressEdit() {
  const n = pageEdit();
  n?.click();
  if (n?.dataset.act === 'edit' && S.edit) toTop();      // its form opens at the top of the page
}
function pressNew() {
  const n = pageNew();
  n?.click();
  const box = n ? null : addBox(), to = box || view().querySelector('.newev input:not([type=hidden],[type=file]),form.nf input:not([type=hidden]),form.nf textarea');
  if (!to) return;
  if (box) box.scrollIntoView({ block: 'center', behavior: STILL.matches ? 'auto' : 'smooth' }); else toTop();
  to.focus({ preventScroll: true });
}
/* ---------- the open form ----------
   Its foot's buttons (ui.js formEnd), in reach wherever the form is scrolled to: Delete, or Archive, then Duplicate, then Done nearest the thumb. What one of
   them asks first is asked beside them; each control there presses the one it is drawn from. */
const ENDS = ['bin', 'archive', 'dup', 'done'], CONTROLS = 'button,input';
const doneOf = f => f.querySelector(':scope>[data-ic=done]');
const foot = () => [...view().querySelectorAll('.fe')].find(f => doneOf(f).dataset.k === S.edit), endOf = ic => foot().querySelector(':scope>[data-ic="' + ic + '"]');
const end = b => '<button type="button" class="btn sm"' + data({ end: b.dataset.ic }) + ' aria-label="' + esc(b.textContent) + '" title="' + esc(b.textContent) + '"><span class="ni ni-' + b.dataset.ic + '" aria-hidden="true"></span></button>';
function drawEnds() {
  const f = foot(), ask = f && f.querySelector('.ask'), asked = ask ? ask.cloneNode(true) : null;
  if (asked) for (const n of asked.querySelectorAll('[id]')) n.removeAttribute('id');
  setHTML($('#ends').firstElementChild, f ? ENDS.map(endOf).filter(Boolean).map(end).join('') : '');
  setHTML($('#ask'), asked ? asked.innerHTML : '');
  $('#ends').hidden = !f; $('#ask').hidden = !ask;
}
function pressEnd(ev) {
  const b = ev.target.closest('[data-end]'), f = foot();
  if (!b || !f) return;
  const row = f.closest('tr') ? f.closest('tr').previousElementSibling : f.closest('[id]:not(#view)');
  endOf(b.dataset.end).click();
  if (b.dataset.end === 'done' && row) setTimeout(() => {      // the form has closed up by now: a row it left above the window is brought back
    const r = row.getBoundingClientRect();
    if (row.isConnected && (r.top < 56 || r.top > window.innerHeight - 80)) row.scrollIntoView({ block: 'center', behavior: STILL.matches ? 'auto' : 'smooth' });
  }, 260);
}
function answer(ev) {
  const n = ev.target.closest(CONTROLS);
  if (n) foot().querySelectorAll('.ask :is(' + CONTROLS + ')')[[...$('#ask').querySelectorAll(CONTROLS)].indexOf(n)].click();
}
export function mountStack() {
  hooks.drawn.push(draw, drawEnds);
  $('#ends').addEventListener('click', pressEnd);
  $('#ask').addEventListener('click', answer);
  new ResizeObserver(([e]) => { $('.bar').style.setProperty('--stack-h', e.target.offsetHeight + 'px'); }).observe($('.bar-b'));      // what ends a form stands on the stack, however tall that is (app.css)
  $('#edit').addEventListener('click', pressEdit);
  $('#new').addEventListener('click', pressNew);
  $('#more').addEventListener('click', ev => others()[[...$('#more').lastElementChild.children].indexOf(ev.target)]?.click());
  $('#undo').addEventListener('click', undoLast);
  $('#redo').addEventListener('click', redoLast);
}
