/* Where contributions go. What the event's money buys is each row of a sheet whose money counts as planned (or, when nothing is planned, as
   spent), with what it costs and the events its links to the schedule name. A contribution is a row whose money counts as coming in; who gave it is
   its person column, or its name. A contribution put toward some events or rows (its other link columns: Toward, Toward items) pays for those
   first, in proportion to what each costs, and when several people put money toward the same row they share it, up to what it costs. What is left
   of every contribution then pays a like share of whatever is still to pay, and what is left over once everything is paid is unspent.
   Each contributor has a page of their own (Accounting, Contributors): what they gave, the events and the things it paid for, as charts. */
import { esc } from '../base/html.js';
import { X, views } from '../base/state.js';
import { money, pct } from '../base/format.js';
import { moneyRole } from '../base/indexing.js';
import { SCHEDULE, linkIds, linkName, moneyOf } from '../base/calc.js';
import { hasTitle, rowTitle } from '../base/rows.js';
import { head, href } from '../parts/ui.js';
import { printBtn } from '../parts/paper.js';
import { hasName } from '../base/sheets.js';
import { byText } from '../shared/rules.js';

const sum = a => a.reduce((x, y) => x + y, 0);
const keyOf = n => String(n || '').trim().toLowerCase();
const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
const counts = (t, kind) => t.fields.some(f => moneyRole(f) === kind);
const linked = (fs, r) => fs.flatMap(f => linkIds(r[f.key]));
const toSchedule = f => f.type === 'link' && f.to === SCHEDULE, toRows = f => f.type === 'link' && f.to !== SCHEDULE;
/* What the money buys: each row that costs something, the events it is for, and how much of it is paid so far. */
function itemsBought() {
  const sheets = X.cfg.tables.filter(t => !counts(t, 'in')), basis = sheets.some(t => counts(t, 'planned')) ? 'planned' : 'spent', items = [];
  for (const t of sheets) for (const r of X.byTable.get(t.id)) {
    const cost = moneyOf(t, [r])[basis], events = [...new Set(linked(t.fields.filter(toSchedule), r))].filter(id => { const e = X.entries.get(id); return e && hasTitle(e); });
    if (cost > 0) items.push({ id: r.id, title: rowTitle(t, r), cost, events, paid: 0 });
  }
  return items;
}
/* Who gave, and each thing they gave with the events and the rows it was put toward. */
function giversIn() {
  const givers = new Map();
  for (const t of X.cfg.tables.filter(t => counts(t, 'in'))) {
    const pf = t.fields.find(f => f.type === 'person' || f.type === 'people');
    for (const r of X.byTable.get(t.id)) {
      const amt = moneyOf(t, [r]).in;
      if (!(amt > 0)) continue;
      const person = pf && [].concat(r[pf.key] || [])[0], name = String(person || (hasName(t, r) ? rowTitle(t, r) : 'Someone')).trim(), key = keyOf(name);
      if (!givers.has(key)) givers.set(key, { key, name, given: 0, gifts: [], toward: 0, unspent: 0, byItem: new Map() });
      const g = givers.get(key);
      g.given += amt;
      g.gifts.push({ amt, events: linked(t.fields.filter(toSchedule), r), items: linked(t.fields.filter(toRows), r) });
    }
  }
  return [...givers.values()];
}
/* First, what was put toward something: a gift is spread over the rows it names by what each costs, and a row asked to take more than it costs
   takes a like part of each. */
function payNamed(givers, items) {
  const wishes = new Map(items.map(it => [it, []]));
  for (const g of givers) for (const gift of g.gifts) {
    const on = items.filter(it => gift.items.includes(it.id) || it.events.some(e => gift.events.includes(e))), total = sum(on.map(it => it.cost));
    for (const it of on) wishes.get(it).push({ g, v: gift.amt * it.cost / total });
  }
  for (const [it, w] of wishes) {
    const k = Math.min(1, it.cost / sum(w.map(x => x.v)));
    for (const { g, v } of w) { add(g.byItem, it.id, v * k); g.toward += v * k; it.paid += v * k; }
  }
}
/* Then the rest: what is left of each contribution pays a like share of whatever is still to pay. */
function shareRest(givers, items) {
  const owed = items.map(it => ({ it, v: Math.max(0, it.cost - it.paid) })).filter(x => x.v > 0), owing = sum(owed.map(x => x.v)), left = new Map(givers.map(g => [g, Math.max(0, g.given - g.toward)]));
  const part = Math.min(1, owing / sum([...left.values()]));      // how much of what is left is needed
  for (const [g, v] of left) if (v > 0) {
    for (const x of owed) add(g.byItem, x.it.id, v * part * x.v / owing);
    g.unspent = v * (1 - part);
  }
}
/* What a contributor paid for, by event (a row for several is shared between them; '' for the rows for none). */
function eventsOf(g, byId) {
  const m = new Map();
  for (const [id, v] of g.byItem) { const on = byId.get(id).events; for (const e of on.length ? on : ['']) add(m, e, v / (on.length || 1)); }
  return m;
}
/** The contributors, the most given first, with what each paid for. byItem and byEvent: row or event id → amount; toward: what went where it was
 *  put; unspent: what is over once everything is paid. cost: everything there is to pay; byId: its rows.
 *  @returns {{ cost: number, byId: Map<string, object>, givers: { key: string, name: string, given: number, toward: number, unspent: number, byItem: Map<string, number>, byEvent: Map<string, number> }[] }} */
