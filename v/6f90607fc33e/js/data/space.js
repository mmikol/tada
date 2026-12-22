/* A space: a plan's documents, kept in step with wherever its files are (devicedrive.js, githubdrive.js).
   It is a handful of JSON files: root.json (the list of events and the app's settings), p/<event>.json (one event's documents), origin/<event>.json
   (the event as first loaded), trash/… (deleted templates, kept), files/<event>/<name> (photos). What writes whole events is in events.js.
   Writing is optimistic: a file is replaced only if it is still the version this browser last read. If someone else got there first, the latest is
   fetched, this browser's change is laid on top of it, and it tries again. A change to a list says what the list was on this person's screen, so the
   two are merged; neither replaces the other. Reading is a poll that costs nothing while nothing has changed. */
import { scopeOf, refusal, isObj, eq, eventGone, isLogPath, checkOps, applyOp, sleep } from '../shared/rules.js';
import { DeviceDrive } from './devicedrive.js';
import { KeptCopy } from './keptcopy.js';
import { blankFile, fileOf, readFile, textOfFile } from './planfile.js';
import { demoOn, spaceInfo, DEMO_DB, FILES_DB } from './place.js';
import { clockOf, unwell, keyRefused, lost, GitHubDrive } from './githubdrive.js';
import { giveDemo, restoreTemplates } from './events.js';
import { putSecret } from '../base/vault.js';

const AWAY = 'No connection. This is the plan as it was last seen on this device; it catches up when the connection is back.';
const LOOK = 'This invitation only lets you look at the plan.';
const ASK_AGAIN_MS = 60000;      // how long before a key that could not be asked about is asked about again
/* Who sent what: a browser that sent a change and never heard back sends it again. Each file remembers the newest change number it took
   from each browser, so a change that had in fact arrived is not laid on top a second time, over whatever someone saved in between. */
const noted = (seen, client, n) => { const o = {}; for (const [k, v] of Object.entries(isObj(seen) ? seen : {}).filter(([k]) => k !== client).slice(-29)) o[k] = v; o[client] = n; return o; };

