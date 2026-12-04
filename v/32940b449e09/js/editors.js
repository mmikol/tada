/* The forms several pages share: a settings list (days and lists, types, a sheet's fields), the form of a day or list,
   a sheet and the event, and this device's own settings. Each saves itself as it is changed. */
import { esc, idOf } from './html.js';
import { CW, S, W, X, acts, changes } from './state.js';
import { moneyRole } from './indexing.js';
import { plural } from './format.js';
import { isTemplate } from './rows.js';
import { COLORS, FIELD_TYPES, addDays, dateRange, dayLabel, dayLong, isDate, uniqueKey } from './model.js';
import { copy, eq, idFor, newId, withIds } from './rules.js';
import { kept } from './device.js';
import { setView } from './navigate.js';
import { toast } from './notice.js';
import { askDel, delBtn, formEnd, line, moreFields, options } from './ui.js';
import { putCfg, remove, saveCfg, write } from './write.js';
import { retype, valuesIn } from './retype.js';
export const TYPE_NAMES = { text: 'Text', long: 'Text', number: 'Number', money: 'Currency', date: 'Date', choice: 'Dropdown', check: 'Checkbox', person: 'Person', people: 'People', photo: 'Photo', link: 'Link to a sheet', formula: 'Formula' };
const T = (k, label, t, more) => Object.assign({ k, label, t: t || 'text' }, more);
const PROPS = {
  sections: [T('label', 'Short name'), T('long', 'Name'), T('kind', 'Kind', 'choice', { options: [['day', 'A day'], ['general', 'A list, not a day']] }), T('date', 'Date', 'date'), T('note', 'Note'), T('color', 'Colour', 'color')],
  entryTypes: [T('name', 'Name'), T('general', 'For general sections', 'check')],      // meals are labelled on the row itself (Dec 3): no slots here
  fields: [T('label', 'Name'), T('type', 'Type', 'choice', { options: FIELD_TYPES.map(t => [t, TYPE_NAMES[t] || t]) }), T('options', 'Choices', 'list'), T('title', 'Shown as the row’s name', 'check'), T('sum', 'Totalled', 'check'), T('counts', 'Counts as', 'choice', { options: [['', 'Neither'], ['spent', 'Money spent'], ['planned', 'Money planned']] }), T('attention', 'Flag in Gaps when', 'list'), T('to', 'Rows of', 'choice', { options: [] }), T('many', 'More than one', 'check'), T('formula', 'Formula'), T('fmt', 'Shown as', 'choice', { options: [['', 'Worked out'], ['money', 'Currency']] }), T('once', 'Each person in one row only', 'check'), T('gap', 'List in Gaps who is left out', 'check')],
};
export const titleOf = kind => ({ sections: 'Days and lists', entryTypes: W().Entry + ' types' })[kind];      // a settings list by its kind
const listTitle = L => titleOf(L.kind) || L.table.name + ' fields';
/* A settings list by its id: "sections", or "fields:<table id>". Returns a copy to change and a way to save it. The copy is of what this screen
   shows, and is saved saying so, so a change someone else made meanwhile stays. Every item carries an id (or a key), which a rename keeps. */
