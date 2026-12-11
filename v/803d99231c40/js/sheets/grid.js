/* A sheet worked like a spreadsheet. One cell is current, framed in blue; a block of cells can be selected around it.
   - A click selects a cell: typing then replaces what is in it. A second click, a double-click or F2 puts the caret in its text.
   - Arrows, Tab and Enter move (Shift goes back, or with the arrows stretches the block); in a cell of text, Shift+Enter or Alt+Enter starts a
     new line in it instead (a list in Notes); Escape puts back what the cell held.
   - The small square on the corner of the block is its fill handle: dragged down or up over more rows, it copies the block into them, as
     Excel's does (fill.js); Ctrl or ⌘ with D fills the block down from its top row.
   - Delete clears the block. Copy, cut and paste carry blocks of cells to and from Excel, Numbers and Google Sheets, as tab-separated
     lines; a paste that runs past the last row adds rows. Each paste or clear is one entry in History, and Undo takes it back.
   - The edge of a column's name changes its width (colwidth.js). The name itself sorts the sheet, and its menu filters it: that is sheetorder.js.
   On a touch screen the cells are boxes as before: the keyboard behaviour is for a keyboard. */
import { esc, view, isTextBox } from '../base/html.js';
import { CW, X, hooks } from '../base/state.js';
import { render } from '../draw/render.js';
import { action, create, nextSeq, redoLast, sayAs, undoLast, write } from '../edit/write.js';
import { tableDef } from '../base/rows.js';
import { blankVal, alike, columnOf } from '../base/sheets.js';
import { fieldBlank } from '../base/model.js';
import { cellCopy, readCell } from '../base/calc.js';
import { copy } from '../shared/rules.js';
import { blankRow } from '../edit/structure.js';
import { guard } from '../base/device.js';

