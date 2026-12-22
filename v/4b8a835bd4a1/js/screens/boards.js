/* Boards: an event's Overview. It is a set of widgets kept in the event's setup (config.boards), so everyone in the plan sees the
   same and a template carries it; an event that has not arranged its own shows model.js DEFAULT_BOARDS. Anyone who can edit can add widgets,
   take them out, move and resize them, and choose what each counts and how it shows it. A widget can also be folded away, on this device only.
   Every figure a bar shows is printed beside it, so nothing is read from colour or from hovering alone. */
import { data, esc, idOf } from '../base/html.js';
import { CW, S, W, X, acts, changes, views } from '../base/state.js';
import { isMoney, led } from '../base/indexing.js';
import { plainOf } from '../base/calc.js';
import { an, fmtTime, money, moneyShort, pct, plural } from '../base/format.js';
import { allEntries, byDay, daySecs, isDone, isMeal, isTemplate, lead, hasTitle, secDot } from '../base/rows.js';
import { DEFAULT_BOARDS, NOBODY, STOPLIGHT } from '../base/model.js';
import { agCell, agHead, crewOf, driOf } from './agenda.js';
import { copy, newId } from '../shared/rules.js';
import { kept } from '../base/device.js';
import { eventEditor } from '../parts/editors.js';
import { go, ownerSel, refRow, statusSel, whoOpts } from '../parts/fields.js';
import { render } from '../draw/render.js';
import { tableGroups } from '../base/sheets.js';
import { planStats } from '../base/stats.js';
import { sheetLines } from '../base/lists.js';
import { amountBar, count, editBtn, head, href, kpis, legend, meter, options, picker, progress, rmBtn, shareBar } from '../parts/ui.js';
import { busiest, carry } from '../parts/carry.js';
import { action, putCfg, saveCfg, write } from '../edit/write.js';
import { tableOf, countOf, whatList, byList, tally, asList, ROWS, ranked } from './charts.js';
const SIZES = [['full', 'Full width'], ['half', 'Half'], ['third', 'A third']];
const ownerWord = () => /^[A-Z0-9]{2,}$/.test(W().owner) ? W().owner : W().owner.toLowerCase();
/* The widgets of the Overview (the event's setup keeps them under boards.overview), or the usual ones where nobody has arranged it. */
function boardNow() {
  const b = (X.cfg.boards || {}).overview, list = Array.isArray(b) ? b.filter(w => w && typeof w === 'object' && KINDS[w.kind] && w.id) : DEFAULT_BOARDS.overview;
  return !list.some(w => w.kind === 'slots') ? list.concat([{ id: 'slots', kind: 'slots' }]) : list;      // the meal plan is always on it
}
const num = (v, isMoney) => isMoney ? money(v) : Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { maximumFractionDigits: 2 });
/* A picker. A stored choice that is no longer offered (a table or field removed, a type renamed) stays in it, said to be gone, so the reason a widget is empty can be seen. */
const pickerHtml = (at, list, cur) => {
  const c = String(cur == null ? '' : cur), all = c && !list.some(x => x[0] === c) ? list.concat([[c, c.replace(/^\w+:/, '') + ' (removed)']]) : list;
  return '<select' + at + '>' + options(all, c) + '</select>';
};

const split = (list, isMoney, what) => shareBar(list, what, v => String(num(v, isMoney)));      // one whole in parts, as ui.js draws it

/* ---------- the kinds of widget ---------- */
/* A figure short of all of them opens (its tile is a button): GTG lists the rows that are not GTG yet, Assigned the rows with no one leading them, by day.
   Each row has its status and its DRI to set right there, and one picker over the list sets every row on it at once, as one History entry.
   A row leaves the list once it no longer belongs on it. One figure is open at a time, on this device. */
