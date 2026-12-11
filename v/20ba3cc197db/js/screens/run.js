/* The run sheet: the page for the day itself, as TODO is for planning it. Its lines are the rows sheets put on a list with a When (lists.js stagesOf), stage by stage
   in the order of the When column's answers, each in its sheet's order, since a run sheet is done in order. Each is ticked off as it is done,
   live for everyone, as on the lists; a ticked line stays in its place, struck through. A stage all done folds away; the first one not done is
   marked as the one under way. What a line says is its row's own: its name, its time, its notes, who has it and who helps. Adding comes last in a stage: on
   the day, the steps come first. Lines with a Day (a time is optional) are laid out day by day, each day's
   stages in the When column's order, its lines by time; a timeline above shows each day's stages across the hours. A stage all done is stamped
   with the event's word for done; each stage is tinted with its day's colour. */
import { STILL } from '../draw/motion.js';
import { data, esc } from '../base/html.js';
import { S, W, acts, changes, views } from '../base/state.js';
import { LISTS, dayLong } from '../base/model.js';
import { fmtTime, today } from '../base/format.js';
import { everyone } from '../base/rows.js';
import { rowIsMine, sheetLines, stagesOf } from '../base/lists.js';
import { head } from '../parts/ui.js';
import { findBox } from '../parts/find.js';
import { papers, printBtn } from '../parts/paper.js';
import { editToggle, lineAll, lineIsOpen, lineName, lineSwipes, listAdd, listEditing, tickBox } from './listpage.js';
import { rowAsk } from '../sheets/tables.js';
import { whosePick } from '../parts/fields.js';
import { mins, dayColor, shortOf, timeline, span } from './timeline.js';

/* Every operational line, once each (a row shopped is on Shop and on Pack: here it is once, on its own list); the stages in order; the days in
   order, a line with none last. */
function runLines() {
  const lines = sheetLines().filter(l => l.when && !l.from), stages = [];
  for (const [k] of LISTS) for (const s of stagesOf(k)) if (!stages.includes(s)) stages.push(s);
  for (const l of lines) if (!stages.includes(l.when)) stages.push(l.when);
  const days = [...new Set(lines.map(l => l.day || ''))].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
  if (!days.length) days.push('');
  return { lines, stages, days };
}
/* A stage's lines by time: a line with none keeps its place after the line before it. */
const byTime = ls => { let last = -1; return ls.map((l, i) => { const m = mins(l.at); if (m != null) last = m; return { l, k: m == null ? last : m, i }; }).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.l); };
/* Day by day, each day's stages: [{ key, day, s, ls }]. */
function groupsOf(mine, stages, days) {
  const out = [];
  for (const day of days) for (const s of stages) {
    const ls = mine.filter(l => (l.day || '') === day && l.when === s);
    out.push({ key: day + '|' + s, day, s, ls: byTime(ls) });
  }
  return out;
}
const whoOf = () => { const names = everyone(); return { names, who: names.includes(S.ui.runWho) ? S.ui.runWho : '' }; };

/* A line: its tick, its time, its name, who has it as name chips and who helps as paler ones, then its notes, a list when they run to several lines ("- " or not). The next
   line to do, in the stage under way, stands out. */
const noteLines = s => String(s).split('\n').map(x => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);
const runLine = (l, showWho, next) => {
  const open = lineIsOpen(l), notes = l.notes ? noteLines(l.notes) : [];
  const name = listEditing() || open ? lineName(l, open) : '<span class="run-t">' + esc(l.title) + '</span>';
  const at = l.at ? '<time class="run-at" datetime="' + esc(l.at) + '">' + esc(fmtTime(l.at)) + '</time>' : '';
  const ppl = showWho && l.who.length + l.help.length ? '<span class="run-who">' + l.who.map(n => '<b>' + esc(n) + '</b>').join('') + l.help.filter(n => !l.who.includes(n)).map(n => '<b class="h">' + esc(n) + '</b>').join('') + '</span>' : '';
  const say = notes.length > 1 ? '<ul class="run-n">' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : notes.length ? '<p class="run-n">' + esc(notes[0]) + '</p>' : '';
  return '<div class="rr run-l' + (l.done ? ' ldone' : '') + (next ? ' next' : '') + (open ? ' lopen' : '') + '"' + lineSwipes(l) + '>' + tickBox(l) + '<div class="who">' + at + name + ppl + say + '</div>' + (open ? lineAll(l) : '') + rowAsk(l.r.id, l.title, l.list) + '</div>';
};
const bar = (done, all) => '<span class="run-bar" aria-hidden="true"><i style="width:' + (all ? Math.round(100 * done / all) : 0) + '%"></i></span>';

