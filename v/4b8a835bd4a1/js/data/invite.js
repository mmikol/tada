/* Invitations to a shared plan: made, read, and taken. */
import { b64url, unb64url } from './bytes.js';
import { tab } from '../base/device.js';
import { REPO, movedRepo, spaceInfo, STATIC, demoOn, setDemo, KEY_FORMAT } from './place.js';
import { keyState, editRight } from './githubdrive.js';
import { setSpace, spaceIsOpen } from './space.js';

/* An invitation is this page's address with the space and its key after the #, which a browser never sends to any server. */
export const inviteLink = s => location.origin + location.pathname + '#join=' + b64url(JSON.stringify({ r: s.repo, t: s.token }));
export function readInvite(text) {                       // a whole invitation link, or just what follows "join="
  const m = /join=([A-Za-z0-9_-]+)/.exec(String(text || ''));
  if (!m) return null;
  try { const o = JSON.parse(unb64url(m[1])); return o && REPO.test(String(o.r)) && KEY_FORMAT.test(String(o.t)) ? { repo: movedRepo(o.r), token: String(o.t) } : null; } catch (e) { return null; }
}
const keepInvite = s => { tab.set('app.join', b64url(JSON.stringify({ r: s.repo, t: s.token }))); tab.set('app.join.kept', Date.now()); };      // tried again on the next start, for a day
let waiting = null;
/* Take an invitation. A device that is already in a shared plan keeps it unless the new one opens: a link to a different plan asks first,
   a link that does not work changes nothing, and a link that only looks never quietly replaces a key that can change the plan. */
async function offer(s) {
  const cur = spaceInfo(), here = cur && cur.repo.toLowerCase() === s.repo.toLowerCase();
  if (here && cur.token === s.token) return { is: 'joined', repo: s.repo };
  if (cur && !here) { waiting = s; return { is: 'ask', repo: s.repo, now: cur.repo }; }
  if (cur) {
    const w = await keyState(s);
    if (w.is === 'dead') return { is: 'dead' };
    if (w.is === 'unknown') { keepInvite(s); return { is: 'unknown' }; }
    const [mine, theirs] = await Promise.all([editRight(cur), editRight(s)]);
    if (theirs !== 'yes' && mine !== 'no' && (mine === 'yes' || (await keyState(cur)).is !== 'dead')) { waiting = s; return { is: 'weaker', repo: s.repo, now: cur.repo }; }      // when in doubt, ask
  }
  return { is: setSpace(s) ? 'joined' : 'unkept', repo: s.repo };
}
/* The invitation this page was opened with, if any. js/first.js has usually moved it out of the address bar already, before anything else loaded. */
export function takeInvite() {
  if (!STATIC) return Promise.resolve(null);
  const at = Number(tab.get('app.join.kept')) || 0;
  let text = tab.get('app.join', '');
  tab.drop('app.join', 'app.join.kept');
  if (at && at < Date.now() - 864e5) text = '';           // one kept for lack of a connection a day ago is stale
  if (/^#join=/.test(location.hash)) { text = location.hash; try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) { location.hash = '#/'; } }      // one opened now wins over one kept from before
  else if (text) text = 'join=' + text;
  else return Promise.resolve(null);
  const s = readInvite(text);
  if (s && demoOn()) {      // an invitation opened in the demo: back to this device's own plan, where it is checked and asked about as ever
    setDemo(false);
    if (spaceIsOpen()) { keepInvite(s); location.reload(); return new Promise(() => {}); }
  }
  return s ? offer(s) : Promise.resolve({ is: 'bad' });
}
/* Text pasted into a box: an invitation, one cut short, or the address of an event (which is not one). null when it is none of these. */
export function pasteInvite(text) {
  const t = String(text || '').trim();
  if (!STATIC || !t) return Promise.resolve(null);
  if (!/join=/.test(t)) return Promise.resolve(/^https?:\/\/\S+#\/./.test(t) ? { is: 'address' } : null);
  const s = readInvite(t);
  return s ? offer(s) : Promise.resolve({ is: 'bad' });
}
/* The answer to "open a different shared plan?" (or "use the link that only looks?"): joined once the device has switched, else dead or unknown;
   gone when no invitation is waiting (it was answered already). */
export async function acceptInvite() {
  const s = waiting;
  if (!s) return { is: 'gone' };
  waiting = null;
  const w = await keyState(s);
  if (w.is === 'unknown') keepInvite(s);
  return { is: w.is !== 'ok' ? w.is : setSpace(s) ? 'joined' : 'unkept', repo: s.repo };
}
/** What became of an invitation, from every function that takes one: { is, repo?, now? }.
 *  is: 'joined' (this device is in that plan now), 'ask' (it is in another plan: switch?), 'weaker' (the link only looks, and this device can edit:
 *  take it?), 'bad' (not a whole invitation), 'address' (an event's address, not an invitation), 'dead' (GitHub refuses its key),
 *  'unknown' (no connection to check it; kept for later), 'unkept' (this browser would not keep its key), 'gone' (no invitation was waiting). */
export const askFirst = r => !!r && (r.is === 'ask' || r.is === 'weaker');
export const inviteFailed = r => !!r && ['bad', 'dead', 'unknown', 'unkept'].includes(r.is);