const SHORT = { done: e => !isDone(e), led: e => !led(lead(e)) };
const shortOf = k => SHORT[k] ? allEntries().filter(e => hasTitle(e) && SHORT[k](e)) : [];
const more = k => ({ act: 'fig', k, on: S.ui.fig === k });
function shortList(k) {
  const rows = shortOf(k), ww = W();
  if (!rows.length) return '';
  const all = !CW() ? '' : k === 'done'
    ? picker(' id="fig-all"' + data({ act: 'fig-all', k: 'done' }) + ' aria-label="' + esc('Set the status of all ' + rows.length) + '"', STOPLIGHT.map(x => x.name), '', { blank: 'Set all to…', cls: 'framed' })
    : picker(' id="fig-all"' + data({ act: 'fig-all', k: 'led' }) + ' aria-label="' + esc('Give all ' + rows.length + ' one ' + ww.owner) + '"', whoOpts(), '', { blank: 'Assign all to…', cls: 'framed' });
  let h = '<div class="figl" id="fig-list"><div class="tools figh"><h3>' + esc(k === 'done' ? 'Not ' + ww.Done + ' yet' : 'No ' + ww.owner + ' yet') + count(rows.length) + '</h3>' + all + '<button type="button" class="btn sm"' + data({ act: 'fig', k: '' }) + '>Close</button></div>';
  for (const [s, list] of byDay(rows.map(r => ({ r }))))
    h += '<div class="box"><div class="gh">' + (s ? secDot(s.key) + ' ' + esc(s.long || s.label) : 'On no day') + count(list.length) + '</div>' + list.map(({ r }) => refRow('entries', r, statusSel('f', 'entries', r) + ownerSel('f', 'entries', r))).join('') + '</div>';
  return h + '</div>';
}
acts.fig = d => { S.ui.fig = d.k && S.ui.fig !== d.k ? d.k : null; };
changes['fig-all'] = (d, t) => {
  const v = t.value, rows = shortOf(d.k), what = plural(rows.length, W().entry);
  if (!v || !rows.length) return false;
  if (d.k === 'done') action(what + ': status set to ' + v, () => { for (const e of rows) write('entries', e.id, { status: v }); });
  else action(what + ': ' + (v === NOBODY ? 'no ' + W().owner + ' needed' : 'given to ' + v), () => { for (const e of rows) write('entries', e.id, { owner: v, helpers: (e.helpers || []).filter(x => x !== v) }); });
};
/* A list's lines, and how many of them are ticked off: Shopped, Packed, TODO left and OPORD left. A thing shopped is on Pack too, so Packed counts it. */
const listTally = k => { const ls = sheetLines(k); return { all: ls.length, done: ls.filter(l => l.done).length }; };
const ticked = (k, about) => { const { all, done } = listTally(k); return all ? { value: pct(done, all) + '%', sub: done + ' of ' + plural(all, 'item'), about } : null; };
const left = (k, about) => { const { all, done } = listTally(k); return all ? { value: String(all - done), sub: 'of ' + plural(all, 'task'), about } : null; };
/* The headline numbers, by key: the name, and the figure for an event added up (planStats), or null when the event has nothing to count for it. */
const FIGURES = {
  done: { name: () => W().Done, of: st => st.entries ? { value: pct(st.done, st.entries) + '%', sub: st.done + ' of ' + plural(st.entries, W().entry), more: st.done < st.entries ? more('done') : null,
    about: 'The share of the event’s ' + W().entries + ' whose status is ' + W().Done + ', on its days and lists. Press it for the ones that are not.' } : null },
  doing: { name: () => 'Underway', of: st => st.entries ? { value: String(st.doing), sub: pct(st.doing, st.entries) + '% of ' + W().entries, about: 'How many ' + W().entries + ' have been started and are not yet ' + String(W().Done).toLowerCase() + '.' } : null },
  led: { name: () => 'Assigned', of: st => st.entries ? { value: pct(st.led, st.entries) + '%', sub: st.led + ' of ' + plural(st.entries, W().entry), more: st.led < st.entries ? more('led') : null,
    about: 'The share of ' + W().entries + ' with ' + an(ownerWord()) + ' or a group leading them, or marked as needing no one. Press it for the ones still without.' } : null },
  shopped: { name: () => 'Shopped', of: () => ticked('shopping', 'The share of the Shop list ticked off as bought.') },
  packed: { name: () => 'Packed', of: () => ticked('bring', 'The share of the Pack list ticked off as packed, the things shopped included.') },
  todo: { name: () => 'TODO left', of: () => left('todo', 'Measures planning: how many of the tasks for getting ready are not ticked off yet.') },
  run: { name: () => 'OPORD left', of: () => left('run', 'Measures execution: how many of the tasks for the days themselves are not ticked off yet.') },
  budget: { name: () => 'Budget', of: st => ({ value: moneyShort(st.planned), sub: st.cost ? moneyShort(st.cost) + ' paid so far' : '', secret: true,
    about: 'What everything planned costs: the planned money on every sheet, added up. Below it, what has been paid so far.' }) },
  /* What the budget still lacks: Budget less the money coming in (a money column that counts as coming in: contributions, ticket sales).
     With more coming in than is required it is a surplus. Only an event with money coming in shows it, and it is the figure alone. */
  deficit: { name: () => 'Deficit', of: st => st.income ? { ...(st.income > st.planned ? { label: 'Surplus' } : {}), value: moneyShort(Math.abs(st.planned - st.income)), secret: true,
    about: 'The budget less the money coming in (contributions and the like): what is still to raise, or, with more coming in than the budget, what is left over.' } : null },
};
const figure = (k, st) => { const f = FIGURES[k].of(st); return f && Object.assign({ label: FIGURES[k].name() }, f); };
const figureKeys = w => [...new Set((Array.isArray(w.show) ? w.show : []).map(k => k === 'cost' ? 'budget' : k))].filter(k => FIGURES[k]);      // a board saved with cost (Spent so far, its first name) shows budget

