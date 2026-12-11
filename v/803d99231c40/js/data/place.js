/* Where this copy of the app keeps its plan: what the build was told, the shared plan this device is in (its repository and key), and the demo.
   STATIC: the edition with no server. */
import { PLAN_ID } from '../shared/rules.js';
import { PHOTO_NAME } from '../shared/pack.js';
import { FOLDER, secret } from '../base/vault.js';
import { kept } from '../base/device.js';

const meta = n => globalThis.document === undefined ? '' : (document.querySelector('meta[name="' + n + '"]') || {}).content || '';
export const STATIC = meta('planner-backend') === 'static';
export const API = (meta('planner-api') || 'https://api.github.com').replace(/\/+$/, '');      // only a test build names another address
export const NAME = meta('planner-name') || 'TA-DA';
export const FILES_DB = 'planner-space:' + FOLDER;       // the browser store this device keeps files in
export const SAVES_ITEM = 'app.wrote:' + FOLDER;         // and the item that lists when it saved to GitHub lately
export const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
export const KEY_FORMAT = /^github_pat_[A-Za-z0-9_]{1,250}$/;
export const PHOTO = new RegExp('^files/(' + PLAN_ID.source.slice(1, -1) + ')/(' + PHOTO_NAME.source.slice(1, -1) + ')$', 'i');      // a photo's path: its event's id, then its name, each as its own rule writes it
export const DATA = meta('planner-data');                       // the private repository made for the plan when the site was published, if the build was told it
/* A site that moved (renamed, so published in another folder of the same address) is told where it was and what its plan repository was called.
   A device that kept a connection or files there carries them over once, and a plan repository that was renamed is followed under its new name,
   in a saved connection and in an invitation made before the move. */
export const WAS_AT = /^\/[A-Za-z0-9_.~/-]*\/$/.test(meta('planner-was-at')) && meta('planner-was-at') !== FOLDER ? meta('planner-was-at') : '';
export const DATA_WAS = meta('planner-data-was').toLowerCase();
export const movedRepo = repo => DATA_WAS && REPO.test(DATA) && String(repo || '').toLowerCase() === DATA_WAS ? DATA : String(repo || '');

/* ---------- the plan this device is in ---------- */
export function spaceInfo() { const s = secret('space'); if (!s || typeof s !== 'object') return null; s.repo = movedRepo(s.repo); return REPO.test(s.repo || '') && s.token ? s : null; }
export const heldOf = repo => 'held:' + String(repo).toLowerCase() + ':';      // the copy of a plan kept for when there is no connection, under the repository's name in any letter case
/* What is wrong with a key, in words, or '' when it is the kind this needs: a fine-grained one (reach() then checks it opens one repository only). */
export const keyFault = t => KEY_FORMAT.test(t) ? '' : /^gh[pousr]_/.test(t) ? 'That is a classic token, which opens every repository you have. Make a fine-grained one, for this repository only.' : 'That is not a fine-grained key. One starts with github_pat_.';
export const dataRepo = () => REPO.test(DATA) ? DATA : '';
/* Demo mode (Settings, outside any event): this device shows a made-up event (demo.js) kept in a store of its own. Whatever is done in it stays there:
   the shared plan and the device's own events are not opened, read or written until the demo is left. A demo that was left is emptied the next time
   the page starts without it, so every demo starts afresh. */
export const DEMO_ITEM = 'app.demo:' + FOLDER, DEMO_DB = 'planner-demo:' + FOLDER;
export const demoOn = () => STATIC && kept.get(DEMO_ITEM) === '1';
export const setDemo = on => { if (on) kept.set(DEMO_ITEM, '1'); else kept.drop(DEMO_ITEM); };      // the page starts again after it