export function listOf(l) {
  if (!l.startsWith('fields:')) return { kind: l, list: withIds(copy(X.cfg[l] || [])), save: list => putCfg({ [l]: list }) };
  const tables = copy(X.cfg.tables), t = tables.find(x => x.id === l.slice(7));
  return { kind: 'fields', table: t, list: t ? t.fields : [], save: () => putCfg({ tables }) };
}
const rowKey = (row, i) => idOf(row.key != null ? 'k' + row.key : row.id != null ? 'i' + row.id : row.name != null ? 'n' + row.name : 'x' + i);      // a box's id follows its item, not its place
/* One item of a settings list as a form: the same boxes whether it is shown in Settings or on its own page (a day, a table, a list). */
export function rowFields(l, i, keys) {      // keys: only these, in this order
  const { kind, list } = listOf(l), row = list[i], dis = CW() ? '' : ' disabled', id = l.replace(/[^a-z0-9]/gi, '-');
  let h = '';
  for (const p of keys ? keys.map(k => PROPS[kind].find(x => x.k === k)) : PROPS[kind]) {
    const eid = 'cf-' + id + '-' + rowKey(row, i) + '-' + p.k, at = ' id="' + eid + '" data-act="cfg" data-l="' + esc(l) + '" data-i="' + i + '" data-k="' + p.k + '"' + dis, v = row[p.k];
    if (kind === 'fields' && p.k === 'options' && row.type !== 'choice') continue;
    if (kind === 'fields' && ['to', 'many', 'formula', 'fmt'].includes(p.k)) continue;      // a link's sheet and a formula are set on the column's own line
    if (kind === 'fields' && p.k === 'counts' && row.type !== 'money') continue;
    if (kind === 'fields' && (p.k === 'once' || p.k === 'gap') && row.type !== 'people') continue;
    if (kind === 'fields' && (p.k === 'sum' || p.k === 'attention' || p.k === 'title') && row.type === 'people') continue;
    if (kind === 'sections' && p.k === 'date' && row.kind !== 'day') continue;
    if (p.t === 'color') h += '<div><span class="lab">' + esc(p.label) + '</span><div class="sw">' + Array.from({ length: COLORS }, (x, c) => '<button type="button" class="c' + c + '" data-act="cfg-color" data-l="' + esc(l) + '" data-i="' + i + '" data-v="' + c + '" aria-pressed="' + ((Number(v) || 0) === c) + '" aria-label="Colour ' + (c + 1) + '"' + dis + '></button>').join('') + '</div></div>';
    else if (p.t === 'check') h += '<label class="chk" for="' + eid + '"><input type="checkbox"' + at + (v ? ' checked' : '') + '> ' + esc(p.label) + '</label>';
    else if (p.t === 'choice') { const opts = p.options, cur = p.k === 'counts' ? moneyRole(row) : v || '';
      h += '<label for="' + eid + '">' + esc(p.label) + '<select' + at + '>' + (Array.isArray(opts[0]) ? opts.map(([ov, ol]) => '<option value="' + esc(ov) + '"' + (cur === ov ? ' selected' : '') + '>' + esc(ol) + '</option>').join('') : options(opts, cur, null)) + '</select></label>'; }
    else h += '<label for="' + eid + '"' + (p.t === 'list' ? ' class="wide2"' : '') + '>' + esc(p.label) + (p.t === 'date' ? '<input type="date" value="' + esc(v == null ? '' : v) + '"' + at + '>' : line(at + (p.t === 'list' ? ' placeholder="Separate with commas"' : ''), Array.isArray(v) ? v.join(', ') : v)) + '</label>';
  }
return h;
}
export function listEditor(l) {
  const { list } = listOf(l);
  let h = '';
  list.forEach((row, i) => {
    h += '<div class="cfg"><div class="ed">' + rowFields(l, i);
    h += '</div>' + (CW() ? '<div class="cfg-b"><button type="button" class="more" data-act="cfg-up" data-l="' + esc(l) + '" data-i="' + i + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="more" data-act="cfg-del" data-l="' + esc(l) + '" data-i="' + i + '" aria-label="Remove ' + esc(row.name || row.label || '') + '">×</button></div>' : '') + '</div>';
  });
  return h + (CW() ? '<div class="pad"><button type="button" class="btn sm" data-act="cfg-add" data-l="' + esc(l) + '" style="margin:0.5rem 0">Add</button></div>' : '');
}
function rename(colls, field, a, b, only) {            // rows using a renamed word follow it
  for (const c of colls) for (const r of X[c].values()) if (r[field] === a && (!only || only(r))) write(c, r.id, { [field]: b });
}
/* A key for a new section or field: one nobody else can pick at the same moment, and never one a deleted item had (rows may still hold its values). */
/* A new day: with no name, the day after the last dated one, or, when none has a date (a template), the next free "Day N"; coloured after the
   sections before it. */
export function nextDay(list, name) {
  const last = list.filter(s => s.kind === 'day' && isDate(s.date)).map(s => s.date).sort().pop(), date = last ? addDays(last, 1) : '';
  let label = name || (date ? dayLabel(date) : '');
  for (let i = list.filter(s => s.kind === 'day').length + 1; !label; i++) if (!list.some(s => String(s.label).toLowerCase() === 'day ' + i)) label = 'Day ' + i;
  return { key: freshKey('d', list), kind: 'day', label, long: name || (date ? dayLong(date) : label), date, note: '', color: list.length % COLORS };
}
export const freshKey = (pre, list) => uniqueKey(pre + '-' + newId().slice(0, 6), list.map(x => x.key));
const oneChanged = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return null;
  const d = a.map((x, i) => i).filter(i => a[i] !== b[i]);
  return d.length === 1 ? [a[d[0]], b[d[0]]] : null;
};
changes.cfg = (d, t) => {
  const L = listOf(d.l), row = L.list[+d.i], p = PROPS[L.kind].find(x => x.k === d.k);
  if (!row || !p) return;
  if (d.k === 'counts') {                              // shown as what the field counts as now, guessed from its name until it is set
    if (moneyRole(row) === t.value) return;
    row.counts = t.value;
    saveCfg(L.table.name + ': ' + row.label + ' counts as ' + ({ spent: 'money spent', planned: 'money planned' }[t.value] || 'neither'), () => L.save(L.list));
    return;
  }
  const v = p.t === 'check' ? t.checked : p.t === 'list' ? [...new Set(t.value.split(',').map(x => x.trim()).filter(Boolean))] : t.value.trim(), old = row[d.k];
  if (eq(old == null ? (p.t === 'list' ? [] : p.t === 'check' ? false : '') : old, v)) return;
  const nameKey = L.kind === 'sections' || L.kind === 'fields' ? 'label' : 'name';
  if (d.k === nameKey && (!v || L.list.some((x, i) => i !== +d.i && String(x[nameKey]).toLowerCase() === v.toLowerCase()))) { toast(v ? '“' + v + '” is already in use.' : 'A name is needed.'); return; }
  const was = Object.assign({}, row);
  row[d.k] = v;
  if (L.kind === 'fields' && d.k === 'type' && v === 'choice' && !(row.options || []).length) row.options = valuesIn(L.table.id, was).slice(0, 60);      // a column that becomes a dropdown offers what it already holds
  if (L.kind === 'sections') {
    if (d.k === 'date' && isDate(v)) { if (!old || row.label === dayLabel(old) || /^(New day|Day \d+)$/.test(row.label)) row.label = dayLabel(v); if (!old || row.long === dayLong(old) || /^(New day|Day \d+)$/.test(row.long)) row.long = dayLong(v); }
    if (d.k === 'kind' && v !== 'day') row.date = '';
  }
  saveCfg(listTitle(L) + ': ' + (row[nameKey] || '') + ' edited', () => {
    if (d.k === 'options' && L.kind === 'fields') { const ch = oneChanged(old || [], v); if (ch) row.attention = (row.attention || []).map(x => x === ch[0] ? ch[1] : x); }      // a renamed choice is still flagged
    L.save(L.list);
    if (d.k === 'name' && L.kind === 'entryTypes') rename(['entries'], 'type', old, v);
    if (d.k === 'options' && L.kind === 'fields') { const ch = oneChanged(old || [], v); if (ch) rename(['rows'], row.key, ch[0], ch[1], r => r.t === L.table.id); }
    if (L.kind === 'sections' && d.k === 'date') syncDates(L.list);
    if (L.kind === 'fields' && ['type', 'to', 'many'].includes(d.k)) retype(L.table.id, row, was);
  });
};
export function syncDates(sections) {                          // the event's date line follows its days
  const ds = sections.filter(s => s.date).map(s => s.date).sort(), was = X.cfg.sections.filter(s => s.date).map(s => s.date).sort();
  if (ds.length && (!X.plan.dates || X.plan.dates === dateRange(was[0], was[was.length - 1]))) write('plan', S.plan, { dates: dateRange(ds[0], ds[ds.length - 1]) });
}
acts['cfg-add'] = d => {
  const L = listOf(d.l), n = L.list.length;
  const taken = k => L.list.map(x => String(x[k] || '').toLowerCase());
  const fresh = base => { let v = base, i = 2; while (taken(L.kind === 'sections' || L.kind === 'fields' ? 'label' : 'name').includes(v.toLowerCase())) v = base + ' ' + i++; return v; };
  if (L.kind === 'sections') { const row = nextDay(L.list); if (taken('label').includes(row.label.toLowerCase())) row.label = row.long = fresh(row.label); L.list.push(row); }
  else if (L.kind === 'fields') { const nm = fresh('New field'); L.list.push({ key: freshKey('f', L.list), label: nm, type: 'text' }); }
  else { const nm = fresh('New type'); L.list.push({ id: idFor(nm, L.list), name: nm }); }
  saveCfg(listTitle(L) + ': added one', () => { L.save(L.list); if (L.kind === 'sections') syncDates(L.list); });      // a new day has a date, so the event's date line follows
};
acts['cfg-del'] = d => {
  const L = listOf(d.l), row = L.list[+d.i];
  if (!row) return;
  if (L.kind === 'sections') { const n = (X.bySec[row.key] || []).length + (X.loose[row.key] || []).length; if (n) { toast('Move or delete its ' + plural(n, 'row') + ' first.'); return false; } }
  if (L.kind === 'fields' && L.list.length === 1) { toast('A table needs at least one field.'); return false; }
  L.list.splice(+d.i, 1);
  saveCfg(listTitle(L) + ': removed ' + (row.name || row.label || ''), () => L.save(L.list));
};
acts['cfg-color'] = d => {
  const L = listOf(d.l), row = L.list[+d.i];
  if (!row || (Number(row.color) || 0) === +d.v) return;
  row.color = +d.v;
  saveCfg('Sections: ' + row.label + ' colour changed', () => L.save(L.list));
};
acts['cfg-up'] = d => { const L = listOf(d.l), i = +d.i; if (i < 1) return; L.list.splice(i - 1, 0, L.list.splice(i, 1)[0]); saveCfg(listTitle(L) + ': order changed', () => L.save(L.list)); };
changes.tbl = (d, t) => {
  const tables = copy(X.cfg.tables), tb = tables[+d.i], v = t.value.trim();
  if (!tb || tb[d.k] === v) return;
  if (d.k === 'name' && (!v || tables.some((x, i) => i !== +d.i && x.name.toLowerCase() === v.toLowerCase()))) { toast(v ? '“' + v + '” is already in use.' : 'A name is needed.'); return; }
  tb[d.k] = v;
  saveCfg('Sheet ' + tb.name + ' edited', () => putCfg({ tables }));
};

