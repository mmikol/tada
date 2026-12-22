/* Accounting: what each person plans to spend and has spent, from the money columns of every sheet, by what each counts as (Edit sheet, More):
   a row's money is its lead's, shared evenly between the people it names less any kids (payer, below), or, on a sheet with no Lead column
   (Receipts), its first person column's. Tax at the event's rate is added to what is planned, when it is on (what is spent is from receipts, tax
   paid). Under it, the contributors (allocate.js), then each sheet that keeps receipts (a photo column and money spent), its rows changed in
   place; a receipt photographed or chosen adds a row to it, in the name of this device. */
import { data, esc } from '../base/html.js';
import { CW, S, X, changes, views } from '../base/state.js';
import { fmtDate, money, today } from '../base/format.js';
import { moneyRole, peopleSheetIn, titleField } from '../base/indexing.js';
import { sortedNames, tableDef } from '../base/rows.js';
import { namesIn, peopleCols, whoseCols } from '../base/sheets.js';
import { count, head, href, moneyEye, privacy, unblurs } from '../parts/ui.js';
import { create, putCfg, saveCfg } from '../edit/write.js';
import { toast } from '../draw/notice.js';
import { contributors } from './allocate.js';
import { blankRow } from '../edit/structure.js';
import { cellEdit, sendPhoto } from '../parts/cells.js';
import { moneyOf, asKept } from '../base/calc.js';
import { byText } from '../shared/rules.js';

const NONE = () => 'No one yet';
const whoCols = t => { const { dri } = whoseCols(t); return dri.length ? dri : peopleCols(t).slice(0, 1); };
const namesOf = (t, r) => [...new Set(whoCols(t).flatMap(f => namesIn(r, f)).filter(Boolean))];
const counted = t => t.fields.some(f => ['spent', 'planned'].includes(moneyRole(f)));
/* Kids and pets carry no money: on the people sheet, a dropdown that offers Adult says who is one. A row's money is shared between the people it
   names who are adults, or whom that column leaves blank; a row that names only kids is no one's yet. */
