/* A plan's files in a private GitHub repository: reading and saving them through GitHub's API, in the time and the number of requests it allows, and
   what its answers say about the key. */
import { isRefusal, refusal, sleep } from '../shared/rules.js';
import { kept } from '../base/device.js';
import { API, SAVES_ITEM } from './place.js';
import { textB64, fromB64, typeOf, toB64, b64Text } from './bytes.js';

const OBJ = 'application/vnd.github.object+json';        // the form in which GitHub answers alike for a file of any size: over a megabyte the content is left out and fetched separately
const jsonOf = res => res.json().catch(() => { throw refusal(502, 'network', 'GitHub sent an answer this page could not read.'); });      // a reply that is not JSON is no answer, as a lost connection is none, never a SyntaxError
export const clockOf = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/* GitHub allows about 80 saves a minute and 500 an hour to one account, every device holding the key together. Saves are spaced out more
   the more this device has made lately, so a long evening of typing slows down before it reaches the limit. Counted across this device's tabs. */
function gapNow() {
  const t = kept.list(SAVES_ITEM).filter(x => x > Date.now() - 3600e3);
  const minute = t.filter(x => x > Date.now() - 60e3).length;
  return minute >= 25 ? 6000 : t.length >= 300 ? 20000 : t.length >= 200 ? 10000 : t.length >= 100 ? 4000 : 1000;
}
function noteWrite() { const t = kept.list(SAVES_ITEM).filter(x => x > Date.now() - 3600e3); t.push(Date.now()); kept.set(SAVES_ITEM, JSON.stringify(t.slice(-600))); }
/** @import { Drive } from './devicedrive.js' */
/** @implements {Drive} */
export class GitHubDrive {
  constructor(s) {
    this.every = 6000;
    this.repo = s.repo;
    this.token = s.token;
    this.etags = new Map();
    this.gate = Promise.resolve();
    this.last = 0;
    this.until = 0;
    this.quick = 0;
  }
  watch() {}                                              // other devices' saves are found by looking (every)
  async ask(method, url, body, headers) {
    if (this.until > Date.now()) throw this.paused();     // GitHub asked for a pause: nothing goes until it is over
    const limit = (method === 'GET' && this.quick) || 25000 + (body && body.content ? Math.min(155000, body.content.length / 50) : 0);      // a photo going up is given longer
    for (let i = 0; ; i++) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), limit);
      let res;
      try {
        const got = await fetch(API + url, { method, cache: 'no-store', signal: stop.signal, body: body ? JSON.stringify(body) : undefined,
          headers: Object.assign({ authorization: 'Bearer ' + this.token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }, body ? { 'content-type': 'application/json' } : null, headers) });
        const text = got.status === 204 || got.status === 304 ? null : await got.text();      // the whole answer arrives within the time limit, or it counts as none
        res = new Response(text, { status: got.status, statusText: got.statusText, headers: got.headers });
      } catch (e) { throw { code: 'network', message: 'The shared plan could not be reached.' }; }
      finally { clearTimeout(t); }
      const wait = this.waitOf(res);
      if (wait != null) {                                // GitHub asks for a pause: a short one is waited out here, a long one stops everything until it is over
        if (wait <= 20000 && i < 2) { await sleep(wait); continue; }
        this.until = Date.now() + wait;
        return res;
      }
      if (method === 'GET' && res.status >= 502 && res.status <= 504 && i < 2) { await sleep(1500 * (i + 1)); continue; }      // GitHub briefly unwell: a read is safe to ask again
      return res;
    }
  }
  /* How long GitHub asks for before the next request, in ms, or null when it is not asking. As GitHub says: the retry-after header if there is one,
     else until the hour's allowance comes back if it is used up, else a minute. A 403 that says neither is looked at by err(). */
  waitOf(res) {
    const after = res.headers.get('retry-after'), left = res.headers.get('x-ratelimit-remaining'), reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    if (!(res.status === 429 || (res.status === 403 && (after != null || left === '0')))) return null;
    if (after != null && Number(after) >= 0) return Number(after) * 1000;
    if (left === '0' && reset) return Math.max(1000, reset - Date.now());
    return 60000;
  }
  paused() { return refusal(429, 'slow_down', 'GitHub asked for a pause, until ' + clockOf(this.until) + '.', { until: this.until }); }
  /* Reads go as they come. Writes go one at a time with a gap between them, which is how GitHub asks for them. */
  req(method, url, body, headers) {
    if (method === 'GET') return this.ask(method, url, body, headers);
    const run = this.gate.then(async () => {
      const gap = this.last + gapNow() - Date.now();
      if (gap > 0) await sleep(gap);
      try { return await this.ask(method, url, body, headers); } finally { this.last = Date.now(); noteWrite(); }
    });
    this.gate = run.catch(() => {});
    return run;
  }
  pause() { return this.gate.then(() => { const gap = Math.max(this.last + gapNow(), this.until) - Date.now(); return gap > 0 ? sleep(gap) : null; }); }      // until the next write may go
  async err(res, read) {                                  // read: what was refused was a read, not a save
    const m = await res.json().then(b => (b && b.message) || '', () => '');      // GitHub's own words, when its answer has any
    if (res.status === 401) return refusal(401, 'unauthorized', 'GitHub no longer accepts the key for the shared plan. It may have run out, or been deleted.');
    if (res.status === 429 || /rate limit|abuse|too many|spam/i.test(m)) { if (!(this.until > Date.now())) this.until = Date.now() + 60000; return this.paused(); }
    if (res.status === 403) return read ? refusal(403, 'no_contents', 'This key cannot open the plan’s files. On GitHub, give it the Contents permission: Read and write (Read-only for a link that only looks).') : refusal(403, 'forbidden', 'This key can look at the shared plan but not change it.');
    if (res.status === 404) return refusal(404, 'not_found', 'GitHub cannot find ' + this.repo + ' with this key. On GitHub, the key needs Repository access: Only select repositories, with ' + this.repo + ' picked.');
    if (res.status >= 500) return refusal(res.status, 'unwell', 'GitHub is having trouble (' + res.status + '). Try again in a minute.');
    return refusal(res.status, 'error', m || 'The shared plan answered with an error.');
  }
  url(path) { return '/repos/' + this.repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/'); }
  async raw(path, tag) {                                  // { b64, tag }, null when there is no such file, false when it is still the version asked about
    const et = tag ? this.etags.get(path) : null, res = await this.req('GET', this.url(path), null, Object.assign({ accept: OBJ }, et && et.tag === tag ? { 'if-none-match': et.etag } : null));
    if (res.status === 304) return false;
    if (res.status === 404) return null;
    if (!res.ok) throw await this.err(res, true);
    const j = await jsonOf(res);
    if (!j || j.type !== 'file') return null;
    let b64 = j.content || '';
    if (!b64 && j.size) {      // over a megabyte: the file itself comes separately
      const r2 = await this.req('GET', '/repos/' + this.repo + '/git/blobs/' + j.sha);
      if (!r2.ok) throw await this.err(r2, true);
      b64 = (await jsonOf(r2)).content || '';
    }
    const etag = res.headers.get('etag');
    if (etag) this.etags.set(path, { tag: j.sha, etag });
    return { b64, tag: j.sha };
  }
  async get(path) { const f = await this.raw(path); return f ? { text: b64Text(f.b64), tag: f.tag } : null; }
  async changed(path, tag) { const f = await this.raw(path, tag); return f ? (f.tag === tag ? false : { text: b64Text(f.b64), tag: f.tag }) : f; }
  async putB64(path, b64, tag, what) {
    const res = await this.req('PUT', this.url(path), Object.assign({ message: what || 'Update ' + path, content: b64 }, tag ? { sha: tag } : null));
    if (res.status === 409 || res.status === 422) {      // the version named is not the one there (or, with none named, there is one); a 422 can also mean "slow down"
      const m = await res.clone().json().then(b => (b && b.message) || '', () => '');
      if (/rate limit|abuse|too many|spam/i.test(m)) throw await this.err(res);
      throw { conflict: true };
    }
    if (res.status >= 500) return this.putGit(path, b64, tag, what);
    if (!res.ok) throw await this.err(res);
    const j = await jsonOf(res), sha = j.content && j.content.sha;
    this.etags.delete(path);
    if (tag && res.status === 201) throw { revived: true, sha };      // GitHub does not refuse a version named for a file that is gone: it makes the file anew. Whoever asked decides what that means
    return sha;
  }
  /* When GitHub's file API fails a save (it has answered every save with 500 for a while, while the rest of GitHub worked), the same save
     goes through its Git API instead: the file as a blob, a tree with it on the branch's, a commit on top of the branch, and the branch moved to
     it only if no one moved it meanwhile. A version named that is not the one there is a conflict, as with the file API, and so is a branch
     moved in between; whoever saved decides what that means, as they do for the file API's. */
  async putGit(path, b64, tag, what) {
    const R = '/repos/' + this.repo, ok = async (res, read) => { if (!res.ok) throw await this.err(res, read); return jsonOf(res); };
    if (!this.branch) this.branch = (await ok(await this.req('GET', R), true)).default_branch || 'main';
    const ref = '/git/refs/heads/' + this.branch.split('/').map(encodeURIComponent).join('/');
    const head = (await ok(await this.req('GET', R + ref.replace('/refs/', '/ref/')), true)).object.sha;
    const cur = await this.req('GET', this.url(path) + '?ref=' + head, null, { accept: OBJ });
    const was = cur.status === 404 ? null : (await ok(cur, true)).sha;
    if (was !== (tag || null)) throw { conflict: true };
    const base = (await ok(await this.req('GET', R + '/git/commits/' + head), true)).tree.sha;
    const blob = (await ok(await this.req('POST', R + '/git/blobs', { content: b64, encoding: 'base64' }))).sha;
    const tree = (await ok(await this.req('POST', R + '/git/trees', { base_tree: base, tree: [{ path, mode: '100644', type: 'blob', sha: blob }] }))).sha;
    const commit = (await ok(await this.req('POST', R + '/git/commits', { message: what || 'Update ' + path, tree, parents: [head] }))).sha;
    const res = await this.req('PATCH', R + ref, { sha: commit, force: false });
    if (res.status === 409 || res.status === 422) throw { conflict: true };
    await ok(res);
    this.etags.delete(path);
    return blob;
  }
  put(path, text, tag, what) { return this.putB64(path, textB64(text), tag, what); }
  async del(path, tag, what, exact) {                     // exact: only the version named may go; a newer one is left for whoever wrote it
    for (let i = 0; i < 3; i++) {
      const sha = (!i && tag) || ((await this.raw(path)) || {}).tag;
      if (!sha) return;
      const res = await this.req('DELETE', this.url(path), { message: what || 'Remove ' + path, sha });
      if (res.ok || res.status === 404) return;
      if (res.status !== 409 && res.status !== 422) throw await this.err(res);
      if (exact) throw { conflict: true };
    }
    throw refusal(409, 'busy', 'Others kept saving at the same moment. Try once more.');
  }
  async getBlob(path) { const f = await this.raw(path); return f ? new Blob([fromB64(f.b64)], { type: typeOf(path) }) : null; }
  async putBlob(path, blob) {                             // a photo of that name already there is replaced
    const b64 = toB64(new Uint8Array(await blob.arrayBuffer()));
    try { await this.putB64(path, b64, null, 'Add ' + path); }
    catch (e) {
      if (!e.conflict) throw e;
      const cur = await this.raw(path);
      if (cur && cur.b64.replace(/\s+/g, '') === b64) return;
      try { await this.putB64(path, b64, cur ? cur.tag : null, 'Replace ' + path); } catch (e2) { if (e2 && e2.revived) return; throw e2 && e2.conflict ? refusal(409, 'busy', 'The photo could not be saved just now. Try once more.') : e2; }
    }
  }
  /* Whether this key may write, found out without writing anything: a save that names a version which cannot exist is refused either way,
     but a key that may write is told the version is wrong, and one that may not is told it may not. null: could not tell.
     Only ever asked about a file that exists: for a missing one, GitHub would make it. */
  async canWrite(path, text) {
    let res;
    try { res = await this.req('PUT', this.url(path), { message: 'Check access', content: textB64(text), sha: '0'.repeat(40) }); } catch (e) { return null; }
    if (res.status === 409 || res.status === 422) return true;
    return res.status === 403 && (await this.err(res)).code === 'forbidden' ? false : null;
  }
  /* The repository must open with this key and must be private; when being set up, it must also hold nothing but a space (or nothing at all). */
  async check(fresh) {
    const res = await this.req('GET', '/repos/' + this.repo);
    if (!res.ok) throw await this.err(res, true);
    const j = await jsonOf(res);
    if (!j || typeof j !== 'object') throw { code: 'network', message: 'The shared plan could not be reached.' };      // an answer that is no object says nothing about the repository
    if (j.private !== true) throw refusal(403, 'public', 'That repository is public, so anyone could read the plan. Make it private on GitHub, or make a new private one.');
    if (!fresh) return;
    const top = await this.req('GET', '/repos/' + this.repo + '/contents/', null, { accept: OBJ });
    if (top.ok) {                                         // a set-up that stopped part-way left some of the space's own files: that is fine, it carries on
      const t = await jsonOf(top), list = Array.isArray(t) ? t : (t && t.entries) || [];      // a list that cannot be read is not an empty one
      if (list.some(x => !['root.json', 'p', 'origin', 'files', 'trash', 'README.md', 'LICENSE', '.gitignore'].includes(x.name))) throw refusal(409, 'in_use', 'That repository already holds other files. Use an empty one.');
    }
  }
  /* Whether this key opens more than its plan's repository. GitHub lets a key be made for "All repositories", and such a key, travelling in
     invitation links, would let anyone holding one read or change everything else the owner keeps there, this site's own files included.
     Words saying what is wrong, or ''. Nothing is changed by asking: the write test names a version that cannot exist. */
  async reach() {
    const wide = 'This key opens other repositories too, so anyone with an invitation could read or change them. On GitHub, make a new key with Repository access: Only select repositories, and pick ' + this.repo + ' alone.';
    const owner = this.repo.split('/')[0].toLowerCase(), host = location.hostname.toLowerCase();
    if (host === owner + '.github.io') {                 // the repository this site is published from
      const seg = location.pathname.split('/').filter(Boolean)[0], site = owner + '/' + (seg && !/\.html?$/i.test(seg) ? seg : owner + '.github.io');
      if (site.toLowerCase() !== this.repo.toLowerCase()) {
        const res = await this.req('DELETE', '/repos/' + site + '/contents/index.html', { message: 'Check access', sha: '0'.repeat(40) });
        if (res.status === 409 || res.status === 422) return wide;
        if (res.status >= 500) throw await this.err(res);      // no answer worth the name: not taken as a yes
      }
    }
    const res = await this.req('GET', '/user/repos?visibility=private&affiliation=owner&sort=updated&per_page=8');      // and the owner's other private repositories: one that opens with this key means it was not made for one repository
    if (res.status >= 500) throw await this.err(res);
    const list = res.ok ? await jsonOf(res) : [];        // a list that cannot be read is not taken as a key that opens nothing else
    for (const r of (Array.isArray(list) ? list : []).filter(r => r && r.full_name && r.full_name.toLowerCase() !== this.repo.toLowerCase()).slice(0, 3)) {
      const one = await this.req('GET', '/repos/' + r.full_name);
      if (one.ok) return wide;
      if (one.status >= 500) throw await this.err(one);
    }
    return '';
  }
}

