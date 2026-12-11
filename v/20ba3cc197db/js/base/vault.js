/* The keys this device keeps: the shared plan's and the assistant's, in this browser's storage. */
import { kept } from './device.js';

export const FOLDER = (globalThis.location ? location.pathname : '/').replace(/[^/]*$/, '');      // this copy's folder: another copy of the app at the same address keeps its own plan and its own key to it
/* The name a key is kept under; from: the folder of the copy that kept it. */
export const secretAt = (k, from = FOLDER) => k === 'space' ? 'app.space:' + from : 'app.claude.key';
export const secret = k => k === 'space' ? kept.json(secretAt(k), null) : kept.get(secretAt(k), '') || null;
/* Keeps a key, or forgets it when there is none; false when this browser would not keep it. */
export function putSecret(k, v) { if (v == null || v === '') { kept.drop(secretAt(k)); return true; } return kept.set(secretAt(k), k === 'space' ? JSON.stringify(v) : v); }
