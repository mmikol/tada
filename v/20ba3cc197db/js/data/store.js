/* The browser's copy of the documents, kept in step with the back end (the server, or remote.js where there is none): the Store, the one store
   the app uses (store), and api(), which sends a request to the back end.
   base = what the server has confirmed; pend = this tab's changes not yet echoed back; docs = base with pend applied on top.
   A change shows at once (docs), is sent in order, and is rolled back if the server refuses it. */
import { Source, api as remoteApi } from './remote.js';
import { isRefusal, merge, mergeLists, newId, sleep } from '../shared/rules.js';
import { STATIC } from './place.js';
import { pace, space } from './space.js';

const WRONG = 'Something went wrong.', AGAIN_MS = 4000;      // AGAIN_MS: how long before a load or a connection that failed is tried again
/** One request to the back end: the server, or js/remote.js answering in its place where there is none.
 * @param {string} path  the route and its query, as 'api/docs?scope=root'
 * @param {import('../shared/rules.js').ApiOptions} [o]  the method, the body and the rest, described in rules.js
 * @returns {Promise<any>}  Resolves to the parsed answer. Rejects with a plain object holding code and message and, where known, status,
 *   until and partial. The codes 'network' and 'unwell' mean the outcome is not known: the change may have arrived. Any other code is a
 *   refusal: nothing changed, unless partial is set. until: when a pause GitHub asked for ends, in ms. partial: one file of a save took
 *   the change and the next did not. */
export const api = (path, o = {}) => backend.ask(path, o);
async function askHere(path, o) {
  try { return await remoteApi(path, o); } catch (e) {
    if (isRefusal(e)) throw e;
    console.error(e);                                     // a fault in the code: logged whole, and told in no more words than the server would use
    throw { code: 'error', message: WRONG };
  }
}
async function askServer(path, o) {
  const init = { method: o.method || 'GET', headers: {}, credentials: 'same-origin' };
  if (init.method !== 'GET') init.headers['x-app'] = '1';
  if (o.raw) init.body = o.body;
  else if (o.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(o.body); }
  let res;
  try { res = await fetch(path, init); } catch (e) { throw { code: 'network', message: 'The server could not be reached.' }; }
  const UNREAD = {}, data = await res.json().catch(() => UNREAD), said = data === UNREAD || !data ? {} : data;      // an answer that is not JSON (a proxy's error page) carries no code or message
  if (!res.ok) throw { code: res.status >= 502 ? 'unwell' : said.code || 'error', message: said.message || WRONG, status: res.status };      // the server never answers above 500: a 502 or more is from something in between, whatever its body says
  if (data === UNREAD) throw { code: 'network', message: 'The server sent an answer this page could not read.', status: res.status };      // no answer: never counted as saved, nor as refused
  return data;
}

/* The two back ends, chosen between once. stream: the live connection to the scopes in q; ready: resolves when the next save may go, null where none
   waits; photo: a photo's bytes, or null. */
const HERE = { ask: askHere, stream: q => new Source('api/stream?' + q), ready: pace, photo: path => space().blob(path) };
const SERVER = { ask: askServer, stream: q => new EventSource('api/stream?' + q), ready: null, photo: path => fetch(path).then(r => r.ok ? r.blob() : null) };
const backend = STATIC ? HERE : SERVER;
export const photoOf = path => backend.photo(path);

export class Store {
  constructor() {
    this.client = newId(); this.base = new Map(); this.docs = new Map(); this.pend = []; this.n = 0;
    this.key = ''; this.es = null; this.loaded = false; this.synced = ''; this.buffer = []; this.subs = new Set(); this.busy = 0; this.online = true;
    this.paused = false; this.failed = false; this.idleMs = 30000; this.queue = []; this.sending = false; this.waiters = []; this.held = 0;
  }
  on(fn) { this.subs.add(fn); }
  emit(ev) { for (const f of this.subs) f(ev); }

