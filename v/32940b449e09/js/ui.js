/* The building blocks of every page: drop-downs, text boxes, folds, figures and bars, page titles, the add and edit buttons, the foot of a form. */
import { esc, view } from './html.js';
import { CW, S, W, acts, changes } from './state.js';
import { render } from './render.js';
/* ---------- small renderers ---------- */
export function options(list, cur, blank) {
  let h = blank == null ? '' : '<option value="">' + esc(blank) + '</option>';
  for (const v of list) h += '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>';
  if (cur && !list.includes(cur)) h += '<option selected>' + esc(cur) + '</option>';
  return h;
}
/* A picker is a real drop-down with its current value written over it as ordinary text, so a long name wraps onto a second line instead of being cut. */
export const pick = (select, shown, cls, name) => '<span class="pick' + (cls ? ' ' + cls : '') + '">' + (name ? '<span class="pn" aria-hidden="true">' + esc(name) + '</span>' : '') + select + '<span class="pv" aria-hidden="true">' + esc(shown) + '</span></span>';
/** A drop-down that saves its row's field as it is changed.
 * @param {{ ctx: string, c: string, id: string, f: string, list: string[], cur?: string, blank?: string, label: string, extra?: string, name?: string }} o
 *   ctx: where on the page it is drawn, so ids stay apart · c, id, f: the row and its field · blank: what no value says · extra: more attributes ·
 *   name: written before the value, for a row that has several pickers */
