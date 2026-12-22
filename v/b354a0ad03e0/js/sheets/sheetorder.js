/* The order a sheet's rows are in and which of them show: sorting by a column (saved, for everyone), filters (on this device), and the menu under a
   column's name that does both. */
import { esc } from '../base/html.js';
import { blankVal, fieldText, columnOf } from '../base/sheets.js';
import { linkRows, linkIds, linkName, plainOf, asKept } from '../base/calc.js';
import { S, X, CW, hooks } from '../base/state.js';
import { byText } from '../shared/rules.js';
import { render } from '../draw/render.js';
import { action, write } from '../edit/write.js';
const BLANK = '(Blanks)';
const shownText = (f, v) => blankVal(v) ? BLANK : f.type === 'check' ? 'Ticked' : f.type === 'formula' ? String(v) : fieldText(f, v);
/* What a cell offers its column's filter: each person or linked row on its own, or the text it shows. */
function filterVals(t, r, f) {
  const v = r[f.key];
  if (f.type === 'people') return Array.isArray(v) && v.length ? v : [BLANK];
  if (f.type === 'link') { const rows = linkRows(f, v), was = linkIds(v); return rows.length ? rows.map(x => linkName(f, x)) : was.length ? was : [BLANK]; }
  return [shownText(f, plainOf(t, r, f))];
}
/* The filters on a sheet, on this device only: a column's key → the values it shows. */
export const filters = t => (S.ui.flt || {})[t.id] || {};
/* A row added while the sheet is filtered takes what each filter keeps, where it keeps one value only and not blanks (Pack list: List is Pack), so it
   stays in sight where it was typed. Only columns whose shown value is what is stored: text, a choice, a person, people. */
export function filterFill(t, row) {
  for (const [k, kept] of Object.entries(filters(t))) {
    const f = columnOf(t, k), one = (kept || []).filter(x => x !== BLANK);
    if (!f || one.length !== 1 || kept.includes(BLANK) || !blankVal(row[k]) || !['text', 'choice', 'person', 'people'].includes(f.type)) continue;
    row[k] = asKept(f, one[0]);
  }
  return row;
}
/* The rows a sheet shows: all of them, or those whose every filtered column holds one of the values ticked in its menu. */
export function shownRows(t, rows, flt) {
  const fl = flt || filters(t), ks = Object.keys(fl).filter(k => columnOf(t, k));
  if (!ks.length) return rows;
  return rows.filter(r => ks.every(k => filterVals(t, r, columnOf(t, k)).some(x => fl[k].includes(x))));
}
function valuesOf(t, f) {
  const set = new Set();
  for (const r of X.byTable.get(t.id)) for (const x of filterVals(t, r, f)) set.add(x);
  const list = [...set].filter(x => x !== BLANK).sort(byText);
  return set.has(BLANK) ? list.concat([BLANK]) : list;
}
function cmp(f, a, b) {                               // empty cells last whichever way the sheet is sorted
  const ea = blankVal(a), eb = blankVal(b);
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  if (f.type === 'number' || f.type === 'money' || (typeof a === 'number' && typeof b === 'number')) return Number(a) - Number(b);
  if (f.type === 'check') return (a ? 1 : 0) - (b ? 1 : 0);
  return byText(Array.isArray(a) ? a.join(', ') : a, Array.isArray(b) ? b.join(', ') : b);
}
function orderBy(t, f, rows, dir) {                   // rows alike in that column keep the order they were in, as sort() does
  const val = new Map(rows.map(r => [r, plainOf(t, r, f)]));
  return [...rows].sort((x, y) => { const a = val.get(x), b = val.get(y), c = cmp(f, a, b); return blankVal(a) || blankVal(b) ? c : c * dir; });
}
const inOrder = (t, f, rows, dir) => orderBy(t, f, rows, dir).every((r, i) => r === rows[i]);
/* A sheet's rows put in the order of one column, A to Z (dir 1) or Z to A (-1), for everyone: their places are saved, and Undo puts them back. */
export function sortBy(t, k, dir) {
  const f = columnOf(t, k), rows = X.byTable.get(t.id);
  if (!f) return;
  const order = orderBy(t, f, rows, dir);
  S.ui.sorted = Object.assign({}, S.ui.sorted, { [t.id]: { k, dir } });
  if (order.every((r, i) => r === rows[i])) { render(); return; }
  const base = Math.min(...rows.map(r => Number(r.seq) || 0));
  action(t.name + ': sorted by ' + f.label + (dir > 0 ? ', A to Z' : ', Z to A'), () => { order.forEach((r, i) => { const s = base + i * 10; if (r.seq !== s) write('rows', r.id, { seq: s }); }); }, { row: t.name, rc: 'rows' });
  render();
}
/* A column's name pressed: A to Z, or Z to A when the rows are in its A to Z order already. */
export function sortToggle(t, k) {
  const f = columnOf(t, k), rows = X.byTable.get(t.id);
  if (f) sortBy(t, k, inOrder(t, f, rows, 1) && !inOrder(t, f, rows, -1) ? -1 : 1);
}
/* The column this device last sorted the sheet by, while its rows are still in that order: { k, dir }, or null. */
export function sortedNow(t) {
  const s = (S.ui.sorted || {})[t.id], f = s && columnOf(t, s.k), rows = X.byTable.get(t.id);
  return f && inOrder(t, f, rows, s.dir) ? s : null;
}
/* ---------- a column's menu ---------- */
let pop = null;      // the one that is open
function closeMenu() {
  if (!pop) return;
  pop.remove(); pop = null;
  document.removeEventListener('pointerdown', outside, true); window.removeEventListener('scroll', place);
}
function outside(ev) { if (pop && !pop.contains(ev.target) && !ev.target.closest('.cfb')) closeMenu(); }
/* The menu sits under its column's button. When the page scrolls it follows the button, and closes once the button is off the page. */
function place() {
  const b = pop && pop.btn;
  if (!pop) return;
  const r = b && b.isConnected ? b.getBoundingClientRect() : null;
  if (!r || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) { closeMenu(); return; }
  const w = pop.offsetWidth;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
  pop.style.top = Math.min(window.innerHeight - pop.offsetHeight - 8, r.bottom + 4) + 'px';
}
const menuHtml = (f, vals, shown) => '<div class="gp-h">' + esc(f.label) + '</div>' +      // shown: the values ticked, or undefined for all of them
  (CW() ? '<button type="button" class="gp-b" data-g="asc">Sort A to Z</button><button type="button" class="gp-b" data-g="desc">Sort Z to A</button><hr>' : '') +
  '<div class="gp-l">Show rows where ' + esc(f.label) + ' is</div>' + (vals.length > 8 ? '<input type="search" class="gp-q" placeholder="Search" aria-label="Search the values">' : '') +
  '<label class="gp-v gp-all"><input type="checkbox" data-g="all"' + (!shown ? ' checked' : '') + '> Select all</label><div class="gp-vs">' +
  vals.map(v => '<label class="gp-v"><input type="checkbox" data-v="' + esc(v) + '"' + (!shown || shown.includes(v) ? ' checked' : '') + '> ' + esc(v) + '</label>').join('') + '</div>' +
  '<div class="gp-f">' + (CW() ? '<button type="button" class="gp-b" data-g="edit">Edit column…</button>' : '<span></span>') + '<button type="button" class="btn pri sm" data-g="done">Done</button></div>';
