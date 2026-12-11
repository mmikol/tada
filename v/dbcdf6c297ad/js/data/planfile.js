/* One of a plan's JSON files, as text and as read: root.json (the list of events and the app's settings) or p/<event>.json (one event's documents).
   In memory: { tag: its version, null for one not stored yet, kv: what the app notes for itself, docs: path → document }. */
import { isObj, refusal, spaceOf } from '../shared/rules.js';

export const fileOf = scope => scope === 'root' ? 'root.json' : scope + '.json';
export const blankFile = () => ({ tag: null, kv: {}, docs: new Map() });
/* One document to a line, in a fixed order: a change to one row is a change to one line, which keeps the repository's history small and readable. */
export const textOfFile = f => '{"v":1,"kv":' + JSON.stringify(f.kv) + ',"docs":{\n' + [...f.docs].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}}\n';
/* A file as read. Only documents that belong in it are taken: the repository can be edited by hand, and nothing else may reach the screens. */
export function readFile({ text, tag }, scope) {
  let o; try { o = JSON.parse(text) || {}; } catch (e) { throw refusal(500, 'damaged', 'A file in the space could not be read.'); }
  return { tag, kv: isObj(o.kv) ? o.kv : {}, docs: new Map(Object.entries(isObj(o.docs) ? o.docs : {}).filter(([k, v]) => isObj(v) && spaceOf(k) === scope)) };
}
