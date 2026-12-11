/* A sheet's cell, changed where it stands: each kind of column's own control, with what a link, a lookup, a people column and a photo do when they
   are changed. Drawn on a sheet's page, on Master, under a schedule row and on a list's line. */
import { X, CW, changes, acts, S, P } from '../base/state.js';
import { titleField, moneyRole } from '../base/indexing.js';
import { rowTitle, sortedNames, tableDef } from '../base/rows.js';
import { esc, data } from '../base/html.js';
import { formulaOf, formulaText, treeOf, tableByName, fieldByName, lookupRows, linkIds, linkRows, linkChoices, linkText, ERRORS, without, holdsMany } from '../base/calc.js';
import { isErr } from '../base/formula.js';
import { blankVal, peopleIn, unplaced, twice, fieldText, hasName } from '../base/sheets.js';
import { pick, options, privacy, line, chip, addPick } from './ui.js';
import { action, write, curOf, refused } from '../edit/write.js';
import { toast } from '../draw/notice.js';
import { store, api } from '../data/store.js';
import { render } from '../draw/render.js';
import { byText } from '../shared/rules.js';
import { fileUrl, sendable } from '../data/photos.js';
const isNum = f => f.type === 'money' || f.type === 'number';
export const titleIn = (t, r) => hasName(t, r) ? rowTitle(t, r) : 'this row';      // said of a row by what reads the page aloud
/* A cell's box is found by this id when the page is drawn again, and the cursor put back in it (render.js). */
const cellId = (r, f) => 'c-' + r.id + '-' + f.key;
const warns = (f, v) => (f.attention || []).includes(String(v || '')) ? ' data-tone="warn"' : '';
const thumb = (t, r, f, v) => '<a href="' + esc(fileUrl(v)) + '" data-file="' + esc(v) + '" target="_blank" rel="noopener" aria-label="' + esc(f.label + ' of ' + titleIn(t, r)) + '"><img class="thumb" src="' + esc(fileUrl(v)) + '" data-file="' + esc(v) + '" alt="" loading="lazy"></a>';
/* A photo where it belongs: the picture, which opens full size, then a camera to add or change it, and × to take it off. */
export function photoCell(t, r, f) {
  const v = r[f.key], id = 'up-' + r.id + '-' + f.key;
  if (!CW()) return v ? thumb(t, r, f, v) : '';
  return '<span class="phc">' + (v ? thumb(t, r, f, v) : '') + '<label class="pha" for="' + esc(id) + '" title="' + (v ? 'Change the photo' : 'Add a photo') + '"><span class="ic-cam" aria-hidden="true"></span>' +
    '<input type="file" accept="image/*" id="' + esc(id) + '"' + data({ act: 'upload', id: r.id, f: f.key }) + ' aria-label="' + esc((v ? 'Change the photo of ' : 'Add a photo to ') + titleIn(t, r)) + '"></label>' +
    (v ? '<button type="button" class="phx"' + data({ act: 'set', c: 'rows', id: r.id, f: f.key, v: '' }) + ' aria-label="' + esc('Take the photo off ' + titleIn(t, r)) + '" title="Take the photo off">×</button>' : '') + '</span>';
}
/* hint: what an empty box of text or a number says goes in it. */
export function cellEdit(t, r, f, hint) {
  const v = r[f.key], label = f.label + ' of ' + titleIn(t, r);
  if (f.type === 'formula') return formulaCell(t, r, f, label);
  if (f.type === 'people') return peopleEdit(t, r, f);
  if (f.type === 'photo') return photoCell(t, r, f);
  if (f.type === 'link' && f.many) return linkEdit(t, r, f);
  if (!CW()) return f.type === 'check' ? (v ? 'Yes' : '') : esc(fieldText(f, v));
  if (f.type === 'link') return linkOne(t, r, f, label);
  const at = ' id="' + esc(cellId(r, f)) + '"' + data({ c: 'rows', id: r.id, f: f.key }) + ' aria-label="' + esc(label) + '"', ask = at + (hint ? ' placeholder="' + esc(hint) + '"' : '');
  if (f.type === 'choice' || f.type === 'person') return pick('<select class="s"' + at + ' data-v="' + esc(v || '') + '"' + warns(f, v) + '>' + options(f.type === 'person' ? sortedNames() : f.options || [], v || '', '') + '</select>', v || '');
  if (f.type === 'check') return '<input type="checkbox"' + at + (v ? ' checked' : '') + '>';
  if (isNum(f)) return '<input type="number" inputmode="decimal" value="' + esc(v == null ? '' : v) + '"' + ask + ' data-num step="' + (f.type === 'money' ? '0.01' : 'any') + '">';
  if (f.type === 'date') return '<input type="date" value="' + esc(v || '') + '"' + at + '>';
  if (f.type === 'time') return '<input type="time" value="' + esc(v || '') + '"' + at + '>';
  return line(ask, v);
}
/* A formula's cell: changed where it stands when the formula is a list of the rows that link here or a look-up of a drop-down (below), else its result. */
function formulaCell(t, r, f, label) {
  const back = CW() && backOf(t, f), look = !back && lookFor(t, r, f);
  if (back) return backEdit(t, r, f, back);
  if (look) return lookEdit(t, r, f, look);
  const x = formulaOf(t, r, f), bad = isErr(x);
  return '<output class="fx' + (bad ? ' bad' : '') + '" id="' + esc(cellId(r, f)) + '" tabindex="-1" aria-label="' + esc(label) + '"' + (bad ? ' title="' + esc(ERRORS[x.code] || '') + '"' : '') + '>' + esc(formulaText(t, r, f)) + '</output>';
}
/* Two-way links. Where one sheet links to another (each person has a Room, a row of Rooms), a formula on the other sheet can list the rows that
   link to each of its rows: =TEXTJOIN(", ", TRUE, FILTER(People[Name], People[Room] = [Room])). Such a column is changed where it stands: its
   cell shows those rows by name, each with × to take it out, and a drop-down adds another. Either way it is the link that is written (the
   person's Room), so the two sheets cannot disagree.
   Which columns these are is read from the formula itself, as it is parsed, and from the sheets' own columns; nothing here names a sheet or a
   column. The formula's result must be the list: FILTER of another sheet's name column, kept where that sheet's link column to this sheet is
   this sheet's name column (the two sides of = either way round), bare or inside what only joins, sorts or dedupes a list. A count of it,
   or a list of some other column, stays worked out and read-only, as every other formula does. */
