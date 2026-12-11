/* The app without its server. On a plain file host (GitHub Pages) the same screens run against a space (space.js): this browser's own storage, or a
   private GitHub repository that everyone holding its key reads and writes. This module answers the requests the server answers (api/docs, api/write,
   the change stream …), so nothing above it knows the difference. */
import { space, setSpace, roleOf } from './space.js';
import { readInvite } from './invite.js';
import { spaceInfo, keyFault, KEY_FORMAT, NAME } from './place.js';
import { refusal, checkScopes } from '../shared/rules.js';
import { deleteTemplate, importPack, origin, putPhoto, restoreTemplates } from './events.js';
import { keyState, GitHubDrive, keyRefused } from './githubdrive.js';
import { notKept, leaveSpace } from './join.js';

/** @param {string} path  @param {import('../shared/rules.js').ApiOptions} [o]  @returns {Promise<any>} */
export async function api(path, { method = 'GET', body, say } = {}) {
  const { pathname, searchParams: q } = new URL(path, 'http://x/'), call = method + ' ' + pathname, sp = space();
  if (call === 'POST /api/login') return logIn(String((body || {}).code || '').trim());
  if (call === 'POST /api/logout') { await leaveSpace(); return { ok: true }; }
  if (pathname === '/api/me') return whoAmI(sp);
  await sp.start();
  if (call === 'GET /api/docs') return sp.docs(checkScopes(q.getAll('scope')), q.get('lean') === '1');
  if (call === 'POST /api/write') return sp.write(body.ops, String(body.client || ''));
  if (call === 'POST /api/plans/import') return importPack(sp, body, say);
  if (call === 'POST /api/templates/restore') return { added: await restoreTemplates(sp) };
  if (call === 'GET /api/origin') return origin(sp, q.get('plan') || '');
  const gone = /^DELETE \/api\/plans\/([a-z0-9-]+)$/.exec(call);
  if (gone) { await deleteTemplate(sp, gone[1]); return { ok: true }; }
  const photo = /^PUT \/api\/(files\/([a-z0-9-]+)\/[A-Za-z0-9_.-]{1,120})$/.exec(call);
  if (photo) return putPhoto(sp, photo[1], photo[2], body);
  throw refusal(404, 'missing', 'Not found');
}
/* On this edition, signing in is giving a new key for the space this device is already in; an invitation goes through pasteInvite (invite.js). Not through
   connectSpace, on purpose: a key that can only look may sign in here, and connectSpace refuses one. */
async function logIn(code) {
  if (readInvite(code)) throw refusal(400, 'invitation', 'That is an invitation link. Open it from the first screen, where it is checked before it is used.');
  const cur = spaceInfo();
  if (!cur || !KEY_FORMAT.test(code)) throw refusal(401, 'unauthorized', /^gh[pousr]_|^github_pat_/.test(code) ? (keyFault(code) || 'A key by itself works only on a device that was in the shared plan before. Paste the whole invitation link.') : 'That is not an invitation link.');
  const next = { repo: cur.repo, token: code }, state = await keyState(next);
  if (state.is === 'dead') throw refusal(401, 'unauthorized', 'GitHub does not accept that key for ' + cur.repo + '. Copy it again from GitHub, or make a new one.');
  if (state.is === 'unknown') throw refusal(503, 'network', state.why + ' That key could not be checked: try again in a while.');
  const wide = await new GitHubDrive(next).reach();
  if (wide) throw refusal(400, 'wide', wide);
  if (!setSpace(next)) throw notKept();
  return { newKey: true };
}
async function whoAmI(sp) {
  const none = e => ({ app: NAME, locked: false, role: 'none', why: e.message });
  try { await sp.start(); } catch (e) { if (keyRefused(e)) return none(e); throw e; }
  if (sp.denied) return none(sp.denied);
  const settings = (await sp.load('root')).docs.get('app/settings') || {}, { offline, until, since, readonly, checked, why } = sp.status();
  return { app: String(settings.name || '').trim().slice(0, 60) || NAME, locked: false, role: roleOf({ offline, readonly }), offline, until, since, readonly, checked, why };
}
/* What the store listens to in place of the server's stream. It opens at once, and "opens" again whenever the space comes back after being out of reach. */
export class Source {
  constructor(url) {
    this.readyState = 0; this.onopen = this.onmessage = this.onerror = null;
    const scopes = new URL(url, 'http://x/').searchParams.getAll('scope');
    this.sub = space().open(scopes, m => { if (this.readyState === 1 && this.onmessage) this.onmessage({ data: JSON.stringify(m) }); }, up => {
      if (this.readyState !== 1) return;
      if (up) { if (this.onopen) this.onopen(); } else if (this.onerror) this.onerror();
    });
    Promise.resolve().then(() => { if (this.readyState === 2) return; this.readyState = 1; if (this.onopen) this.onopen(); });
  }
  close() { this.readyState = 2; this.sub.close(); }
}
