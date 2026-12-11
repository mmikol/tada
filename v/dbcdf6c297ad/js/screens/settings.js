/* An event's Settings: its details, its sheets, saving it as a template, its data, this device, and what is set once (words, formats, pages, types). */
import { $, data, esc } from '../base/html.js';
import { CW, P, S, W, X, acts, changes, submits, views } from '../base/state.js';
import { plural } from '../base/format.js';
import { hasTypes, isTemplate } from '../base/rows.js';
import { VIEWS, WORDS, isList, slug, templatePack, uniqueKey } from '../base/model.js';
import { eq } from '../shared/rules.js';
import { api, store } from '../data/store.js';
import { deviceBox } from './devicebox.js';
import { eventEnd, listEditor, listKindTitle } from '../parts/editors.js';
import { toast, okOrSay } from '../draw/notice.js';
import { askAgain, loadOrigin, origin, originFault } from '../data/origin.js';
import { renderSoon } from '../draw/render.js';
import { exportPack, planCsv } from '../data/transfer.js';
import { download, fold, head, line, options, href, count } from '../parts/ui.js';
import { action, putCfg, refused, saveCfg, write } from '../edit/write.js';
import { addSheet } from '../edit/structure.js';
import { filesOf } from '../data/photos.js';
submits['table-new'] = () => okOrSay(addSheet($('#newtable').value.trim()));