export function tableProps(t, i) {
  const ti = idOf(t.id), dis = CW() ? '' : ' disabled';
  return '<label for="tb-' + ti + '-name">Sheet name<input id="tb-' + ti + '-name" data-act="tbl" data-i="' + i + '" data-k="name" value="' + esc(t.name) + '"' + dis + '></label>' +
      '<label for="tb-' + ti + '-group">Group by<select id="tb-' + ti + '-group" data-act="tbl" data-i="' + i + '" data-k="group"' + dis + '><option value="">Nothing</option>' + t.fields.filter(f => ['choice', 'text', 'person'].includes(f.type)).map(f => '<option value="' + esc(f.key) + '"' + (t.group === f.key ? ' selected' : '') + '>' + esc(f.label) + '</option>').join('') + '</select></label>' +
      '<label for="tb-' + ti + '-nav">Heading in the side list<input id="tb-' + ti + '-nav" data-act="tbl" data-i="' + i + '" data-k="nav" value="' + esc(t.nav || '') + '" placeholder="Lists" maxlength="30"' + dis + '></label>';
}

/* A day or section, a table, a list and the event itself are changed and deleted from their own pages, the same way as a row:
   Edit beside the title opens this form,
   and its foot has Delete on the left and Done on the right. Settings keeps the same forms for every one at once. */
