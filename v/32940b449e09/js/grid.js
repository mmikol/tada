/* A sheet worked like a spreadsheet. One cell is current, framed in blue; a block of cells can be selected around it.
   - A click selects a cell: typing then replaces what is in it. A second click, a double-click or F2 puts the caret in its text.
   - Arrows, Tab and Enter move (Shift goes back, or with the arrows stretches the block); Escape puts back what the cell held.
   - Delete clears the block. Copy, cut and paste carry blocks of cells to and from Excel, Numbers and Google Sheets, as tab-separated
     lines; a paste that runs past the last row adds rows. Each paste or clear is one entry in History, and Undo takes it back.
   - Each column's name has a menu to sort the sheet by it (the rows keep that order) and to filter it (on this device only); its edge is
     dragged to change its width, for everyone, and double-clicked to let it fit again.
   On a touch screen the cells are boxes as before: the keyboard behaviour is for a keyboard. */
import { esc, view } from './html.js';
import { CW, S, X, hooks } from './state.js';
import { render } from './render.js';
import { action, create, nextSeq, redoLast, saveCfg, sayAs, undoLast, write } from './write.js';
import { tableDef } from './rows.js';
import { blankVal, fieldText } from './sheets.js';
import { fieldBlank } from './model.js';
import { cellCopy, linkRows, plainOf, readCell } from './calc.js';
import { rowTitle } from './rows.js';
import { listOf } from './editors.js';
import { toast } from './notice.js';

