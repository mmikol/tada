/* An exported event as a file, taken in the same way by both editions: what makes a file one, the id it is given, its documents under that id,
   and the photos that travel inside it. Pure: the server (through require) and the no-server edition both use it. */
import { isObj } from './rules.js';
export const PLAN_ID = /^[a-z0-9][a-z0-9-]{1,60}$/;
export const PHOTO_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,119}\.(?:jpe?g|png|webp|gif)$/i;
export const MAX_PHOTO = 12 * 1024 * 1024;

/* The file as an exported event, or a refusal. Its name is made safe to list: a hand-made file without one would break the list of events for everyone. */
export function readPack(pack) {
  if (!pack || !isObj(pack.plan) || !Array.isArray(pack.docs)) throw { status: 400, code: 'bad_request', message: 'Not an exported event' };
  pack.plan.name = String(pack.plan.name || pack.plan.id || 'Event').slice(0, 200);
  return pack;
}
/* The id the file asks for, made safe: lower-case letters, digits and dashes, two characters at least. */
export function packId(pack) {
  const id = String(pack.plan.id || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'event';
  return id.length < 2 ? 'event-' + id : id;
}
/* Another id when that one is taken: the same start, a random end. */
export const otherId = (id, tail) => id.slice(0, 34) + '-' + tail;
/* The documents under a new id: a photo that was kept under the old id is named under the new one. */
export function moveDocs(docs, from, to) {
  const was = 'files/' + from + '/', now = 'files/' + to + '/';
  if (was === now) return docs;
  const move = v => typeof v === 'string' && v.startsWith(was) ? now + v.slice(was.length) : v;
  return docs.map(d => ({ path: d.path, data: isObj(d.data) ? Object.fromEntries(Object.entries(d.data).map(([k, v]) => [k, move(v)])) : d.data }));
}
/* The photos inside the file, each as its file name and its bytes in base64: images only, named as a photo may be, and no larger than one may be.
   missed: how many could not be kept. */
export function packPhotos(pack) {
  const all = Object.entries(isObj(pack.files) ? pack.files : {}), photos = [];
  for (const [path, url] of all) {
    const m = /^data:image\/(?:jpeg|png|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(url)), name = (/^files\/[^/]+\/([^/]+)$/.exec(path) || [])[1];
    const b64 = m ? m[1].replace(/\s+/g, '') : '';
    if (b64 && name && PHOTO_NAME.test(name) && b64.length * 3 / 4 <= MAX_PHOTO) photos.push({ name, b64 });
  }
  return { photos, missed: all.length - photos.length };
}