const card = (inner, k, del) => '<div class="box page-ed"><div class="ed beside">' + inner + formEnd(k, del) + '</div></div>';
export function secEditor(key) {
  const secsNow = X.cfg.sections || [], i = secsNow.findIndex(s => s.key === key), s = secsNow[i];
  if (!s || !CW()) return '';
  const what = s.kind === 'day' ? 'day' : 'list', n = rowsIn(key);
  return card(rowFields('sections', i, ['long', 'date', 'note']) + moreFields(rowFields('sections', i, ['label', 'color', 'kind'])), 'sec/' + key, S.confirm === 'sec-' + key ? askDel('Delete ' + (s.long || s.label) + ' and ' + plural(n, 'row') + ' in it?', ' data-act="sec-del-yes" data-k="' + esc(key) + '"')
    : delBtn(' data-act="sec-del" data-k="' + esc(key) + '"', 'Delete ' + what));
}
export const rowsIn = key => (X.bySec[key] || []).reduce((a, e) => a + 1 + (X.kids.get(e.id) || []).length, 0) + (X.loose[key] || []).length;
acts['sec-del'] = d => {
  if (X.cfg.sections.length < 2) { toast('An event needs at least one day or list.'); return false; }
  if (rowsIn(d.k)) { S.confirm = 'sec-' + d.k; return; }
  acts['sec-del-yes'](d);
};
acts['sec-del-yes'] = d => {
  const s = X.cfg.sections.find(x => x.key === d.k); if (!s) return;
  const ents = X.bySec[d.k] || [], left = X.cfg.sections.filter(x => x.key !== d.k);
  saveCfg('Deleted ' + (s.long || s.label) + (rowsIn(d.k) ? ' and ' + plural(rowsIn(d.k), 'row') : ''), () => {
    for (const e of ents) { for (const i of X.kids.get(e.id) || []) remove('items', i.id); remove('entries', e.id); }
    for (const i of X.loose[d.k] || []) remove('items', i.id);
    putCfg({ sections: withIds(copy(left)) });
    syncDates(left);
  });
  S.edit = null; S.confirm = null;
  if (S.view === 's' && S.arg === d.k) { setView('overview'); return false; }      // deleted from its own page
};
export function eventEditor() {
  if (!CW()) return '';
  const p = X.plan, tpl = isTemplate(), what = tpl ? 'template' : 'event';
  const pf = (k, label, cls) => '<label class="' + (cls || '') + '" for="ev-' + k + '">' + label + line(' id="ev-' + k + '" data-c="plan" data-id="' + esc(S.plan) + '" data-f="' + k + '"', p[k] || '') + '</label>';
  return card(pf('name', 'Name', 'wide') + (tpl ? '' : pf('dates', 'Dates') + pf('venue', 'Venue', 'wide2')) + pf('note', tpl ? 'What it is for' : 'Note', 'wide'), 'event',
    S.confirm === 'plan' ? askDel('Delete “' + p.name + '” for everyone?', ' data-act="plan-del-yes"') : delBtn(' data-act="plan-del"', 'Delete ' + what));
}

