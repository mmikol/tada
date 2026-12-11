/* Dates, times, money and counts, written the way the open event asks (its currency sign and its clock). */
import { X } from './state.js';
import { FORMAT, UNIT_WORDS, pluralOf, isoDate } from './model.js';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = () => (X && X.fmt) || FORMAT;            // the open event's formats: its currency sign and its clock
const hm = (h, m) => fmt().clock === '24' ? String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') : (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM');
export const fmtTime = t => { if (!t) return ''; const p = String(t).split(':'); return hm(+p[0], +p[1] || 0); };
export const fmtSpan = (a, b) => { const nb = t => fmtTime(t).replace(' ', ' '); return a ? nb(a) + (b ? '–' + nb(b) : '') : b ? 'until ' + nb(b) : ''; };      // a time never breaks inside itself; a span may break after its dash
export const fmtDate = d => { if (!d) return ''; const p = String(d).split('-'); return p.length === 3 ? MON[+p[1] - 1] + ' ' + (+p[2]) : String(d); };
export const money = n => fmt().currency + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const moneyShort = n => fmt().currency + Math.round(Number(n || 0)).toLocaleString('en-US');
export const today = () => isoDate(new Date());
export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || pluralOf(one)));
export const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
export const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const some = v => v != null && v !== '';
const unitText = (qty, unit) => unit && UNIT_WORDS.includes(unit) && some(qty) && Number(qty) !== 1 ? pluralOf(unit) : unit || '';      // "2 bags", "1 bag", "10 lb"
export const qtyText = it => some(it.qty) ? [it.qty, unitText(it.qty, it.unit)].filter(x => x !== '').join(' ') : '';      // a unit with no count says nothing
export const clock = ms => { const d = new Date(ms); return hm(d.getHours(), d.getMinutes()); };
export const stamp = ms => { const d = new Date(ms), n = new Date(); return (d.toDateString() === n.toDateString() ? '' : MON[d.getMonth()] + ' ' + d.getDate() + ', ') + clock(ms); };
export const lettersOnly = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');      // letters of any alphabet
export function csv(rows) { const cell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n'); }
/* Title Case for a row's name as it is shown: each word starts with a capital, and each part of one joined by - or /. Small words (and, of, the…)
   stay small inside a name; a word that already has a capital (BBQ, TX, iPad) or starts with a digit is left as typed. The name as typed is kept. */
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'n', 'nor', 'of', 'on', 'or', 'per', 'the', 'to', 'vs', 'via', 'with']);
export function titleCase(s) {
  const words = String(s || '').split(/(\s+)/);
  let first = true;
  return words.map((w, i) => {
    if (!w.trim()) return w;
    const isFirst = first, last = !words.slice(i + 1).some(x => x.trim()), afterColon = i > 1 && /:$/.test(words[i - 2] || '');
    first = false;
    return w.split(/([-/])/).map((part, j) => {
      if (j % 2 || !part) return part;
      const m = /^([^A-Za-z0-9]*)([a-z][a-z'’]*)(.*)$/.exec(part);      // only a word that is all small letters changes
      if (!m || /[A-Z]/.test(part)) return part;
      if (SMALL.has(m[2].toLowerCase()) && !isFirst && !last && !afterColon && j === 0) return part;
      return m[1] + m[2].charAt(0).toUpperCase() + m[2].slice(1) + m[3];
    }).join('');
  }).join('');
}
