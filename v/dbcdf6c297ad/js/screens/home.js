/* The screens across events: the list of them, starting a new one, the templates to start from, and the app's own settings. */
import { $, data, esc } from '../base/html.js';
import { S, X, acts, changes, submits, views } from '../base/state.js';
import { pct, plural } from '../base/format.js';
import { newPlan, slug, uniqueKey } from '../base/model.js';
import { api, store } from '../data/store.js';
import { events, templates } from './across.js';
import { deviceBox } from './devicebox.js';
import { findBox } from '../parts/find.js';
import { toast } from '../draw/notice.js';
import { appName, render } from '../draw/render.js';
import { whenText } from '../base/stats.js';
import { askDel, head, progress } from '../parts/ui.js';
import { refused, setArchived } from '../edit/write.js';
import { byText, refusal } from '../shared/rules.js';
import { joinForm, missedSay, sharing } from './sharing.js';
import { STATIC, demoOn, spaceInfo, setDemo } from '../data/place.js';
import { bringHere } from '../data/join.js';

const edit = () => S.role === 'edit';
views.home = () => (views['~' + S.hv] || views['~events'])();
/* On the list of events: which plan this is, and for a device with nothing on it the way into a shared one. Events made on this device before it
   joined are not in the shared plan; they are said to be here, with the way to bring them in. */
function where() {
  if (!STATIC) return '';
  if (demoOn()) return '<p class="muted where">Demo mode <button type="button" class="btn sm" data-act="demo-off">Leave the demo</button></p>';
  const s = spaceInfo();
  if (s) {
    const apart = store.loaded ? (S.own || []).filter(e => !X.plans.some(p => p.carried === e.mark)) : [];      // compared with the shared list only once it is here
    return '<p class="muted where">Shared plan: ' + esc(s.repo) + (S.why ? '<br>' + esc(S.why) : '') + '</p>' +
      (apart.length && edit() ? '<p class="muted where">' + esc(plural(apart.length, 'event') + ' made on this device before it joined ' + (apart.length === 1 ? 'is' : 'are') + ' kept here, outside the shared plan: ' + apart.map(e => e.name).join(', ') + '.') +
        ' <button type="button" class="btn sm" data-act="bring-own">Bring ' + (apart.length === 1 ? 'it' : 'them') + ' in</button></p>' : '');
  }
  return '<p class="muted where">These events are kept on this device only.' + (X.events.length ? '' : ' Were you sent an invitation? Paste the link here to open the shared plan.') + '</p>' + (X.events.length ? '' : joinForm('ev-invite'));
}
acts['bring-own'] = (d, t) => {
  if (S.ui.bringing) return false;                       // a second tap while the first is copying would copy them twice
  S.ui.bringing = true; t.disabled = true;
  toast('Copying…');
  bringHere(m => toast(m)).finally(() => { S.ui.bringing = false; }).then(r => toast(r.n ? plural(r.n, 'event') + ' brought into the shared plan.' + missedSay(r.missed) : 'Nothing needed bringing.', { stay: !!r.missed }),
    e => refused(e, 'Not brought in'));      // lost access changes the page the way every refused write does
  return false;
};

