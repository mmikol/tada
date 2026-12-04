/* The open event as a file: everything in it (Export), and its rows as a spreadsheet (CSV). */
import { P, W, X, store } from './state.js';
import { csv } from './format.js';
export function exportPack() {                          // everything in this event, in the shape Import takes
  const docs = [];
  for (const [path, data] of store.docs) if (path.startsWith(P()) && !path.startsWith(P() + 'log/')) docs.push({ path: path.slice(P().length), data });
  docs.sort((a, b) => a.path.localeCompare(b.path));
  const plan = Object.assign({}, X.plan);
  return { format: 1, exported: new Date().toISOString(), plan, docs };
}
export function planCsv() {
  const own = r => [].concat(r.owner || []).join('; ');      // one or several, and No one needed as it stands
  const w = W(), rows = [['Section', w.Entry, 'Row', 'Type or checklist', 'Name', 'Qty', 'Unit', 'Where / how', 'Start', 'End', 'Due', w.owner, w.Helpers, 'Status', 'Location', 'Notes']];
  const item = (s, e, i) => [s.label, e ? (e.title || e.slot || '') : '', w.Item, i.kind || '', i.title || '', i.qty == null ? '' : i.qty, i.unit || '', i.where || '', '', '', '', own(i), (i.helpers || []).join('; '), i.status || '', '', i.notes || ''];
  for (const s of X.secs) {
    for (const e of X.bySec[s.key] || []) {
      rows.push([s.label, e.title || '', w.Entry, [e.type, e.slot].filter(Boolean).join(': '), e.title || '', '', '', e.source || '', e.start || '', e.end || '', e.due || '', own(e), (e.helpers || []).join('; '), e.status || '', e.location || '', e.notes || '']);
      for (const i of X.kids.get(e.id) || []) rows.push(item(s, e, i));
    }
    for (const i of X.loose[s.key] || []) rows.push(item(s, null, i));
  }
  for (const i of X.free || []) rows.push(item({ label: '' }, null, i));      // on a checklist only
  return csv(rows);
}
