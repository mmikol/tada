/* The event exactly as it was first loaded, which the server keeps: History compares with it, and Settings finds the notes an import left.
   Fetched once per event and cache here; a failure is not cache, so the next call asks again. */
import { S, acts } from './state.js';
import { api } from './store.js';
let cache = { plan: '', docs: null, pending: null, failed: false };
export function loadOrigin() {
  if (cache.docs && cache.plan === S.plan) return Promise.resolve(cache.docs);
  if (!cache.pending || cache.plan !== S.plan) {
    const plan = S.plan, mine = cache = { plan, docs: null, pending: null, failed: false };
    mine.pending = api('api/origin?plan=' + plan).then(list => { mine.docs = new Map(list.map(d => [d.path, d.data])); return mine.docs; },
      () => { mine.pending = null; mine.failed = true; throw new Error('The event as first loaded could not be fetched. Try again in a moment.'); });
  }
  return cache.pending;
}
/* The open event as first loaded, once it has arrived; null until then. */
export const origin = () => cache.plan === S.plan ? cache.docs : null;
export const originFailed = () => cache.failed && cache.plan === S.plan;
export const forgetOrigin = () => { cache = { plan: '', docs: null, pending: null, failed: false }; };
acts['origin-retry'] = () => { cache.failed = false; };
