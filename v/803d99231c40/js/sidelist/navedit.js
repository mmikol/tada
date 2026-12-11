/* What the side list's + and ⋯ do: add a day, a list, a sheet or a section; rename in place; open a page's form; move a list or a sheet to another
   section; hide one of the app's pages; delete, always asking first. The rules are structure.js's and headings.js's. */
import { S, X, acts, submits } from '../base/state.js';
import { plural } from '../base/format.js';
import { VIEWS, isList } from '../base/model.js';
import { addDay, addSheet, renameSection, renameSheet, rowsIn } from '../edit/structure.js';
import { addHead, headName, moveUnder, removeHead, renameHead, underHead } from './headings.js';
import { foldMoved, renderNav } from './nav.js';
import { setMenu } from './drawer.js';
import { deleteSection } from '../parts/editors.js';
import { deleteSheet } from '../sheets/columns.js';
import { setView } from '../parts/navigate.js';
import { openForm } from '../parts/ui.js';
import { okOrSay, toast } from '../draw/notice.js';
import { putCfg, saveCfg } from '../edit/write.js';

const splitK = k => { const at = k.indexOf(':'); return [k.slice(0, at), k.slice(at + 1)]; };      // "sec:d1" -> ["sec", "d1"]
/* One of these is open at a time: the box for a new name (navAdd), the box that renames (navRen), the question before a delete (navAsk). */
const only = (what, v) => { S.ui.navAdd = S.ui.navRen = S.ui.navAsk = null; if (what) S.ui[what] = v; };

/* ---------- add ---------- */
acts['nav-add-day'] = () => { setView('s', addDay()); return false; };
acts['nav-add'] = d => {      // pressed again, or Cancel (no heading): closed
  const was = S.ui.navAdd, open = d.g && !(was && was.g === d.g && was.kind === d.kind);
  only(open ? 'navAdd' : '', { g: d.g, kind: d.kind });
  renderNav('.nform input');
  return false;
};
submits['nav-add'] = (d, f) => {      // d.navForm: the heading it goes under
  const name = f.elements.name.value.trim(), r = d.kind === 'head' ? addHead(name) : addSheet(name, { list: d.kind === 'list', nav: d.navForm === 'Tables' ? '' : d.navForm });
  if (!okOrSay(r)) return false;
  only('');
  if (d.kind === 'head') return;
  setView('t', r.id);
  return false;
};

/* ---------- rename, edit, move, hide ---------- */
acts['nav-ren'] = d => { only('navRen', d.k); renderNav('.nren input'); return false; };
submits['nav-ren'] = (d, f) => {      // a blank name keeps the old one, without a word; one that cannot be used leaves the box open, with what was typed
  const [kind, id] = splitK(d.navRen), v = f.elements.name.value.trim().slice(0, 60);
  if (v && !okOrSay(kind === 'sec' ? renameSection(id, v, true) : kind === 'tbl' ? renameSheet(id, v) : renameHead(id, v))) return false;
  only('');
  if (v && kind === 'head' && v !== id) foldMoved(id, v);
};
acts['nav-edit'] = d => {      // the page, with its form open
  const [kind, id] = splitK(d.k);
  setView(kind === 'sec' ? 's' : 't', id);
  openForm((kind === 'sec' ? 'sec/' : 'table/') + id);
  setMenu(false);
};
acts['nav-move'] = d => moveUnder(...splitK(d.k), d.g);
acts['nav-hide'] = d => {
  if (!X.cfg.viewsOff.includes(d.v)) saveCfg('Hid ' + Object.fromEntries(VIEWS)[d.v] + ' from the side list', () => putCfg({ viewsOff: X.cfg.viewsOff.concat([d.v]) }));
};

/* ---------- delete ---------- */
const question = {
  sec(key) { const s = X.cfg.sections.find(x => x.key === key), n = rowsIn(key); return s && 'Delete ' + (s.long || s.label) + (n ? ' and ' + plural(n, 'row') + ' in it' : '') + '?'; },
  tbl(id) { const t = X.cfg.tables.find(x => x.id === id), n = t && X.byTable.get(id).length; return t && 'Delete the ' + (isList(t) ? 'list ' : 'sheet ') + t.name + (n ? ' and its ' + plural(n, isList(t) ? 'line' : 'row') : '') + '?'; },
  head(name) {      // a section: what is in it is kept
    const { lists, sheets } = underHead(name), goes = (n, what, to) => n ? plural(n, what) + (n === 1 ? ' moves to ' : ' move to ') + to : '';
    const said = [goes(lists.length, 'list', 'Lists'), goes(sheets.length, 'sheet', headName('Tables'))].filter(Boolean);
    return 'Delete the section ' + name + '?' + (said.length ? ' Its ' + said.join(' and its ') + '.' : '');
  },
};
acts['nav-del'] = d => {
  const [kind, id] = splitK(d.k), q = question[kind](id);
  if (!q) return;
  if (kind === 'sec' && X.cfg.sections.length < 2) { toast('An event needs at least one day or list.'); return false; }
  only('navAsk', { k: d.k, q });
};
acts['nav-ask-no'] = () => { only(''); renderNav(); return false; };
acts['nav-del-yes'] = d => {
  const [kind, id] = splitK(d.k);
  only('');
  if (kind === 'sec') return deleteSection(id);
  if (kind === 'tbl') return deleteSheet(id);
  removeHead(id);
  foldMoved(id);
};
