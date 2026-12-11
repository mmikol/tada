/* The app's state: what is open (S), the open event's index (X), and the registries every screen adds its views and actions to. The documents are in store.js. */
import { makeIndex } from './indexing.js';
/* The event's log of changes, its Audit trail: the newest LOG_MAX keep what Undo needs; older ones, up to AUDIT_MAX, keep only when, who, what and
   on which row; older still are deleted. */
export const LOG_MAX = 200, AUDIT_MAX = 2000;
/* Undo and Redo for the open event: changes that can be undone (newest last), changes undone that can be redone, those already reversed,
   log entries this device has already asked to delete (past AUDIT_MAX), and those it has asked to keep without their details (past LOG_MAX). */
export const blankUndo = () => ({ past: [], future: [], undone: new Set(), pruned: new Set(), slim: new Set() });
/* Everything the screens draw from, besides the documents themselves (store) and the open event's index (X). */
export const S = {
  /* who and where this device is */
  app: '',                 // the app's name before its own setting is read
  role: 'none',            // 'edit', 'view' or 'none'
  locked: false,           // the server asks for a passcode
  me: '',                  // this device's name in History
  why: '',                 // why this device cannot edit or was signed out, or what the shared plan says about itself
  connection: { offline: false, until: 0, since: 0, readonly: false, checked: false },      // the shared plan: out of reach (since when, or paused until), view-only
  own: [],                 // events made on this device before it joined a shared plan
  ask: null,               // an invitation waiting for an answer (open a different plan, or take a key that only looks)
  failed: '',              // why the app could not start
  /* what is open: from the address */
  screen: 'boot',          // boot, login, switch, failed, home or plan
  hv: 'events', harg: '',  // a page outside any event (events, templates, settings, about, origami), and its argument
  plan: null, ready: false, view: 'overview', arg: '',      // one event: its view and that view's argument; ready once its documents are in
  fresh: false,            // the lists of events and templates read every event again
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
/** The open event's index, rebuilt on every render. @type {import('./indexing.js').Index} */
export let X = null;
/* What the screens add, each under the name a control carries (data-act) or an address holds. An answer of false from the last three means do not
   draw the page again (and for a form, keep what was typed). */
/** A page: its HTML. @type {Object<string, (arg?: string) => string>} */
export const views = {};
/** A press. data: what the control carries (data-…). @type {Object<string, (data: Object<string, string>, el?: HTMLElement) => (boolean|void)>} */
export const acts = {};
/** A box or a drop-down changed. @type {Object<string, (data: Object<string, string>, el: HTMLElement) => (boolean|void)>} */
export const changes = {};
/** A form sent. @type {Object<string, (data: Object<string, string>, form: HTMLFormElement) => (boolean|void)>} */
export const submits = {};
/** What answers a control: the function its data-act names in views, acts, changes or submits. A name with none is a slip in the code, and is said. */
export function handlerOf(map, name) {
  if (name && !map[name]) console.error('No handler for', name);
  return map[name];
}
/* What else runs as the page is drawn or a change is made. drawing: before the same page is drawn again; drawn: after every drawing (grid.js frames the
   current cell again); wrote: as a change is made, within it (duo.js);
   stepped: once at the end of an action, with all its changes, though not for an undo or redo (roster.js follows a person's rename). */
export const hooks = { drawing: [], drawn: [], wrote: [], stepped: [] };
/* What is drawn with every page of an event or the events: the side list (nav.js), and the layers that go with an event's page, each its HTML or ''
   (the Print window, the page's paper). */
export const chrome = { nav: () => {}, layers: [] };
export const CW = () => S.role === 'edit' && !!S.plan && S.ready;
export const P = () => 'p/' + S.plan + '/';
/* With no event open (the list of events, the views across them), an event's rows are read only inside using(ix, …): read from X they would
   quietly come back empty, so the reading fails at once instead. */
const EVENT_ROWS = new Set(['secs', 'bySec', 'byTable', 'entries', 'rows', 'names', 'teams', 'team', 'memberOf', 'type', 'status']);
const noEvent = ix => new Proxy(ix, { get(o, k) { if (EVENT_ROWS.has(k)) throw new Error('An event\'s ' + String(k) + ' was read with no event open: read it inside using(ix, …).'); return o[k]; } });
/** The open event's index, built afresh on every render. @param {Map<string, object>} docs  the store's documents @returns {import('./indexing.js').Index} */
export function buildIndex(docs) { const ix = makeIndex(docs, S.plan); X = S.plan ? ix : noEvent(ix); return X; }
/* Run fn with another event's index standing in for the open one: every helper below then reads that event. For the views that add events up. */
/** @template T @param {import('./indexing.js').Index} ix @param {() => T} fn @returns {T} */
export function using(ix, fn) { const keep = X; X = ix; try { return fn(); } finally { X = keep; } }
export const W = () => X.w;