function payer() {
  const ps = peopleSheetIn(X.cfg), adult = v => /^adults?$/i.test(String(v || '').trim());
  const f = ps && ps.fields.find(x => x.type === 'choice' && (x.options || []).some(adult));
  if (!f) return () => true;
  const tf = titleField(ps), not = new Set(X.byTable.get(ps.id).filter(r => r[f.key] && !adult(r[f.key])).map(r => String(r[tf.key] == null ? '' : r[tf.key]).trim()));
  return n => !not.has(n);
}
function byWho() {
  const m = new Map(), pays = payer();
  for (const t of X.cfg.tables) {
    if (!counted(t)) continue;
    for (const r of X.byTable.get(t.id)) {
      const v = moneyOf(t, [r]);
      if (!v.planned && !v.spent) continue;
      const who = namesOf(t, r).filter(pays), on = who.length ? who : [NONE()];
      for (const n of on) { const s = m.get(n) || { planned: 0, spent: 0 }; s.planned += v.planned / on.length; s.spent += v.spent / on.length; m.set(n, s); }
    }
  }
  return [...m].sort((a, b) => (a[0] === NONE()) - (b[0] === NONE()) || byText(a[0], b[0]));
}
const taxOf = () => { const x = X.cfg.tax || {}, rate = Number(x.rate) || 0; return { on: !!x.on && rate > 0, rate, set: !!x.on }; };
const receiptSheets = () => X.cfg.tables.filter(t => t.fields.some(f => f.type === 'photo') && t.fields.some(f => moneyRole(f) === 'spent'));
const cash = v => '<td class="num sec"' + unblurs(true) + '>' + (v ? esc(money(Math.round(v * 100) / 100)) : '') + '</td>';
views.accounting = () => {
  const hid = privacy.shown ? '' : ' hid';      // the money blurred until the eye is pressed, as on Overview
  return head('Accounting') + taxTools() + peopleTable(hid) + contributors(hid) + receiptSheets().map(t => receiptTable(t, hid)).join('');
};
function taxTools() {
  const tax = taxOf(), rate = tax.rate ? String(tax.rate) : '';
  return '<div class="tools acc-tax">' + (CW() ? '<label class="chk" for="acc-tax-on"><input type="checkbox" id="acc-tax-on"' + data({ act: 'acc-tax', k: 'on' }) + (tax.set ? ' checked' : '') + '> Add tax</label>' +
    '<label class="acc-rate" for="acc-tax-rate">Rate<input id="acc-tax-rate"' + data({ act: 'acc-tax', k: 'rate' }) + ' inputmode="decimal" autocomplete="off" value="' + esc(rate) + '" placeholder="0">%</label>'
    : tax.on ? '<span class="muted">Tax ' + esc(String(tax.rate)) + '%</span>' : '') + '</div>';
}
/* What each person has planned and spent, and the total. */
function peopleTable(hid) {
  const tax = taxOf(), rows = byWho(), taxOn = v => v * tax.rate / 100;
  const tot = rows.reduce((a, [, v]) => ({ planned: a.planned + v.planned, spent: a.spent + v.spent }), { planned: 0, spent: 0 });
  const cols = ['Planned'].concat(tax.on ? ['Tax', 'With tax'] : [], ['Spent']);
  const line = (v, name) => '<tr><th scope="row">' + esc(name) + '</th>' + cash(v.planned) + (tax.on ? cash(taxOn(v.planned)) + cash(v.planned + taxOn(v.planned)) : '') + cash(v.spent) + '</tr>';
  return '<div class="box acc"><div class="acc-x"><table class="acct' + hid + '"><thead><tr><th scope="col">Person</th>' + cols.map((c, i) => '<th scope="col" class="num">' + (i ? '' : moneyEye('eye-a')) + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
    (rows.length ? rows.map(([n, v]) => line(v, n)).join('') : '<tr><td class="empty" colspan="' + (cols.length + 1) + '">No money on any sheet yet.</td></tr>') +
    '</tbody><tfoot>' + line(tot, 'Total') + '</tfoot></table></div></div>';
}
function receiptTable(t, hid) {      // newest first, each cell changed where it stands
  const rs = X.byTable.get(t.id).slice().sort((a, b) => (b.seq || 0) - (a.seq || 0)), fs = t.fields, up = 'acc-up-' + esc(t.id);
  return '<div class="acc-h"><h3 class="lst"><a class="lnk" href="' + href('t', t.id) + '">' + esc(t.name) + '</a>' + count(rs.length) + '</h3>' +
    (CW() ? '<label class="btn acc-up" for="' + up + '">Add a receipt<input type="file" accept="image/*" id="' + up + '"' + data({ act: 'receipt-new', id: t.id }) + '></label>' : '') + '</div>' +
    (!rs.length ? '' : '<div class="box acc"><div class="acc-x"><table class="acct acr' + hid + '"><thead><tr>' + fs.map(f => '<th scope="col"' + (moneyRole(f) ? ' class="num"' : '') + '>' + (moneyRole(f) ? moneyEye('eye-a') : '') + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' +
      rs.map(r => '<tr>' + fs.map(f => '<td' + (moneyRole(f) ? ' class="num sec"' + unblurs(true) : '') + '>' + cellEdit(t, r, f) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>');
}
changes['acc-tax'] = (d, n) => {
  const cur = Object.assign({ on: false, rate: 0 }, X.cfg.tax || {});
  if (d.k === 'on') cur.on = n.checked;
  else {
    const s = String(n.value).replace(/[%\s]/g, ''), v = s === '' ? 0 : Number(s);
    if (!(v >= 0 && v < 100)) { toast('The rate is a number from 0 to 100.'); return; }
    if (v === (Number(cur.rate) || 0)) return false;
    cur.rate = v;
    if (v > 0) cur.on = true;
  }
  saveCfg(cur.on && cur.rate ? 'Tax at ' + cur.rate + '% added to what is planned' : 'Tax left off', () => putCfg({ tax: cur }));
};
changes['receipt-new'] = (d, inp) => {
  const t = tableDef(d.id), pf = t && t.fields.find(f => f.type === 'photo'), file = inp.files && inp.files[0];
  if (!t || !pf || !file || !CW()) return false;
  const row = blankRow(t, 'Receipt ' + fmtDate(today())), who = whoCols(t)[0];
  if (who && S.me && sortedNames().includes(S.me)) row[who.key] = asKept(who, S.me);      // paid by whoever this device is, when they are one of the event's people
  const id = create('rows', row, 'Added a receipt to ' + t.name);
  return sendPhoto(id, pf.key, file);
};
