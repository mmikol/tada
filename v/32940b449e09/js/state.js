/* The app's state: the store of documents, what is open (S), the open event's index (X), and the registries every screen adds its views and actions to. */
import { makeIndex } from './indexing.js';
import { Store } from './store.js';
export const store = new Store();
export const LOG_MAX = 200;
/* Undo and Redo for the open event: changes that can be undone (newest last), changes undone that can be redone, those already reversed,
   and History entries this device has already asked to delete (the oldest past LOG_MAX). */
export const blankUndo = () => ({ past: [], future: [], undone: new Set(), pruned: new Set() });
/* Everything the screens draw from, besides the documents themselves (store) and the open event's index (X). */
export const S = {
  /* who and where this device is */
  app: '',                 // the app's name before its own setting is read
  role: 'none',            // 'edit', 'view' or 'none'
  locked: false,           // the server asks for a passcode
  me: '',                  // this device's name in History
  why: '',                 // why this device cannot edit or was signed out, or what the shared plan says about itself
  link: { offline: false, until: 0, since: 0, readonly: false, checked: false },      // the shared plan: out of reach (since when, or paused until), view-only
  own: [],                 // events made on this device before it joined a shared plan
  ask: null,               // an invitation waiting for an answer (open a different plan, or take a key that only looks)
  failed: '',              // why the app could not start
  /* what is open: from the address */
  screen: 'boot',          // boot, login, switch, failed, home or plan
  hv: 'events', harg: '',  // a view across events, and its argument
  plan: null, ready: false, view: 'overview', arg: '',      // one event: its view and that view's argument; ready once its documents are in
  q: '',                   // the search box
  fresh: false,            // the views across events read every event again
  /* how the open page is drawn */
  edit: null,              // the form that is open, as 'kind/id'
  confirm: null,           // the delete that is being asked about
  flash: null,             // the row to light up once
  jump: null,              // the element to scroll to after drawing ('@top' for the top)
  stale: false,            // a change arrived while a box was being typed in: drawn once it is left
  dragging: false,         // a row is being dragged: nothing is drawn again until it is let go (drag.js)
  ui: {},                  // each page's own switches (which fold is open, which list is shown); forgotten when another event opens
  /* saving */
  undo: blankUndo(),
  saving: { at: 0, failed: false, failedAt: 0 },      // the last save that worked, and whether one failed since
};
export let X = null;                                   // the index, rebuilt on every render
export const views = {}, acts = {}, changes = {}, submits = {};
export const hooks = { drawn: [], wrote: [], removed: [] };      // drawn: after every drawing (grid.js frames the current cell again); wrote, removed: as a change is made, within it (people.js follows a person's rename)
export const chrome = { nav: () => {} };      // the side list, drawn by nav.js on every render
export const CW = () => S.role === 'edit' && !!S.plan && S.ready && !(X && X.back);      // X.back: still in one list of things, until it is put back
export const P = () => 'p/' + S.plan + '/';
/* With no event open (the list of events, the views across them), an event's rows are read only inside using(ix, …): read from X they would
   quietly come back empty, so the reading fails at once instead. */
const EVENT_ROWS = new Set(['secs', 'bySec', 'kids', 'loose', 'free', 'byTable', 'entries', 'items', 'rows', 'handouts', 'decisions', 'names', 'teams', 'team', 'memberOf', 'type', 'status', 'kind']);
const noEvent = ix => new Proxy(ix, { get(o, k) { if (EVENT_ROWS.has(k)) throw new Error('An event\'s ' + String(k) + ' was read with no event open: read it inside using(ix, …).'); return o[k]; } });
/** The open event's index, built afresh on every render. @returns {import('./indexing.js').Index} */
export function buildIndex() { const ix = makeIndex(store.docs, S.plan); X = S.plan ? ix : noEvent(ix); return X; }
/* Run fn with another event's index standing in for the open one: every helper below then reads that event. For the views that add events up. */
/** @template T @param {import('./indexing.js').Index} ix @param {() => T} fn @returns {T} */
export function using(ix, fn) { const keep = X; X = ix; try { return fn(); } finally { X = keep; } }
export const W = () => X.w;
export const appName = () => String((store.docs.get('app/settings') || {}).name || '').trim() || S.app;