const KINDS = {
  figures: {
    label: 'Figures', about: 'Headline numbers: how far along, who leads, the budget.',
    title: () => '',
    make: () => ({ show: DEFAULT_BOARDS.overview[0].show.slice() }),
    draw: (w, c) => { const st = c.st(), keys = figureKeys(w), list = keys.map(k => figure(k, st)).filter(Boolean); return list.length ? kpis(list) + (keys.includes(S.ui.fig) ? shortList(S.ui.fig) : '') : ''; },
    edit: (w, at, box) => '<div class="wide"><span class="lab">Show</span><div class="hps">' + Object.keys(FIGURES).map(k => box(k, FIGURES[k].name(), figureKeys(w).includes(k))).join('') + '</div></div>',
  },
  sections: {
    label: 'Days and lists', about: 'Each day and list, with how many of its rows have someone leading them.',
    title: () => '',
    make: () => ({ as: 'cards' }),
    draw: w => {
      const ww = W(), list = X.secs.map(s => {
        const evs = (X.bySec[s.key] || []).filter(hasTitle), how = evs.map(e => lead(e));
        return { s, evs, c1: how.filter(led).length, c2: how.filter(l => l.how === 'help').length };
      });
      if (w.as === 'table') return meter(['Section', 'Who leads', ww.Entries, 'With ' + an(ownerWord())], list.map(x => ['<a class="lnk" href="' + href('s', x.s.key) + '">' + secDot(x.s.key) + ' ' + esc(x.s.label) + '</a>', cover(x), String(x.evs.length), x.evs.length ? x.c1 + ' of ' + x.evs.length : '']));
      let h = '<div class="cards">';
      for (const x of list) {
        const { s, evs, c1 } = x;
        h += '<button type="button" class="card c' + (Number(s.color) || 0) + '"' + data({ act: 'view', v: 's', arg: s.key }) + '><b>' + esc(s.label) + '</b><span class="th">' + esc(s.note || '') + '</span>' + cover(x) +
          '<small class="num">' + esc(plural(evs.length, ww.entry)) + '</small><small class="num">' + (evs.length ? c1 === evs.length ? '<span class="good">All have ' + esc(an(ww.owner)) + '</span>' : c1 + ' of ' + evs.length + ' have ' + esc(an(ww.owner)) : '') + '</small></button>';
      }
      return h + '</div>';
    },
    edit: (w, at) => '<label>Show as' + pickerHtml(at('as'), [['cards', 'Cards'], ['table', 'A sheet']], w.as || 'cards') + '</label>',
  },
  slots: {
    label: 'Meal plan', about: 'Every meal of every day (a row with Meal ticked), in time order: who leads it, and its crew.',
    title: () => 'Meal plan',
    make: () => ({}),
    draw: () => {
      const ww = W(), crew = ww.Crew;
      let h = '';
      for (const s of daySecs()) {
        const rows = (X.bySec[s.key] || []).filter(e => hasTitle(e) && isMeal(e));      // the day's own order: by time
        if (!rows.length) continue;
        h += '<div class="box agb"><div class="gh">' + secDot(s.key) + ' ' + esc(s.long || s.label) + '</div>' + agHead(['When', 'What', ww.owner, crew]) + rows.map((e, i) => '<div class="ag' + (i && !e.start ? ' on' : '') + '"><span class="time">' + esc(fmtTime(e.start)) + '</span>' +
          '<span class="ag-w">' + go('entries', e) + '</span>' + agCell(ww.owner, driOf(e), 'No ' + ww.owner) + agCell(crew, crewOf(e)) + '</div>').join('') + '</div>';
      }
      return h || '<p class="muted">No meals yet. Tick Meal on a row of a day (Dinner: tacos) and it shows here.</p>';
    },
  },
  chart: {
    label: 'Chart', about: 'Count anything (rows, a sheet, money) by section, status, person, kind or a sheet’s field, and show it as bars, progress, a split, figures or one number.',
    title: w => {                                        // what it counts, by what: "Rooms by building", "Budget estimate by category"
      const what = w.what || 'rows', t = tableOf(what), s = countOf(what), f = s.kind === 'sum' && t ? t.fields.find(x => x.key === s.key) : null;
      const name = f ? t.name + ' ' + f.label.toLowerCase() : t ? t.name : what === 'cost' ? 'Money spent' : (whatList().find(x => x[0] === what) || ['', 'Rows'])[1];
      const by = w.by ? (byList(what).find(x => x[0] === w.by) || ['', ''])[1] : '';
      return name + (by ? ' by ' + (/^[A-Z0-9]{2,}$/.test(by) ? by : by.toLowerCase()) : '');
    },
    make: () => ({ what: 'rows', by: 'section', as: 'bars' }),
    draw: (w, c, title) => {
      const T = tally(w), list = T.list;
      if (T.gone) return '<p class="muted">' + esc(T.gone + '. Choose another in Customize.') + '</p>';
      if (!T.count || list.length < (Number(w.min) || 1)) return '';
      const as = asList(w.what || 'rows', w.by || '').some(x => x[0] === w.as) ? w.as : (ROWS.includes(w.what || 'rows') && w.by ? 'progress' : w.by ? 'bars' : 'number');
      if (as === 'number') return kpis([{ label: title, value: T.isMoney ? moneyShort(T.total) : num(T.total), sub: T.isMoney ? '' : T.label.toLowerCase() }]);
      const shown = T.ranked && list.length > (Number(w.limit) || 12) ? list.slice(0, Number(w.limit) || 12) : list, more = list.length - shown.length;
      const tail = more ? '<p class="muted">And ' + more + ' more, smaller.</p>' : '';
      if (as === 'split') return split(list, T.isMoney, title);
      if (as === 'progress') return legend(W().Done, 'Under way', 'Not started') + meter([T.byLabel, '', W().Done, 'Rows'], shown.map(g => [esc(g.name), progress(g.done, g.doing, g.n, g.name), g.n ? pct(g.done, g.n) + '%' : '', String(g.n)])) + tail;
      if (as === 'table') return meter([T.byLabel, '', T.label], shown.map(g => [esc(g.name), '', esc(num(g.v, T.isMoney))])) + tail;
      const max = Math.max(...shown.map(g => g.v));
      return meter([T.byLabel, '', T.label], shown.map(g => [esc(g.name), amountBar(g.v, max, g.name + ': ' + num(g.v, T.isMoney)), esc(num(g.v, T.isMoney))])) + tail;
    },
    edit: (w, at) => {
      const what = w.what || 'rows', by = w.by || '', shows = asList(what, by);
      return '<label>Count' + pickerHtml(at('what'), whatList(), what) + '</label><label>Grouped by' + pickerHtml(at('by'), byList(what), by) + '</label>' +
        '<label>Show as' + pickerHtml(at('as'), shows, shows.some(x => x[0] === w.as) ? w.as : shows[0][0]) + '</label>' + (ranked(what, by) && !['split', 'number'].includes(w.as) ? '<label>Most shown' + pickerHtml(at('limit'), [['5', '5'], ['12', '12'], ['30', '30']], String(w.limit || 12)) + '</label>' : '');
    },
  },
  people: {
    label: 'Who carries what', about: 'The people with the most on them, by the kind of thing it is: rows, lists and sheets.',
    title: () => 'Who carries what',
    make: () => ({ n: 12 }),
    draw: (w, c) => {
      const st = c.st(), busy = busiest(st.people), ppl = busy.slice(0, Number(w.n) || 12);
      return (ppl.length ? carry(ppl)
        : '<p class="empty">Nobody is assigned to anything yet.</p>') + (busy.length > ppl.length ? '<p class="muted"><a class="lnk" href="' + href('assignments') + '">All ' + busy.length + ' people</a></p>' : '');
    },
    edit: (w, at) => '<label>How many' + pickerHtml(at('n'), [['6', '6'], ['12', '12'], ['30', '30']], String(w.n || 12)) + '</label>',
  },
  grouped: {
    label: 'Sheets by group', about: 'For each grouped sheet (rooms by building, say): its rows and totals in each group.',
    title: () => '',
    make: () => ({}),
    draw: () => {
      let h = '';
      for (const t of X.cfg.tables) {
        const rows = X.byTable.get(t.id), g = t.fields.find(f => f.key === t.group), sums = t.fields.filter(f => f.sum);
        if (!rows.length || !g) continue;
        const groups = tableGroups(t, rows), m = Math.max(1, ...groups.map(x => x[1].length));
        if (groups.length < 2) continue;                      // one group is one number, which the table's own heading already gives
        const total = (list, f) => list.reduce((a, r) => a + (Number(plainOf(t, r, f)) || 0), 0), show = (f, v) => !v ? '' : num(v, isMoney(f));
        h += '<h3>' + esc(t.name) + ' by ' + esc(g.label.toLowerCase()) + '</h3>' + meter([g.label, 'Rows', 'Count'].concat(sums.map(f => f.label)),
          groups.map(([name, list]) => [esc(name), amountBar(list.length, m, name + ': ' + plural(list.length, 'row')), String(list.length)].concat(sums.map(f => show(f, total(list, f)))))
            .concat([['<b>Total</b>', '', '<b>' + rows.length + '</b>'].concat(sums.map(f => { const v = show(f, total(rows, f)); return v ? '<b>' + v + '</b>' : ''; }))]));
      }
      return h;
    },
  },
  note: {
    label: 'Note', about: 'A few lines of your own: a reminder, a phone number, the plan in a sentence.',
    title: () => '',
    make: () => ({ text: '' }),
    draw: w => String(w.text || '').trim() ? '<p class="wnote">' + esc(String(w.text).trim()).replace(/\n/g, '<br>') + '</p>' : '',
    edit: (w, at) => '<label class="wide">Text<textarea' + at('text') + ' rows="3">' + esc(w.text || '') + '</textarea></label>',
  },
};
function cover(x) {                                       // a section's rows: with someone leading, with helpers only, with nobody
  const ww = W(), c3 = x.evs.length - x.c1 - x.c2;
  return '<span class="cov" role="img" aria-label="' + esc(x.c1 + ' with ' + an(ww.owner) + ', ' + x.c2 + ' with ' + ww.helpers + ' only, ' + c3 + ' with nobody') + '">' + [['c1', x.c1], ['c2', x.c2], ['c3', x.evs.length ? c3 : 1]].map(([k, v]) => v ? '<i class="' + k + '" style="flex:' + v + '"></i>' : '').join('') + '</span>';
}

