/* Every event at once: who is doing what across them, the figures side by side, and one search.
   These views read; a row links into its own event, which is where it is changed. */
import { esc } from './html.js';
import { S, W, X, acts, changes, using, views } from './state.js';
import { fmtDate, moneyShort, pct, plural, today } from './format.js';
import { allEntries, allItems, ctxOf, isDone, lead, lightName, real, rowTitle, tableDef, titleOf, tone } from './rows.js';
import { events } from './across.js';
import { personStats, whenText } from './stats.js';
import { amountBar, count, far, head, kpis, legend, meter, progress, seg, tag } from './ui.js';

/* ---------- loading ---------- */
const wait = title => head(title) + '<p class="empty">Adding up…</p>';
const none = title => head(title) + '<p class="empty">No events yet. <a class="lnk" href="#/">Start one</a>.</p>';
const evHead = (ix, n) => '<div class="gh"><a class="lnk" href="#/' + esc(ix.id) + '">' + esc(ix.plan.name) + '</a>' + (ix.plan.dates ? '<span class="gx">' + esc(ix.plan.dates) + '</span>' : '') + (n != null ? count(n) : '') + '</div>';
const statusTag = r => r.status ? '<span class="st" data-tone="' + esc(tone(r.status)) + '">' + esc(lightName(r.status)) + '</span>' : '';
const openOnly = () => [['', 'Still to do'], ['1', 'Everything']];
/* What the events call a finished row. Each names it in its own statuses; across several, the name most of them use. */
const finish = evs => { const n = new Map(); for (const ix of evs) n.set(ix.w.Done, (n.get(ix.w.Done) || 0) + 1); const top = [...n].sort((a, b) => b[1] - a[1])[0]; return top ? top[0] : W().Done; };
const lower = w => /[a-z]/.test(w) ? w.toLowerCase() : w;
const fin1 = x => using(x[0], () => isDone(x[1]));      // a row is finished by its own event's statuses
acts.done = d => { S.ui.done = d.v === '1'; };
changes['seg-go'] = (d, t) => { location.hash = t.value; return false; };

/* ---------- assignments ---------- */
function peopleAcross(evs) {                              // the same name in two events is the same person
  const m = new Map();
  for (const ix of evs) using(ix, () => {
    for (const name of X.names) {
      const st = ix.stats.byPerson.get(name) || personStats(name), key = name.trim().toLowerCase();
      const rows = st.entries.map(r => ['entries', r, W().owner]).concat(st.items.map(r => ['items', r, W().owner]), st.helping.map(x => [x[0], x[1], W().Helper]), st.viaGroups.map(x => [x[0], x[1], 'In ' + x[2]]));
      const leadN = st.entries.length + st.items.length;
      if (!m.has(key)) m.set(key, { name, events: [], lead: 0, help: 0, done: 0, open: 0 });
      const p = m.get(key);
      p.events.push({ ix, rows, lead: leadN }); p.lead += leadN; p.help += rows.length - leadN;
      p.done += rows.slice(0, leadN).filter(x => isDone(x[1])).length; p.open += rows.filter(x => !isDone(x[1])).length;
    }
  });
  return [...m.values()].sort((a, b) => b.lead - a.lead || b.help - a.help || a.name.localeCompare(b.name));
}
views['~assignments'] = () => {
  const evs = events();
  if (!evs) return wait('Assignments');
  if (!evs.length) return none('Assignments');
  const people = peopleAcross(evs), who = people.find(p => p.name.toLowerCase() === S.harg.toLowerCase());
  if (who) {
    const all = !!S.ui.done;
    let h = '<p class="crumb"><a class="lnk" href="#/~/assignments">Assignments</a></p><div class="sec-h"><h2>' + esc(who.name) + '</h2></div>' +
      '<div class="tools">' + seg('done', openOnly(), all ? '1' : '') + '</div>';
    let any = false;
    for (const e of who.events) {
      const rows = using(e.ix, () => e.rows.filter(x => all || !isDone(x[1])));
      if (!rows.length) continue;
      any = true;
      h += '<div class="box">' + evHead(e.ix, rows.length) + using(e.ix, () => rows.map(([c, r, why]) => '<div class="rr"><div class="who">' + far(e.ix.id, c, r.id, titleOf(r) || '(no name)') + '<span class="ctx">' + esc(ctxOf(c, r)) + tag(esc(why)) + '</span></div><div class="ctl">' + statusTag(r) + '</div></div>').join('')) + '</div>';
    }
    return h + (any ? '' : '<p class="empty">' + (all ? 'Nothing assigned.' : 'Nothing left to do.') + '</p>');
  }
  const shown = people.filter(p => p.lead || p.help), max = Math.max(1, ...shown.map(p => p.lead));
  let h = head('Assignments') + '<p class="muted num">' + esc(plural(shown.length, 'person', 'people') + ' with something to do across ' + plural(evs.length, 'event')) + '</p>';
  if (!shown.length) return h + '<p class="empty">Nobody is assigned to anything yet.</p>';
  return h + meter(['Person', 'Rows they lead', 'Leads', finish(evs), 'Helps', 'Events'], shown.map(p => ['<a class="lnk" href="#/~/assignments/' + encodeURIComponent(p.name) + '">' + esc(p.name) + '</a>',
    amountBar(p.lead, max, p.name + ' leads ' + plural(p.lead, 'row') + ', ' + p.done + ' ' + lower(finish(evs))), String(p.lead || ''), p.lead ? pct(p.done, p.lead) + '%' : '', String(p.help || ''), String(p.events.filter(e => e.rows.length).length)]));
};

