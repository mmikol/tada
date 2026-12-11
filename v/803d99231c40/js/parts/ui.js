/* The building blocks of every page: drop-downs, text boxes, folds, figures and bars, page titles, the add and edit buttons, the foot of a form. */
import { data, esc } from '../base/html.js';
import { CW, S, W, acts, changes } from '../base/state.js';
import { render } from '../draw/render.js';
import { toast } from '../draw/notice.js';
/* ---------- small renderers ---------- */
/* A drop-down's choices: each a word that is its own value, or a pair [value, label]. The current value is chosen, and added when it is not one of them. */
export function options(list, cur, blank) {
  let h = blank == null ? '' : '<option value="">' + esc(blank) + '</option>';
  for (const v of list) h += Array.isArray(v) ? '<option value="' + esc(v[0]) + '"' + (v[0] === cur ? ' selected' : '') + '>' + esc(v[1]) + '</option>' : '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>';
  if (cur && !list.some(v => (Array.isArray(v) ? v[0] : v) === cur)) h += '<option selected>' + esc(cur) + '</option>';
  return h;
}
/* A picker is a real drop-down with its current value written over it as ordinary text, so a long name wraps onto a second line instead of being cut. */
export const pick = (select, shown, cls, name) => '<span class="pick' + (cls ? ' ' + cls : '') + '">' + (name ? '<span class="pn" aria-hidden="true">' + esc(name) + '</span>' : '') + select + '<span class="pv" aria-hidden="true">' + esc(shown) + '</span></span>';
/** A picker whose choices say what is shown. attrs: what the <select> carries; blank: what its empty choice says; name: a word written before it.
 *  @param {string} attrs  @param {(string|[string, string])[]} list  each choice, or its value and what it says  @param {string} cur
 *  @param {{ blank?: string, cls?: string, name?: string }} [o]  @returns {string} */
export function picker(attrs, list, cur, { blank, cls = 'framed who', name } = {}) {
  const at = list.find(v => (Array.isArray(v) ? v[0] : v) === cur), shown = Array.isArray(at) ? at[1] : at;
  return pick('<select class="s"' + attrs + '>' + options(list, cur, blank) + '</select>', shown || cur || blank || '', cls, name);
}
/* A one-line text box that grows downward when its text is longer than the line. Text that already holds line breaks keeps them: its box is an ordinary one. */
export const line = (attrs, v) => '<textarea rows="1"' + (/[\r\n]/.test(String(v == null ? '' : v)) ? '' : ' class="line"') + attrs + '>' + esc(v == null ? '' : v) + '</textarea>';
/* A box that opens in place; one open at a time per view. title is text; bodyFn() answers its markup. */
export function fold(key, n, title, bodyFn, always) {      // always: it opens even when its count is nothing (a list in Settings)
  const open = S.ui.fold === key;
  return '<section class="box' + (n || always ? '' : ' zero') + '" id="fold-' + esc(key) + '"><button type="button" class="fh"' + data({ act: 'fold', k: key }) + ' aria-expanded="' + open + '"><b>' + esc(n) + '</b><span>' + esc(title) + '</span><small>' + (open ? 'Hide' : n || always ? 'Show' : '') + '</small></button>' + (open ? '<div class="fb">' + bodyFn() + '</div>' : '') + '</section>';
}
/* Figures and bars for the views that add things up. Every bar sits beside its numbers, so nothing is read from colour or from hovering alone. */
/* Money figures (secret) are blurred until the eye beside their name, or the blur itself, is pressed (and a sheet's money coming in, tables.js);
   the eye pressed again they blur. One eye for all of them, hidden again each time the app is opened: it is kept nowhere. */