export class Space {
  /** @param {import('./devicedrive.js').Drive} drive  where the plan's files are
   * @param {{ copy?: KeptCopy|null, demo?: boolean }} [o]  copy: keeps each file as last read, for a plan that can be out of reach; demo: this is the
   *   demo's, which is given its event */
  constructor(drive, { copy = null, demo = false } = {}) {
    this.drive = drive; this.copy = copy; this.demo = demo;
    this.files = new Map(); this.rev = 1; this.ready = null;
    this.subs = new Set(); this.heard = new Set();       // who watches which scopes, and who hears how the space is
    this.timer = 0; this.polling = false; this.wired = false; this.down = false;
    this.readonly = false;                               // the key may read but not write
    this.checked = false; this.askedAt = 0;              // whether that is known, and when it was last asked
    this.offline = false;                                // the space cannot be reached: what shows is the copy kept in this browser
    this.since = 0;                                      // when the space last answered, for "as it was at …"
    this.denied = null;                                  // the key stopped being accepted while the page was open
  }
  answered() { this.since = Date.now(); if (this.copy) this.copy.answered(); }
  forget() { if (this.copy) this.copy.clear(); }          // a key that is refused takes the kept copy with it
  /* A file as it is now stored: what this page works from, and the copy kept for when the space cannot be reached. */
  take(scope, f, text) { this.files.set(scope, f); if (this.copy) this.copy.hold(fileOf(scope), text, f.tag); }
  status() {
    const until = this.offline && this.drive.until > Date.now() ? this.drive.until : 0;      // out of reach because GitHub asked for a pause, not for want of a connection
    return { offline: this.offline, until, since: this.since, readonly: this.readonly, checked: this.checked, denied: this.denied,
      why: until ? 'GitHub asked for a pause, until ' + clockOf(until) + '. This is the plan as it was last seen on this device; it catches up then.' : this.offline ? AWAY : this.readonly ? LOOK : '' };
  }
  say() { const st = this.status(); for (const fn of this.heard) { try { fn(st); } catch (e) { console.error(e); } } }      // one listener failing does not keep the news from the others
  away() { if (!this.offline) { this.offline = true; this.say(); } }      // from now until the space answers, the copy kept here stands in and nothing can be changed
  deny(e) {      // nothing of the plan stays reachable from this page
    this.denied = e;
    this.offline = false;
    this.files.clear();
    clearInterval(this.timer);
    this.timer = 0;
    this.forget();
    this.say();
  }
  async kept(scope) {                                    // the copy kept here, or null; one that cannot be read is thrown away
    const f = this.copy ? await this.copy.get(fileOf(scope)) : null;
    if (!f) return null;
    try { return readFile(f, scope); } catch (e) { this.copy.drop(fileOf(scope)); return null; }
  }
  /* The cached copy of a scope's file, read if it has not been yet. With no connection, the copy kept in this browser stands in. */
  async load(scope) {
    if (this.denied) throw this.denied;
    const have = this.files.get(scope);
    if (have) return have;
    let got;
    if (this.offline) { got = await this.kept(scope); if (!got) throw refusal(503, 'offline', 'No connection, and this has not been opened on this device before, so there is no copy of it here yet.'); }
    else {
      const f = await this.drive.get(fileOf(scope));
      this.answered();
      got = f ? readFile(f, scope) : blankFile();
      if (f && this.copy) this.copy.hold(fileOf(scope), f.text, f.tag);      // kept only once it has been read whole
    }
    if (!this.files.has(scope)) this.files.set(scope, got);
    return this.files.get(scope);
  }
  /* Ask whether the stored file moved on; if it did, take it and tell whoever is watching what changed. */
  async refresh(scope) {
    if (this.denied) throw this.denied;
    const have = this.files.get(scope);
    if (!have) return this.load(scope);
    if (this.offline) return have;                       // on the copy kept here until the space answers again: the poll finds out when
    let f = await this.drive.changed(fileOf(scope), have.tag);
    this.answered();
    if (this.files.get(scope) !== have) return this.files.get(scope);      // this browser saved meanwhile: its copy is the newer one
    if (f === false) return have;
    if (!f && have.tag) await this.drive.check();         // a file that was there is gone: first make sure the key still opens the repository at all
    const got = f ? readFile(f, scope) : blankFile(), changes = [];
    for (const [k, v] of got.docs) if (!have.docs.has(k) || !eq(have.docs.get(k), v)) changes.push({ path: k, data: v });
    for (const k of have.docs.keys()) if (!got.docs.has(k)) changes.push({ path: k, data: null });
    if (this.files.get(scope) !== have) return this.files.get(scope);
    if (f) this.take(scope, got, f.text); else this.files.set(scope, got);
    if (!f && have.tag && scope !== 'root') this.tell(scope, { rev: ++this.rev, client: '', gone: scope, changes: [] });
    else if (changes.length) this.tell(scope, { rev: ++this.rev, client: '', changes });
    return got;
  }
  /* A read the person asked for got no answer: show the copy kept here if there is one, and say so. */
  async fallback(scope, e) {
    if (!this.copy || !unwell(e)) throw e;
    if (!this.files.has(scope)) { const got = await this.kept(scope); if (!got) throw e; this.files.set(scope, got); }
    if (e.code !== 'slow_down') this.away();              // a pause GitHub asked for is not a lost connection: saves waiting for it still go when it ends
  }
  tell(scope, msg) { for (const s of this.subs) if (s.scopes.has(scope)) s.fn(msg); }
  /* Every way of writing asks this first, so a key that stopped working, a lost connection and a look-only key are refused the same way, in the same words. */
  mustBeWritable() {
    if (this.denied) throw this.denied;
    if (this.offline) throw refusal(503, 'offline', 'No connection. Nothing can be changed until it is back.');
    if (this.readonly) throw refusal(403, 'forbidden', 'This key can look at the shared plan but not change it.');
  }
  /* Everything written to the space goes through here, so a key refused on the way is known of from then on, whatever was being saved. */
  async send(run) {
    this.mustBeWritable();
    try { const out = await run(this.drive); this.checked = true; return out; }      // a save that went through says what checkWrite asks
    catch (e) {
      if (keyRefused(e)) this.deny(e);
      else if (e.code === 'forbidden') { this.readonly = this.checked = true; this.say(); }
      throw e;
    }
  }
  /* Read, change, write back; if the file moved in between, read again and lay the change on the newer copy. fn(next, cur): next is cur's copy to change. */
  async change(scope, fn, what) {
    this.mustBeWritable();
    for (let i = 0; i < 8; i++) {
      const cur = i ? await this.refresh(scope) : await this.load(scope), next = { tag: null, kv: Object.assign({}, cur.kv), docs: new Map(cur.docs) };
      const out = fn(next, cur);
      if (out === false) return null;                     // nothing to write after all
      const text = textOfFile(next);
      try { next.tag = await this.send(d => d.put(fileOf(scope), text, cur.tag, what)); }
      catch (e) {
        if (e.conflict) continue;
        if (!e.revived) throw e;
        if (scope !== 'root') await this.takeAway(scope, e.sha);
        next.tag = e.sha;                                 // the list of events is wanted back
      }
      this.take(scope, next, text);
      return out;
    }
    throw refusal(409, 'busy', 'Others kept saving at the same moment. Try once more.');
  }
  /* An event's file had been deleted, and a save has just made it again (under sha): an event someone deleted stays deleted. */
  async takeAway(scope, sha) {
    await this.drive.del(fileOf(scope), sha, 'Remove again: it was deleted', true).catch(async e => {
      if (!e.conflict) return;                     // someone wrote it after this did: if the event has been made anew, the file is theirs
      const root = await this.refresh('root').catch(() => null);
      if (root && !root.docs.has('plans/' + scope.slice(2))) await this.drive.del(fileOf(scope), null, 'Remove again: it was deleted').catch(() => {});
    });
    this.files.set(scope, blankFile());
    this.tell(scope, { rev: ++this.rev, client: '', gone: scope, changes: [] });
    throw eventGone();
  }
  /* An event's file written whole, with these documents. fresh: there must be none yet; if there is, someone has just taken that name, and {conflict}
     says so. Otherwise one left over from an event that is not listed is replaced. */
  async putFile(scope, docs, what, fresh) {
    if (!fresh) { this.files.delete(scope); await this.change(scope, f => { f.docs = docs; return true; }, what); return; }
    const f = Object.assign(blankFile(), { docs }), text = textOfFile(f);
    f.tag = await this.send(d => d.put(fileOf(scope), text, null, what));
    this.take(scope, f, text);
  }
  /* A whole file that is only ever written in one go (the copy of a deleted template, an event as first loaded): replaced whatever version is there. */
  async putWhole(path, text, what) {
    for (let i = 0; i < 3; i++) {
      const o = await this.drive.get(path).catch(e => { if (keyRefused(e)) throw e; return null; });
      if (o && o.text === text) return;                  // an earlier try had got there after all
      try { await this.send(d => d.put(path, text, o ? o.tag : null, what)); return; }
      catch (e) { if (e.revived) return; if (!e.conflict) throw e; await sleep(800 + 600 * i); }
    }
    throw refusal(409, 'busy', 'Someone saved at the same moment. Try again.');
  }
  /* The list of events and templates changed by fn, and whoever watches it told what did. Answers with those changes; none when it was so already. */
  async changeList(fn, what) {
    let changes = [];
    await this.change('root', (f, cur) => {
      fn(f);
      changes = [...new Set([...cur.docs.keys(), ...f.docs.keys()])].filter(k => cur.docs.get(k) !== f.docs.get(k)).map(k => ({ path: k, data: f.docs.get(k) || null }));
      return changes.length > 0 || !eq(cur.kv, f.kv);
    }, what);
    if (changes.length) this.tell('root', { rev: ++this.rev, client: '', changes });
    return changes;
  }
  /* The files of a template taken off the list: its own, last, and the others it has. What cannot be deleted is left. */
  async removeFiles(scope, tag, others, what) {
    for (const path of others) await this.drive.del(path, null, what).catch(() => {});
    await this.drive.del(fileOf(scope), tag, what).catch(() => {});
    this.files.delete(scope);
    this.tell(scope, { rev: ++this.rev, client: '', gone: scope, changes: [] });
  }
  /* The documents of these scopes. lean: without History, for what reads many events at once; a scope that gets no answer and has no copy here is then left
     out and named in unread, where otherwise the whole read fails. */
  async docs(scopes, lean) {
    const out = [], unread = [];
    await Promise.all(scopes.map(s => this.refresh(s).catch(e => this.fallback(s, e)).catch(e => { if (!lean || !lost(e)) throw e; unread.push(s); })));
    for (const s of scopes) for (const [k, v] of (this.files.get(s) || blankFile()).docs) if (!lean || !isLogPath(k)) out.push({ path: k, data: v });      // from the copy as it stands now, which may be newer than what the refresh returned
    return { rev: this.rev, docs: out, unread };
  }
  async write(ops, client) {
    checkOps(ops);
    const by = new Map();
    for (const op of ops) { const sc = scopeOf(op.path); if (!by.has(sc)) by.set(sc, []); by.get(sc).push(op); }
    const order = [...by.keys()].sort((a, b) => (a === 'root') - (b === 'root'));      // an event's own file before the list that points to it
    if (order.some(sc => sc !== 'root') && !this.offline) await this.refresh('root').catch(() => {});      // a save into an event first looks at the list (unchanged costs nothing): one taken off it is about to lose its file
    const root = this.files.get('root');
    for (const scope of order) if (scope !== 'root' && root && root.tag && !root.docs.has('plans/' + scope.slice(2))) throw eventGone();
    let count = 0, saved = 0;
    const again = [];      // changes that had arrived before: answered with what is stored, as the server answers
    for (const scope of order) {
      const mine = by.get(scope), top = client ? mine.reduce((a, o) => Math.max(a, Number(o.n) || 0), 0) : 0;
      let changes;
      try {
        changes = await this.change(scope, (f, cur) => {
          if (scope !== 'root' && !cur.tag) throw eventGone();      // never bring a deleted event's file back by writing into it
          if (top && ((isObj(f.kv.seen) && f.kv.seen[client]) || 0) >= top) return false;      // this had arrived before; only the answer was lost
          const done = [];
          for (const op of mine) {
            const data = applyOp(f.docs.get(op.path), op);
            if (data === null) { f.docs.delete(op.path); done.push({ path: op.path, data: null, n: op.n }); continue; }
            f.docs.set(op.path, data); done.push({ path: op.path, data, n: op.n });
          }
          if (top) f.kv.seen = noted(f.kv.seen, client, top);
          return done;
        });
      } catch (e) { throw saved && isObj(e) ? Object.assign({}, e, { partial: true, message: (e.message || 'Something went wrong.') + ' Part of this change was saved' }) : e; }      // one file took the change and the next did not
      if (changes === null) {      // already there: say what is stored, so the screen agrees
        const f = this.files.get(scope) || blankFile();
        changes = mine.map(op => ({ path: op.path, data: f.docs.has(op.path) ? f.docs.get(op.path) : null, n: op.n }));
        again.push(...changes);
      }
      saved++; count += changes.length;
      this.tell(scope, { rev: ++this.rev, client: client || '', changes });
    }
    return again.length === ops.length ? { rev: this.rev, count, again: true, changes: again } : { rev: this.rev, count };
  }
  /* Finds out whether this key may change the plan, once the list of events is there to ask about, and marks the space view-only if not. With no
     answer it stays unknown, and the poll asks again. */
  async checkWrite() {
    const root = this.files.get('root');
    if (this.checked || !root || !root.tag || this.askedAt > Date.now() - ASK_AGAIN_MS) return;
    this.askedAt = Date.now();
    const may = await this.drive.canWrite(fileOf('root'), textOfFile(root));
    if (may === null) return;
    this.checked = true;
    if (!may) { this.readonly = true; this.say(); }
  }
  /* Once per visit: check the space opens, find out whether this key may change it, and give a new space its starter templates.
     With no answer from the space, the copy kept here is shown instead; with a copy to fall back on, a request that hangs is given up sooner. */
  start(say) {
    return this.ready || (this.ready = (async () => {
      const keptRoot = await this.kept('root');
      if (this.copy) this.copy.sweep();
      if (keptRoot) this.drive.quick = 8000;
      let root;
      try { await this.drive.check(); root = await this.load('root'); }
      catch (e) {
        if (keyRefused(e)) { this.forget(); throw e; }
        if (!keptRoot || !unwell(e)) throw e;             // with a copy here: no answer, GitHub unwell, or a pause asked for all show the copy, said for what it is
        this.files.set('root', keptRoot); this.offline = true;
        this.since = await this.copy.lastAnswer();
        return;
      } finally { this.drive.quick = 0; }
      await this.checkWrite();
      if (!root.kv.templates && !this.readonly) { try { await restoreTemplates(this, { first: true, say }); } catch (e) { if (!unwell(e) && !this.readonly) throw e; } }      // a key that can only look finds the space as it is; templates that could not be added are tried again on the next visit
      if (this.demo) await giveDemo(this);
    })().catch(e => { this.ready = null; throw e; }));
  }
  /* A photo. A photo never changes under its name, so one kept here is used as it is; one fetched from the shared space is kept for next time. */
  async blob(path) {
    const have = this.copy ? await this.copy.getBlob(path) : null;
    if (have) return have;
    const b = await this.drive.getBlob(path);
    if (b && this.copy) this.copy.holdBlob(path, b);
    return b;
  }
  /* Watch these scopes: fn hears every change to them, this browser's own and everyone else's. */
  open(scopes, fn, state) {
    const sub = { scopes: new Set(scopes), fn, state };
    this.subs.add(sub);
    if (!this.timer && !this.denied) {
      this.timer = setInterval(() => this.poll(), this.drive.every);
      if (!this.wired) {      // look at once when another tab has saved, and when the page is looked at again
        this.wired = true;
        this.drive.watch(() => this.poll());
        const now = () => { if (document.visibilityState !== 'hidden') this.poll(); };
        document.addEventListener('visibilitychange', now);
        window.addEventListener('online', now);
        window.addEventListener('pageshow', now);
      }
    }
    return { close: () => { this.subs.delete(sub); if (!this.subs.size) { clearInterval(this.timer); this.timer = 0; } } };
  }
  async poll() {
    if (this.polling || document.visibilityState === 'hidden' || !this.subs.size || this.denied || this.drive.until > Date.now()) return;
    this.polling = true;
    const up = v => { if (this.down === !v) return; this.down = !v; for (const s of this.subs) if (s.state) s.state(v); };
    try {
      const watched = new Set([...this.subs].flatMap(s => [...s.scopes]));
      if (this.offline) {                                // showing the copy kept here: once the space answers again, carry on live from where the page is
        try { await this.drive.check(); } catch (e) { if (keyRefused(e)) this.deny(e); else if (!lost(e)) console.error(e); return; }
        this.offline = false;
        try { await this.checkWrite(); for (const scope of watched) await this.refresh(scope); }
        catch (e) { if (keyRefused(e)) { this.deny(e); return; } if (!lost(e)) console.error(e); this.offline = true; return; }
        this.say(); up(true);
        return;
      }
      for (const scope of watched) await this.refresh(scope);
      up(true);
      await this.checkWrite();
    } catch (e) { if (keyRefused(e)) this.deny(e); else { if (!lost(e)) console.error(e); up(false); } }      // nothing shows a poll's error to the person, so here and in the two catches above one that is no refusal and no lost connection is logged even when it carries a code (a damaged file), or it would be lost
    finally { this.polling = false; }
  }
}
/* What a device may do with the plan, from the state of its space: nothing once the key is refused, look while it is out of reach or the key
   only reads, else change it. The one rule for both /api/me and the news the space sends later. */
export const roleOf = st => st.denied ? 'none' : st.offline || st.readonly ? 'view' : 'edit';
/* The space this page works in, opened when it is first asked for. */
let space_ = null;
export const spaceIsOpen = () => !!space_;
export function setSpace(s) { space_ = null; return putSecret('space', s ? { repo: s.repo, token: s.token } : null); }      // false: this browser would not keep the key, so the device is in no plan
export const sharedSpace = s => new Space(new GitHubDrive(s), { copy: new KeptCopy(s.repo) });
export function space() {
  const demo = demoOn(), s = demo ? null : spaceInfo();
  return space_ || (space_ = s ? sharedSpace(s) : new Space(new DeviceDrive(false, demo ? DEMO_DB : FILES_DB), { demo }));
}
/* Hear when the space goes out of reach or comes back, turns out to be view-only, or stops taking the key. */
export function onSpace(fn) { space().heard.add(fn); }
/* Resolves when the next write to the space may go out. Whatever is changed while waiting is then sent together, as one save. */
export const pace = () => space().drive.pause();
