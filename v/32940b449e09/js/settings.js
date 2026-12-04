/* Settings: the event's own vocabulary (sections, entry types, item kinds, statuses, tables), its details, and its data. */
import { $, esc } from './html.js';
import { CW, P, S, W, X, acts, changes, store, submits, views } from './state.js';
import { plural } from './format.js';
import { isTemplate } from './rows.js';
import { LIST_FIELDS, VIEWS, WORDS, isList, slug, templatePack, uniqueKey } from './model.js';
import { copy, eq } from './rules.js';
import { api } from './store.js';
import { filesOf } from './remote.js';
import { deviceBox, listEditor, listOf, nextDay, rowsIn, syncDates, tableProps, titleOf } from './editors.js';
import { HEADS, foldMoved, navHead, ownHeads, sameHead, splitK } from './nav.js';
import { setView } from './navigate.js';
import { toast } from './notice.js';
import { loadOrigin, origin, originFailed } from './origin.js';
import { renderSoon } from './render.js';
import { exportPack, planCsv } from './transfer.js';
import { askDel, delBtn, download, fold, head, line } from './ui.js';
import { action, putCfg, refused, remove, saveCfg, write } from './write.js';
/* From the side list: a new day under Schedule, a section of the event's own, or a new list or sheet under the heading whose + was pressed. */
submits['nav-add'] = d => {
  const name = String(d.name || '').trim();
  if (d.kind === 'head') return addHead(name);
  if (d.kind === 'sheet' || d.kind === 'list') { const id = newSheet(name, d.g, d.kind === 'list'); if (id) { S.ui.navAdd = null; setView('t', id); } return false; }
  if (d.kind !== 'day') return false;
  const list = copy(X.cfg.sections), row = nextDay(list, name);
  if (!name) { const base = row.label; for (let i = 2; list.some(s => sameHead(s.label, row.label)); i++) row.label = row.long = base + ' ' + i; }      // a name a list already has gets a number
  if (list.some(s => String(s.label).toLowerCase() === row.label.toLowerCase())) { toast('“' + row.label + '” is already in use.'); return false; }
  const at = list.map(s => s.kind).lastIndexOf(row.kind);
  list.splice(at < 0 ? list.length : at + 1, 0, row);          // a day after the other days
  saveCfg('Added the day ' + row.label, () => { putCfg({ sections: list }); if (row.date) syncDates(list); });
  S.ui.navAdd = null; setView('s', row.key);
  return false;
};
/* A section of the event's own in the side list, empty until a list or a sheet is added to it or moved there. */
const BUILT_IN = ['schedule', 'lists', 'sheets', 'tables', 'people', 'more', 'plan', 'follow up', 'event', 'template'];
function addHead(name) {
  if (!name) { toast('A section needs a name.'); return false; }
  if (BUILT_IN.includes(name.toLowerCase()) || ownHeads().some(h => h.toLowerCase() === name.toLowerCase())) { toast('“' + name + '” is already in use.'); return false; }
  saveCfg('Added the section ' + name, () => putCfg({ navHeads: X.cfg.navHeads.concat([name]) }));
  S.ui.navAdd = null;
}
/* What a section of the event's own holds: its lists and its sheets. */
const inHead = h => ({ lists: X.cfg.sections.filter(s => s.kind !== 'day' && navHead(s) === h).concat(X.cfg.tables.filter(t => isList(t) && navHead(t) === h)), sheets: X.cfg.tables.filter(t => !isList(t) && navHead(t) === h) });
acts['nav-move'] = d => {                               // a list or a sheet to another section (Lists & Sheets, or one of the event's own)
  const [kind, id] = splitK(d.k), place = x => { if (d.g === 'Tables') delete x.nav; else x.nav = d.g; }, where = HEADS[d.g] || d.g;
  if (kind === 'sec') { const L = listOf('sections'), s = L.list.find(x => x.key === id); if (!s) return; place(s); saveCfg('Moved ' + s.label + ' to ' + where, () => L.save(L.list)); }
  else { const tables = copy(X.cfg.tables), x = tables.find(y => y.id === id); if (!x) return; place(x); saveCfg('Moved ' + x.name + ' to ' + where, () => putCfg({ tables })); }
};
/* A new sheet, with a name and a notes field, or a new list (lines, each with a tick box and a photo), under the heading it was added from; a missing or
   taken name is refused with a word. Returns its id. */