export const privacy = { shown: false };      // money is blurred until an eye is pressed
const EYE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
export const moneyEye = (cls = '') => '<button type="button" class="eye' + (cls ? ' ' + cls : '') + '" data-act="money-eye" aria-pressed="' + privacy.shown + '" aria-label="' + (privacy.shown ? 'Hide' : 'Show') + ' the money" title="' + (privacy.shown ? 'Hide' : 'Show') + ' the money">' + EYE + (privacy.shown ? '' : '<path d="M3 3l18 18"/>') + '</svg></button>';
acts['money-eye'] = () => { privacy.shown = !privacy.shown; };
/* A figure under the blur is pressed to show it, as its eye is: what it carries until then. */
export const unblurs = secret => secret && !privacy.shown ? data({ act: 'money-eye' }) : '';
/* A row's small print: its parts side by side, set apart by space alone, never by a dot or a dash between them. Each part is HTML already. */
export const bits = list => '<span class="ctx bits">' + list.filter(Boolean).map(x => '<span>' + x + '</span>').join('') + '</span>';
/* A figure: its name in one word, and an ⓘ that says what it counts, on hover or focus and, on a touch screen, on a tap. */
const INFO = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="4.9" r="0.95" fill="currentColor"/><path d="M8 7.2v4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const info = (label, text) => text ? '<span class="kinfo" role="img" tabindex="0" aria-label="' + esc(label + ': ' + text) + '"' + data({ tip: text, act: 'kinfo' }) + '>' + INFO + '</span>' : '';
acts.kinfo = (d, t) => { if (matchMedia('(hover: none)').matches) toast(d.tip); return false; };      // a tap on a touch screen, where there is no hover
/* Figures side by side, each { label, value, sub (a line under it), more, secret, about }. One that has more behind it (more: { act, k, on }) is a
   button, which opens it; secret: money, blurred; about: what its info icon says. One that is a share has a ring that fills to it (app.css), and is full: all of it done, the ring a seal. Its sign is set a little smaller. */
export const kpis = list => '<div class="kpis">' + list.filter(Boolean).map(({ label, value, sub, more, secret, about }) => {
  const pc = !secret && /^(\d{1,3})%$/.exec(String(value)), p = pc ? Math.min(100, +pc[1]) : 0, full = pc && p === 100 ? ' full' : '';
  const shown = pc ? esc(pc[1]) + '<span class="kpc">%</span>' : esc(value), ring = pc ? '<i class="kr" style="--kp:' + p + '" aria-hidden="true"></i>' : '';
  const hid = secret && !privacy.shown, inner = '<span class="kl">' + esc(label) + info(label, about) + (secret ? moneyEye() : '') + '</span><b' + (hid ? ' aria-hidden="true"' : '') + '>' + shown + '</b>' + (sub ? '<small' + (hid ? ' aria-hidden="true"' : '') + '>' + esc(sub) + '</small>' : '') + ring;
  return more ? '<button type="button" class="kpi kpi-b' + full + '"' + data({ act: more.act, k: more.k }) + ' aria-expanded="' + !!more.on + '">' + inner + '</button>' : '<div class="kpi' + full + (secret ? ' kpi-s' + (hid ? ' hid' : '') : '') + '"' + unblurs(secret) + '>' + inner + '</div>';
}).join('') + '</div>';
/* Progress: done, under way, and the rest, as one thin bar. The same two steps of one colour everywhere, so darker always means further along. */
export function progress(done, doing, total, what, word) {
  const rest = Math.max(0, total - done - doing), part = (cls, n) => n ? '<i class="' + cls + '" style="flex:' + n + '"></i>' : '';
  const say = (what ? what + ': ' : '') + (total ? done + ' ' + (word || W().done) + ', ' + doing + ' under way, ' + rest + ' not started' : 'Nothing yet');
  return '<span class="pb" role="img" aria-label="' + esc(say) + '" data-tip="' + esc(say) + '">' + (total ? part('p2', done) + part('p1', doing) + part('p0', rest) : '<i class="p0 grow"></i>') + '</span>';
}
export const legend = (a, b, c) => '<p class="legend"><span><i class="p2"></i>' + esc(a) + '</span><span><i class="p1"></i>' + esc(b) + '</span><span><i class="p0"></i>' + esc(c) + '</span></p>';
/* How much, against the largest in the same list. */
export const amountBar = (n, max, say) => !n ? '' : '<span class="mb" role="img" aria-label="' + esc(say) + '" data-tip="' + esc(say) + '"><i style="width:' + (max > 0 ? Math.max(n > 0 ? 1.5 : 0, 100 * n / max) : 0) + '%"></i></span>';
/* How much, and of what: one bar against the largest in the same list, in parts that keep one order and one colour each (s1 to s6), with a thin
   gap between them. Pointed at, a part says what it is and how many. parts: [class, how many, name]. */
