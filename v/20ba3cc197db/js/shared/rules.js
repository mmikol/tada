/* The rules every copy of the app writes by: the server (server/, through require), the no-server edition (remote.js), this browser's
   own copy of the documents (store.js) and the screens. No DOM, no network, nothing runs on load, so Node and the browser load the same file.
   It holds small helpers (ids, copies, equality, sizes); an event's id and the space a document path is kept in; what a write and a request must
   be, with the refusals both editions send; and how two changes to one list are merged:

   Two people changing one list (who is in a room, the people, the sheets) or one set of settings (wording, formats): a change says what it was on
   that person's screen, so what the other person added, took out or moved since then stays, and this person's own additions, removals, edits and
   moves go on top. Items are matched by id, key or name. An item made before items had ids answers to "n-<its name>" (or, with no name, "h-" and a
   hash of what it holds), and keeps that as its id once it is saved again, so renaming it later does not make it a different item. */

/* Two names a person would call the same: whatever their case or the spaces round them. */
export const same = (a, b) => String(a == null ? '' : a).trim().toLowerCase() === String(b == null ? '' : b).trim().toLowerCase();
/* Names A to Z as a person sorts them: case makes no difference, and Guest 2 comes before Guest 10. */
export const byText = (a, b) => String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), undefined, { sensitivity: 'base', numeric: true });
export const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const merge = (a, b) => {      // b laid over a, nested settings field by field
  const o = Object.assign({}, a);
  for (const k of Object.keys(b)) o[k] = isObj(b[k]) && isObj(a[k]) ? merge(a[k], b[k]) : b[k];
  return o;
};
export const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const randomId = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, x => (x % 36).toString(36)).join(''); };
export const newId = () => randomId(15);
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
export const eq = (a, b) => canon(a == null ? null : a) === canon(b == null ? null : b);      // the same value, whatever order its fields were written in
export const bytes = s => new TextEncoder().encode(String(s)).length;      // size as the server counts it (UTF-8 bytes), not in JavaScript characters
export const MAX_DOC = 256 * 1024;      // one document, in bytes
export const PLAN_ID = /^[a-z0-9][a-z0-9-]{1,60}$/;      // an event's id, as every route, every scope and every document path writes it
/* Which space a document is kept in: 'root' (the list of events and templates, and the app's own settings) or 'p/<event>'. '' for a path that
   is not a document path at all, null for one that names no space. */
const SEG = /^[A-Za-z0-9_.~:@+-]{1,200}$/;
export const spaceOf = p => {
  const t = String(p), s = t.split('/');
  if (s.length % 2 || s.length > 16 || t.length > 1000 || !s.every(x => SEG.test(x) && x !== '.' && x !== '..')) return '';
  if ((s[0] === 'plans' || s[0] === 'app') && s.length === 2) return 'root';
  return s[0] === 'p' && s.length >= 4 && PLAN_ID.test(s[1]) ? 'p/' + s[1] : null;
};
/* What both editions check a write against, each rule written once. A refusal is thrown as a plain object { status, code, message }, which
   either edition sends as it is; more: what else it tells. The browser's own errors carry no status and a number, if anything, for a code. */
export const refusal = (status, code, message, more) => Object.assign({ status, code, message }, more);
export const isRefusal = e => !!e && (typeof e.code === 'string' || !!e.status);
/** One write, as either edition takes it in a batch.
 * @typedef {object} WriteOp
 * @property {'set'|'update'|'delete'} op
 * @property {string} path
 * @property {object} [data]    for set and update: the document, or the fields to lay over it
 * @property {number} [n]       the sender's running number, by which a change sent twice is recognised
 * @property {object} [was]     what the lists in data were on the sender's screen, which mergeLists reads
 */
/** What api() takes after the path, in either edition.
 * @typedef {object} ApiOptions
 * @property {string} [method]
 * @property {*} [body]
 * @property {boolean} [raw]                  send body as it is, for a photo (read only by the server edition's api(), store.js)
 * @property {(words: string) => void} [say]  takes progress words during an import (read only by the no-server api(), remote.js)
 */
export const scopeOf = p => { const sc = spaceOf(p); if (sc) return sc; throw refusal(400, 'bad_path', (sc === '' ? 'Bad' : 'Unknown') + ' document path: ' + p); };
/** @param {WriteOp[]} ops */
export const checkOps = (ops, most = 2000) => { if (!Array.isArray(ops) || !ops.length || ops.length > most || !ops.every(isObj)) throw refusal(400, 'bad_request', 'ops must be a list of 1 to ' + most + ' writes'); };
/** One write laid on the stored document (cur, undefined when there is none): what to store in its place, or null for a delete. No write takes a
 * listing away: an event is archived, and a template goes by an address of its own, which keeps a copy of it first (mustBeTemplate).
 * @param {object|undefined} cur  @param {WriteOp} op  @returns {object|null} */