const CELL = 'table.sh [data-r][data-k]';
const cellOf = n => (n && n.closest ? n.closest(CELL) : null);
const tableOf = n => n.closest('table.sh');
const tidOf = tb => tb.dataset.t;
const fieldOf = (t, k) => t.fields.find(f => f.key === k) || null;
const isText = n => !!n && (n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit)$/.test(n.type)));
const ctrlOf = c => c && (c.querySelector('textarea, input:not([type=file]):not([type=hidden]), select') || c.querySelector('input[type=file]') || c.querySelector('.fx'));
function cellAt(tb, r, k) { return tb.querySelector('[data-r="' + CSS.escape(r) + '"][data-k="' + CSS.escape(k) + '"]'); }
function grid(tb) {                                   // the rows in view, top to bottom, and the columns, left to right
  return { keys: [...tb.tHead.querySelectorAll('th[data-k]')].map(th => th.dataset.k), rows: [...tb.querySelectorAll('tbody tr[id^="r-row-"]')].map(tr => tr.id.slice(6)) };
}
let at = null, end = null, mode = 'nav', drag = null;      // the current cell, the far corner of the block, how its text is being typed in, a block being dragged out
const same = (a, b) => !!a && !!b && a.r === b.r && a.k === b.k;
function block(tb) {                                  // the selected block: its rows and its columns
  const { keys, rows } = grid(tb);
  if (!at || !end) return { keys: [], rows: [] };
  const r1 = rows.indexOf(at.r), r2 = rows.indexOf(end.r), k1 = keys.indexOf(at.k), k2 = keys.indexOf(end.k);
  if (r1 < 0 || r2 < 0 || k1 < 0 || k2 < 0) return { keys: at ? [at.k] : [], rows: at ? [at.r] : [] };
  return { rows: rows.slice(Math.min(r1, r2), Math.max(r1, r2) + 1), keys: keys.slice(Math.min(k1, k2), Math.max(k1, k2) + 1) };
}
const many = tb => !same(at, end) && block(tb).rows.length * block(tb).keys.length > 1;
function paint(tb) {
  for (const n of document.querySelectorAll('table.sh .cur, table.sh .sel')) n.classList.remove('cur', 'sel', 'gn');
  if (!tb || !at) return;
  if (!same(at, end)) { const b = block(tb); for (const r of b.rows) for (const k of b.keys) { const c = cellAt(tb, r, k); if (c) c.classList.add('sel'); } }
  const c = cellAt(tb, at.r, at.k);
  if (c) { c.classList.add('cur'); if (mode === 'nav') c.classList.add('gn'); }
}
function inView(tb, c) {                              // scrolled into the box, clear of the pinned names along the top and the left
  const box = tb.closest('.sh-x'), b = box.getBoundingClientRect(), r = c.getBoundingClientRect();
  const top = b.top + tb.tHead.getBoundingClientRect().height, name = c.classList.contains('c-t') ? 0 : (tb.querySelector('tbody .c-t') || { offsetWidth: 0 }).offsetWidth, left = b.left + name;
  if (r.top < top) box.scrollTop -= top - r.top; else if (r.bottom > b.bottom - 12) box.scrollTop += r.bottom - b.bottom + 12;
  if (r.left < left) box.scrollLeft -= left - r.left; else if (r.right > b.right - 12) box.scrollLeft += r.right - b.right + 12;
}
function go(tb, r, k, how) {                          // make a cell current: its box is focused and, if it holds text, all of it is selected
  const c = cellAt(tb, r, k);
  if (!c) return;
  at = { r, k }; end = { r, k }; mode = 'nav';
  const n = ctrlOf(c);
  if (n) {
    n.focus({ preventScroll: true });
    if (isText(n)) { try { n.select(); } catch (e) { /* a date box has no text selection */ } }
  }
  inView(tb, c);
  paint(tb);
  if (how === 'edit' && isText(n)) { mode = 'edit'; try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* ok */ } paint(tb); }
}
function step(tb, dr, dc, stretch, wrap) {
  const { keys, rows } = grid(tb), from = stretch ? end : at;
  if (!from) return;
  let ri = rows.indexOf(from.r) + dr, ki = keys.indexOf(from.k) + dc;
  if (wrap) { if (ki >= keys.length) { ki = 0; ri++; } else if (ki < 0) { ki = keys.length - 1; ri--; } }
  ri = Math.max(0, Math.min(rows.length - 1, ri)); ki = Math.max(0, Math.min(keys.length - 1, ki));
  if (stretch) { end = { r: rows[ri], k: keys[ki] }; const c = cellAt(tb, end.r, end.k); if (c) inView(tb, c); paint(tb); return; }
  go(tb, rows[ri], keys[ki]);
}
/* ---------- values in and out ---------- */
export function readTSV(txt) {                        // lines of tab-separated cells; a cell in quotes may hold tabs, line breaks and doubled quotes
  const out = []; let row = [], cell = '', q = false;
  txt = String(txt).replace(/\r\n?/g, '\n');
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"' && txt[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"' && cell === '') q = true;
    else if (ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); out.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out;
}
const tsvCell = s => /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
function blockText(tb) {
  const t = tableDef(tidOf(tb)), b = block(tb);
  const lines = b.rows.map(r => b.keys.map(k => { const f = fieldOf(t, k), row = X.rows.get(r); return f && row ? cellCopy(t, row, f) : ''; }));
  return { tsv: lines.map(l => l.map(tsvCell).join('\t')).join('\n'), html: '<table>' + lines.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</table>' };
}
function clearBlock(tb) {
  const t = tableDef(tidOf(tb)), b = block(tb);
  if (!t || !CW()) return;
  let n = 0;
  action(t.name + ': cleared ' + (b.rows.length * b.keys.length === 1 ? 'a cell' : b.rows.length * b.keys.length + ' cells'), () => {
    for (const r of b.rows) for (const k of b.keys) { const f = fieldOf(t, k); if (!f || f.type === 'photo' || f.type === 'formula') continue; const v = (X.rows.get(r) || {})[k]; if (!blankVal(v)) { write('rows', r, { [k]: fieldBlank(f) }); n++; } }
  }, { row: t.name, rc: 'rows' });
  if (n) render();
}
function pasteBlock(tb, data) {
  const t = tableDef(tidOf(tb)), { keys, rows } = grid(tb), b = block(tb);
  if (!t || !CW() || !data.length || !b.rows.length) return;
  const r0 = rows.indexOf(b.rows[0]), k0 = keys.indexOf(b.keys[0]);
  if (data.length === 1 && data[0].length === 1 && b.rows.length * b.keys.length > 1) data = b.rows.map(() => b.keys.map(() => data[0][0]));      // one value into a block fills it
  const g = t.fields.find(f => f.key === t.group), last = X.rows.get(rows[rows.length - 1]) || {};
  let cells = 0, added = 0, misfit = 0, seq = nextSeq((X.byTable.get(t.id) || []));
  action(t.name + ': pasted', () => {
    data.forEach((line, i) => {
      let rid = rows[r0 + i];
      if (!rid) {                                     // past the last row: a new row, in the last row's group
        const row = { t: t.id, seq: (seq += 10) };
        for (const f of t.fields) row[f.key] = fieldBlank(f);
        if (g) row[g.key] = last[g.key] == null ? fieldBlank(g) : last[g.key];
        rid = create('rows', row); added++;
      }
      line.forEach((s, j) => {
        const k = keys[k0 + j], f = k && fieldOf(t, k);
        if (!f) return;
        const v = readCell(f, s);
        if (v === undefined) { if (String(s).trim()) misfit++; return; }
        write('rows', rid, { [k]: v }); cells++;
      });
    });
    const kept = misfit ? ' ' + misfit + (misfit === 1 ? ' cell kept its value: what was pasted into it does not fit its column.' : ' cells kept their values: what was pasted into them does not fit their columns.') : '';
    if (added || misfit) sayAs(t.name + ': pasted ' + cells + ' cell' + (cells === 1 ? '' : 's') + (added ? ', with ' + added + ' new row' + (added === 1 ? '' : 's') : '') + '.' + kept);
  }, { row: t.name, rc: 'rows' });
  end = { r: rows[Math.min(rows.length - 1, r0 + data.length - 1)] || at.r, k: keys[Math.min(keys.length - 1, k0 + Math.max(...data.map(l => l.length)) - 1)] };
  render();
}
/* ---------- the keys ---------- */
function onKey(ev) {
  const n = ev.target, c = cellOf(n);
  if (!c || ev.isComposing || !CW() || matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches) return;
  const tb = tableOf(c), k = ev.key, text = isText(n), list = n.tagName === 'SELECT';
  if (!same(at, { r: c.dataset.r, k: c.dataset.k })) { at = end = { r: c.dataset.r, k: c.dataset.k }; mode = 'nav'; paint(tb); }
  const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
  if (ev.metaKey || ev.ctrlKey) {
    const z = k.toLowerCase();
    if ((z === 'z' || z === 'y') && !(text && mode !== 'nav')) { stop(); if (z === 'y' || ev.shiftKey) redoLast(); else undoLast(); }
    return;                                           // copy, cut and paste arrive as their own events
  }
  if (k === 'F2') { stop(); if (text) { mode = 'edit'; try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* ok */ } paint(tb); } else if (list) open(n); return; }
  if (k === 'Escape') {
    if (text && n.dataset.was != null && n.value !== n.dataset.was) { n.value = n.dataset.was; n.dispatchEvent(new Event('input', { bubbles: true })); }
    if (!same(at, end)) end = at;
    mode = 'nav'; if (text) { try { n.select(); } catch (e) { /* ok */ } } paint(tb); stop(); return;
  }
  const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
  if (mv) {
    if (text && mode === 'edit') { if (n.type === 'number' && (k === 'ArrowUp' || k === 'ArrowDown')) ev.preventDefault(); return; }      // the caret moves in the text
    if (list && ev.altKey) { stop(); open(n); return; }
    stop(); step(tb, mv[0], mv[1], ev.shiftKey); return;
  }
  if (k === 'Tab') { stop(); commit(n); step(tb, 0, ev.shiftKey ? -1 : 1, false, true); return; }
  if (k === 'Enter') {
    if (n.type === 'file') return;
    if (ev.altKey && n.tagName === 'TEXTAREA') {      // Alt+Enter: a new line in the cell, as in Excel
      stop(); mode = 'edit'; n.classList.remove('line'); n.setRangeText('\n', n.selectionStart, n.selectionEnd, 'end'); n.dispatchEvent(new Event('input', { bubbles: true })); paint(tb); return;
    }
    stop(); commit(n); step(tb, ev.shiftKey ? -1 : 1, 0); return;
  }
  if ((k === 'Delete' || k === 'Backspace') && (!text || mode === 'nav' || many(tb))) { stop(); clearBlock(tb); return; }
  if (k === ' ' && list && mode === 'nav') { stop(); open(n); }
}
/* Enter and Tab save what was typed, even where there is no cell to move to (the last row): saving it twice is harmless, as an unchanged value is not written. */
function commit(n) {
  if (!isText(n) || n.dataset.was == null || n.value === n.dataset.was) return;
  n.dataset.was = n.value;
  n.dispatchEvent(new Event('change', { bubbles: true }));
}
function open(sel) { try { if (sel.showPicker) sel.showPicker(); } catch (e) { /* the browser opens it on its own */ } }
/* ---------- the pointer ---------- */
function onDown(ev) {
  const c = cellOf(ev.target);
  if (!c || ev.button !== 0 || ev.pointerType === 'touch' || !CW()) return;
  if (ev.target.closest('button, a, label, .grip, .hp')) { const tb = tableOf(c); at = end = { r: c.dataset.r, k: c.dataset.k }; mode = 'nav'; paint(tb); return; }
  const tb = tableOf(c), here = { r: c.dataset.r, k: c.dataset.k }, n = ctrlOf(c);
  if (ev.shiftKey && at) { ev.preventDefault(); end = here; paint(tb); return; }
  if (n && isText(n)) {
    if (document.activeElement === n && same(at, here)) { mode = 'edit'; paint(tb); }      // a second click: the caret goes where it is clicked
    else { ev.preventDefault(); go(tb, here.r, here.k); }
  } else { at = end = here; mode = 'nav'; paint(tb); }
  drag = { tb, pid: ev.pointerId };
}
function onMove(ev) {
  if (!drag || ev.pointerId !== drag.pid || !(ev.buttons & 1)) return;
  const c = cellOf(document.elementFromPoint(ev.clientX, ev.clientY));
  if (!c || tableOf(c) !== drag.tb) return;
  const here = { r: c.dataset.r, k: c.dataset.k };
  if (!same(here, end)) { end = here; if (mode === 'edit' && !same(at, end)) mode = 'nav'; paint(drag.tb); }
}
/* ---------- copy, cut, paste ---------- */
function useGrid(n) {                                 // the block is copied, not the text selected inside a box
  const c = cellOf(n);
  if (!c || !CW()) return null;
  const tb = tableOf(c);
  if (!at) return null;
  if (many(tb) || !isText(n) || mode === 'nav') return tb;
  return null;
}
function onCopy(ev, cut) {
  const tb = useGrid(document.activeElement);
  if (!tb) return;
  const { tsv, html } = blockText(tb);
  ev.clipboardData.setData('text/plain', tsv); ev.clipboardData.setData('text/html', html); ev.preventDefault();
  if (cut) clearBlock(tb);
}
function onPaste(ev) {
  const n = document.activeElement, c = cellOf(n);
  if (!c || !CW()) return;
  const txt = ev.clipboardData.getData('text/plain');
  if (!txt) return;
  const data = readTSV(txt.replace(/\n$/, '')), tb = tableOf(c);
  const one = data.length === 1 && data[0].length === 1;
  if (one && isText(n) && !many(tb)) return;          // one value into a box: the box takes it, as typing would
  ev.preventDefault();
  pasteBlock(tb, data);
}
/* ---------- sort and filter, from a column's name ---------- */
const BLANK = '(Blanks)';
const shownText = (f, v) => blankVal(v) ? BLANK : f.type === 'check' ? 'Ticked' : f.type === 'formula' ? String(v) : fieldText(f, v);
/* What a cell offers its column's filter: each person or linked row on its own, or the text it shows. */
function filterVals(t, r, f) {
  const v = r[f.key];
  if (f.type === 'people') return Array.isArray(v) && v.length ? v : [BLANK];
  if (f.type === 'link') { const rows = linkRows(f, v), to = tableDef(f.to); return rows.length && to ? rows.map(x => rowTitle(to, x)) : [BLANK]; }
  return [shownText(f, plainOf(t, r, f))];
}
export const filters = tid => ((S.ui.flt || {})[tid]) || {};
/* The rows a sheet shows: all of them, or those whose every filtered column holds one of the values ticked in its menu. */
export function shownRows(t, rows, flt) {
  const fl = flt || filters(t.id), ks = Object.keys(fl).filter(k => fieldOf(t, k));
  if (!ks.length) return rows;
  return rows.filter(r => ks.every(k => filterVals(t, r, fieldOf(t, k)).some(x => fl[k].includes(x))));
}
function valuesOf(t, f) {
  const set = new Set();
  for (const r of X.byTable.get(t.id) || []) for (const x of filterVals(t, r, f)) set.add(x);
  const list = [...set].filter(x => x !== BLANK).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return set.has(BLANK) ? list.concat([BLANK]) : list;
}
function cmp(f, a, b) {                               // empty cells last whichever way the sheet is sorted
  const ea = blankVal(a), eb = blankVal(b);
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  if (f.type === 'number' || f.type === 'money' || (typeof a === 'number' && typeof b === 'number')) return Number(a) - Number(b);
  if (f.type === 'check') return (a ? 1 : 0) - (b ? 1 : 0);
  if (f.type === 'choice' && f.options && f.options.includes(a) && f.options.includes(b)) return f.options.indexOf(a) - f.options.indexOf(b);
  return String(Array.isArray(a) ? a.join(', ') : a).localeCompare(String(Array.isArray(b) ? b.join(', ') : b), undefined, { numeric: true, sensitivity: 'base' });
}
function sortBy(t, k, dir) {
  const f = fieldOf(t, k), rows = [...(X.byTable.get(t.id) || [])];
  if (!f) return;
  const val = new Map(rows.map(r => [r, plainOf(t, r, f)]));
  const order = rows.map((r, i) => [r, i]).sort((x, y) => { const a = val.get(x[0]), b = val.get(y[0]), c = cmp(f, a, b); return (blankVal(a) || blankVal(b) ? c : c * dir) || x[1] - y[1]; }).map(x => x[0]);
  if (order.every((r, i) => r === rows[i])) { toast('Already in that order.'); return; }
  const base = Math.min(...rows.map(r => Number(r.seq) || 0));
  action(t.name + ': sorted by ' + f.label + (dir > 0 ? ', A to Z' : ', Z to A'), () => { order.forEach((r, i) => { const s = base + i * 10; if (r.seq !== s) write('rows', r.id, { seq: s }); }); }, { row: t.name, rc: 'rows' });
  render();
}
let pop = null;
function closeMenu() { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); } }
function outside(ev) { if (pop && !pop.contains(ev.target) && !ev.target.closest('.cfb')) closeMenu(); }
export function openMenu(tid, k, btn) {
  const t = tableDef(tid), f = t && fieldOf(t, k);
  if (!f) return;
  if (pop && pop.dataset.k === k && pop.dataset.t === tid) { closeMenu(); return; }
  closeMenu();
  const fl = filters(tid)[k], vals = valuesOf(t, f), on = v => !fl || fl.includes(v);
  pop = document.createElement('div');
  pop.className = 'gpop'; pop.dataset.t = tid; pop.dataset.k = k; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Sort and filter ' + f.label);
  pop.innerHTML = '<div class="gp-h">' + esc(f.label) + '</div>' +
    (CW() ? '<button type="button" class="gp-b" data-g="asc">Sort A to Z</button><button type="button" class="gp-b" data-g="desc">Sort Z to A</button><hr>' : '') +
    '<div class="gp-l">Show rows where ' + esc(f.label) + ' is</div>' + (vals.length > 8 ? '<input type="search" class="gp-q" placeholder="Search" aria-label="Search the values">' : '') +
    '<label class="gp-v gp-all"><input type="checkbox" data-g="all"' + (!fl ? ' checked' : '') + '> Select all</label><div class="gp-vs">' +
    vals.map(v => '<label class="gp-v"><input type="checkbox" data-v="' + esc(v) + '"' + (on(v) ? ' checked' : '') + '> ' + esc(v) + '</label>').join('') + '</div>' +
    '<div class="gp-f">' + (CW() ? '<button type="button" class="gp-b" data-g="edit">Edit column…</button>' : '<span></span>') + '<button type="button" class="btn pri sm" data-g="done">Done</button></div>';
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
  pop.style.top = Math.min(window.innerHeight - pop.offsetHeight - 8, r.bottom + 4) + 'px';
  document.addEventListener('pointerdown', outside, true);
  const boxes = () => [...pop.querySelectorAll('.gp-vs input')];
  const save = () => {
    const pick = boxes().filter(b => b.checked).map(b => b.dataset.v), all = pick.length === vals.length;
    S.ui.flt = Object.assign({}, S.ui.flt);
    const mine = Object.assign({}, S.ui.flt[tid]);
    if (all) delete mine[k]; else mine[k] = pick;
    S.ui.flt[tid] = mine;
    pop.querySelector('[data-g=all]').checked = all;
    render();
  };
  pop.addEventListener('change', ev => {
    const b = ev.target;
    if (b.dataset.g === 'all') boxes().forEach(x => { x.checked = b.checked; });
    save();
  });
  pop.addEventListener('input', ev => { if (!ev.target.classList.contains('gp-q')) return; const q = ev.target.value.trim().toLowerCase(); for (const l of pop.querySelectorAll('.gp-vs .gp-v')) l.hidden = !!q && !l.textContent.toLowerCase().includes(q); });
  pop.addEventListener('click', ev => {
    const b = ev.target.closest('[data-g]');
    if (!b || b.tagName === 'INPUT') return;
    const g = b.dataset.g;
    closeMenu();
    if (g === 'asc' || g === 'desc') sortBy(t, k, g === 'asc' ? 1 : -1);
    else if (g === 'edit') { const e = document.querySelector('#view [data-act=col-open][data-id="' + CSS.escape(tid) + '"][data-k="' + CSS.escape(k) + '"]'); if (e) e.click(); }
  });
  pop.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeMenu(); btn.focus(); } });
  const first = pop.querySelector('.gp-b, input'); if (first) first.focus();
}
export function clearFilters(tid) {                    // back to the open view's filters, or to none
  const t = tableDef(tid), v = t && Array.isArray(t.views) ? t.views.find(x => x.id === (S.ui.sv || {})[tid]) : null;
  S.ui.flt = Object.assign({}, S.ui.flt, { [tid]: v ? JSON.parse(JSON.stringify(v.flt || {})) : {} });
  S.ui.svNew = null;
}
/* ---------- a column's width ---------- */
let rz = null;
function onRzDown(ev) {
  const h = ev.target.closest('.rz');
  if (!h || ev.button !== 0) return;
  ev.preventDefault(); ev.stopPropagation();
  const th = h.closest('th'), tb = tableOf(th);
  h.setPointerCapture(ev.pointerId);
  rz = { h, th, tb, k: th.dataset.k, x: ev.clientX, w: th.getBoundingClientRect().width, pid: ev.pointerId, now: 0 };
}
function widthTo(tb, k, px) { for (const n of tb.querySelectorAll('[data-k="' + CSS.escape(k) + '"]')) { n.style.width = n.style.minWidth = n.style.maxWidth = px + 'px'; } }
function onRzMove(ev) { if (!rz || ev.pointerId !== rz.pid) return; rz.now = Math.max(56, Math.round(rz.w + ev.clientX - rz.x)); widthTo(rz.tb, rz.k, rz.now); }
function onRzUp(ev) {
  if (!rz || ev.pointerId !== rz.pid) return;
  const z = rz; rz = null;
  if (!z.now || Math.abs(z.now - z.w) < 2) return;
  setWidth(tidOf(z.tb), z.k, Math.round(z.now / parseFloat(getComputedStyle(document.documentElement).fontSize) * 8) / 8);
}
function setWidth(tid, k, w) {
  const L = listOf('fields:' + tid), f = L.list.find(x => x.key === k);
  if (!f || f.w === w || (w == null && f.w == null)) return;
  if (w == null) delete f.w; else f.w = w;
  saveCfg(L.table.name + ': ' + f.label + (w == null ? ' fits its text again' : ' made wider or narrower'), () => L.save(L.list));
  render();
}
/* ---------- wiring ---------- */
export function mountGrid() {
  const v = view();
  v.addEventListener('keydown', onKey, true);
  v.addEventListener('pointerdown', ev => { if (ev.target.closest && ev.target.closest('.rz')) onRzDown(ev); else onDown(ev); });
  v.addEventListener('pointermove', ev => { if (rz) onRzMove(ev); else onMove(ev); });
  v.addEventListener('pointerup', ev => { if (rz) onRzUp(ev); drag = null; });
  v.addEventListener('pointercancel', () => { rz = null; drag = null; });
  v.addEventListener('dblclick', ev => {
    const h = ev.target.closest && ev.target.closest('.rz');
    if (h) { const th = h.closest('th'); setWidth(tidOf(tableOf(th)), th.dataset.k, null); return; }
    const c = cellOf(ev.target), n = c && ctrlOf(c);
    if (n && isText(n) && CW()) { mode = 'edit'; paint(tableOf(c)); }
  });
  v.addEventListener('focusin', ev => {
    const c = cellOf(ev.target);
    if (!c) return;
    if (isText(ev.target)) ev.target.dataset.was = ev.target.value;      // what Escape puts back
    const here = { r: c.dataset.r, k: c.dataset.k };
    if (!same(at, here)) { at = end = here; mode = 'nav'; paint(tableOf(c)); }
  });
  v.addEventListener('input', ev => { const c = cellOf(ev.target); if (c && mode === 'nav' && isText(ev.target)) { mode = 'enter'; paint(tableOf(c)); } });
  document.addEventListener('copy', ev => onCopy(ev, false));
  document.addEventListener('cut', ev => onCopy(ev, true));
  document.addEventListener('paste', onPaste);
  window.addEventListener('scroll', closeMenu, { passive: true });
  hooks.drawn.push(() => {                             // after each drawing: the current cell and block are framed again, and an open menu closes if its sheet went
    if (pop && !document.querySelector('#view table.sh[data-t="' + CSS.escape(pop.dataset.t) + '"]')) closeMenu();
    const tb = at && document.querySelector('#view table.sh');
    if (tb && cellAt(tb, at.r, at.k)) paint(tb); else { at = end = null; }
  });
}