export const partsBar = (parts, max, say) => {
  const n = parts.reduce((a, p) => a + (p[1] || 0), 0);
  return !n ? '' : '<span class="pbar" role="img" aria-label="' + esc(say) + '"><span style="width:' + Math.max(1.5, 100 * n / Math.max(max, n)) + '%">' +
    parts.map(([cls, v, name]) => v ? '<i class="' + cls + '" style="flex:' + v + '" data-tip="' + esc(name + ': ' + v) + '"></i>' : '').join('') + '</span></span>';
};
export const partsLegend = parts => '<p class="legend">' + parts.map(([cls, name]) => '<span><i class="' + cls + '"></i>' + esc(name) + '</span>').join('') + '</p>';
/* One whole split into parts: a thin bar, a block per part, with the names, figures and shares listed under it. The parts keep the groups' own order
   (and so their colours) instead of re-sorting by size; past six, the smallest go into "Other". list: [{ name, v, c? }] (c: a part's own colour class, where the parts have one everywhere); show: how a figure is written. */
export function shareBar(list, what, show) {
  const some = list.filter(g => g.v > 0), total = some.reduce((a, g) => a + g.v, 0); if (!total) return '';
  const keep = new Set(some.slice().sort((a, b) => b.v - a.v).slice(0, some.length > 6 ? 5 : 6)), rest = some.filter(g => !keep.has(g));
  const parts = some.filter(g => keep.has(g)).map((g, i) => Object.assign({ c: 's' + (i + 1) }, g)).concat(rest.length ? [{ name: 'Other', v: rest.reduce((a, g) => a + g.v, 0), c: 'so' }] : []);
  const share = v => { const p = Math.round(100 * v / total); return p === 0 ? '<1%' : p + '%'; };
  const say = parts.map(p => p.name + ': ' + show(p.v) + ' (' + share(p.v) + ')').join(', ');
  return '<span class="split" role="img" aria-label="' + esc(what + ': ' + say) + '">' + parts.map(p => '<i class="' + p.c + '" style="flex:' + p.v + '" data-tip="' + esc(p.name + ': ' + show(p.v) + ' (' + share(p.v) + ')') + '"></i>').join('') + '</span>' +
    '<ul class="lgd">' + parts.map(p => '<li><i class="' + p.c + '"></i><span>' + esc(p.name) + '</span><b class="num">' + esc(show(p.v)) + '</b><small class="num">' + share(p.v) + '</small></li>').join('') + '</ul>';
}
/* Each cell carries its column's name: in a narrow space the table becomes a stack of rows and every figure keeps its label.
   head: text; rows: markup. */
