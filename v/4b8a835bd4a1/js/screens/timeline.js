/* The run sheet's timeline: a lane a day, the hours across, a bar a stage. Tapping a bar goes to the stage. */
import { data, esc } from '../base/html.js';
import { dayLabel } from '../base/model.js';
import { fmtTime, today } from '../base/format.js';
import { X } from '../base/state.js';

export const mins = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
/* A stage's name under its day's heading: Fri morning under Friday is Morning; a day's lines with no stage are its Tasks. */
export const shortOf = (s, day) => {
  if (!s) return 'Tasks';
  if (!day) return s;
  const w = dayLabel(day).slice(0, 3).toLowerCase(), m = /^(\S+)\s+(.+)$/.exec(s);
  return m && m[1].toLowerCase().replace(/\.$/, '').startsWith(w) && w.startsWith(m[1].toLowerCase().slice(0, 3)) ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : s;
};
export const span = ls => { const t = ls.map(l => l.at).filter(Boolean).sort(); return !t.length ? '' : fmtTime(t[0]) + (t[t.length - 1] !== t[0] ? ' – ' + fmtTime(t[t.length - 1]) : ''); };
export const dayColor = day => { const s = X.secs.find(x => x.date === day); return s ? 'c' + (Number(s.color) || 0) : 'cx'; };      // a day outside the schedule's (the day before) in the accent

const HALF_DAY = 12 * 60, DAY = 24 * 60, SHORTEST = 20;      // the least a bar stands for, so it can be read and pressed
/* Where each stage of a day starts and ends, in minutes. A stage starts at its first time; those with none share the gap before the next that has one.
   It runs to the next stage or, when its last line has a time, half an hour past that. ls: each stage's lines, in order; from, to: the hours shown. */
export function stretches(stages, from, to) {
  const known = stages.map(ls => { const at = ls.map(l => mins(l.at)), timed = at.filter(m => m != null), last = at[at.length - 1]; return { start: timed.length ? Math.min(...timed) : null, end: last == null ? null : last + 30 }; });
  const starts = known.map(k => k.start);
  for (let i = 0; i < starts.length; i++) if (starts[i] == null) {
    let j = i;
    while (j < starts.length && starts[j] == null) j++;      // i to j: the stages with no time, up to the next that has one
    const next = j < starts.length ? starts[j] : to, before = known[i - 1];
    const gap = !i ? from : before.end != null ? before.end : starts[i - 1] + (next - starts[i - 1]) / (j - i + 1), at = Math.max(i ? starts[i - 1] : from, Math.min(gap, next - SHORTEST * (j - i)));      // never before the stage they follow
    for (let k = i; k < j; k++) starts[k] = at + (k - i) * Math.max(0, next - at) / (j - i);
    i = j;
  }
  return starts.map((a, i) => {
    const next = i + 1 < starts.length ? starts[i + 1] : to, end = known[i].end;
    return [a, Math.max(a + SHORTEST, end != null ? Math.min(end, Math.max(next, a + SHORTEST)) : next)];
  });
}
/* The hours shown: two either side of the first and last time, at least eight. */
function hoursOf(times) {
  if (!times.length) return [8 * 60, 20 * 60];
  const from = Math.max(0, Math.floor(Math.min(...times) / 60) * 60 - 120), to = Math.min(DAY, Math.ceil(Math.max(...times) / 60) * 60 + 120);
  return [from, Math.max(to, Math.min(DAY, from + 8 * 60))];
}
/* groups: run.js groupsOf; now: the key of the stage under way. */
export function timeline(groups, now) {
  const dated = groups.filter(g => g.day && g.ls.length);
  if (!dated.length) return '';
  const [from, to] = hoursOf(dated.flatMap(g => g.ls.map(l => mins(l.at))).filter(m => m != null));
  const x = m => ((Math.max(from, Math.min(to, m)) - from) / (to - from) * 100).toFixed(2) + '%';
  const step = to - from > HALF_DAY ? 180 : 120, ticks = [];
  for (let m = Math.ceil(from / step) * step; m < to; m += step) if (m > from) ticks.push(m);
  const bar = (g, [a, b]) => {
    const done = g.ls.filter(l => l.done).length, name = shortOf(g.s, g.day), when = span(g.ls);
    return '<button type="button" class="tl-b' + (g.key === now ? ' now' : '') + (done === g.ls.length ? ' done' : '') + '"' + data({ act: 'run-go', v: g.key }) + ' style="left:' + x(a) + ';width:calc(' + x(b) + ' - ' + x(a) + ' - 2px)" title="' +
      esc(name + (when ? ' · ' + when : '') + ' · ' + done + '/' + g.ls.length) + '"><i style="width:' + Math.round(100 * done / g.ls.length) + '%"></i><span>' + esc(name) + '</span></button>';
  };
  const clock = new Date(), nowM = clock.getHours() * 60 + clock.getMinutes();
  const lane = day => {
    const on = dated.filter(g => g.day === day), at = stretches(on.map(g => g.ls), from, to), isToday = day === today(), label = dayLabel(day);
    return '<div class="tl-l ' + dayColor(day) + (isToday ? ' today' : '') + '"><span class="tl-d"><b>' + esc(label.slice(0, 3)) + '</b>' + esc(label.slice(4)) + '</span><div class="tl-t">' + ticks.map(m => '<i class="tl-k" style="left:' + x(m) + '"></i>').join('') +
      on.map((g, i) => bar(g, at[i])).join('') + (isToday && nowM >= from && nowM <= to ? '<span class="tl-now" style="left:' + x(nowM) + '" aria-hidden="true"></span>' : '') + '</div></div>';
  };
  return '<div class="run-tl" role="group" aria-label="Timeline"><div class="run-tw">' +
    '<div class="tl-l tl-x" aria-hidden="true"><span class="tl-d"></span><div class="tl-t">' + ticks.map(m => '<span style="left:' + x(m) + '">' + esc(fmtTime(hhmm(m)).replace(':00', '')) + '</span>').join('') + '</div></div>' +
    [...new Set(dated.map(g => g.day))].map(lane).join('') + '</div></div>';
}