export const applyOp = (cur, op) => {
  if (op.op === 'delete') { if (/^plans\//.test(op.path)) throw refusal(400, 'bad_request', 'A listing is not deleted by a write: ' + op.path); return null; }
  if (!isObj(op.data)) throw refusal(400, 'bad_request', 'data must be an object: ' + op.path);
  let data = op.data;
  if (op.op === 'update') { if (cur === undefined) throw refusal(409, 'missing', 'That row was deleted by someone else.'); data = mergeLists(cur, op, merge(cur, op.data)); }
  else if (op.op !== 'set') throw refusal(400, 'bad_request', 'Unknown op: ' + op.op);
  if (bytes(JSON.stringify(data)) > MAX_DOC) throw refusal(413, 'too_large', 'Document too large: ' + op.path);
  return data;
};
/* The scopes one request may read or follow: the list itself, or a refusal. */
export const MAX_SCOPES = 8;
export const checkScopes = list => {
  if (!Array.isArray(list) || !list.length || list.length > MAX_SCOPES || !list.every(x => x === 'root' || (typeof x === 'string' && x.startsWith('p/') && PLAN_ID.test(x.slice(2))))) throw refusal(400, 'bad_request', 'Bad scope');
  return list;
};
export const isLogPath = p => /^p\/[^/]+\/log\//.test(p);      // one of an event's History documents, which the lists of events and templates read without
/* The refusals both editions send, each a fresh object. */
export const badPlan = () => refusal(400, 'bad_request', 'Bad plan id');
export const noPlan = () => refusal(404, 'missing', 'No such plan');
/** @param {{kind?: string}} reg  an event's listing */
export const mustBeTemplate = reg => { if (reg.kind !== 'template') throw refusal(400, 'bad_request', 'An event is archived, never deleted.'); };
export const planExists = () => refusal(409, 'exists', 'A plan with this id already exists');
export const eventGone = () => refusal(409, 'missing', 'That event was deleted by someone else.');

const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const keyOf = v => isObj(v) ? (v.id != null ? 'i' + v.id : v.key != null ? 'k' + v.key : v.name != null ? 'in-' + v.name : 'ih-' + hash(canon(v))) : 'j' + JSON.stringify(v);
const keysOf = list => { const seen = new Map(); return list.map(v => {      // the same thing twice stays twice
  const k = keyOf(v), n = seen.get(k) || 0;
  seen.set(k, n + 1);
  return n ? k + '-' + n : k;
}); };
export function merge3(cur, base, next) {
  if (Array.isArray(cur) && Array.isArray(base) && Array.isArray(next)) {
    const kc = keysOf(cur), kb = keysOf(base), kn = keysOf(next);
    const C = new Map(kc.map((k, i) => [k, cur[i]])), B = new Map(kb.map((k, i) => [k, base[i]])), N = new Map(kn.map((k, i) => [k, next[i]]));
    const keep = k => N.has(k) ? C.has(k) || !B.has(k) : C.has(k) && !B.has(k);      // gone when either side took it out
    const all3 = k => B.has(k) && C.has(k) && N.has(k), sb = kb.filter(all3), sn = kn.filter(all3);
    const moved = sb.some((k, i) => k !== sn[i]);        // the order is this person's only if they moved something; otherwise the stored order stands
    const lead = moved ? kn : kc, other = moved ? kc : kn, out = lead.filter(keep), have = new Set(out);
    other.forEach((k, i) => {                            // the other side's additions go in after their neighbour (before the next one, with none before; last, with neither)
      if (have.has(k) || !keep(k)) return;
      let at = -1;
      for (let j = i - 1; j >= 0 && at < 0; j--) { const p = out.indexOf(other[j]); if (p >= 0) at = p + 1; }
      for (let j = i + 1; j < other.length && at < 0; j++) { const p = out.indexOf(other[j]); if (p >= 0) at = p; }
      out.splice(at < 0 ? out.length : at, 0, k); have.add(k);
    });
    return out.map(k => !N.has(k) ? C.get(k) : C.has(k) && B.has(k) ? merge3(C.get(k), B.get(k), N.get(k)) : N.get(k));
  }
  if (isObj(cur) && isObj(base) && isObj(next)) {
    const o = Object.assign({}, cur);
    for (const k of new Set(Object.keys(base).concat(Object.keys(next)))) { if (eq(base[k], next[k])) continue; if (!(k in next)) delete o[k]; else o[k] = merge3(cur[k], base[k], next[k]); }
    return o;
  }
  return next;
}
/* An update that says what a list or a set of settings was (op.was) is merged into what is stored now (cur); data is the update already laid over cur.
   A field that did not exist yet counts as empty. */
export const mergeLists = (cur, op, data) => {
  if (isObj(op.was)) for (const k of Object.keys(op.was)) {
    const w = op.was[k], n = op.data[k];
    if (Array.isArray(w) && Array.isArray(n)) data[k] = merge3(Array.isArray(cur[k]) ? cur[k] : typeof cur[k] === 'string' && cur[k] ? [cur[k]] : [], w, n);      // a field holding one name is a list of one
    else if (isObj(w) && isObj(n)) data[k] = merge3(isObj(cur[k]) ? cur[k] : {}, w, n);
  }
  return data;
};
/* A list whose items all carry an id: one made before ids existed is given the one it already answers to, so nothing is taken for new. */
export const withIds = list => {
  if (!Array.isArray(list)) return list;
  const ks = keysOf(list);
  return list.map((v, i) => isObj(v) && v.id == null && v.key == null ? Object.assign({ id: ks[i].slice(1) }, v) : v);
};
/* The id for a new named item (a person, a team, a status): the one its name would give it, so two people adding the same name at the same moment
   make one item, not two that nobody can tell apart; with a random ending if an item renamed from that name still answers to it. */
export const idFor = (name, list) => { const id = 'n-' + name; return (list || []).some(x => x && x.id === id) ? id + '-' + randomId(5) : id; };