export const meter = (head, rows, cls) => '<div class="scroll"><table class="meter' + (cls ? ' ' + cls : '') + '"><thead><tr>' + head.map((h, i) => '<th' + (i > 1 ? ' class="r"' : '') + '>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(r => '<tr>' + r.map((c, i) => '<td' + (i === 1 ? ' class="viz"' : i > 1 ? ' class="r"' : '') + (i > 1 && c !== '' ? ' data-th="' + esc(head[i]) + '"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
/* One way to add, change and delete, on every page:
   ＋ in the stack of controls (stack.js), which opens a short form under the page's title; Edit on every row, which opens the row's form; Delete in the
   stack, for the open form's row, or to show a bin on every row; and for an open form Done, over the stack. Changes save as they are typed. */
/* The pen stroke under a title (app.css) is the accent, or the colours given it (o.pen): a day's own, or every day's in turn, left to right. */
const penStyle = cs => cs && cs.length ? ' style="--pen-c:linear-gradient(90deg,' + (cs.length > 1 ? cs : [cs[0], cs[0]]).map(c => 'var(--c' + (Number(c) || 0) + ')').join(',') + ')"' : '';
/* The head of a page, or of a part of one. title and o.note are markup; o.up is the page it is under, and o.upName that page's name, as text.
   o.edit, o.add, o.del and o.more are its buttons, as markup: its Edit, its New, its Delete, and what it does now and then (print, download). They are not shown here: the
   stack shows them for the page (stack.js), and finds them by these marks. o.shown: a button that does stay in the head. */
const forStack = (kind, html) => html ? '<span data-for="' + kind + '">' + html + '</span>' : '';
export const head = (title, o = {}) => '<header class="vh">' + (o.up ? '<a class="up" href="' + href(o.up) + '">' + esc(o.upName || 'Overview') + '</a>' : '') + (o.dot || '') + '<h2' + (o.small ? ' class="h2s"' : '') + penStyle(o.pen) + '>' + title + '</h2>' + (o.note ? '<span class="vh-n">' + o.note + '</span>' : '') +
  '<span class="vh-a">' + (o.shown || '') + forStack('add', o.add) + forStack('edit', o.edit) + forStack('del', o.del) + forStack('more', o.more) + '</span></header>';
export const newBtn = (key, label) => !CW() ? '' : '<button type="button" class="btn pri new"' + data({ act: 'new', k: key }) + ' aria-expanded="' + (S.ui.new === key) + '">' + esc(label) + '</button>';
export const newForm = (key, act, inner, attrs, label) => !CW() || S.ui.new !== key ? '' : '<form class="nf" data-act="' + act + '"' + (attrs || '') + '>' + inner +
  '<span class="nf-b"><button type="button" class="btn"' + data({ act: 'new', k: key }) + '>Cancel</button><button class="btn pri" type="submit">' + esc(label || 'Add') + '</button></span></form>';
acts.new = d => {
  const on = S.ui.new !== d.k;
  closeForm();
  if (on) {
    S.ui.new = d.k;
    render(); const f = document.querySelector('form.nf input:not([type=hidden]),form.nf textarea'); if (f) f.focus(); return false; }
};
export const editBtn = (k, name, label) => !CW() ? '' : '<button type="button" class="eb' + (label ? ' btn' : '') + '"' + data({ act: 'edit', k }) + ' aria-expanded="' + (S.edit === k) + '" aria-label="' + esc((S.edit === k ? 'Done with ' : 'Edit ') + name) + '">' + (S.edit === k ? 'Done' : label || 'Edit') + '</button>';      // label: on a page's title row, what is edited (Edit day, Edit table)
/* The foot of a form: ends, what can be done with the whole of it (Delete, Duplicate), ask, the question one of them asks first, and Done. On the screen
   they are buttons over the stack (stack.js), in reach however long the form is, each with its icon (data-ic); only the 1990s look draws the foot itself. */
export const formEnd = (k, ends = '', ask = '') => '<div class="wide fe">' + ends + ask + '<button type="button" class="btn pri"' + data({ act: 'edit', k, ic: 'done' }) + '>Done</button></div>';
export const delBtn = (attrs, label) => !CW() ? '' : '<button type="button" class="btn danger" data-ic="bin"' + attrs + '>' + esc(label) + '</button>';
/* A row's bin, shown while Delete in the stack is on (stack.js), where the row's tick or Edit is otherwise. attrs: the act that deletes it. */
export const rmBtn = (attrs, name) => !CW() ? '' : '<button type="button" class="rm"' + attrs + ' aria-label="' + esc('Delete ' + name) + '" title="Delete"><span class="ni ni-bin" aria-hidden="true"></span></button>';
export const askDel = (question, yesAttrs) => '<span class="ask"><span class="bad">' + esc(question) + '</span><button type="button" class="btn danger"' + yesAttrs + '>Delete</button><button type="button" class="btn" data-act="cancel-confirm">Cancel</button></span>';
/* A name in a pill. off: what its × carries (data()), when it can be taken off, and say, what that does. Names that can be added to end in a
   drop-down of the rest, its first line saying so. */
export const chip = (html, off, say, cls) => '<span class="hp' + (cls ? ' ' + cls : '') + '">' + html + (off ? '<button type="button"' + off + ' aria-label="' + esc(say) + '">×</button>' : '') + '</span>';
export const addPick = (id, carries, say, opts, first = 'Add', cls = '') => '<select id="' + esc(id) + '"' + (cls ? ' class="' + cls + '"' : '') + carries + ' aria-label="' + esc(say) + '">' + options(opts, '', first) + '</select>';
export const count = html => '<span class="n">' + html + '</span>';      // a count beside a name
export const tag = (html, bad) => '<span class="tag' + (bad ? ' none' : '') + '">' + html + '</span>';      // who leads a row, in a pill; red when nobody
/* Forms show what a row needs most; the rest waits behind More details, so a form starts short.
   Opening it opens it on every form until it is closed again. */
export const moreFields = inner => !inner ? '' : (S.ui.moreDetails ? inner : '') + '<div class="wide"><button type="button" class="lnk mf-t" data-act="more-details" aria-expanded="' + !!S.ui.moreDetails + '">' + (S.ui.moreDetails ? 'Fewer details' : 'More details') + '</button></div>';
acts['more-details'] = () => { S.ui.moreDetails = !S.ui.moreDetails; };
/* Where something is added to a list: the line at the list's top, under its name, quiet and dashed with a plus, that is a box to type in once pressed. What is
   typed goes in at the top, and the next one under it. */
export const addForm = (id, act, carries, hint, label) => '<form class="ga add" data-act="' + act + '"><label class="ga-i" for="' + esc(id) + '" aria-hidden="true">+</label><input id="' + esc(id) + '" data-act="' + act + '"' + carries +
  ' placeholder="' + esc(hint) + '" aria-label="' + esc(label) + '" autocomplete="off" enterkeyhint="done"></form>';
/* A switch between a few choices. With many, a narrow column shows it as one drop-down instead of rows of buttons. */
export const seg = (act, list, cur) => '<div class="seg' + (list.length > 4 ? ' many' : '') + '">' + list.map(([v, label, n]) => '<button type="button"' + data({ act, v }) + ' aria-pressed="' + (cur === v) + '">' + esc(label) + (n != null ? count(esc(String(n))) : '') + '</button>').join('') + '</div>' +
  (list.length > 4 ? '<select class="segsel"' + data({ act: 'seg-pick', a: act }) + ' aria-label="Show">' + options(list.map(([v, label, n]) => [v, label + (n != null ? ' (' + n + ')' : '')]), cur) + '</select>' : '');
changes['seg-pick'] = (d, t) => { const fn = acts[d.a]; return fn ? fn({ v: t.value }, t) : false; };
export const href = (view, arg) => '#/' + S.plan + (view && view !== 'overview' ? '/' + view + (arg ? '/' + encodeURIComponent(arg) : '') : '');
export function download(filename, text, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' })); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/* One form is open at a time: a row's, or the page's own, under its key. */
export const openForm = key => { S.edit = key; S.confirm = null; S.ui.new = null; };
export const closeForm = () => openForm(null);
acts.edit = d => openForm(S.edit === d.k ? null : d.k);
acts.fold = d => { S.ui.fold = S.ui.fold === d.k ? null : d.k; };
acts.ui = d => { S.ui[d.k] = d.v === undefined ? !S.ui[d.k] : d.v; };
acts['cancel-confirm'] = () => { S.confirm = null; };
