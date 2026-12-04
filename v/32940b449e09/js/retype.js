/* When a column changes kind, what its cells hold is carried over where it can be: "12" becomes the number 12, "Dec 11 2026" a date, "yes" a tick,
   names the rows of the sheet a link points to. A value that cannot become the new kind is kept as it was, so nothing typed is lost, and changing the
   kind back shows it again. A formula column keeps nothing of its own, so none of this applies to it. */
import { X } from './state.js';
import { write } from './write.js';
import { readCell, textOf } from './calc.js';

const blank = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function retype(tid, now, was) {                // now and was: the column as it is and as it was
  if ([now.type, was.type].some(k => k === 'formula' || k === 'photo')) return 0;
  let n = 0;
  for (const r of X.byTable.get(tid) || []) {
    const v = r[now.key];
    if (blank(v) || (was.type === 'check' && v === false)) continue;
    const nv = readCell(now, textOf(was, v), true);
    if (nv !== undefined && !same(nv, v)) { write('rows', r.id, { [now.key]: nv }); n++; }
  }
  return n;
}
/* The values a column already holds, for its dropdown when it becomes one. */
export function valuesIn(tid, f) {
  const seen = new Set();
  for (const r of X.byTable.get(tid) || []) { const s = textOf(f, r[f.key]).trim(); if (s && f.type !== 'check') seen.add(s); }
  return [...seen];
}