export function allocations() {
  const items = itemsBought(), byId = new Map(items.map(it => [it.id, it])), givers = giversIn();
  payNamed(givers, items);
  shareRest(givers, items);
  for (const g of givers) g.byEvent = eventsOf(g, byId);
  return { byId, cost: sum(items.map(it => it.cost)), givers: givers.sort((a, b) => b.given - a.given || byText(a.name, b.name)) };
}
const eventName = id => { if (!id) return 'Everything else'; const e = X.entries.get(id); return e ? linkName({ to: SCHEDULE }, e) : 'An event'; };      // with its day: two breakfasts are told apart

/* ---------- a contributor's page ---------- */
const cash = v => money(Math.round(v * 100) / 100);
const SLOTS = 6;      // the events by what they took, the biggest five and the rest as one
function donut(parts, total) {
  const R = 70, C = 2 * Math.PI * R;
  let at = 0;
  const arcs = parts.map((p, i) => {
    const len = total > 0 ? p.v / total * C : 0, gap = parts.length > 1 ? Math.min(3, len / 3) : 0, seg = '<circle class="dn-s s' + (i + 1) + '" r="' + R + '" cx="90" cy="90" pathLength="' + C.toFixed(2) + '" stroke-dasharray="' + Math.max(0, len - gap).toFixed(2) + ' ' + C.toFixed(2) +
      '" stroke-dashoffset="' + (-at).toFixed(2) + '" style="--i:' + i + '"><title>' + esc(p.name + ': ' + cash(p.v) + ' (' + pct(p.v, total) + '%)') + '</title></circle>';
    at += len;
    return seg;
  }).join('');
  return '<svg class="dn" viewBox="0 0 180 180" role="img" aria-label="By event"><circle class="dn-bg" r="' + R + '" cx="90" cy="90"></circle><g transform="rotate(-90 90 90)">' + arcs + '</g></svg>';
}
views.thanks = arg => {
  const a = allocations(), g = a.givers.find(x => x.key === keyOf(arg));
  if (!g) return head('Contributor', { up: 'accounting', upName: 'Accounting' }) + '<p class="empty">Nobody by that name has given yet.</p>';
  const used = g.given - g.unspent, ev = [...g.byEvent].sort((x, y) => y[1] - x[1]), top = ev.slice(0, SLOTS - 1).map(([id, v]) => ({ name: eventName(id), v }));
  if (ev.length > SLOTS - 1) top.push({ name: 'Other events', v: sum(ev.slice(SLOTS - 1).map(x => x[1])) });
  const things = [...g.byItem].map(([id, v]) => [a.byId.get(id), v]).sort((x, y) => y[1] - x[1]), most = things.length ? things[0][1] : 0;
  const tiles = [g.toward > 0.005 ? ['Put toward', cash(g.toward)] : null, ['Events', String(ev.filter(([id]) => id).length)], ['Things', String(things.length)],
    ['Of everything', pct(Math.min(used, a.cost), a.cost) + '%'], g.unspent > 0.005 ? ['Not yet spent', cash(g.unspent)] : null].filter(Boolean);
  return '<div class="ty">' + head(esc(g.name), { up: 'accounting', upName: 'Accounting', more: printBtn() }) +
    '<section class="ty-hero viz"><div class="ty-k">Thank you</div><div class="ty-n">' + esc(cash(g.given)) + '</div><div class="ty-t">' + tiles.map(([k, v]) => '<div><b>' + esc(v) + '</b><span>' + esc(k) + '</span></div>').join('') + '</div></section>' +
    (top.length ? '<section class="ty-c viz box"><h3>By event</h3><div class="ty-d">' + donut(top, sum(top.map(p => p.v))) + '<ol class="lg">' + top.map((p, i) => '<li><i class="sw s' + (i + 1) + '"></i><span>' + esc(p.name) + '</span><b>' + esc(cash(p.v)) + '</b><small>' + pct(p.v, used) + '%</small></li>').join('') + '</ol></div></section>' : '') +
    (things.length ? '<section class="ty-c viz box"><h3>What it bought</h3><ol class="bars">' + things.slice(0, 14).map(([it, v], i) => '<li style="--i:' + i + '"><span class="bn">' + esc(it.title) + '</span><span class="bt"><i style="--w:' + (most > 0 ? (v / most * 100).toFixed(1) : 0) + '%"></i></span><b>' + esc(cash(v)) + '</b></li>').join('') +
      (things.length > 14 ? '<li class="bmore"><span class="bn">' + (things.length - 14) + ' more</span><span class="bt"></span><b>' + esc(cash(sum(things.slice(14).map(x => x[1])))) + '</b></li>' : '') + '</ol></section>' : '') + '</div>';
};
/* Accounting's list of contributors: each one's page, what they gave and put toward, and what is not yet spent. */
export function contributors(hid) {
  const a = allocations();
  if (!a.givers.length) return '';
  const td = v => '<td class="num sec">' + (v > 0.005 ? esc(cash(v)) : '') + '</td>';
  return '<div class="acc-h"><h3 class="lst">Contributors</h3></div><div class="box acc"><div class="acc-x"><table class="acct' + hid + '"><thead><tr><th scope="col">From</th><th scope="col" class="num">Given</th><th scope="col" class="num">Put toward</th><th scope="col" class="num">Not yet spent</th></tr></thead><tbody>' +
    a.givers.map(g => '<tr><th scope="row"><a class="lnk" href="' + href('thanks', g.key) + '">' + esc(g.name) + '</a></th>' + td(g.given) + td(g.toward) + td(g.unspent) + '</tr>').join('') + '</tbody></table></div></div>';
}