/* ---------- what an answer says about the key ---------- */
/* Answers that say the key itself is no good, as opposed to no answer at all (no connection, GitHub unwell, GitHub asking for a pause). */
export const keyRefused = e => !!e && (e.status === 401 || e.code === 'not_found' || e.code === 'public' || e.code === 'no_contents');
export const unwell = e => !!e && (e.code === 'network' || e.code === 'unwell' || e.code === 'slow_down');
export const lost = e => unwell(e) || (!!e && e.code === 'offline');      // no answer, or this page's own word for having none while it shows its copy
const told = e => { if (!isRefusal(e)) console.error(e); return !isRefusal(e) ? 'Something went wrong.' : e.status === 401 ? 'GitHub does not accept that key. Copy it again from GitHub, or make a new one.' : e.message; };      // why a key could not be asked about; a fault in the code is logged, or it would pass for a lost connection
/** Whether a key opens its plan, the files included: 'ok', 'dead' (GitHub refuses it) or 'unknown' (no answer to go on), with why in words. A plan
 *  with no list yet is fine.
 *  @returns {Promise<{ is: 'ok'|'dead'|'unknown', why: string }>} */
export async function keyState(s) {
  const d = new GitHubDrive(s);
  try { await d.check(); await d.get('root.json'); return { is: 'ok', why: '' }; } catch (e) { return { is: keyRefused(e) ? 'dead' : 'unknown', why: told(e) }; }
}
/** Whether a key may change its plan: 'yes', 'no', or '' when that could not be found out. Asked only of a plan that already has its list of events.
 *  @returns {Promise<'yes'|'no'|''>} */
export async function editRight(s) {
  const d = new GitHubDrive(s);
  try { const f = await d.get('root.json'), may = f ? await d.canWrite('root.json', f.text) : null; return may == null ? '' : may ? 'yes' : 'no'; } catch (e) { told(e); return ''; }
}
/** What a key would let someone do with the plan this device is in, for making a link for another key: 'ok', with edits (editRight); else with why in
 *  words: 'wide' (it opens more than the plan), 'dead', 'unknown'.
 *  @returns {Promise<{ is: 'ok'|'wide'|'dead'|'unknown', edits?: 'yes'|'no'|'', why?: string }>} */
export async function checkKey(s) {
  const k = await keyState(s);
  if (k.is !== 'ok') return k;
  try { const wide = await new GitHubDrive(s).reach(); return wide ? { is: 'wide', why: wide } : { is: 'ok', edits: await editRight(s) }; } catch (e) { return { is: 'unknown', why: told(e) }; }
}
