/* The open event as a file: everything in it (Export), and its rows as a spreadsheet (CSV). */
import { P, W, X } from '../base/state.js';
import { store } from './store.js';
import { csv } from '../base/format.js';
import { isMeal, lightName, typedTitle } from '../base/rows.js';
export function exportPack() {                          // everything in this event, in the shape Import takes
  const docs = [];
  for (const [path, data] of store.docs) if (path.startsWith(P()) && !path.startsWith(P() + 'log/')) docs.push({ path: path.slice(P().length), data });
  docs.sort((a, b) => a.path.localeCompare(b.path));
  const plan = Object.assign({}, X.plan);
  return { format: 1, exported: new Date().toISOString(), plan, docs };
}
export function planCsv() {
  const own = r => [].concat(r.owner || []).join('; ');      // one or several, and No one needed as it stands
  const w = W(), rows = [['Section', 'Type', 'Meal', 'Name', 'Source', 'Start', 'End', 'Due', w.owner, w.Helpers, w.Crew, 'Status', 'Location', 'Why', 'Notes']];
  for (const s of X.secs) {
    for (const e of X.bySec[s.key]) {
      rows.push([s.label, e.type || '', isMeal(e) ? 'Yes' : '', typedTitle(e), e.source || '', e.start || '', e.end || '', e.due || '', own(e), (e.helpers || []).join('; '), (e.crew || []).join('; '), e.status ? lightName(e.status) : '', e.location || '', e.why || '', e.notes || '']);
    }
  }
  return csv(rows);
}