/* ---------- insights ---------- */
views['~insights'] = () => {
  const evs = events();
  if (!evs) return wait('Insights');
  if (!evs.length) return none('Insights');
  const sum = k => evs.reduce((a, ix) => a + (ix.stats[k] || 0), 0), rowsN = sum('rows'), done = sum('done'), td = today(), fin = finish(evs);
  const oneSign = new Set(evs.map(ix => ix.fmt.currency)).size === 1, cash = (ix, n) => using(ix, () => moneyShort(n));
  const next = evs.find(ix => ix.stats.days != null && ix.stats.days >= 0), people = peopleAcross(evs).filter(p => p.lead || p.help);
  let h = head('Insights') + kpis([
    ['Events', String(evs.length), next ? 'Next ' + whenText(next.stats).toLowerCase() : ''],
    [fin, pct(done, rowsN) + '%', done + ' of ' + plural(rowsN, 'row')],
    ['Still to do', String(rowsN - done), sum('doing') + ' in progress'],
    ['People', String(people.length), 'with something to do'],
    sum('cost') && oneSign ? ['Paid so far', cash(evs[0], sum('cost')), ''] : null]);

  h += '<h3>Events</h3>' + legend(fin, 'In progress', 'Not started') + meter(['Event', '', fin, 'To do', 'No lead', 'Paid', 'When'], evs.map(ix => { const s = ix.stats;
    return ['<a class="lnk" href="#/' + esc(ix.id) + '">' + esc(ix.plan.name) + '</a>', progress(s.done, s.doing, s.rows, ix.plan.name, ix.w.done), s.rows ? pct(s.done, s.rows) + '%' : '', String(s.rows - s.done), String(s.entries - s.led || ''), s.cost ? cash(ix, s.cost) : '', esc(whenText(s))]; }), 'wide');

  if (people.length) {
    const top = people.slice(0, 12), max = Math.max(1, ...top.map(p => p.lead));
    h += '<h3>Who carries the most</h3>' + meter(['Person', 'Rows they lead', 'Leads', fin, 'Helps'], top.map(p => ['<a class="lnk" href="#/~/assignments/' + encodeURIComponent(p.name) + '">' + esc(p.name) + '</a>',
      amountBar(p.lead, max, p.name + ' leads ' + plural(p.lead, 'row') + ' across ' + plural(p.events.filter(e => e.rows.length).length, 'event')), String(p.lead || ''), p.lead ? pct(p.done, p.lead) + '%' : '', String(p.help || '')])) +
      (people.length > top.length ? '<p class="muted"><a class="lnk" href="#/~/assignments">All ' + people.length + ' people</a></p>' : '');
  }
  const due = [];                                           // dated rows not yet done: late ones, then the next four weeks
  for (const ix of evs) using(ix, () => { for (const e of allEntries()) if (real(e) && e.due && !isDone(e)) due.push({ ix, e, late: e.due < td }); });
  const soon = new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10), list = due.filter(x => x.late || x.e.due <= soon).sort((a, b) => a.e.due.localeCompare(b.e.due)).slice(0, 14);
  if (list.length) h += '<h3>Due</h3><div class="box">' + list.map(x => using(x.ix, () => { const l = lead(x.e);
    return '<div class="rr"><div class="who">' + far(x.ix.id, 'entries', x.e.id, x.e.title) + '<span class="ctx">' + esc(x.ix.plan.name) + (l.who.length ? tag(esc(l.who.join(' + '))) : '') + '</span></div><div class="ctl"><span class="st' + (x.late ? ' bad' : '') + '">' + (x.late ? 'Was due ' : 'Due ') + esc(fmtDate(x.e.due)) + '</span></div></div>'; })).join('') + '</div>';
  return h;
};

/* ---------- one search for every event ---------- */
views['~find'] = () => {
  const evs = events();
  if (!evs) return wait('Search');
  const q = S.q.toLowerCase(), has = v => v != null && String(v).toLowerCase().includes(q), hit = r => [r.title, r.notes, r.owner, (r.helpers || []).join(' '), r.where, r.location, r.slot].some(has);
  let h = head('Results for “' + esc(S.q) + '”'), n = 0;
  for (const ix of evs) using(ix, () => {
    const ev = allEntries().filter(hit), it = allItems().filter(hit), rows = [...X.rows.values()].filter(r => {
      const t = tableDef(r.t);
      return t && t.fields.some(f => f.type !== 'photo' && has(r[f.key]));
    }), total = ev.length + it.length + rows.length;
    if (!total) return;
    n += total;
    const line = (c, r, name) => '<div class="rr"><div class="who">' + far(ix.id, c, r.id, name) + '<span class="ctx">' + esc(ctxOf(c, r)) + '</span></div><div class="ctl">' + (c === 'rows' ? '' : statusTag(r)) + '</div></div>';
    h += '<div class="box">' + evHead(ix, total) + ev.slice(0, 20).map(e => line('entries', e, titleOf(e) || '(no name)')).join('') + it.slice(0, 40).map(i => line('items', i, i.title || '(no name)')).join('') + rows.slice(0, 20).map(r => line('rows', r, rowTitle(tableDef(r.t), r))).join('') +
      (total > 80 ? '<div class="rr muted">Open the event to see the rest.</div>' : '') + '</div>';
  });
  return h + (n ? '' : '<p class="empty">No match in any event.</p>');
};
