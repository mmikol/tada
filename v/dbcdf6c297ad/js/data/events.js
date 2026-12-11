/* Whole events in a space, on the edition with no server: taking one in from a file, deleting a template, the starter templates, the demo's event,
   and what an event has outside its documents: its photos and itself as it was first loaded. What server/events.js does, under the same names.
   sp: the space (space.js). */
import { PLAN_ID, badPlan, eventGone, mustBeTemplate, noPlan, planExists, randomId, refusal, sleep } from '../shared/rules.js';
import { MAX_PHOTO, docsUnder, otherId, packId, packPhotos, readPack } from '../shared/pack.js';
import { keyRefused } from './githubdrive.js';
import { compact, fromB64, typeOf } from './bytes.js';
import { PHOTO } from './place.js';

const originOf = id => 'origin/' + id + '.json', scopeOf = id => 'p/' + id, listingOf = id => 'plans/' + id;
/** One event's own files: its documents, itself as first loaded, its photos. Answers with what the list of events should say about it, and how many photos
 *  could not be kept. fresh: the event's file must not exist yet (space.js putFile).
 *  @param {import('./space.js').Space} sp  @param {import('../shared/pack.js').Pack} pack  @param {string} id  @param {{ say?: (msg: string) => void, fresh?: boolean }} [o] */
async function putFiles(sp, pack, id, { say, fresh } = {}) {
  const name = pack.plan.name || id, plan = Object.assign({}, pack.plan, { created: new Date().toISOString() });
  delete plan.id;
  await sp.putFile(scopeOf(id), new Map(docsUnder(pack, id).map(d => [scopeOf(id) + '/' + d.path, d.data])), 'Add ' + name, fresh);
  if (plan.kind !== 'template') await sp.putWhole(originOf(id), JSON.stringify(pack.origin || pack.docs), 'Keep ' + name + ' as first loaded').catch(e => { if (keyRefused(e)) throw e; });
  const { photos, missed } = packPhotos(pack);
  let lost = missed;
  for (let i = 0; i < photos.length; i++) {
    if (say) say('Photo ' + (i + 1) + ' of ' + photos.length + '…');
    if (!await sendPhoto(sp, 'files/' + id + '/', photos[i])) lost++;
  }
  return { plan, missed: lost };
}
/* A photo that travelled inside a file, made small enough to send. False when it could not be kept: what the file calls a photo is not one, or
   it was not taken twice running. */
async function sendPhoto(sp, folder, { name, b64 }) {
  let blob;
  try { blob = await compact(new File([fromB64(b64)], name, { type: typeOf(name) }), true); } catch (e) { console.error(e); return false; }
  for (let i = 0; i < 2; i++) {
    if (i) await sleep(1500);
    try { await sp.send(d => d.putBlob(folder + name, blob)); return true; } catch (e) { if (keyRefused(e) || e.status === 403) throw e; }
  }
  return false;
}
/* An exported event, under its own id or, when that is taken (or has just been taken by someone else), another. missed: how many of its photos
   could not be kept, so the page can say so. */
export async function importPack(sp, body, say) {
  const pack = readPack(body), wanted = packId(pack);
  let id = wanted, put = null;
  for (let i = 0; !put; i++) {
    const root = await sp.refresh('root');
    if (i || root.docs.has(listingOf(id))) id = otherId(wanted, randomId(6));
    if (!PLAN_ID.test(id)) throw badPlan();
    if (root.docs.has(listingOf(id))) throw planExists();
    try { put = await putFiles(sp, pack, id, { say, fresh: true }); }
    catch (e) { if (!e.conflict) throw e; if (i >= 3) throw refusal(409, 'busy', 'Others kept saving at the same moment. Try once more.'); }
  }
  await sp.changeList(f => {
    if (f.docs.has(listingOf(id))) throw refusal(409, 'exists', 'Someone made an event of that name at the same moment. Try again.');
    f.docs.set(listingOf(id), put.plan);
  }, 'List ' + (pack.plan.name || id));
  return { id, missed: put.missed };
}
/* A copy is kept first, in trash/, never shown; if it cannot be written, nothing is deleted. The template's file goes last: a page that sees it go takes
   the template as gone. One left behind is harmless: it is not listed, and a new event of that name gets a name of its own. */