function keepFilter(tid, k, pick) {      // pick: the values to show, or null for all of them
  const mine = Object.assign({}, (S.ui.flt || {})[tid]);
  if (pick) mine[k] = pick; else delete mine[k];
  S.ui.flt = Object.assign({}, S.ui.flt, { [tid]: mine });
  render();
}
export function openMenu(t, k, btn, edit) {      // edit: what its Edit column… does
  const f = columnOf(t, k);
  if (!f) return;
  if (pop && pop.dataset.k === k && pop.dataset.t === t.id) { closeMenu(); return; }
  closeMenu();
  const vals = valuesOf(t, f), box = pop = document.createElement('div');
  box.className = 'gpop'; box.dataset.t = t.id; box.dataset.k = k; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Sort and filter ' + f.label);
  box.innerHTML = menuHtml(f, vals, filters(t)[k]);
  document.body.appendChild(box);
  box.btn = btn;
  place();
  document.addEventListener('pointerdown', outside, true); window.addEventListener('scroll', place, { passive: true });
  const all = box.querySelector('[data-g=all]'), ticks = [...box.querySelectorAll('.gp-vs input')];
  box.addEventListener('change', ev => {
    if (ev.target === all) for (const x of ticks) x.checked = all.checked;
    const pick = ticks.filter(x => x.checked).map(x => x.dataset.v);
    all.checked = pick.length === vals.length;
    keepFilter(t.id, k, all.checked ? null : pick);
  });
  box.addEventListener('input', ev => {
    if (!ev.target.classList.contains('gp-q')) return;
    const q = ev.target.value.trim().toLowerCase();
    for (const l of box.querySelectorAll('.gp-vs .gp-v')) l.hidden = !!q && !l.textContent.toLowerCase().includes(q);
  });
  box.addEventListener('click', ev => {
    const b = ev.target.closest('[data-g]');
    if (!b || b.tagName === 'INPUT') return;
    const g = b.dataset.g;
    closeMenu();
    if (g === 'asc' || g === 'desc') sortBy(t, k, g === 'asc' ? 1 : -1);
    else if (g === 'edit') edit();
  });
  box.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); closeMenu(); btn.focus(); } });
  const first = box.querySelector('.gp-b, input'); if (first) first.focus();
}
hooks.drawn.push(() => { if (pop && !document.querySelector('#view table.sh[data-t="' + CSS.escape(pop.dataset.t) + '"]')) closeMenu(); });      // its sheet is no longer on the page
