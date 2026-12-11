/* The event exactly as it was first loaded, which the server keeps: Settings finds in it the notes an import left.
   Fetched once per event and kept here; one that could not be fetched is asked for again only by Try again, in Settings. */
import { S } from '../base/state.js';
import { api } from './store.js';
import { isRefusal } from '../shared/rules.js';
const blank = plan => ({ plan, docs: null, pending: null, fault: '' });
let cache = blank('');
export const forgetOrigin = () => { cache = blank(''); };
export function loadOrigin() {
  if (cache.plan !== S.plan) cache = blank(S.plan);
  const mine = cache;
  return mine.pending || (mine.pending = api('api/origin?plan=' + mine.plan).then(list => { mine.docs = new Map(list.map(d => [d.path, d.data])); })
    .catch(e => { if (!isRefusal(e)) console.error(e); Object.assign(mine, { pending: null, fault: e.message }); throw e; }));
}
/* The open event as first loaded, once it has arrived; null until then. And why it did not arrive, or ''. */
export const origin = () => cache.plan === S.plan ? cache.docs : null;
export const originFault = () => cache.plan === S.plan ? cache.fault : '';
export const askAgain = () => { cache.fault = ''; };