export async function deleteTemplate(sp, id) {
  if (!PLAN_ID.test(id)) throw badPlan();
  const plan = (await sp.refresh('root')).docs.get(listingOf(id));
  if (!plan) throw noPlan();
  mustBeTemplate(plan);
  const name = plan.name || id, { docs, tag } = await sp.refresh(scopeOf(id)), list = [...docs].map(([path, data]) => ({ path: path.slice(scopeOf(id).length + 1), data }));
  await sp.putWhole('trash/' + id + '-' + Date.now() + '.json', JSON.stringify({ plan: Object.assign({ id }, plan), docs: list }), 'Keep a copy of ' + name);
  await sp.changeList(f => { f.docs.delete(listingOf(id)); }, 'Remove ' + name);
  await sp.removeFiles(scopeOf(id), tag, [originOf(id)], 'Remove ' + name);
}
/** The starter templates travel with the site as files. A new space takes them all in (first), and Restore puts back any deleted since. Answers with how
 *  many were added; all of them go onto the list in one write.
 *  @param {import('./space.js').Space} sp  @param {{ first?: boolean, say?: (msg: string) => void }} [o]  @returns {Promise<number>} */
export async function restoreTemplates(sp, { first = false, say } = {}) {
  const read = async name => {
    try { const res = await fetch('templates/' + name, { cache: 'no-store' }); if (res.ok) return await res.json(); } catch (e) { console.error(e); }
    throw refusal(503, 'network', 'The starter templates could not be read.');
  };
  const add = [];
  for (const name of await read('index.json')) {
    const pack = readPack(await read(name)), id = pack.plan.id;
    if (!PLAN_ID.test(id) || (await sp.load('root')).docs.has(listingOf(id))) continue;
    pack.plan.kind = 'template';
    if (say) say('Starter template: ' + pack.plan.name + '…');
    add.push([listingOf(id), (await putFiles(sp, pack, id)).plan]);
  }
  if (!add.length && !first) return 0;
  const listed = await sp.changeList(f => {
    for (const [path, plan] of add) if (!f.docs.has(path)) f.docs.set(path, plan);
    if (first && !f.kv.templates) f.kv.templates = new Date().toISOString();
  }, 'Starter templates');
  return listed.length;
}
/* The demo's event, once, on the Classic template's setup. */
export async function giveDemo(sp) {
  if ([...(await sp.load('root')).docs.values()].some(p => p.kind !== 'template')) return;
  const classic = (await sp.load('p/tpl-classic')).docs.get('p/tpl-classic/meta/config');
  if (classic) await importPack(sp, (await import('./demo.js')).demoPack(classic));
}
/* An event exactly as it was first loaded; nothing when that was not kept. */
export async function origin(sp, id) {
  if (!PLAN_ID.test(id)) throw badPlan();
  const f = await sp.drive.get(originOf(id));
  if (!f) return [];
  let list;
  try { list = JSON.parse(f.text); } catch (e) { list = null; }
  if (!Array.isArray(list)) throw refusal(500, 'damaged', 'A file in the space could not be read.');      // an empty list would pass for an event first loaded with nothing in it
  return list;
}
/* A photo into an event that is here, as with its documents. */
export async function putPhoto(sp, path, event, blob) {
  if (!PHOTO.test(path)) throw refusal(400, 'bad_request', 'Only image files can be attached');
  sp.mustBeWritable();
  if (!(await sp.refresh('root')).docs.has(listingOf(event))) throw eventGone();
  if (blob && blob.size > MAX_PHOTO) throw refusal(413, 'too_large', 'That photo is too large.');
  await sp.send(d => d.putBlob(path, blob));
  if (sp.copy) sp.copy.holdBlob(path, blob);
  return { url: path };
}