function newSheet(name, nav, list) {
  const tables = copy(X.cfg.tables), what = list ? 'list' : 'sheet';
  if (!name) { toast('A ' + what + ' needs a name.'); return ''; }
  if (tables.some(x => x.name.toLowerCase() === name.toLowerCase())) { toast('“' + name + '” is already in use.'); return ''; }
  const id = uniqueKey(slug(name) || 'table', tables.map(x => x.id));
  tables.push(Object.assign({ id, name, one: 'row', group: '', fields: list ? LIST_FIELDS() : [{ key: 'name', label: 'Name', type: 'text', title: true }, { key: 'notes', label: 'Notes', type: 'long' }] }, list ? { list: true } : null, nav && nav !== 'Tables' ? { nav } : null));
  saveCfg('Added ' + what + ' ' + name, () => putCfg({ tables }));
  return id;
}
submits['table-new'] = () => { const id = newSheet($('#newtable').value.trim()); if (!id) return false; S.ui.fold = 'tb-' + id; };
acts['table-del'] = d => { S.confirm = 'table-' + d.id; };
acts['table-del-yes'] = d => {
  const t = X.cfg.tables.find(x => x.id === d.id), rows = X.byTable.get(d.id) || [];
  if (!t) return;
  saveCfg('Deleted ' + (isList(t) ? 'list ' : 'sheet ') + t.name + ' and ' + plural(rows.length, isList(t) ? 'line' : 'row'), () => { for (const r of rows) remove('rows', r.id); putCfg({ tables: X.cfg.tables.filter(x => x.id !== d.id) }); });
  S.confirm = null; S.ui.fold = null;
  if (S.view === 't' && S.arg === d.id) { S.edit = null; setView('overview'); return false; }      // deleted from its own page
};

/* The side list's ⋯ menus: rename in place, delete (asking first when rows would go with it), hide a built-in page, add the next day. */
acts['nav-add-day'] = () => submits['nav-add']({ g: 'Plan', kind: 'day', name: '' });
acts['nav-del'] = d => {
  const [kind, id] = splitK(d.k);
  if (kind === 'sec') {
    const s = X.cfg.sections.find(x => x.key === id); if (!s) return;
    if (X.cfg.sections.length < 2) { toast('An event needs at least one day or list.'); return false; }
    if (!rowsIn(id)) return acts['nav-del-yes'](d);
    S.ui.navAsk = { k: d.k, q: 'Delete ' + (s.long || s.label) + ' and ' + plural(rowsIn(id), 'row') + ' in it?' };
  } else if (kind === 'tbl') {
    const t = X.cfg.tables.find(x => x.id === id), n = (X.byTable.get(id) || []).length; if (!t) return;
    S.ui.navAsk = { k: d.k, q: 'Delete the ' + (isList(t) ? 'list ' : 'sheet ') + t.name + (n ? ' and its ' + plural(n, isList(t) ? 'line' : 'row') : '') + '?' };
  } else if (kind === 'head') {
    const { lists, sheets } = inHead(id), bits = [lists.length && plural(lists.length, 'list'), sheets.length && plural(sheets.length, 'sheet')].filter(Boolean);
    if (!bits.length) return acts['nav-del-yes'](d);
    S.ui.navAsk = { k: d.k, q: 'Delete the section ' + id + '? Its ' + bits.join(' and ') + ' move to ' + HEADS.Tables + '.' };
  }
};
acts['nav-del-yes'] = d => {
  S.ui.navAsk = null;
  const [kind, id] = splitK(d.k);
  if (kind === 'sec') return acts['sec-del-yes']({ k: id });
  if (kind === 'tbl') return acts['table-del-yes']({ id });
  const L = listOf('sections'), tables = copy(X.cfg.tables);      // a section: what it held moves to Lists & Sheets, nothing is deleted with it
  for (const x of L.list.concat(tables)) if (x.kind !== 'day' && navHead(x) === id) delete x.nav;
  saveCfg('Deleted the section ' + id, () => { L.save(L.list); putCfg({ tables, navHeads: X.cfg.navHeads.filter(h => !sameHead(h, id)) }); });
  foldMoved(id);
};
acts['nav-hide'] = d => {
  if (X.cfg.viewsOff.includes(d.v)) return;
  saveCfg('Hid ' + ((VIEWS.find(v => v[0] === d.v) || [])[1] || d.v) + ' from the side list', () => putCfg({ viewsOff: X.cfg.viewsOff.concat([d.v]) }));
};
submits['nav-ren'] = d => {
  const [kind, id] = splitK(d.k), v = String(d.name || '').trim().slice(0, 60), taken = n => toast('“' + n + '” is already in use.');
  if (!v) return;
  if (kind === 'sec') {
    const L = listOf('sections'), s = L.list.find(x => x.key === id);
    if (!s || s.label === v) return;
    if (L.list.some(x => x.key !== id && String(x.label).toLowerCase() === v.toLowerCase())) return taken(v);
    const was = s.label; s.label = v; s.long = v;
    saveCfg('Renamed ' + was + ' to ' + v, () => L.save(L.list));
  } else if (kind === 'tbl') {
    const tables = copy(X.cfg.tables), t = tables.find(x => x.id === id);
    if (!t || t.name === v) return;
    if (tables.some(x => x.id !== id && x.name.toLowerCase() === v.toLowerCase())) return taken(v);
    const was = t.name; t.name = v;
    saveCfg('Renamed the sheet ' + was + ' to ' + v, () => putCfg({ tables }));
  } else if (kind === 'head') {                          // a section is its name in the side list's own list and in what it holds: all change together
    if (v === id) return;
    if (BUILT_IN.includes(v.toLowerCase()) || ownHeads().some(h => h !== id && h.toLowerCase() === v.toLowerCase())) return taken(v);
    const L = listOf('sections'), tables = copy(X.cfg.tables);
    for (const x of L.list.concat(tables)) if (x.kind !== 'day' && navHead(x) === id) x.nav = v;
    const heads = [];
    for (const h of X.cfg.navHeads.map(h => sameHead(h, id) ? v : h)) if (!heads.some(x => sameHead(x, h))) heads.push(h);
    saveCfg('Renamed the section ' + id + ' to ' + v, () => { L.save(L.list); putCfg({ tables, navHeads: heads }); });
    foldMoved(id, v);
  }
};