const LIST_IN = { TEXTJOIN: 2, SORT: 0, UNIQUE: 0 };      // the functions that hand a list on as a list, and which argument it is
export function backOf(t, f) {
  if (f.type !== 'formula') return null;
  let n = treeOf(String(f.formula || ''));      // one that cannot be read is no node of any kind
  while (n && n.k === 'fn' && n.name in LIST_IN) { if (n.name === 'TEXTJOIN' && n.args.length !== 3) return null; n = n.args[LIST_IN[n.name]]; }      // joined with anything else, it is no longer only the list
  if (!n || n.k !== 'fn' || n.name !== 'FILTER' || n.args.length !== 2) return null;
  const [list, cond] = n.args;
  if (!list || list.k !== 'ref' || !cond || cond.k !== 'bin' || cond.op !== '=') return null;
  const ref = [cond.a, cond.b].find(x => x && x.k === 'ref'), col = [cond.a, cond.b].find(x => x && x.k === 'col'), src = ref && col ? tableByName(list.sheet) : null;
  if (!src || src === t || tableByName(ref.sheet) !== src) return null;
  const shown = fieldByName(src, list.name), lf = fieldByName(src, ref.name), here = fieldByName(t, col.name);
  return shown && shown === titleField(src) && lf && lf.type === 'link' && lf.to === t.id && here && here === titleField(t) ? { src, lf } : null;
}
/* Lookups set where they stand. A formula that looks up a dropdown column of another sheet, =XLOOKUP(key, Sheet[Column], Sheet[Dropdown], ...),
   is a drop-down in its cell: what is picked is written to that dropdown column of every row of the other sheet whose Column holds this row's
   key (the people of a household), so the two sheets cannot disagree. It shows what the first of them has, as XLOOKUP does; a row whose key
   finds no row stays worked out and read-only. Read from the formula and the sheets' own columns, as two-way links are. */