/* ---------- drawing a board ---------- */
const foldedKey = 'app.folded';
const foldedSet = () => new Set(kept.list(foldedKey));      // per event and widget: "event:overview:widget"
views.overview = () => {
  const list = boardNow(), editing = CW() && !!S.ui.board, folded = foldedSet(), people = list.some(w => w.kind === 'people');
  let st = null;
  const c = { st: () => st || (st = planStats({ people })) };      // added up once per drawing, with each person only if a widget needs them
  const form = editBtn('event', X.plan.name, isTemplate() ? 'Edit template' : 'Edit event'), arrange = !CW() ? '' : '<button type="button" class="btn' + (editing ? ' pri' : '') + '" id="board-edit"' + data({ act: 'board-edit', v: (editing ? '' : '1') }) + ' aria-pressed="' + editing + '">' + (editing ? 'Done' : 'Customize') + '</button>';
  let h = head('Overview', editing ? { edit: arrange, more: form } : { edit: form, more: arrange });      // Edit is Done while the page is being arranged
  if (S.edit === 'event') h += eventEditor();
  if (isTemplate()) h += '<p class="note">This is a template. New events start as a copy of it, and its days get their dates then.</p>';
  if (editing) h += '<p class="muted">Everyone in this event sees the same board.</p>';
  if (editing) h += '<div class="tools">' + picker(' id="wg-add" data-act="widget-add" aria-label="Add a widget"', Object.entries(KINDS).map(([k, x]) => [k, x.label + ': ' + x.about]), '', { blank: 'Add a widget…', cls: 'framed' }) +
    (S.confirm === 'board' ? '<span class="ask"><span class="bad">Go back to the usual Overview for everyone?</span><button type="button" class="btn danger" data-act="board-reset">Reset</button><button type="button" class="btn" data-act="cancel-confirm">Cancel</button></span>'
      : '<button type="button" class="btn" data-act="board-reset">Reset to the usual layout</button>') + '</div>';
  h += '<div class="board">';
  list.forEach((w, i) => {
    const k = KINDS[w.kind], title = String(w.title || k.title(w) || ''), body = k.draw(w, c, title), key = S.plan + ':overview:' + w.id, shut = !editing && !!title && folded.has(key);
    if (!editing && !body) return;
    h += '<section class="wg w-' + (SIZES.some(s => s[0] === w.size) ? w.size : 'full') + (editing ? ' editing' : '') + '" id="wg-' + idOf(w.id) + '">' + (editing ? controls(w, i, list.length, title) : rmBtn(data({ act: 'widget-del', id: w.id }), title || k.label)) +
      (title ? '<h3 class="wh">' + (editing ? esc(title) : '<button type="button" class="wt" id="wg-' + idOf(w.id) + '-fold"' + data({ act: 'widget-fold', k: key }) + ' aria-expanded="' + !shut + '">' + esc(title) + '</button>') + '</h3>' : '') +
      (shut ? '' : body || '<p class="muted">Nothing to show yet.</p>') + '</section>';
  });
  h += '</div>';
  return h;
};
function controls(w, i, n, title) {
  const k = KINDS[w.kind], base = 'wg-' + idOf(w.id) + '-';
  const at = key => ' id="' + base + key + '"' + data({ act: 'widget-set', id: w.id, k: key });
  const box = (v, label, on) => '<label class="chk" for="' + base + 'f-' + v + '"><input type="checkbox" id="' + base + 'f-' + v + '"' + data({ act: 'widget-figure', id: w.id, v }) + (on ? ' checked' : '') + '> ' + esc(label) + '</label>';
  return '<div class="wg-ed"><span class="wk">' + esc(k.label) + '</span><div class="ed">' +
    '<label for="' + base + 'title">Title<input' + at('title') + ' value="' + esc(w.title || '') + '" placeholder="' + esc(k.title(w) || 'None') + '" maxlength="60"></label>' +
    (k.edit ? k.edit(w, at, box) : '') + '<label for="' + base + 'size">Width' + pickerHtml(at('size'), SIZES, SIZES.some(s => s[0] === w.size) ? w.size : 'full') + '</label></div>' +
    '<div class="row"><button type="button" class="btn sm" id="' + base + 'up"' + data({ act: 'widget-move', id: w.id, v: '-1' }) + (i ? '' : ' disabled') + ' aria-label="' + esc('Move ' + (title || k.label) + ' up') + '">Up</button>' +
    '<button type="button" class="btn sm" id="' + base + 'down"' + data({ act: 'widget-move', id: w.id, v: '1' }) + (i < n - 1 ? '' : ' disabled') + ' aria-label="' + esc('Move ' + (title || k.label) + ' down') + '">Down</button>' +
    '<button type="button" class="btn sm danger" id="' + base + 'del"' + data({ act: 'widget-del', id: w.id }) + '>Take out</button></div></div>';
}

