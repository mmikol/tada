/* Text, bytes and pictures, turned into what can be stored or sent. */
export function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
export function fromB64(b64) { const s = atob(String(b64).replace(/\s+/g, '')), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
export const textB64 = t => toB64(new TextEncoder().encode(t));
export const b64Text = b => new TextDecoder().decode(fromB64(b));
export const b64url = t => textB64(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64url = t => b64Text(t.replace(/-/g, '+').replace(/_/g, '/'));
const TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
export const typeOf = p => TYPE[((/\.([a-z0-9]+)$/i.exec(p) || [])[1] || '').toLowerCase()] || 'application/octet-stream';
export const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
/* A photo made small enough to keep in a space: a picture straight from a phone is several megabytes, and there each one travels inside a single request.
   Anything that cannot be read as a picture, and anything already small, goes as it is. same: keep its kind and name (it is already pointed to). */
export async function compact(file, same) {
  if (!file || file.size < 600 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const type = same ? file.type : 'image/jpeg', out = await new Promise(ok => c.toBlob(ok, type, 0.85));
    return out && out.size < file.size && out.type === type ? new File([out], same ? file.name : file.name.replace(/\.[^.]+$/, '') + '.jpg', { type }) : file;
  } catch (e) { return file; }
}