function lookOf(t, f) {
  if (f.type !== 'formula') return null;
  const n = treeOf(String(f.formula || ''));
  if (!n || n.k !== 'fn' || n.name !== 'XLOOKUP' || n.args.length < 3) return null;
  const [key, look, back] = n.args, src = look && look.k === 'ref' ? tableByName(look.sheet) : null;
  if (!src || src === t || !back || back.k !== 'ref' || tableByName(back.sheet) !== src) return null;
  const kf = fieldByName(src, look.name), vf = fieldByName(src, back.name);
  return kf && kf.type !== 'formula' && vf && vf.type === 'choice' ? { src, kf, vf, key } : null;
}
const lookFor = (t, r, f) => { const l = CW() && lookOf(t, f), to = l ? lookupRows(t, r, l.key, l.src, l.kf) : []; return to.length ? Object.assign({ to }, l) : null; };
function lookEdit(t, r, f, l) {
  const x = formulaOf(t, r, f), cur = isErr(x) ? '' : String(x == null ? '' : x);
  return pick('<select id="' + esc(cellId(r, f)) + '" class="s"' + data({ act: 'look-set', t: t.id, id: r.id, k: f.key }) + ' aria-label="' + esc(f.label + ' of ' + titleIn(t, r)) + '"' + warns(f, cur) + '>' + options(l.vf.options || [], cur, '') + '</select>', cur, '');
}
changes['look-set'] = (d, n) => {
  const t = tableDef(d.t), r = t && X.rows.get(d.id), f = t && t.fields.find(x => x.key === d.k), l = r && f ? lookFor(t, r, f) : null;
  if (!l) return false;
  const rows = l.to.filter(x => (x[l.vf.key] || '') !== n.value);
  if (!rows.length) return false;
  action(f.label + ' of ' + rowTitle(t, r) + ': ' + (n.value || 'none'), () => { for (const x of rows) write('rows', x.id, { [l.vf.key]: n.value }); }, { row: rowTitle(t, r), rc: 'rows', rid: r.id });
};
const names = inner => '<span class="hps ppl">' + inner + '</span>';      // a cell of names
function backEdit(t, r, f, b) {
  const name = x => rowTitle(b.src, x), what = titleIn(t, r), rows = X.byTable.get(b.src.id).filter(x => hasName(b.src, x)), have = rows.filter(x => linkIds(x[b.lf.key]).includes(r.id));
  const free = rows.filter(x => !have.includes(x)).sort((x, y) => byText(name(x), name(y)));
  const now = x => { const o = b.lf.many ? null : linkRows(b.lf, x[b.lf.key])[0]; return o ? ' (now in ' + rowTitle(t, o) + ')' : ''; };      // picked, it moves here
  return names(have.map(x => chip(esc(name(x)), data({ act: 'back-rm', id: x.id, f: b.lf.key, v: r.id }), 'Take ' + name(x) + ' out of ' + what)).join('') +
    (free.length ? addPick(cellId(r, f), data({ act: 'back-add', id: r.id, f: b.lf.key }), 'Add to ' + f.label + ' of ' + what, free.map(x => [x.id, name(x) + now(x)])) : ''));
}
const linkOf = (row, key) => { const pt = row && tableDef(row.t), lf = pt && pt.fields.find(x => x.key === key); return lf && lf.type === 'link' ? lf : null; };
const titled = id => { const r = curOf('rows', id), t = r && tableDef(r.t); return t ? rowTitle(t, r) : ''; };
/* Row id linked to row to, through its own link column (key). */
export function linkTo(id, key, to) {
  const p = curOf('rows', id), lf = linkOf(p, key), cur = lf ? linkIds(p[lf.key]) : [];
  if (!lf || cur.includes(to)) return false;
  action('Put “' + titled(id) + '” in “' + titled(to) + '”', () => write('rows', id, { [lf.key]: lf.many ? cur.concat([to]) : to }), { row: titled(id), rc: 'rows', rid: id });
}
changes['back-add'] = (d, n) => linkTo(n.value, d.f, d.id);
acts['back-rm'] = d => {
  const p = curOf('rows', d.id), lf = linkOf(p, d.f);
  if (!lf) return false;
  action('Took “' + titled(p.id) + '” out of “' + titled(d.v) + '”', () => write('rows', p.id, { [lf.key]: without(lf, p[lf.key], d.v) }), { row: titled(p.id), rc: 'rows', rid: p.id });
};
/* A link to one row of another sheet: a drop-down of that sheet's rows. A name it held that no row has (from before the column was a link) stays in sight. */
function linkOne(t, r, f, label) {
  const v = r[f.key], cur = linkIds(v)[0] || '', ch = linkChoices(f), lost = cur && !ch.some(([id]) => id === cur);
  return pick('<select id="' + esc(cellId(r, f)) + '" class="s"' + data({ c: 'rows', id: r.id, f: f.key }) + ' aria-label="' + esc(label) + '">' + options(ch, cur, '') + '</select>', lost ? cur : linkText(f, v), '');
}
/* A link to several rows: their names, each with × to take it off, and a drop-down of the rest to add one. */
function linkEdit(t, r, f) {
  const ids = linkIds(r[f.key]), ch = linkChoices(f), by = new Map(ch), cw = CW(), what = titleIn(t, r), free = ch.filter(([id]) => !ids.includes(id));
  return names(ids.map(id => chip(esc(by.get(id) || id), cw && data({ act: 'link-rm', id: r.id, f: f.key, v: id }), 'Take ' + (by.get(id) || id) + ' off ' + what)).join('') +
    (cw && free.length ? addPick(cellId(r, f), data({ act: 'link-add', id: r.id, f: f.key }), 'Add to ' + f.label + ' of ' + what, free) : ''));
}
changes['link-add'] = (d, n) => { const r = curOf('rows', d.id), cur = linkIds(r && r[d.f]); if (n.value && !cur.includes(n.value)) write('rows', d.id, { [d.f]: cur.concat([n.value]) }); };
acts['link-rm'] = d => { const r = curOf('rows', d.id), cur = linkIds(r && r[d.f]); write('rows', d.id, { [d.f]: cur.filter(x => x !== d.v) }); };
export const columnClass = f => ((holdsMany(f) ? 'c-p' : f.type === 'photo' ? 'c-ph' : isNum(f) ? 'num' : f.type === 'check' ? 'c-q' : f.type === 'date' ? 'c-d' : f.type === 'time' ? 'c-hm' : f.type === 'formula' ? 'c-f' : '') + (comingIn(f) ? ' sec' : '')).trim();
/* Money coming in (a money column set to count as coming in: contributions) is blurred until the eye is pressed, as on Overview (ui.js privacy);
   a cell being typed in shows. */