/* ---------- changing a board: saved in the event's setup, one History entry each ---------- */
/* The setup as this screen shows it, with the usual list standing in for a board nobody has arranged yet: a change then says it was that list,
   so two people's first changes merge widget by widget, and Undo takes back only its own. */
function save(list, label) {
  const raw = X.cfgRaw, withBoard = l => Object.assign({}, raw.boards, { overview: l });
  const snap = Array.isArray((raw.boards || {}).overview) ? raw : Object.assign({}, raw, { boards: withBoard(copy(boardNow())) });
  saveCfg('Overview: ' + label, () => putCfg({ boards: withBoard(list) }, snap));
}
const after = fn => setTimeout(fn, 0);      // once the board has been drawn again
const widgetTitle = w => String(w.title || KINDS[w.kind].title(w) || KINDS[w.kind].label);
acts['board-edit'] = d => { S.ui.board = !!d.v; S.confirm = null; };
acts['widget-fold'] = d => { const f = foldedSet(); if (f.has(d.k)) f.delete(d.k); else f.add(d.k); kept.set(foldedKey, JSON.stringify([...f].slice(-300))); };
changes['widget-set'] = (d, t) => {
  const list = copy(boardNow()), w = list.find(x => x.id === d.id);
  if (!w || !KINDS[w.kind]) return false;
  const v = t.tagName === 'TEXTAREA' ? t.value.replace(/\s+$/, '').slice(0, 2000) : t.value.trim().slice(0, 120);
  if (String(w[d.k] == null ? '' : w[d.k]) === v) return false;
  if (v === '' && d.k !== 'text') delete w[d.k]; else w[d.k] = ['n', 'limit'].includes(d.k) ? Number(v) || null : v;
  if (w.kind === 'chart') {                              // keep the other choices ones that make sense for what is counted now
    const what = w.what || 'rows', bys = byList(what);
    if (!bys.some(x => x[0] === (w.by || ''))) w.by = bys[1] ? bys[1][0] : '';
    const shows = asList(what, w.by || '');
    if (!shows.some(x => x[0] === w.as)) w.as = shows[0][0];
  }
  save(list, widgetTitle(w) + ' changed');
  if (t.tagName !== 'SELECT') { setTimeout(render, 350); return false; }      // a typed title or note: drawn again a moment later, so the click or Tab that ended the typing still lands
};
changes['widget-figure'] = (d, t) => {
  const list = copy(boardNow()), w = list.find(x => x.id === d.id);
  if (!w) return false;
  const on = new Set(Array.isArray(w.show) ? w.show : []);
  if (t.checked) on.add(d.v); else on.delete(d.v);
  w.show = Object.keys(FIGURES).filter(k => on.has(k));      // in the usual order, whatever order they were ticked in
  save(list, 'figures changed');
};
changes['widget-add'] = (d, t) => {
  const k = KINDS[t.value];
  if (!k) return false;
  const list = copy(boardNow()), w = Object.assign({ id: newId().slice(0, 10), kind: t.value }, k.make());
  list.unshift(w);
  save(list, widgetTitle(w) + ' added');
  S.jump = 'wg-' + idOf(w.id);
};
acts['widget-move'] = d => {
  const list = copy(boardNow()), i = list.findIndex(x => x.id === d.id), j = i + Number(d.v);
  if (i < 0 || j < 0 || j >= list.length) return false;
  const [w] = list.splice(i, 1); list.splice(j, 0, w);
  save(list, widgetTitle(w) + ' moved'); S.jump = 'wg-' + idOf(w.id);
  after(() => {      // at the top or the bottom, the other button
    const b = 'wg-' + idOf(w.id) + '-', n = document.getElementById(b + (d.v < 0 ? 'up' : 'down')), o = document.getElementById(b + (d.v < 0 ? 'down' : 'up'));
    (n && !n.disabled ? n : o || n).focus({ preventScroll: true });
  });
};
acts['widget-del'] = d => {
  const list = copy(boardNow()), i = list.findIndex(x => x.id === d.id), w = list[i];
  if (!w) return false;
  const next = list[i + 1] || list[i - 1];
  save(list.filter(x => x !== w), widgetTitle(w) + ' taken out');
  after(() => { const n = (next && document.getElementById('wg-' + idOf(next.id) + '-title')) || document.getElementById('wg-add'); if (n) n.focus({ preventScroll: true }); });
};
acts['board-reset'] = () => {                          // the usual list is written out, so Undo can take the reset back widget by widget
  if (S.confirm !== 'board') { S.confirm = 'board'; return; }
  S.confirm = null;
  save(copy(DEFAULT_BOARDS.overview), 'back to the usual layout');
};
