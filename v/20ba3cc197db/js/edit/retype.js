/* When a column changes kind, what its cells hold is carried over where it can be: "12" becomes the number 12, "Dec 11 2026" a date, "yes" a tick,
   names the rows of the sheet a link points to. A value that cannot become the new kind is kept as it was, so nothing typed is lost, and changing the
   kind back shows it again. None of this applies to a photo column, or to a formula column, which keeps nothing of its own. */
import { X } from '../base/state.js';
import { write } from './write.js';
import { noValue, readCell, textOf } from '../base/calc.js';
import { eq } from '../shared/rules.js';

export function retype(t, now, was) {                  // now and was: the column as it is and as it was
  if ([now.type, was.type].some(k => k === 'formula' || k === 'photo')) return;
  for (const r of X.byTable.get(t.id) || []) {
    const v = r[now.key];
    if (noValue(v) || (was.type === 'check' && v === false)) continue;
    const nv = readCell(now, textOf(was, v), true);
    if (nv !== undefined && !eq(nv, v)) write('rows', r.id, { [now.key]: nv });
  }
}
/* The values a column already holds, for its dropdown when it becomes one. */
export function valuesIn(t, f) {
  const seen = new Set();
  for (const r of X.byTable.get(t.id) || []) { const s = textOf(f, r[f.key]).trim(); if (s && f.type !== 'check') seen.add(s); }
  return [...seen];
}
