/* An event's photos: shown from wherever they are kept, and packed into an exported file. */
import { PHOTO, STATIC } from './place.js';
import { photoOf } from './store.js';
import { compact, dataUrl } from './bytes.js';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', urls = new Map();
/* A photo's address: only ever a photo of an event. With a server it is the path itself; here the picture is fetched from the space and shown once it arrives,
   and one that could not be fetched is asked for again the next time it is drawn. */
export function fileUrl(path) {
  if (!PHOTO.test(String(path || ''))) return BLANK;
  if (!STATIC) return path;
  const have = urls.get(path);
  if (typeof have === 'string') return have || BLANK;
  if (!have) urls.set(path, photoOf(path).then(b => {
    const url = b ? URL.createObjectURL(b) : '';
    urls.set(path, url);
    for (const n of document.querySelectorAll('[data-file]')) if (n.dataset.file === path && url) { if (n.tagName === 'IMG') n.src = url; else n.href = url; }
  }, () => { urls.delete(path); }));
  return BLANK;
}
/* A photo as it is sent: a space takes a small one, the server takes it as it is. */
export const sendable = file => STATIC ? compact(file) : Promise.resolve(file);
/* An event's photos, as text that can travel inside its exported file. Returns them with how many were asked for and how many could not be read. */
export async function filesOf(paths, id) {
  const files = {}, want = [...new Set(paths)].filter(p => { const m = PHOTO.exec(String(p)); return m && m[1] === id; });
  let missed = 0;
  for (const p of want) {
    try {
      const b = await photoOf(p);
      if (b && b.size) files[p] = await dataUrl(b); else missed++;
    } catch (e) { missed++; }
  }
  return { files, asked: want.length, missed };
}