export function sel({ ctx, c, id, f, list, cur, blank, label, extra, name }) {
  if (name && (!blank || blank === name)) blank = 'Not set';      // never "Recipe Recipe"
  return pick('<select id="' + esc(ctx + '-' + id + '-' + f) + '" class="s" data-c="' + esc(c) + '" data-id="' + esc(id) + '" data-f="' + esc(f) + '" data-v="' + esc(cur || '') + '" aria-label="' + esc(label) + '"' +
    (extra || '') + (CW() ? '' : ' disabled') + '>' + options(list, cur || '', blank) + '</select>', cur || blank || '', '', name);
}
/* A one-line text box that grows downward when its text is longer than the line. Text that already holds line breaks keeps them: its box is an ordinary one. */
export const line = (attrs, v) => '<textarea rows="1"' + (/[\r\n]/.test(String(v == null ? '' : v)) ? '' : ' class="line"') + attrs + '>' + esc(v == null ? '' : v) + '</textarea>';
/* A box that opens in place; one open at a time per view. */
export function fold(key, n, title, bodyFn, always) {      // always: it opens even when its count is nothing (a list in Settings)
  const open = S.ui.fold === key;
  return '<section class="box' + (n || always ? '' : ' zero') + '" id="fold-' + esc(key) + '"><button type="button" class="fh" data-act="fold" data-k="' + esc(key) + '" aria-expanded="' + open + '"><b>' + esc(n) + '</b><span>' + esc(title) + '</span><small>' + (open ? 'Hide' : n || always ? 'Show' : '') + '</small></button>' + (open ? '<div class="fb">' + bodyFn() + '</div>' : '') + '</section>';
}
/* Figures and bars for the views that add things up. Every bar sits beside its numbers, so nothing is read from colour or from hovering alone. */
export const kpis = list => '<div class="kpis">' + list.filter(Boolean).map(([label, value, sub]) => '<div class="kpi"><span class="kl">' + esc(label) + '</span><b>' + esc(value) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>').join('') + '</div>';
/* Progress: done, under way, and the rest, as one thin bar. The same two steps of one colour everywhere, so darker always means further along. */
export function progress(done, doing, total, what, word) {
  const rest = Math.max(0, total - done - doing), part = (cls, n) => n ? '<i class="' + cls + '" style="flex:' + n + '"></i>' : '';
  const say = (what ? what + ': ' : '') + (total ? done + ' ' + (word || W().done) + ', ' + doing + ' under way, ' + rest + ' not started' : 'Nothing yet');
  return '<span class="pb" role="img" aria-label="' + esc(say) + '" data-tip="' + esc(say) + '">' + (total ? part('p2', done) + part('p1', doing) + part('p0', rest) : '<i class="p0 grow"></i>') + '</span>';
}
export const legend = (a, b, c) => '<p class="legend"><span><i class="p2"></i>' + esc(a) + '</span><span><i class="p1"></i>' + esc(b) + '</span><span><i class="p0"></i>' + esc(c) + '</span></p>';
/* How much, against the largest in the same list. */
export const amountBar = (n, max, say) => !n ? '' : '<span class="mb" role="img" aria-label="' + esc(say) + '" data-tip="' + esc(say) + '"><i style="width:' + (max > 0 ? Math.max(n > 0 ? 1.5 : 0, 100 * n / max) : 0) + '%"></i></span>';
/* Each cell carries its column's name: in a narrow space the table becomes a stack of rows and every figure keeps its label. */
export const meter = (head, rows, cls) => '<div class="scroll"><table class="meter' + (cls ? ' ' + cls : '') + '"><thead><tr>' + head.map((h, i) => '<th' + (i > 1 ? ' class="r"' : '') + '>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(r => '<tr>' + r.map((c, i) => '<td' + (i === 1 ? ' class="viz"' : i > 1 ? ' class="r"' : '') + (i > 1 && c !== '' ? ' data-th="' + esc(head[i]) + '"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
/* A ⋯ button that opens a short menu of the actions a page uses now and then (print, download), so the page itself stays simple. */
export const moreMenu = items => '<details class="mm"><summary class="btn" aria-label="More actions" title="More actions">⋯</summary><div class="mm-pop">' + items + '</div></details>';
/* One way to add, change and delete, on every page:
   the page's title with ＋ New … on its right, which opens a short form under the title; Edit on every row, which opens the row's form;
   and at the foot of every form, Delete on the left and Done on the right. Changes save as they are typed. */
export const head = (title, o = {}) => '<header class="vh">' + (o.up ? '<a class="up" href="' + href(o.up) + '">' + esc(o.upName || 'Overview') + '</a>' : '') + (o.dot || '') + '<h2' + (o.small ? ' class="h2s"' : '') + '>' + title + '</h2>' + (o.note ? '<span class="vh-n">' + o.note + '</span>' : '') +
  (o.actions ? '<span class="vh-a">' + o.actions + '</span>' : '') + '</header>';
export const newBtn = (key, label) => !CW() ? '' : '<button type="button" class="btn pri new" data-act="new" data-k="' + esc(key) + '" aria-expanded="' + (S.ui.new === key) + '">' + esc(label) + '</button>';
export const newForm = (key, act, inner, attrs, label) => !CW() || S.ui.new !== key ? '' : '<form class="nf" data-act="' + act + '"' + (attrs || '') + '>' + inner +
  '<span class="nf-b"><button type="button" class="btn" data-act="new" data-k="' + esc(key) + '">Cancel</button><button class="btn pri" type="submit">' + esc(label || 'Add') + '</button></span></form>';
acts.new = d => {
  S.ui.new = S.ui.new === d.k ? null : d.k;
  S.confirm = null;
  if (S.ui.new) { render(); const f = document.querySelector('form.nf input:not([type=hidden]),form.nf textarea'); if (f) f.focus(); return false; }
};
export const editBtn = (k, name, label) => !CW() ? '' : '<button type="button" class="eb' + (label ? ' btn' : '') + '" data-act="edit" data-k="' + esc(k) + '" aria-expanded="' + (S.edit === k) + '" aria-label="' + esc((S.edit === k ? 'Done with ' : 'Edit ') + name) + '">' + (S.edit === k ? 'Done' : label || 'Edit') + '</button>';      // label: on a page's title row, what is edited (Edit day, Edit table)
/* The foot of a form. del: the Delete button, or the question it asks first. */
export const formEnd = (k, del) => '<div class="wide fe">' + (del || '') + '<button type="button" class="btn pri" data-act="edit" data-k="' + esc(k) + '">Done</button></div>';
export const delBtn = (attrs, label) => !CW() ? '' : '<button type="button" class="btn danger"' + attrs + '>' + esc(label) + '</button>';
export const askDel = (question, yesAttrs) => '<span class="ask"><span class="bad">' + esc(question) + '</span><button type="button" class="btn danger"' + yesAttrs + '>Delete</button><button type="button" class="btn" data-act="cancel-confirm">Cancel</button></span>';
export const count = n => '<span class="n">' + n + '</span>';      // a count beside a name
export const tag = (html, bad) => '<span class="tag' + (bad ? ' none' : '') + '">' + html + '</span>';      // who leads a row, in a pill; red when nobody
/* Forms show what a row needs most; the rest waits behind More details, so a form starts short.
   Opening it opens it on every form until it is closed again. */
export const moreFields = inner => !inner ? '' : (S.ui.moreDetails ? inner : '') + '<div class="wide"><button type="button" class="lnk mf-t" data-act="more-details" aria-expanded="' + !!S.ui.moreDetails + '">' + (S.ui.moreDetails ? 'Fewer details' : 'More details') + '</button></div>';
acts['more-details'] = () => { S.ui.moreDetails = !S.ui.moreDetails; };
/* A switch between a few choices. With many, a narrow column shows it as one drop-down instead of rows of buttons. */
export const seg = (act, list, cur) => '<div class="seg' + (list.length > 4 ? ' many' : '') + '">' + list.map(([v, label, n]) => '<button type="button" data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + (cur === v) + '">' + esc(label) + (n != null ? count(esc(String(n))) : '') + '</button>').join('') + '</div>' +
  (list.length > 4 ? '<select class="segsel" data-act="seg-pick" data-a="' + act + '" aria-label="Show">' + list.map(([v, label, n]) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(label + (n != null ? ' (' + n + ')' : '')) + '</option>').join('') + '</select>' : '');
changes['seg-pick'] = (d, t) => { const fn = acts[d.a]; return fn ? fn({ v: t.value }, t) : false; };
export const href = (view, arg) => '#/' + S.plan + (view && view !== 'overview' ? '/' + view + (arg ? '/' + encodeURIComponent(arg) : '') : '');
/* A row of another event, as a link that opens that event at the row. */
export const far = (plan, c, id, label) => '<a class="lnk" href="#/' + esc(plan) + '/go/' + c + '/' + encodeURIComponent(id) + '">' + esc(label) + '</a>';
export function download(filename, text, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' })); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
acts.edit = d => { S.edit = S.edit === d.k ? null : d.k; S.confirm = null; S.ui.new = null; };
acts.fold = d => { S.ui.fold = S.ui.fold === d.k ? null : d.k; };
acts.ui = d => { S.ui[d.k] = d.v === undefined ? !S.ui[d.k] : d.v; };
acts['cancel-confirm'] = () => { S.confirm = null; };