/* What this event calls things, how it writes money and times, and which views and checks it uses: all kept in its setup, so a template carries them. */
const WORD_LABELS = { owner: 'Leader', helper: 'Helper', entry: 'Schedule row', item: 'Line item', task: 'A line to do', thing: 'A line to have', crew: 'Meal plan crew line' };
changes.word = (d, t) => {                             // an empty box, or the usual word, takes the word out: the usual one shows again
  const words = Object.assign({}, X.cfg.words), v = t.value.trim().slice(0, 24);
  if (v && v !== WORDS[d.k]) words[d.k] = v; else delete words[d.k];
  if (eq(words, X.cfg.words || {})) { t.value = words[d.k] || ''; return false; }
  saveCfg('Wording: ' + (v || WORDS[d.k]), () => putCfg({ words }));
};
changes.format = (d, t) => {                           // only the one format changes: a change to the other one made meanwhile stays
  const v = d.k === 'currency' ? t.value.trim().slice(0, 4) : t.value;
  if ((X.fmt[d.k] || '') === v) return false;
  saveCfg('Formats changed', () => putCfg({ format: Object.assign({}, X.cfg.format, { [d.k]: v }) }));
};
changes.off = (d, t) => {                              // d.g: viewsOff or checksOff; ticked means on
  const list = (X.cfg[d.g] || []).filter(x => x !== d.v);
  if (!t.checked) list.push(d.v);
  saveCfg((d.g === 'viewsOff' ? 'View ' : 'Check ') + (t.checked ? 'switched on' : 'switched off'), () => putCfg({ [d.g]: list }));
};
submits['template-save'] = () => {
  const name = $('#tpl-name').value.trim(), keep = { rows: $('#tpl-rows').checked, people: $('#tpl-people').checked, tables: $('#tpl-tables').checked };
  if (!name) return false;
  const docs = [];
  for (const [path, data] of store.docs) if (path.startsWith(P()) && !/^(log|meta)\//.test(path.slice(P().length))) docs.push({ path: path.slice(P().length), data });
  const pack = templatePack({ id: uniqueKey('tpl-' + (slug(name) || 'template'), X.plans.map(p => p.id)), name, note: '', config: X.cfg, people: X.people, docs, keep });
  api('api/plans/import', { method: 'POST', body: pack }).then(() => toast('Saved as the template “' + name + '”. New events can start from it.'), e => refused(e, 'Not saved'));
};

views.settings = () => {
  const p = X.plan, dis = CW() ? '' : ' disabled', w = X.cfg.words || {}, tpl = isTemplate(), what = tpl ? 'template' : 'event';
  const pf = (k, label, cls) => '<label class="' + (cls || '') + '" for="pl-' + k + '">' + label + line(' id="pl-' + k + '" data-c="plan" data-id="' + esc(S.plan) + '" data-f="' + k + '"' + dis, p[k] || '') + '</label>';
  /* What is used: the event, its sheets, saving it as a template, its data and this device. The rest is set once, if ever, and waits closed
     under More settings. */
  let h = head('Settings') + '<h3>' + (tpl ? 'Template' : 'Event') + '</h3><div class="box"><div class="pad"><div class="ed beside">' + pf('name', 'Name') + (tpl ? '' : pf('dates', 'Dates') + pf('venue', 'Venue')) + pf('note', tpl ? 'What it is for' : 'Note') + '</div></div></div>';

  h += '<h3>Sheets</h3>';
  X.cfg.tables.forEach((t, i) => {
    if (isList(t)) return;      // a list has nothing to set: it is renamed, moved and deleted from the side list
    h += fold('tb-' + t.id, (X.byTable.get(t.id) || []).length, t.name, () => '<div class="pad"><div class="ed beside">' + tableProps(t, i) + '</div></div>' +
      '<div class="gh">Fields</div>' + listEditor('fields:' + t.id) + (CW() ? '<div class="pad fe">' + (S.confirm === 'table-' + t.id ? askDel('Delete the sheet and its ' + plural((X.byTable.get(t.id) || []).length, 'row') + '?', ' data-act="table-del-yes" data-id="' + esc(t.id) + '"')
        : delBtn(' data-act="table-del" data-id="' + esc(t.id) + '"', 'Delete sheet')) + '</div>' : ''), true);
  });
  if (CW()) h += '<div class="box in"><form class="add" data-act="table-new"><input id="newtable" placeholder="New sheet, e.g. Vendors" aria-label="Name of the new sheet" autocomplete="off" required><button class="btn" type="submit">Add sheet</button></form></div>';

  if (CW() && !tpl) h += '<h3>Save as a template</h3><div class="box in"><p class="muted hint">Keeps this event’s setup for the next one, without its dates, progress or costs.</p>' +
    '<form class="add tplf" data-act="template-save"><input id="tpl-name" placeholder="Name of the template" aria-label="Name of the template" autocomplete="off" required>' +
    '<span class="row" style="flex-basis:100%"><label class="chk" for="tpl-rows"><input type="checkbox" id="tpl-rows" checked> ' + esc(W().Entries + ' and ' + W().items) + '</label><label class="chk" for="tpl-people"><input type="checkbox" id="tpl-people"> People, groups and who leads what</label>' +
    '<label class="chk" for="tpl-tables"><input type="checkbox" id="tpl-tables"> Sheet rows</label></span><button class="btn" type="submit">Save as template</button></form></div>';
  h += '<h3>Data</h3><div class="box in"><div class="tools"><button type="button" class="btn" data-act="event-json">Export ' + what + ' (.json)</button><button type="button" class="btn" data-act="event-csv">' + esc(W().Entries + ' and ' + W().items) + ' (.csv)</button></div>';
  if (CW()) h += '<div class="tools">' + (S.confirm === 'plan' ? askDel('Delete “' + p.name + '” for everyone?', ' data-act="plan-del-yes"') : '<button type="button" class="btn danger" data-act="plan-del">Delete ' + what + '</button>') + '</div>';
  h += '</div><h3>This device</h3>' + deviceBox();

  const open = S.ui.moreSet || /^cfg-/.test(S.ui.fold || '');
  h += '<button type="button" class="fh more-set" id="more-set" data-act="more-set" aria-expanded="' + !!open + '"><span>More settings</span><small>' + (open ? 'Hide' : 'Wording, side list, days and types') + '</small></button>';
  if (!open) return h;
  h += '<h3>Wording and formats</h3><p class="muted hint">Leave a word empty to use the usual one.</p><div class="box"><div class="pad"><div class="ed beside">' +
    Object.keys(WORDS).map(k => '<label for="wd-' + k + '">' + WORD_LABELS[k] + '<input id="wd-' + k + '" data-act="word" data-k="' + k + '" value="' + esc(w[k] || '') + '" placeholder="' + esc(WORDS[k]) + '" maxlength="24"' + dis + '></label>').join('') +
    '<label for="fm-currency">Currency sign<input id="fm-currency" data-act="format" data-k="currency" value="' + esc(X.fmt.currency) + '" maxlength="4"' + dis + '></label>' +
    '<label for="fm-clock">Clock<select id="fm-clock" data-act="format" data-k="clock"' + dis + '>' + [['12', '12-hour (3:30 PM)'], ['24', '24-hour (15:30)']].map(([v, l]) => '<option value="' + v + '"' + (X.fmt.clock === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div></div></div>';

  h += '<h3>Side list</h3><div class="box in"><div class="tools">' + VIEWS.map(([v, label]) => '<label class="chk" for="vw-' + v + '"><input type="checkbox" id="vw-' + v + '" data-act="off" data-g="viewsOff" data-v="' + v + '"' + (X.off.has(v) ? '' : ' checked') + dis + '> ' + label + '</label>').join('') + '</div></div>';

  h += '<h3>Vocabulary</h3>';
  for (const l of ['sections', 'entryTypes']) h += fold('cfg-' + l, (X.cfg[l] || []).length, titleOf(l), () => listEditor(l), true);

  const auto = CW() && !tpl ? importText() : null;      // clean-ups left over from the first import
  let left = '';
  if (auto && auto.notes.length) left += '<div class="tools"><button type="button" class="btn" data-act="import-clear" data-v="notes">Clear ' + plural(auto.notes.length, 'note') + ' the import wrote</button></div>';
  if (left) h += '<h3>From the import</h3><div class="box in">' + left + '</div>';
  return h;
};
acts['more-set'] = () => {
  S.ui.moreSet = !(S.ui.moreSet || /^cfg-/.test(S.ui.fold || ''));
  if (!S.ui.moreSet && /^cfg-/.test(S.ui.fold || '')) S.ui.fold = null;
  if (S.ui.moreSet) S.jump = 'more-set';
};
acts['event-json'] = () => {                           // the event and its photos in one file, so it can be taken to another copy of the app whole
  const pack = exportPack(), id = S.plan, photos = pack.docs.flatMap(d => Object.values(d.data)).filter(v => typeof v === 'string' && v.startsWith('files/' + id + '/'));
  filesOf(photos, id).then(r => {
    download(id + '.json', JSON.stringify(Object.keys(r.files).length ? Object.assign(pack, { files: r.files }) : pack), 'application/json');
    if (r.missed) toast('Only ' + (r.asked - r.missed) + ' of ' + plural(r.asked, 'photo') + ' could be read, so the file is missing the rest. Export again when the connection is steady.', { stay: true });
  });
  return false;
};
/* Text the import wrote, not a person: notes on rows (and "as written" remarks in tables) still exactly as first loaded. Clearing them is one change,
   so Undo brings them back. */
function importText() {
  if (!origin()) { if (!originFailed()) loadOrigin().then(renderSoon, renderSoon); return null; }
  const same = (c, r, k) => { const o = origin().get(c + '/' + r.id); return !!o && typeof r[k] === 'string' && r[k] !== '' && o[k] === r[k]; };
  const notes = [];
  for (const c of ['entries', 'items']) for (const r of X[c].values()) if (same(c, r, 'notes')) notes.push([c, r, 'notes']);
  for (const r of X.rows.values()) for (const k of Object.keys(r)) if (/\bas written: /.test(String(r[k])) && same('rows', r, k)) notes.push(['rows', r, k]);
  return { notes };
}
acts['import-clear'] = d => {
  const auto = importText();
  if (!auto) return;
  if (d.v === 'notes' && auto.notes.length) action('Cleared ' + plural(auto.notes.length, 'note') + ' the import wrote', () => { for (const [c, r, k] of auto.notes) write(c, r.id, { [k]: '' }, r); });
};
acts['event-csv'] = () => { download(S.plan + '.csv', planCsv(), 'text/csv'); return false; };
acts['plan-del'] = () => { S.confirm = 'plan'; };
acts['plan-del-yes'] = () => {
  const back = isTemplate() ? '#/~/templates' : '#/';
  api('api/plans/' + S.plan, { method: 'DELETE' }).then(() => { location.hash = back; }, e => refused(e, 'Not deleted'));
  return false;
};

