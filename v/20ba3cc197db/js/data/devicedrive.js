/* A plan's files in this browser's own storage. */
import { WAS_AT, DATA_WAS, heldOf, REPO, DATA, FILES_DB } from './place.js';
import { guard } from '../base/device.js';
import { isRefusal, refusal, randomId } from '../shared/rules.js';

/* Into a store just made: what this device kept at the site's earlier address (its own events, and the copy of the shared plan, under the plan's
   new name), then the old store is let go. With nothing kept there, nothing is made there. */
function carryOver(db) {
  if (!WAS_AT) return Promise.resolve();
  const WAS_DB = 'planner-space:' + WAS_AT, oldHeld = DATA_WAS ? heldOf(DATA_WAS) : '', newHeld = REPO.test(DATA) ? heldOf(DATA) : '';
  return new Promise(ok => {
    let r;
    try { r = indexedDB.open(WAS_DB); } catch (e) { ok(); return; }
    r.onupgradeneeded = () => r.transaction.abort();
    r.onerror = () => ok();
    r.onsuccess = () => {
      const old = r.result, done = moved => { old.close(); if (moved) guard(() => indexedDB.deleteDatabase(WAS_DB)); ok(); };      // the old copy is only left behind if the browser refuses
      if (!old.objectStoreNames.contains('files')) { done(false); return; }
      const st = old.transaction('files').objectStore('files'), keys = st.getAllKeys(), vals = st.getAll();
      vals.onerror = () => done(false);
      vals.onsuccess = () => {
        const tx = db.transaction('files', 'readwrite'), to = tx.objectStore('files');
        keys.result.forEach((k, i) => to.put(vals.result[i], oldHeld && newHeld && typeof k === 'string' && k.startsWith(oldHeld) ? newHeld + k.slice(oldHeld.length) : k));
        tx.oncomplete = () => done(true);
        tx.onerror = tx.onabort = () => done(false);
      };
    };
  });
}
/** Where a plan's files are kept: in this browser (DeviceDrive) or in a private GitHub repository (GitHubDrive). Space uses these members and no
 * others, so it never asks which one it has. Each call rejects with a refusal (rules.js); a save has two answers of its own besides:
 * { conflict: true } when the file is no longer the version named, and { revived: true, sha } when the file had been deleted and this save made it
 * again, under that version.
 * @typedef {object} Drive
 * @property {number} every                how often to look for changes, in ms
 * @property {number} until                GitHub asked for a pause until then (ms), or 0
 * @property {number} quick                a shorter limit for reads, in ms, while a kept copy can stand in (0: the usual limit)
 * @property {(fn: () => void) => void} watch    calls fn when another tab of this browser has saved (a shared plan is only looked at)
 * @property {(path: string) => Promise<{text: string, tag: string}|null>} get
 * @property {(path: string, tag: string|null) => Promise<{text: string, tag: string}|false|null>} changed      false: unchanged since tag
 * @property {(path: string, text: string, tag: string|null, what?: string) => Promise<string>} put           tag: the version it replaces, null for a new file; resolves to the new one, or rejects as above
 * @property {(path: string, tag?: string|null, what?: string, exact?: boolean) => Promise<void>} del    exact: only the version named may go, else { conflict }
 * @property {(path: string) => Promise<Blob|null>} getBlob
 * @property {(path: string, blob: Blob) => Promise<void>} putBlob
 * @property {(path: string, text: string) => Promise<boolean|null>} canWrite    null: could not be found out
 * @property {() => Promise<void>} pause                   until the next save may go
 * @property {(fresh?: boolean) => Promise<void>} check        rejects when the plan does not open; fresh: it must also hold nothing but a plan, or nothing at all
 */