/* What this event calls things, how it writes money and times, and which views and checks it uses: all kept in its setup, so a template carries them. */
const WORD_LABELS = { owner: 'Leader', helper: 'Helper', entry: 'Schedule row', crew: 'Meal crew' };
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
changes.off = (d, t) => {                              // a page of the side list; ticked means shown
  const viewsOff = X.cfg.viewsOff.filter(x => x !== d.v);
  if (!t.checked) viewsOff.push(d.v);
  saveCfg('View switched ' + (t.checked ? 'on' : 'off'), () => putCfg({ viewsOff }));
};
submits['template-save'] = () => {
  const name = $('#tpl-name').value.trim(), keep = { rows: $('#tpl-rows').checked, people: $('#tpl-people').checked, tables: $('#tpl-tables').checked };
  if (!name) return false;
  const docs = [];
  for (const [path, data] of store.docs) if (path.startsWith(P()) && !/^(log|meta)\//.test(path.slice(P().length))) docs.push({ path: path.slice(P().length), data });
  const pack = templatePack({ id: uniqueKey('tpl-' + (slug(name) || 'template'), X.plans.map(p => p.id)), name, note: '', config: X.cfg, people: X.people, docs, keep });
  api('api/plans/import', { method: 'POST', body: pack }).then(() => toast('Saved as the template “' + name + '”. New events can start from it.'), e => refused(e, 'Not saved'));
};

/* What is used: the event, its sheets, saving it as a template, its data and this device. The rest is set once, if ever, and waits closed
   under More settings. */
views.settings = () => head('Settings') + eventBox() + sheetsBox() + (CW() && !isTemplate() ? templateBox() : '') + dataBox() + '<h3>This device</h3>' + deviceBox() + moreSettings();

const locked = () => CW() ? '' : ' disabled';
function eventBox() {
  const tpl = isTemplate();
  const field = (k, label) => '<label for="pl-' + k + '">' + label + line(' id="pl-' + k + '"' + data({ c: 'plan', id: S.plan, f: k }) + locked(), X.plan[k] || '') + '</label>';
  return '<h3>' + (tpl ? 'Template' : 'Event') + '</h3><div class="box"><div class="pad"><div class="ed beside">' + field('name', 'Name') + (tpl ? '' : field('dates', 'Dates') + field('venue', 'Venue')) + field('note', tpl ? 'What it is for' : 'Note') + '</div></div></div>';
}
function sheetsBox() {      // a list has nothing to set: it is renamed, moved and deleted from the side list
  const row = t => '<div class="rr"><div class="who"><a class="lnk" href="' + esc(href('t', t.id)) + '">' + esc(t.name) + '</a>' + count(X.byTable.get(t.id).length) + '</div>' +
    (CW() ? '<div class="ctl"><button type="button" class="btn sm"' + data({ act: 'nav-edit', k: 'tbl:' + t.id }) + '>Edit</button></div>' : '') + '</div>';
  return '<h3>Sheets</h3>' + (CW() ? '<div class="box in"><form class="add" data-act="table-new"><input id="newtable" placeholder="New sheet, e.g. Vendors" aria-label="Name of the new sheet" autocomplete="off" required><button class="btn" type="submit">Add sheet</button></form></div>' : '') +
    '<div class="box">' + X.cfg.tables.filter(t => !isList(t)).map(row).join('') + '</div>';
}
const templateBox = () => '<h3>Save as a template</h3><div class="box in"><p class="muted hint">Keeps this event’s setup for the next one, without its dates, progress or costs.</p>' +
  '<form class="add tplf" data-act="template-save"><input id="tpl-name" placeholder="Name of the template" aria-label="Name of the template" autocomplete="off" required>' +
  '<span class="row" style="flex-basis:100%"><label class="chk" for="tpl-rows"><input type="checkbox" id="tpl-rows" checked> ' + esc(W().Entries) + '</label><label class="chk" for="tpl-people"><input type="checkbox" id="tpl-people"> People, groups and who leads what</label>' +
  '<label class="chk" for="tpl-tables"><input type="checkbox" id="tpl-tables"> Sheet rows</label></span><button class="btn" type="submit">Save as template</button></form></div>';
const dataBox = () => '<h3>Data</h3><div class="box in"><div class="tools"><button type="button" class="btn" data-act="event-json">Export ' + (isTemplate() ? 'template' : 'event') + ' (.json)</button><button type="button" class="btn" data-act="event-csv">' + esc(W().Entries) + ' (.csv)</button></div>' +
    (CW() ? '<div class="tools">' + eventEnd() + '</div>' : '') + '</div>';
function moreSettings() {
  const open = S.ui.moreSet || /^cfg-/.test(S.ui.fold || '');
  return '<button type="button" class="fh more-set" id="more-set" data-act="more-set" aria-expanded="' + !!open + '"><span>More settings</span><small>' + (open ? 'Hide' : 'Wording, side list, days and types') + '</small></button>' +
    (open ? wordingBox() + sideListBox() + '<h3>Vocabulary</h3>' + ['sections'].concat(hasTypes() ? ['entryTypes'] : []).map(l => fold('cfg-' + l, X.cfg[l].length, listKindTitle(l), () => listEditor(l), true)).join('') + importBox() : '');
}
function wordingBox() {
  const words = X.cfg.words || {};
  return '<h3>Wording and formats</h3><p class="muted hint">Leave a word empty to use the usual one.</p><div class="box"><div class="pad"><div class="ed beside">' +
    Object.keys(WORDS).map(k => '<label for="wd-' + k + '">' + WORD_LABELS[k] + '<input id="wd-' + k + '"' + data({ act: 'word', k }) + ' value="' + esc(words[k] || '') + '" placeholder="' + esc(WORDS[k]) + '" maxlength="24"' + locked() + '></label>').join('') +
    '<label for="fm-currency">Currency sign<input id="fm-currency"' + data({ act: 'format', k: 'currency' }) + ' value="' + esc(X.fmt.currency) + '" maxlength="4"' + locked() + '></label>' +
    '<label for="fm-clock">Clock<select id="fm-clock"' + data({ act: 'format', k: 'clock' }) + locked() + '>' + options([['12', '12-hour (3:30 PM)'], ['24', '24-hour (15:30)']], X.fmt.clock) + '</select></label></div></div></div>';
}
const sideListBox = () => '<h3>Side list</h3><div class="box in"><div class="tools">' +
  VIEWS.map(([v, label]) => '<label class="chk" for="vw-' + v + '"><input type="checkbox" id="vw-' + v + '"' + data({ act: 'off', v }) + (X.off.has(v) ? '' : ' checked') + locked() + '> ' + label + '</label>').join('') + '</div></div>';
function importBox() {      // only for an event made from a document, whose rows came with notes about where each was in it
  if (!CW() || !X.origin) return '';
  const notes = importNotes() || [], why = originFault();
  const left = (notes.length ? '<div class="tools"><button type="button" class="btn" data-act="import-clear">Clear ' + plural(notes.length, 'note') + ' the import wrote</button></div>' : '') +
    (why ? '<p class="muted">The event as first loaded could not be fetched. ' + esc(why) + ' <button type="button" class="btn sm" data-act="origin-retry">Try again</button></p>' : '');
  return left ? '<h3>From the import</h3><div class="box in">' + left + '</div>' : '';
}
acts['origin-retry'] = askAgain;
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
/* Text the import wrote, not a person: notes on rows (and "as written" remarks in tables) still exactly as first loaded, each [collection, row, field];
   null until the event as first loaded has arrived. Clearing them is one change, so Undo brings them back. */
function importNotes() {
  if (!origin()) { if (!originFault()) loadOrigin().then(renderSoon, renderSoon); return null; }
  const asLoaded = (c, r, k) => { const o = origin().get(c + '/' + r.id); return !!o && typeof r[k] === 'string' && r[k] !== '' && o[k] === r[k]; };
  const notes = [];
  for (const r of X.entries.values()) if (asLoaded('entries', r, 'notes')) notes.push(['entries', r, 'notes']);
  for (const r of X.rows.values()) for (const k of Object.keys(r)) if (/\bas written: /.test(String(r[k])) && asLoaded('rows', r, k)) notes.push(['rows', r, k]);
  return notes;
}
acts['import-clear'] = () => {
  const notes = importNotes();
  if (notes && notes.length) action('Cleared ' + plural(notes.length, 'note') + ' the import wrote', () => { for (const [c, r, k] of notes) write(c, r.id, { [k]: '' }, r); });
};
acts['event-csv'] = () => { download(S.plan + '.csv', planCsv(), 'text/csv'); return false; };
