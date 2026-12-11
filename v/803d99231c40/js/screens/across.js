/* Every event and template, read and added up, for the lists of events and templates. Read again each time one of them opens. */
import { S, X, using } from '../base/state.js';
import { makeIndex } from '../base/indexing.js';
import { api } from '../data/store.js';
import { MAX_SCOPES, isRefusal, byText } from '../shared/rules.js';
import { toast } from '../draw/notice.js';
import { renderSoon } from '../draw/render.js';
import { planStats } from '../base/stats.js';
/** An event's index with the figures it adds up to.  @typedef {import('../base/indexing.js').Index & { stats: import('../base/stats.js').Stats }} Known */
/** @type {{ key: string, list: Known[], ready: boolean, loading: boolean }} */
const ALL = { key: '', list: [], ready: false, loading: false };
async function gather(key, plans) {
  ALL.loading = true; document.body.dataset.busy = '1';      // what is on screen stays, dimmed, until the fresh figures arrive
  try {
    const list = [];
    for (let i = 0; i < plans.length; i += MAX_SCOPES) {   // the server takes eight events per request
      const part = plans.slice(i, i + MAX_SCOPES), r = await api('api/docs?lean=1&' + part.map(p => 'scope=' + encodeURIComponent('p/' + p.id)).join('&'));
      const by = new Map(part.map(p => [p.id, new Map()]));
      for (const d of r.docs) { const m = by.get(d.path.split('/')[1]); if (m) m.set(d.path, d.data); }
      for (const p of part) {
        if ((r.unread || []).includes('p/' + p.id)) { list.push(...ALL.list.filter(ix => ix.id === p.id)); continue; }      // as it was last read
        const m = by.get(p.id), doc = Object.assign({}, p);
        delete doc.id;
        m.set('plans/' + p.id, doc);
        const ix = makeIndex(m, p.id);
        if (ix.cfg) { ix.stats = using(ix, planStats); list.push(ix); }
      }
    }
    ALL.list = list;
  } catch (e) { if (!isRefusal(e)) console.error(e); toast('The events could not be read (' + e.message + ').'); }
  ALL.key = key; ALL.ready = true; ALL.loading = false; delete document.body.dataset.busy;
  renderSoon();
}
/* Every event and template, indexed and added up, as last read; null until the first read ends. After a read that failed that is the earlier list,
   or an empty one. Read again each time one of these screens is opened. */
export function everything() {
  const key = X.plans.map(p => p.id + ':' + (p.name || '') + ':' + (p.dates || '')).join('|');
  if ((S.fresh || ALL.key !== key) && !ALL.loading) { S.fresh = false; gather(key, X.plans.slice()); }
  return ALL.ready ? ALL.list : null;
}
const byDate = (a, b) => (a.stats.first || '9999').localeCompare(b.stats.first || '9999') || byText(a.plan.name, b.plan.name);
/* The events as last read, without reading them again. */
export const known = () => ALL.ready ? ALL.list.filter(ix => ix.plan.kind !== 'template') : null;
export const events = () => { const all = everything(); return all && all.filter(ix => ix.plan.kind !== 'template').sort(byDate); };
export const templates = () => { const all = everything(); return all && all.filter(ix => ix.plan.kind === 'template'); };