export const comingIn = f => moneyRole(f) === 'in';
export const hid = cs => !privacy.shown && cs.some(comingIn) ? ' hid' : '';
/* Whether a cell shows nothing (a phone leaves those out of a row's card), and whether a formula's result is a number, which lines up on the right. */
const empty = (t, r, f) => f.type === 'formula' ? formulaText(t, r, f) === '' : blankVal(r[f.key]);
export const cellClass = (t, r, f) => (columnClass(f) + (f.type === 'formula' && backOf(t, f) ? ' c-p' : '') + (f.type === 'formula' && typeof formulaOf(t, r, f) === 'number' ? ' num' : '') + (empty(t, r, f) ? ' e' : '')).trim();
/* ---------- several people in one cell ----------
   Add a person, or take one out with ×. */
function peopleEdit(t, r, f) {
  const have = peopleIn(r, f), free = f.once ? unplaced(t, f) : sortedNames().filter(n => !have.includes(n)), cw = CW(), what = titleIn(t, r);
  const two = f.once ? new Set(twice(t, f).map(([n]) => n)) : new Set();
  return names(have.map(n => chip(esc(n) + (two.has(n) ? ' <b class="bad" title="' + esc(n + ' is in more than one row') + '">×2</b>' : ''), cw && data({ act: 'people-rm', id: r.id, f: f.key, v: n }), 'Take ' + n + ' out of ' + what, two.has(n) ? 'twice' : '')).join('') +
    (cw && free.length ? addPick('pp-' + r.id + '-' + f.key + '-add', data({ act: 'people-add', id: r.id, f: f.key }), 'Add a person to ' + what, free, have.length ? 'Add' : 'Add a person')
      : have.length ? '' : '<span class="muted">' + (cw ? 'Nobody left to place' : 'Nobody yet') + '</span>'));
}
export function addPerson(id, key, name) {
  const r = curOf('rows', id), cur = r && Array.isArray(r[key]) ? r[key] : [];
  if (!r || !name || cur.includes(name)) return false;
  write('rows', id, { [key]: cur.concat([name]) });
}
changes['people-add'] = (d, n) => addPerson(d.id, d.f, n.value);
acts['people-rm'] = d => { const r = curOf('rows', d.id); if (r) write('rows', d.id, { [d.f]: (Array.isArray(r[d.f]) ? r[d.f] : []).filter(x => x !== d.v) }); };
/* ---------- photos ---------- */
const sending = new Map();
changes.upload = (d, t) => sendPhoto(d.id, d.f, t.files && t.files[0]);
/* Send a photo and put it in a row's photo field (f): false, so that nothing is drawn until it is there. */
export function sendPhoto(id, f, file) {
  const ext = file && (/\.(jpe?g|png|webp|gif)$/i.exec(file.name) || [])[0];
  if (!file) return false;
  if (!ext) { toast('Choose a JPEG, PNG, WebP or GIF image.'); return false; }
  const plan = S.plan, path = P() + 'rows/' + id, slot = path + '|' + f, ticket = (sending.get(slot) || 0) + 1;      // the row this photo is for, in the event that is open now
  sending.set(slot, ticket);
  toast('Sending the photo…');
  sendable(file).then(small => api('api/files/' + plan + '/' + id.replace(/[^A-Za-z0-9_-]/g, '') + '-' + Date.now().toString(36) + (small === file ? ext.toLowerCase() : '.jpg'), { method: 'PUT', body: small, raw: true }))
    .then(res => {
      if (sending.get(slot) !== ticket) return;          // another photo was chosen for the same place since: that one is kept
      if (S.plan !== plan || !store.docs.has(path)) { toast('The photo was sent, but its row is no longer open, so it was not attached. Choose it again there.', { stay: true }); return; }
      write('rows', id, { [f]: res.url }); render();
    }, e => { if (sending.get(slot) === ticket) refused(e, 'The photo was not saved'); });
  return false;
}