  /* Follow these scopes ("root", "p/<plan>") and nothing else. Resolves true once their documents are loaded, by whichever connection gets there, and false when a later use() replaced them first.
     Rejects with an object such as api() rejects with when the documents cannot be loaded: the load failed, or the live connection was refused. */
  use(scopes) {
    const q = scopes.map(s => 'scope=' + encodeURIComponent(s)).join('&');
    if (q === this.key && (this.loaded || (this.synced === q && this.es && !this.paused && !this.failed))) return Promise.resolve(true);      // loaded, or loaded before a connection that is only out for now: what is here is shown
    const p = new Promise((ok, no) => this.waiters.push({ q, ok, no }));
    if (q !== this.key || !this.es || this.failed || this.paused) { this.key = q; this.connect(); }      // the same scopes already on their way: wait for them
    return p;
  }
  heard(q, e) { const keep = []; for (const w of this.waiters) { if (w.q !== q) keep.push(w); else if (e) w.no(e); else w.ok(true); } this.waiters = keep; }
  /* A browser allows about six connections to one site, and every tab's live stream holds one. A tab left in the background lets go of its stream; it catches up when it is looked at again. */
  pause() { if (this.es && this.loaded) { this.es.close(); this.es = null; this.loaded = false; this.paused = true; } }
  resume() { if (this.paused || (this.key && this.failed)) this.connect(); }      // also when an earlier load failed; one still on its way is left to finish
  connect() {
    const q = this.key;
    this.loaded = false; this.buffer = []; this.paused = false; this.failed = false; this.synced = '';
    if (this.es) this.es.close();
    this.waiters = this.waiters.filter(w => { if (w.q === q) return true; w.ok(false); return false; });      // anyone waiting for other scopes has moved on: told false
    const es = this.es = backend.stream(q);
    let running = false, again = false;      // one sync at a time: a reconnect during one asks for one more after it, so an older snapshot never lands last
    const resync = () => {
      if (running) { again = true; return; }
      running = true;
      this.sync(es, q).then(() => { running = false; if (again && this.es === es) { again = false; resync(); } }, e => {
        running = false; again = false;
        if (this.es !== es) return;
        this.failed = true; this.heard(q, e); this.setOnline(false);
        this.later(es, () => { if (!this.loaded) resync(); });      // a reload that fails is tried again until it works
      });
    };
    es.onopen = resync;       // also runs after every reconnect
    es.onmessage = m => { if (this.es !== es) return; const msg = JSON.parse(m.data); if (this.loaded) this.apply(msg); else this.buffer.push(msg); };
    es.onerror = () => {
      if (this.es !== es) return;
      this.loaded = false;
      this.setOnline(false);
      if (es.readyState !== 2) return;      // it connects again by itself
      this.failed = true; this.heard(q, { code: 'unavailable', message: 'The live connection was refused.' });
      this.later(es, () => { if (this.failed) this.connect(); });      // closed for good: by whatever answers for a server that is restarting, or by the server to someone signed out
    };
  }
  /* In a while, if this connection is still the one in use: again, unless this device has been signed out meanwhile, which whoever watches is told. */
  later(es, again) {
    setTimeout(async () => {
      if (this.es !== es) return;
      const me = await api('api/me').catch(() => null);
      if (this.es !== es) return;
      if (me && me.role === 'none') this.emit({ denied: me.why || 'Sign in again.' }); else again();
    }, AGAIN_MS);
  }
  async sync(es, q) {
    const snap = await api('api/docs?' + q);
    if (this.es !== es) return;
    this.base = new Map(snap.docs.map(d => [d.path, d.data]));
    this.pend = this.pend.filter(o => !o.acked);
    this.docs = new Map(this.base);
    for (const p of new Set(this.pend.map(o => o.path))) this.view(p);
    this.loaded = true; this.failed = false; this.synced = q;
    const buf = this.buffer; this.buffer = [];
    for (const m of buf) if (m.gone || m.rev > snap.rev) this.apply(m, true);
    this.setOnline(true);
    this.heard(q);
    this.emit({ remote: true });
    const scopes = new URLSearchParams(q).getAll('scope');      // an event deleted while this page was not listening: nothing else would say so
    if (scopes.includes('root')) for (const s of scopes) if (s.startsWith('p/') && !this.base.has('plans/' + s.slice(2))) this.emit({ gone: s });
  }
  setOnline(v) { if (this.online !== v) { this.online = v; this.emit({ status: true }); } }
  view(path) {
    let d = this.base.get(path);
    for (const o of this.pend) if (o.path === path) d = o.op === 'delete' ? undefined : o.op === 'set' ? o.data : d === undefined ? undefined : mergeLists(d, o, merge(d, o.data));
    if (d === undefined) this.docs.delete(path); else this.docs.set(path, d);
  }
  apply(msg, quiet) {
    if (msg.gone) { this.emit({ gone: msg.gone }); return; }
    const mine = msg.client === this.client;
    for (const c of msg.changes) {
      if (c.data == null && /^plans\//.test(c.path) && this.base.has(c.path)) this.emit({ gone: 'p/' + c.path.slice(6) });      // taken off the list of events: gone, even if its own file is still there
      if (c.data == null) this.base.delete(c.path); else this.base.set(c.path, c.data);
      if (mine && c.n != null) { const i = this.pend.findIndex(o => o.n === c.n); if (i >= 0) this.pend.splice(i, 1); }
    }
    for (const c of msg.changes) this.view(c.path);
    if (!quiet) this.emit({ remote: !mine });
  }

  /* A batch is one thing the person did: every write in it shows at once, is saved together, or not at all. */
  batch() {
    const ops = [], add = (op, path, data, was) => { const o = { op, path, data, n: ++this.n, acked: false }; if (was) o.was = was; ops.push(o); this.pend.push(o); this.view(path); };
    return {
      set: (path, data) => add('set', path, data),
      update: (path, data, was) => add('update', path, data, was),      // was: for a list or a set of settings, what it held on this person's screen, so the far side can merge
      delete: path => add('delete', path),
      drop: () => this.takeBack(ops),
      commit: () => {
        if (!ops.length) return Promise.resolve();
        this.busy++; this.emit({ status: true });
        const job = { ops };
        const p = new Promise((ok, no) => { job.ok = ok; job.no = no; });
        this.queue.push(job); this.drain();
        return p.finally(() => { this.busy--; this.emit({ status: true }); });
      },
    };
  }
  /* Changes that will not be saved: what they showed goes. */
  takeBack(ops) { this.pend = this.pend.filter(o => !ops.includes(o)); for (const o of ops) this.view(o.path); }
  /* Changes go up in the order made. Any that queued up behind one in flight go together as one request, which matters where a save is slow.
     A change is never sent twice once it is known to have arrived (its echo came back), and one sent again after no answer is recognised at the far end.
     When GitHub asks for a short pause, the changes wait for it and then go. A long one is not waited out, since a page closed meanwhile would
     lose them without a word: they are reported as not saved, with the time to try again. */
  async drain() {
    if (this.sending) return;
    this.sending = true;
    const left = list => list.flatMap(j => j.ops).filter(o => this.pend.includes(o));
    const upload = async list => {
      for (let i = 0; ; i++) {
        const ops = left(list);
        if (!ops.length) return null;                     // every part of it arrived already
        const body = { client: this.client, ops: ops.map(o => Object.assign({ op: o.op, path: o.path, data: o.data, n: o.n }, o.was ? { was: o.was } : null)) };
        try { return await api('api/write', { method: 'POST', body }); }
        catch (e) { if ((e.code === 'network' || e.code === 'unwell') && i < 3) { await sleep(600 * Math.pow(2, i)); continue; } throw e; }
      }
    };
    const settle = (job, e) => {
      if (!e) { for (const o of job.ops) o.acked = true; job.ok(); return; }
      this.takeBack(job.ops);
      job.no(e);
    };
    const wait = e => e.code === 'slow_down' && e.until > Date.now() && e.until - Date.now() <= 120000;
    try {
      while (this.queue.length) {
        if (backend.ready) await backend.ready().catch(() => {});      // what is changed during the wait goes up in the same save
        const jobs = [];
        let n = 0;
        do { const j = this.queue.shift(); jobs.push(j); n += j.ops.length; } while (this.queue.length && n + this.queue[0].ops.length <= 1500);      // at least one, then as many as fit in 1,500 writes
        try { const r = await upload(jobs); if (r && r.again && Array.isArray(r.changes)) this.apply({ client: this.client, changes: r.changes }, true); jobs.forEach(j => settle(j)); }      // recognised as arrived before: take what is stored now
        catch (e) {
          if (wait(e)) { this.queue.unshift(...jobs); await this.hold(e.until); continue; }
          if (jobs.length === 1 || e.code === 'network' || e.code === 'unwell') { jobs.forEach(j => settle(j, e)); continue; }
          for (let i = 0; i < jobs.length; i++) {         // one of them was refused: send each by itself so only that one fails
            try { await upload([jobs[i]]); settle(jobs[i]); }
            catch (e2) { if (wait(e2)) { this.queue.unshift(...jobs.slice(i)); await this.hold(e2.until); break; } settle(jobs[i], e2); }
          }
        }
      }
    } catch (e) { for (const job of this.queue.splice(0)) settle(job, e); } finally { this.sending = false; }      // whatever happens, what waits is answered and the next change can go
  }
  async hold(until) { this.held = until; this.emit({ status: true }); await sleep(Math.max(500, until - Date.now())); this.held = 0; this.emit({ status: true }); }
}
export const store = new Store();
