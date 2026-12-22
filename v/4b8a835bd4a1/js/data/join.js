/* Joining a shared plan, bringing this device's own events into it, and leaving it. */
import { STATIC, PHOTO, REPO, keyFault, spaceInfo, WAS_AT, movedRepo, demoOn, DEMO_ITEM, DEMO_DB } from './place.js';
import { Space, sharedSpace, space, setSpace } from './space.js';
import { DeviceDrive } from './devicedrive.js';
import { KeptCopy } from './keptcopy.js';
import { importPack } from './events.js';
import { refusal } from '../shared/rules.js';
import { dataUrl } from './bytes.js';
import { putSecret, secret, secretAt } from '../base/vault.js';
import { kept, guard } from '../base/device.js';

/* The events this browser keeps for itself, apart from any shared plan: each with a mark that a copy of it in a shared plan carries. */
const markOf = (id, plan) => id + '@' + ((plan && plan.created) || '');
const ownSpace = () => new Space(new DeviceDrive(true));
const eventsIn = root => [...root.docs].filter(([path, p]) => path.startsWith('plans/') && p.kind !== 'template').map(([path, p]) => [path.slice(6), p]);
export async function ownEvents() {
  if (!STATIC) return [];
  try { return eventsIn(await ownSpace().load('root')).map(([id, p]) => ({ id, name: String(p.name || id), mark: markOf(id, p) })); }
  catch (e) { console.error(e); return []; }             // a browser that keeps nothing has none
}
/* Copy the events kept in this browser into a shared space. Each goes once: one already there, brought by an earlier try or another time, carries its mark. */
async function carryInto(to, say) {
  const from = ownSpace(), root = await from.load('root'), there = [...(await to.refresh('root')).docs.values()];
  let n = 0, missed = 0;
  for (const [id, plan] of eventsIn(root)) {
    const mark = markOf(id, plan);
    if (there.some(p => p && p.carried === mark)) continue;
    if (say) say('Copying ' + (plan.name || id) + '…');
    const docs = [...(await from.load('p/' + id)).docs].map(([path, data]) => ({ path: path.slice(id.length + 3), data }));
    const photos = new Set(docs.flatMap(d => Object.values(d.data)).filter(v => typeof v === 'string' && PHOTO.test(v))), files = {};
    for (const path of photos) { const b = await from.drive.getBlob(path).catch(() => null); if (b) files[path] = await dataUrl(b); else missed++; }
    missed += (await importPack(to, { plan: Object.assign({ id }, plan, { carried: mark }), docs, files }, say)).missed; n++;
  }
  return { n, missed };
}
/* Bring the events kept on this device into the shared plan it is in now. */
export async function bringHere(say) { const sp = space(); await sp.start(); if (!sp.copy) return { n: 0, missed: 0 }; return carryInto(sp, say); }
/* Start working in a shared space from this device, bringing along the events kept here if asked. Returns how many came along, and how many photos did not. */
export async function connectSpace(s, carry, say) {
  s = { repo: String(s.repo || ''), token: String(s.token || '') };
  if (!REPO.test(s.repo)) throw refusal(400, 'bad_request', 'Write the repository as owner/name.');
  if (keyFault(s.token)) throw refusal(400, 'bad_request', keyFault(s.token));
  const to = sharedSpace(s), drive = to.drive;
  if (say) say('Checking the repository and the key…');
  try { await drive.check(true); } catch (e) { throw e.status === 401 ? refusal(401, 'unauthorized', 'GitHub does not accept this key. Copy it again from GitHub (it starts github_pat_), or make a new one.') : e; }
  const wide = await drive.reach();
  if (wide) throw refusal(400, 'wide', wide);
  if (say) say('Setting up the shared plan…');
  await to.start(say);
  if (to.offline) throw refusal(503, 'offline', 'The shared plan could not be reached.');
  if (to.readonly) throw refusal(403, 'forbidden', 'This key can only look. On GitHub, set its Contents permission to Read and write.');
  const r = carry ? await carryInto(to, say) : { n: 0, missed: 0 };
  if (!setSpace(s)) throw notKept();
  return r;
}
export const notKept = () => refusal(403, 'not_kept', 'This browser keeps nothing between visits, so it cannot stay in a shared plan. Open the link in an ordinary window.');
/* Stop using the shared space on this device: the key is forgotten, and so is the copy of the plan that was kept here for when there is no connection. */
export async function leaveSpace() { const s = spaceInfo(); if (s) await new KeptCopy(s.repo).clear(); setSpace(null); }
/* Called once by boot() (main.js), so loading this module does nothing: a key kept at the site's earlier folder is carried over, a demo that was left is
   emptied, and other tabs are followed. */
export function startRemote() {
  if (WAS_AT) {
    const was = secretAt('space', WAS_AT), old = kept.json(was, null);
    if (old && old.repo && old.token && !secret('space')) putSecret('space', { repo: movedRepo(old.repo), token: old.token });
    kept.drop(was);                                      // once only: leaving the plan here later is not undone by the old copy
  }
  if (!STATIC) return;
  if (!demoOn()) guard(() => indexedDB.deleteDatabase(DEMO_DB));
  window.addEventListener('storage', e => { if (e.key === secretAt('space') || e.key === DEMO_ITEM) location.reload(); });      // another tab joined, switched, left, or opened or closed the demo: this one follows
}