const CELL = 'table.sh [data-r][data-k]';
const cellOf = n => (n && n.closest ? n.closest(CELL) : null);
const tableOf = n => n.closest('table.sh');
const tidOf = tb => tb.dataset.t;
const ctrlOf = c => c && (c.querySelector('textarea, input:not([type=file]):not([type=hidden]), select') || c.querySelector('input[type=file]') || c.querySelector('.fx'));
const placeOf = c => ({ r: c.dataset.r, k: c.dataset.k });      // a cell, as at and end hold one
function cellAt(tb, r, k) { return tb.querySelector('[data-r="' + CSS.escape(r) + '"][data-k="' + CSS.escape(k) + '"]'); }
function grid(tb) {                                   // the rows in view, top to bottom, and the columns, left to right
  return { keys: [...tb.tHead.querySelectorAll('th[data-k]')].map(th => th.dataset.k), rows: [...tb.querySelectorAll('tbody tr[id^="r-row-"]')].map(tr => tr.id.slice(6)) };
}
let at = null, end = null, mode = 'nav', drag = null;      // the current cell, the far corner of the block, how its text is being typed in, a block being dragged out
const sameCell = (a, b) => !!a && !!b && a.r === b.r && a.k === b.k;
function block(tb) {                                  // the selected block: its rows and its columns
  const { keys, rows } = grid(tb);
  if (!at || !end) return { keys: [], rows: [] };
  const r1 = rows.indexOf(at.r), r2 = rows.indexOf(end.r), k1 = keys.indexOf(at.k), k2 = keys.indexOf(end.k);
  if (r1 < 0 || r2 < 0 || k1 < 0 || k2 < 0) return { keys: [at.k], rows: [at.r] };
  return { rows: rows.slice(Math.min(r1, r2), Math.max(r1, r2) + 1), keys: keys.slice(Math.min(k1, k2), Math.max(k1, k2) + 1) };
}
const many = tb => !sameCell(at, end) && block(tb).rows.length * block(tb).keys.length > 1;
function paint(tb) {
  for (const n of document.querySelectorAll('table.sh .cur, table.sh .sel, table.sh .fillh')) n.classList.remove('cur', 'sel', 'gn', 'fillh');
  if (!tb || !at) return;
  const b = block(tb);
  if (!sameCell(at, end)) for (const r of b.rows) for (const k of b.keys) { const c = cellAt(tb, r, k); if (c) c.classList.add('sel'); }
  const c = cellAt(tb, at.r, at.k), corner = CW() && b.rows.length ? cellAt(tb, b.rows[b.rows.length - 1], b.keys[b.keys.length - 1]) : null;
  if (c) { c.classList.add('cur'); if (mode === 'nav') c.classList.add('gn'); }
  if (corner) corner.classList.add('fillh');      // the fill handle, on the block's last cell
}
function select(tb, cell) { at = end = cell; mode = 'nav'; paint(tb); }      // one cell current, and no block
function inView(tb, c) {                              // scrolled into the box, clear of the pinned names along the top and the left
  const box = tb.closest('.sh-x'), b = box.getBoundingClientRect(), r = c.getBoundingClientRect();
  const top = b.top + tb.tHead.getBoundingClientRect().height, name = c.classList.contains('c-t') ? 0 : (tb.querySelector('tbody .c-t') || { offsetWidth: 0 }).offsetWidth, left = b.left + name;
  if (r.top < top) box.scrollTop -= top - r.top; else if (r.bottom > b.bottom - 12) box.scrollTop += r.bottom - b.bottom + 12;
  if (r.left < left) box.scrollLeft -= left - r.left; else if (r.right > b.right - 12) box.scrollLeft += r.right - b.right + 12;
}
/* The text in a cell's box: all of it, or the caret after it. A date or number box throws on a caret and has none to set. */
const selectAll = n => n.select(), caretLast = n => { if (n.selectionStart != null) n.setSelectionRange(n.value.length, n.value.length); };
function go(tb, r, k) {                               // make a cell current: its box is focused and, if it holds text, all of it is selected
  const c = cellAt(tb, r, k);
  if (!c) return;
  const n = ctrlOf(c);
  if (n) {
    n.focus({ preventScroll: true });
    if (isTextBox(n)) selectAll(n);
  }
  inView(tb, c);
  select(tb, { r, k });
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
function readTSV(txt) {                        // lines of tab-separated cells; a cell in quotes may hold tabs, line breaks and doubled quotes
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
  const lines = b.rows.map(r => b.keys.map(k => { const f = columnOf(t, k), row = X.rows.get(r); return f && row ? cellCopy(t, row, f) : ''; }));
  return { tsv: lines.map(l => l.map(tsvCell).join('\t')).join('\n'), html: '<table>' + lines.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</table>' };
}
function clearBlock(tb) {
  const t = tableDef(tidOf(tb)), b = block(tb);
  if (!t || !CW()) return;
  let n = 0;
  action(t.name + ': cleared ' + (b.rows.length * b.keys.length === 1 ? 'a cell' : b.rows.length * b.keys.length + ' cells'), () => {
    for (const r of b.rows) for (const k of b.keys) { const f = columnOf(t, k); if (!f || f.type === 'photo' || f.type === 'formula') continue; const v = (X.rows.get(r) || {})[k]; if (!blankVal(v)) { write('rows', r, { [k]: fieldBlank(f) }); n++; } }
  }, { row: t.name, rc: 'rows' });
  if (n) render();
}
function pasteBlock(tb, data) {
  const t = tableDef(tidOf(tb)), { keys, rows } = grid(tb), b = block(tb);
  if (!t || !CW() || !data.length || !b.rows.length) return;
  const r0 = rows.indexOf(b.rows[0]), k0 = keys.indexOf(b.keys[0]);
  if (data.length === 1 && data[0].length === 1 && b.rows.length * b.keys.length > 1) data = b.rows.map(() => b.keys.map(() => data[0][0]));      // one value into a block fills it
  const g = t.fields.find(f => f.key === t.group), last = X.rows.get(rows[rows.length - 1]) || {};
  let cells = 0, added = 0, misfit = 0, seq = nextSeq(X.byTable.get(t.id));
  action(t.name + ': pasted', () => {
    data.forEach((line, i) => {
      let rid = rows[r0 + i];
      if (!rid) {                                     // past the last row: a new row, in the last row's group
        const row = blankRow(t, null, seq += 10);
        if (g) row[g.key] = last[g.key] == null ? fieldBlank(g) : last[g.key];
        rid = create('rows', row); added++;
      }
      line.forEach((s, j) => {
        const k = keys[k0 + j], f = k && columnOf(t, k);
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
/* ---------- fill ----------
   The block copied into more rows of its columns. Each column repeats what the block holds in it, in order (backwards from the block when
   filling upward); a column of two or more numbers a steady step apart goes on by that step, as Excel's does. Formulas and photos are left
   alone. One History entry; nothing when every cell already holds what it would get. */
function fillRows(tb, src, keys, dst, up) {
  const t = tableDef(tidOf(tb));
  if (!t || !CW() || !src.length || !dst.length) return 0;
  const patches = new Map();
  let n = 0;
  for (const k of keys) {
    const f = columnOf(t, k);
    if (!f || f.type === 'formula' || f.type === 'photo') continue;
    const vals = src.map(r => (X.rows.get(r) || {})[k]), nums = vals.length > 1 && (f.type === 'number' || f.type === 'money') && vals.every(v => typeof v === 'number' && isFinite(v));
    const d = nums ? vals[1] - vals[0] : 0, series = nums && d !== 0 && vals.every((v, i) => !i || Math.abs(v - vals[i - 1] - d) < 1e-9);
    dst.forEach((r, i) => {
      const row = X.rows.get(r);
      if (!row) return;
      const v = series ? Math.round(((up ? vals[0] : vals[vals.length - 1]) + (up ? -1 : 1) * d * (i + 1)) * 1e9) / 1e9 : vals[up ? vals.length - 1 - (i % vals.length) : i % vals.length];
      const nv = blankVal(v) && v !== false ? fieldBlank(f) : copy(v);
      if (alike(row[k], nv)) return;
      if (!patches.has(r)) patches.set(r, {});
      patches.get(r)[k] = nv; n++;
    });
  }
  if (!n) return 0;
  action(t.name + ': filled ' + (n === 1 ? 'a cell' : n + ' cells'), () => { for (const [r, p] of patches) write('rows', r, p); }, { row: t.name, rc: 'rows' });
  return n;
}
/* What the fill handle on this cell holds (fill.js): the block as rows of the sheet in view, and what filling other rows from it does. */
export function fillFrom(cell) {
  const tb = cell && tableOf(cell);
  if (!tb || !at || !cell.classList.contains('fillh')) return null;
  const { rows } = grid(tb), b = block(tb), a = rows.indexOf(b.rows[0]), z = rows.indexOf(b.rows[b.rows.length - 1]);
  if (a < 0 || z < 0) return null;
  return { n: rows.length, a, z, els: i => b.keys.map(k => cellAt(tb, rows[i], k)).filter(Boolean),
    apply: (idx, up) => {
      const did = fillRows(tb, b.rows, b.keys, idx.map(i => rows[i]), up);
      at = { r: up ? b.rows[b.rows.length - 1] : b.rows[0], k: b.keys[0] }; end = { r: rows[idx[idx.length - 1]], k: b.keys[b.keys.length - 1] }; mode = 'nav';      // the block grows over what was filled
      return did;
    } };
}
/* ---------- the keys ---------- */
function onKey(ev) {
  const n = ev.target, c = cellOf(n);
  if (!c || ev.isComposing || !CW() || matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches) return;
  const tb = tableOf(c), k = ev.key, text = isTextBox(n), list = n.tagName === 'SELECT';
  if (!sameCell(at, placeOf(c))) select(tb, placeOf(c));
  const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
  if (ev.metaKey || ev.ctrlKey) {
    const z = k.toLowerCase();
    if ((z === 'z' || z === 'y') && !(text && mode !== 'nav')) { stop(); if (z === 'y' || ev.shiftKey) redoLast(); else undoLast(); }
    if (z === 'd' && !ev.shiftKey && !ev.altKey && block(tb).rows.length > 1) { stop(); const b = block(tb); if (fillRows(tb, [b.rows[0]], b.keys, b.rows.slice(1), false)) render(); }      // fill down, from the block's top row
    return;                                           // copy, cut and paste arrive as their own events
  }
  if (k === 'F2') { stop(); if (text) { mode = 'edit'; caretLast(n); paint(tb); } else if (list) open(n); return; }
  if (k === 'Escape') {
    if (text && n.dataset.was != null && n.value !== n.dataset.was) { n.value = n.dataset.was; n.dispatchEvent(new Event('input', { bubbles: true })); }
    if (!sameCell(at, end)) end = at;
    mode = 'nav'; if (text) selectAll(n); paint(tb); stop(); return;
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
    if ((ev.altKey || ev.shiftKey) && n.tagName === 'TEXTAREA') {      // Shift+Enter, or Alt+Enter as in Excel: a new line in the cell, after what it holds when it was only selected
      if (mode === 'nav') n.setSelectionRange(n.value.length, n.value.length);
      stop(); mode = 'edit'; n.classList.remove('line'); n.setRangeText('\n', n.selectionStart, n.selectionEnd, 'end'); n.dispatchEvent(new Event('input', { bubbles: true })); paint(tb); return;
    }
    stop(); commit(n); step(tb, ev.shiftKey ? -1 : 1, 0); return;
  }
  if ((k === 'Delete' || k === 'Backspace') && (!text || mode === 'nav' || many(tb))) { stop(); clearBlock(tb); return; }
  if (k === ' ' && list && mode === 'nav') { stop(); open(n); }
}
/* Enter and Tab save what was typed, even where there is no cell to move to (the last row): saving it twice is harmless, as an unchanged value is not written. */
function commit(n) {
  if (!isTextBox(n) || n.dataset.was == null || n.value === n.dataset.was) return;
  n.dataset.was = n.value;
  n.dispatchEvent(new Event('change', { bubbles: true }));
}
function open(sel) { guard(() => sel.showPicker()); }      // a browser that has no showPicker, or will not open it for a key, leaves it to its own keys
/* ---------- the pointer ---------- */
function onDown(ev) {
  const c = cellOf(ev.target);
  if (!c || ev.button !== 0 || ev.pointerType === 'touch' || !CW()) return;
  const tb = tableOf(c), here = placeOf(c), n = ctrlOf(c);
  if (ev.target.closest('button, a, label, .grip, .hp')) { select(tb, here); return; }
  if (ev.shiftKey && at) { ev.preventDefault(); end = here; paint(tb); return; }
  if (n && isTextBox(n)) {
    if (document.activeElement === n && sameCell(at, here)) { mode = 'edit'; paint(tb); }      // a second click: the caret goes where it is clicked
    else { ev.preventDefault(); go(tb, here.r, here.k); }
  } else select(tb, here);
  drag = { tb, pid: ev.pointerId };
}
function onMove(ev) {
  if (!drag || ev.pointerId !== drag.pid || !(ev.buttons & 1)) return;
  const c = cellOf(document.elementFromPoint(ev.clientX, ev.clientY));
  if (!c || tableOf(c) !== drag.tb) return;
  const here = placeOf(c);
  if (!sameCell(here, end)) { end = here; if (mode === 'edit' && !sameCell(at, end)) mode = 'nav'; paint(drag.tb); }
}
/* ---------- copy, cut, paste ---------- */
function useGrid(n) {                                 // the block is copied, not the text selected inside a box
  const c = cellOf(n);
  if (!c || !CW()) return null;
  const tb = tableOf(c);
  if (!at) return null;
  if (many(tb) || !isTextBox(n) || mode === 'nav') return tb;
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
  if (one && isTextBox(n) && !many(tb)) return;          // one value into a box: the box takes it, as typing would
  ev.preventDefault();
  pasteBlock(tb, data);
}
/* ---------- wiring ---------- */
export function mountGrid() {
  const v = view();
  v.addEventListener('keydown', onKey, true);
  v.addEventListener('pointerdown', onDown);
  v.addEventListener('pointermove', onMove);
  for (const end of ['pointerup', 'pointercancel']) v.addEventListener(end, () => { drag = null; });
  v.addEventListener('dblclick', ev => {
    const c = cellOf(ev.target), n = c && ctrlOf(c);
    if (n && isTextBox(n) && CW()) { mode = 'edit'; paint(tableOf(c)); }
  });
  v.addEventListener('focusin', ev => {
    const c = cellOf(ev.target);
    if (!c) return;
    if (isTextBox(ev.target)) ev.target.dataset.was = ev.target.value;      // what Escape puts back
    if (!sameCell(at, placeOf(c))) select(tableOf(c), placeOf(c));
  });
  v.addEventListener('input', ev => { const c = cellOf(ev.target); if (c && mode === 'nav' && isTextBox(ev.target)) { mode = 'enter'; paint(tableOf(c)); } });
  document.addEventListener('copy', ev => onCopy(ev, false));
  document.addEventListener('cut', ev => onCopy(ev, true));
  document.addEventListener('paste', onPaste);
  hooks.drawn.push(() => {                             // after each drawing: the current cell and block are framed again
    const tb = at && document.querySelector('#view table.sh');
    if (tb && cellAt(tb, at.r, at.k)) paint(tb); else { at = end = null; }
  });
}