/* Everything the page and its print show: whose it is, the stages day by day, every line. */
function runPage() {
  const { names, who } = whoOf(), { lines, stages, days } = runLines(), mine = lines.filter(l => !who || rowIsMine(l, who));
  return { names, who, lines, mine, groups: groupsOf(mine, stages, days) };
}
/* A day's heading, over the first of its stages that shows. */
const dayHeads = draw => { let last = null; return day => { if (day === last) return ''; last = day; return draw(day, esc(day ? dayLong(day) : 'No day yet')); }; };
views.run = () => {
  const { names, who, lines, mine, groups } = runPage(), under = groups.find(g => g.ls.some(l => !l.done)), next = under && under.ls.find(l => !l.done);
  const perList = new Map();
  for (const l of lines) perList.set(l.list, (perList.get(l.list) || 0) + 1);
  const list = ([...perList].sort((a, b) => b[1] - a[1])[0] || LISTS[0])[0];      // a line added here goes on the list most of them are on
  const done = mine.filter(l => l.done).length, isToday = day => day === today();
  const dayHead = dayHeads((day, name) => '<h2 class="run-d ' + (day ? dayColor(day) : 'cx') + (isToday(day) ? ' today' : '') + '">' + name + (isToday(day) ? '<b class="run-today">Today</b>' : '') + '</h2>');
  const body = groups.map((g, i) => {
    const add = listEditing() ? listAdd(list, 'r' + i, { when: g.s, day: g.day, person: who, hint: 'Add to ' + shortOf(g.s, g.day) }) : '';
    if (!g.ls.length && (lines.length || !add)) return '';      // an empty stage shows only to add the first line
    return dayHead(g.day) + stageBox(g, g === under, l => runLine(l, !who, l === next), add);
  }).join('');
  return head(who ? esc(who) + '’s OPORD' : 'OPORD', { note: 'Execution', edit: editToggle(), more: printBtn() }) + '<div class="tools run-tools">' + findBox('tasks') + whosePick('run-who', 'Whose', names, who) + '</div>' +
    (mine.length ? '<div class="run-all">' + bar(done, mine.length) + '<span class="run-c">' + done + '/' + mine.length + '</span></div>' : '') +
    timeline(groups, under ? under.key : '') + (body || '<p class="empty">Nothing to run yet.</p>');
};
/* A stage: its name, hours and count, and its lines unless it is folded, as it is once done until opened. */
function stageBox({ key, day, s, ls }, now, drawLine, add) {
  const done = ls.filter(l => l.done).length, all = ls.length > 0 && done === ls.length, fold = S.ui.runFold || {}, shut = key in fold ? fold[key] : all, when = span(ls);
  return '<div class="box ckd run-s' + (day ? ' ' + dayColor(day) : '') + (now ? ' now' : '') + (all ? ' done' : '') + '" data-k="' + esc(key) + '"><button type="button" class="gh run-h"' + data({ act: 'run-fold', v: key }) + ' aria-expanded="' + !shut + '">' +
    '<span class="run-sn">' + esc(shortOf(s, day)) + (when ? '<small class="run-span">' + esc(when) + '</small>' : '') + '</span>' + (now ? '<span class="run-now">Now</span>' : '') + '<span class="run-c">' + done + '/' + ls.length + '</span>' + (all ? '<b class="run-stamp">' + esc(W().Done) + '</b>' : '') + bar(done, ls.length) + '</button>' +
    (shut ? '' : ls.map(drawLine).join('') + add) + '</div>';
}
changes['run-who'] = (d, t) => { S.ui.runWho = t.value; };
acts['run-fold'] = d => { const f = S.ui.runFold = S.ui.runFold || {}, el = document.querySelector('[data-act="run-fold"][data-v="' + CSS.escape(d.v) + '"]'); f[d.v] = el ? el.getAttribute('aria-expanded') === 'true' : !f[d.v]; };
acts['run-go'] = d => {
  const f = S.ui.runFold = S.ui.runFold || {}; f[d.v] = false;
  setTimeout(() => { const el = document.querySelector('.run-s[data-k="' + CSS.escape(d.v) + '"]'); if (el) el.scrollIntoView({ behavior: STILL.matches ? 'auto' : 'smooth', block: 'start' }); }, 30);
};

/* On paper: day by day, each stage with its lines, a box to tick by hand, the time, the notes under each, and who has it. */
papers.run = () => {
  const { who, groups } = runPage(), dayHead = dayHeads((day, name) => '<h2 class="run-pd">' + name + '</h2>');
  const paperLine = l => '<li><span class="tick' + (l.done ? ' on' : '') + '"></span><span>' + (l.at ? '<span class="run-pat">' + esc(fmtTime(l.at)) + '</span> ' : '') + '<b>' + esc(l.title) + '</b>' +
    (!who && l.who.length ? ' <span class="pq">' + esc(l.who.join(', ')) + '</span>' : '') + (l.notes ? '<small class="run-n">' + esc(l.notes) + '</small>' : '') + '</span></li>';
  return '<div class="sheet"><header class="ph"><h1>' + esc(who ? who + '’s OPORD' : 'OPORD') + '</h1></header>' + groups.filter(g => g.ls.length).map(({ day, s, ls }) => {
    const when = span(ls);
    return dayHead(day) + '<section class="psec plist"><h3>' + esc(shortOf(s, day)) + (when ? ' <span class="pq">' + esc(when) + '</span>' : '') + '</h3><ul class="pl run-p">' + ls.map(paperLine).join('') + '</ul></section>';
  }).join('') + '</div>';
};