/** @implements {Drive} */
export class DeviceDrive {
  constructor(quiet, name = FILES_DB) {                         // quiet: says nothing to this browser's other tabs
    this.every = 2500;
    this.until = 0;
    this.quick = 0;
    this.db = null;                                       // the open store, as a promise; null until it is asked for, and again once the browser has closed it
    this.name = name;
    this.bc = !quiet && typeof BroadcastChannel === 'function' ? new BroadcastChannel(name) : null;
  }
  canWrite() { return Promise.resolve(true); }            // this browser's own files can always be changed
  pause() { return Promise.resolve(); }                   // saves here are never spaced out
  watch(fn) { if (this.bc) this.bc.onmessage = () => fn(); }
  open() {
    return this.db || (this.db = new Promise((ok, no) => {
      const r = indexedDB.open(this.name, 1);
      let made = false;
      r.onupgradeneeded = () => { made = true; r.result.createObjectStore('files'); };
      r.onsuccess = () => {
        r.result.onclose = () => { this.db = null; };
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});      // ask the browser not to clear this on its own
        (made && this.name === FILES_DB ? carryOver(r.result) : Promise.resolve()).then(() => ok(r.result));
      };
      r.onerror = () => no(refusal(500, 'storage', 'This browser would not open its storage. Private windows often refuse.'));
    }).catch(e => { this.db = null; throw e; }));
  }
  async begin(mode) {                                     // a connection the browser has let go of without saying so is opened once more
    try { return (await this.open()).transaction('files', mode); }
    catch (e) { if (isRefusal(e)) throw e; this.db = null; return (await this.open()).transaction('files', mode); }
  }
  async tx(mode, fn) {                                    // fn(store, give, clash): give(v) is the answer; clash() abandons the write because the file moved on
    const t = await this.begin(mode);
    return new Promise((ok, no) => {
      const st = t.objectStore('files');
      let out, clashed = false;
      t.oncomplete = () => ok(out);
      t.onabort = () => {
        if (clashed) { no({ conflict: true }); return; }
        console.error(t.error);
        no(refusal(500, 'storage', t.error && t.error.name === 'QuotaExceededError' ? 'This device has no room left to save.' : mode === 'readonly' ? 'This browser could not read what it keeps.' : 'This browser could not save.'));
      };
      fn(st, v => { out = v; }, () => { clashed = true; t.abort(); });
    });
  }
  get(path) { return this.tx('readonly', (st, set) => { const r = st.get(path); r.onsuccess = () => set(r.result && r.result.text != null ? { text: r.result.text, tag: r.result.tag } : null); }); }
  async changed(path, tag) { const f = await this.get(path); return f && f.tag === tag ? false : f; }
  async put(path, text, tag) {
    const next = Date.now().toString(36) + randomId(4);
    await this.tx('readwrite', (st, set, clash) => { const r = st.get(path); r.onsuccess = () => {
      if (((r.result || {}).tag || null) !== (tag || null)) return clash();
      st.put({ text, tag: next }, path);
      set(next);
    }; });
    if (this.bc) this.bc.postMessage(path);
    return next;
  }
  hold(path, text, tag) { return this.tx('readwrite', st => { st.put({ text, tag }, path); }); }      // a copy kept as read, whatever was there
  clear(prefix) { return this.tx('readwrite', st => { st.delete(IDBKeyRange.bound(prefix, prefix + '￿')); }); }
  /* Every kept copy except those of one plan. */
  sweep(keep) { return this.tx('readwrite', st => { const r = st.openKeyCursor(IDBKeyRange.bound('held:', 'held:￿')); r.onsuccess = () => {
    const c = r.result;
    if (!c) return;
    if (!String(c.key).startsWith(keep)) st.delete(c.key);
    c.continue();
  }; }); }
  async del(path) { await this.tx('readwrite', st => { st.delete(path); }); if (this.bc) this.bc.postMessage(path); }
  getBlob(path) { return this.tx('readonly', (st, set) => { const r = st.get(path); r.onsuccess = () => set(r.result ? r.result.blob || null : null); }); }
  putBlob(path, blob) { return this.tx('readwrite', st => { st.put({ blob, tag: randomId(6) }, path); }); }
  async check() { await this.open(); }
}
