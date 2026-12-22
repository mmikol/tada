/* The stack of controls above the assistant's button (app.css): ⋯ with what a page does now and then, Edit, Delete, Undo, Redo and +, the same on every page,
   dim where a page has no use for one. A page's own are in its head (ui.js head()), marked for what they are and not shown; each in the stack
   presses the one it stands for. While a form is open, what ends it stands over them. Wired by shell.js. */
import { $, data, esc, view } from '../base/html.js';
import { CW, S, hooks } from '../base/state.js';
import { today } from '../base/format.js';
import { STILL, setHTML } from '../draw/motion.js';
import { redoLast, undoLast } from '../edit/write.js';

const pageNew = () => view().querySelector('[data-for=add]>*'), pageEdit = () => view().querySelector('[data-for=edit]>*');
const pageDel = () => view().querySelector('[data-for=del]>*');
const others = () => [...view().querySelectorAll('[data-for]>*')].filter(x => x !== pageNew() && x !== pageEdit() && x !== pageDel());      // a person's own, too, under the page's
const addBox = () => view().querySelector('[data-act=list-add][data-d="' + today() + '"] .ga-n') || view().querySelector('#ms-what,:is(.add-row,.ladd,.ln-add) input:not([type=hidden],.ga-x)');      // Add a row, on a page that names no New of its own; on the Run of show, today's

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
/* Delete: with a form open it deletes what is open (its foot's Delete, which may ask first); on a person's page, the person. On a page of rows it turns
   deleting on until it is pressed again, or Edit is, or another page is opened: each row shows a bin (ui.js rmBtn, a sheet's own ×), which deletes it at
   once, with Undo. Edit has nothing to do with it, nor with adding. */
const deleting = () => CW() && !S.edit && S.ui.del === location.hash;
export function stopDeleting() { const on = deleting(); S.ui.del = ''; if (on) draw(); return on; }
function pressDel() {
  const one = foot() ? endOf('bin') : pageDel();
  if (one) { one.click(); return; }
  if (stopDeleting()) return;
  if (pageEdit()?.getAttribute('aria-pressed') === 'true') pageEdit().click();
  S.ui.del = location.hash;
  draw();
}
function drawDel() {
  if (S.ui.del !== location.hash) S.ui.del = '';
  const on = deleting(), b = $('#del'), one = foot() ? endOf('bin') : pageDel(), say = one ? one.textContent : on ? 'Done deleting' : 'Delete';
  document.body.classList.toggle('deleting', on);
  b.hidden = !CW();
  b.disabled = !(one || (!foot() && view().querySelector('.rm,.lx')));
  b.title = say;
  b.setAttribute('aria-label', say);
  b.setAttribute('aria-pressed', String(on));
}
function draw() {
  drawDel();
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
  stopDeleting();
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
   Its foot's buttons (ui.js formEnd), in reach wherever the form is scrolled to: Archive, Duplicate, then Done nearest the thumb; its Delete is the stack's.
   What one of them asks first is asked beside them; each control there presses the one it is drawn from. */
const ENDS = ['archive', 'dup', 'done'], CONTROLS = 'button,input';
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
  $('#del').addEventListener('click', pressDel);
  $('#new').addEventListener('click', pressNew);
  $('#more').addEventListener('click', ev => others()[[...$('#more').lastElementChild.children].indexOf(ev.target)]?.click());
  $('#undo').addEventListener('click', undoLast);
  $('#redo').addEventListener('click', redoLast);
}