/* ---------- this device ---------- */
export const deviceBox = () => '<div class="box"><div class="pad"><div class="ed beside gap-above"><label for="me">Your name, saved with each change<input id="me" data-act="me" value="' + esc(S.me) + '" autocomplete="name"></label>' +
  '<label for="theme">Colours<select id="theme" data-act="theme">' + [['', 'Match this device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => '<option value="' + v + '"' + (theme() === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
  '<label for="ui-size">Size of text and controls<select id="ui-size" data-act="ui-size">' + SIZES.map(([v, l]) => '<option value="' + v + '"' + (uiSize() === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div></div></div>';
/* Everything is measured in one size, so this one choice scales the whole page on this device. It grows with the window as well. */
const SIZES = [['0.875', 'Smaller'], ['1', 'Usual'], ['1.125', 'Larger'], ['1.25', 'Largest']];
const uiSize = () => { const v = kept.get('app.ui', '1'); return SIZES.some(x => x[0] === v) ? v : '1'; };
changes['ui-size'] = (d, t) => {
  const v = SIZES.some(x => x[0] === t.value) ? t.value : '1';
  if (v === '1') kept.drop('app.ui');
  else kept.set('app.ui', v);
  if (v === '1') document.documentElement.style.removeProperty('--ui');
  else document.documentElement.style.setProperty('--ui', v);
  return false;
};
const theme = () => kept.get('app.theme', '');
changes.me = (d, t) => { S.me = t.value.trim(); kept.set('app.me', S.me); return false; };
changes.theme = (d, t) => { kept.set('app.theme', t.value); if (t.value) document.documentElement.dataset.theme = t.value; else delete document.documentElement.dataset.theme; return false; };