/* ---------- starting something new ---------- */
/* The form for a new event (or, with kind "template", a new template): a name, what to start from, and for an event its days. */
function startForm(kind) {
  const tpl = kind === 'template', pick = S.ui.from || 'blank';      // a new event starts blank unless a template was chosen
  const opt = (v, label, days) => '<option value="' + esc(v) + '"' + (days != null ? ' data-days="' + (Number(days) || 0) + '"' : '') + (v === pick ? ' selected' : '') + '>' + esc(label) + '</option>';
  const days = Number((X.templates.find(t => 't:' + t.id === pick) || {}).days) || 1;
  return '<form class="ed beside newev"' + data({ act: 'event-new', kind: (tpl ? 'template' : '') }) + '><label class="wide2" for="np-name">Name<input id="np-name" placeholder="' + (tpl ? 'What the template is for' : 'What the event is called') + '" autocomplete="off" required></label>' +
    '<label for="np-tpl">Start from<select id="np-tpl" data-act="event-new-from">' + (X.templates.length ? '<optgroup label="A template">' + X.templates.map(t => opt('t:' + t.id, t.name, t.days)).join('') + '</optgroup>' : '') + '<optgroup label="Nothing">' + opt('blank', 'Blank', 1) + '</optgroup>' +
    (X.events.length ? '<optgroup label="The same setup as">' + X.events.map(p => opt('p:' + p.id, p.name)).join('') + '</optgroup>' : '') + '</select></label>' +
    (tpl ? '' : '<label for="np-first">First day<input id="np-first" type="date"></label>') + '<label for="np-days">Days<input id="np-days" type="number" min="' + (tpl ? 0 : 1) + '" max="31" value="' + days + '"></label>' +
    '<div class="wide row"><button class="btn pri" type="submit">Create</button><button type="button" class="btn"' + data({ act: 'ui', k: 'newEvent' }) + '>Cancel</button></div></form>';
}
changes['event-new-from'] = (d, t) => {      // a template suggests how many days it was made for
  const o = t.selectedOptions[0], n = o && o.dataset.days;
  if (n) $('#np-days').value = n;
  return false;
};
const importPack = pack => api('api/plans/import', { method: 'POST', body: pack, say: m => toast(m) }).then(r => {
  S.ui.newEvent = false; location.hash = '#/' + r.id;
  if (r.missed) setTimeout(() => toast(plural(r.missed, 'photo') + ' in that file could not be brought in. Add ' + (r.missed === 1 ? 'it' : 'them') + ' again from the row.', { stay: true }), 800);
}, e => refused(e, 'Not created'));
const docsOf = id => api('api/docs?lean=1&scope=' + encodeURIComponent('p/' + id)).then(r => {
  const docs = new Map(r.docs.map(d => [d.path.slice(id.length + 3), d.data]));
  if (!docs.has('meta/config')) throw refusal(503, 'network', 'What it starts from could not be read. Try again');      // or it would start blank, and look as if it had not
  return docs;
});
submits['event-new'] = (d) => {
  const tpl = d.kind === 'template', name = $('#np-name').value.trim(), from = $('#np-tpl').value, first = tpl ? '' : $('#np-first').value, days = Math.max(tpl ? 0 : 1, Math.min(31, Number($('#np-days').value) || 0));
  if (!name) return false;
  const id = uniqueKey((tpl ? 'tpl-' : '') + (slug(name) || 'event'), X.plans.map(p => p.id)), base = { id, name, first, days, kind: tpl ? 'template' : '' };
  if (from === 'blank') importPack(newPlan(base));
  else docsOf(from.slice(2)).then(m => {
    const whole = from[0] === 't';                         // a template comes with everything in it; another event lends only its setup
    const rows = whole ? [...m].filter(([p]) => /^(entries|rows)\//.test(p)).map(([path, data]) => ({ path, data })) : [];
    return importPack(newPlan(Object.assign(base, { config: m.get('meta/config'), people: whole ? m.get('meta/people') : null, docs: rows, from: from.slice(2) })));
  }, e => refused(e, 'Not created'));
  return false;
};
changes['event-import'] = (d, t) => {
  const f = t.files && t.files[0];
  if (f) f.text().then(t => {
    const pack = JSON.parse(t);
    if (!pack || !pack.plan || !Array.isArray(pack.docs)) throw new Error('That file is not an exported event.');
    return importPack(pack);
  }).catch(e => toast(e instanceof SyntaxError || !(e && e.message) ? 'That file could not be read.' : e.message));
  return false;
};
const newEventBtn = label => '<button type="button" class="btn pri new"' + data({ act: 'ui', k: 'newEvent' }) + ' aria-expanded="' + !!S.ui.newEvent + '">' + label + '</button>';
const importBtn = label => '<label class="btn file" for="imp-pack">' + label + '<input type="file" id="imp-pack" data-act="event-import" accept=".json,application/json"></label>';

/* ---------- events ---------- */
views['~events'] = () => {
  const evs = events() || [], stats = new Map(evs.map(ix => [ix.id, ix.stats])), word = new Map(evs.map(ix => [ix.id, ix.w.done])), at = new Map(evs.map((ix, i) => [ix.id, i]));      // soonest first, once their dates are known
  const list = X.events.slice().sort((a, b) => (at.has(a.id) ? at.get(a.id) : 1e9) - (at.has(b.id) ? at.get(b.id) : 1e9));
  let h = head('Events', edit() ? { add: newEventBtn('New event'), more: importBtn('Import an event (.json)') } : {}) + where();
  if (edit() && S.ui.newEvent) h += startForm('');
  if (list.length > 6) h += '<div class="tools">' + findBox('events') + '</div>';
  h += '<div class="cards home">';
  for (const p of list) {
    const s = stats.get(p.id);
    h += '<a class="card" href="#/' + esc(p.id) + '"><b>' + esc(p.name) + '</b><span class="th">' + esc(p.dates || '') + '</span>' +
      (s ? progress(s.done, s.doing, s.entries, p.name, word.get(p.id)) + '<small class="num">' + (s.entries ? pct(s.done, s.entries) + '% ' + esc(word.get(p.id)) : 'Nothing in it yet') + '</small><small class="num">' + esc(whenText(s) || '') + '</small>' : '<span></span><small></small><small></small>') + '</a>';
  }
  h += '</div>' + (list.length ? '' : '<p class="empty">No events yet.' + (edit() ? ' Start one from a template, or blank.' : '') + '</p>');
  const old = X.archived.slice().sort((a, b) => byText(a.name, b.name));
  if (old.length) h += '<details class="archived"><summary><h3 class="lst">Archived</h3><span class="ct num">' + old.length + '</span></summary><div class="box">' +
    old.map(p => '<div class="rr"><div class="who"><a class="lnk" href="#/' + esc(p.id) + '">' + esc(p.name) + '</a><span class="ctx">' + esc(p.dates || '') + '</span></div>' +
      (edit() ? '<div class="ctl"><button type="button" class="btn sm"' + data({ act: 'plan-unarchive', id: p.id }) + '>Unarchive</button></div>' : '') + '</div>').join('') + '</div></details>';
  return h;
};

/* ---------- templates ---------- */
views['~templates'] = () => {
  const all = templates(), by = new Map((all || []).map(ix => [ix.id, ix]));
  let h = head('Templates', edit() ? { add: newEventBtn('New template'), more: importBtn('Import a template (.json)') + '<button type="button" class="btn" data-act="template-restore">Restore the starter templates</button>' } : {}) +
    '<p class="muted hint">New events start as a copy of one. Save any event as a template from its Settings.</p>';
  if (edit() && S.ui.newEvent) h += startForm('template');
  h += '<div class="box">';
  for (const t of X.templates) {
    const ix = by.get(t.id), c = ix && ix.cfg, bits = c ? [plural(c.sections.filter(s => s.kind === 'day').length, 'day'), c.tables.map(x => x.name).join(', '), ix.stats.entries ? plural(ix.stats.entries, 'starting row') : 'no starting rows'].filter(Boolean) : [];
    h += '<div class="rr"><div class="who"><a class="lnk" href="#/' + esc(t.id) + '">' + esc(t.name) + '</a><span class="ctx">' + esc(t.note || '') + '</span><span class="ctx">' + esc(bits.join(', ')) + '</span></div><div class="ctl">' +
      (edit() ? (S.confirm === 'tpl-' + t.id ? askDel('Delete this template?', data({ act: 'template-del-yes', id: t.id }))
        : '<button type="button" class="btn sm"' + data({ act: 'template-use', id: t.id }) + '>New event from this</button><a class="btn sm" href="#/' + esc(t.id) + '">Open</a><button type="button" class="btn sm danger"' + data({ act: 'template-del', id: t.id }) + '>Delete</button>') : '') + '</div></div>';
  }
  return h + (X.templates.length ? '' : '<p class="empty">No templates.</p>') + '</div>';
};
acts['plan-unarchive'] = d => setArchived(d.id, false);
acts['template-use'] = d => { S.ui.newEvent = true; S.ui.from = 't:' + d.id; location.hash = '#/'; return false; };
acts['template-del'] = d => { S.confirm = 'tpl-' + d.id; };
acts['template-del-yes'] = d => { S.confirm = null; api('api/plans/' + d.id, { method: 'DELETE' }).then(() => toast('Template deleted.'), e => refused(e, 'Not deleted')); };
acts['template-restore'] = () => {
  api('api/templates/restore', { method: 'POST', body: {} }).then(r => toast(r.added ? plural(r.added, 'template') + ' restored.' : 'The starter templates are all here already.'), e => refused(e, 'Not restored'));
  return false;
};

views['~settings'] = () => {
  let h = head('Settings') + '<h3>This app</h3><div class="box"><div class="pad"><div class="ed beside gap-above"><label class="wide2" for="app-name">App name<input id="app-name" data-act="app-name" value="' + esc(appName()) + '" maxlength="60"' + (edit() ? '' : ' disabled') + '></label>' +
    (STATIC ? '<label class="chk" for="demo-on"><input type="checkbox" id="demo-on" data-act="demo"' + (demoOn() ? ' checked' : '') + '> Demo mode</label>' : '') + '</div></div></div>' +
    '<p class="muted">Wording, currency, clock and views are set in each event’s own Settings.</p>' +
    sharing() + '<h3>This device</h3>' + deviceBox();
  if (S.locked) h += '<p style="margin-top:1.375rem"><button type="button" class="btn" data-act="logout">Lock</button></p>';
  return h;
};
/* Demo mode (place.js): the page starts again on the demo's own list of events, or on this device's. */
const demo = on => { setDemo(on); location.hash = '#/'; location.reload(); return false; };
changes.demo = (d, t) => demo(t.checked);
acts['demo-off'] = () => demo(false);
changes['app-name'] = (d, t) => {
  const name = t.value.trim().slice(0, 60);
  if (!name) { t.value = appName(); return false; }
  const b = store.batch();
  b.set('app/settings', Object.assign({}, store.docs.get('app/settings'), { name }));
  b.commit().then(() => { toast('The app is now called ' + name); render(); }, e => refused(e, 'Not saved'));
};
