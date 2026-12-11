/* About: what the app is and why, and the version this page runs. */
import { esc } from '../base/html.js';
import { views } from '../base/state.js';
import { appName, isTada } from '../draw/render.js';

/* What the app is a proof of concept for, in the owner's own terms. */
const AMORPHIC = '<section class="amorph"><h3>An amorphic application</h3>' +
  '<p class="lede">This app is a proof of concept for a new kind of software: the amorphic application. It has no fixed shape. It takes the shape of the work in front of it, and keeps changing as the work does.</p><dl>' +
  [['Built as you use it', 'There is no fixed set of screens. A sheet, a column, a list or a page is made the moment it is needed, by the people doing the work, not by a developer months later.'],
    ['Changed as you use it', 'Columns change type, sheets link to each other, formulas work out totals, and the lists are drawn from the sheets. The shape is data, so changing it is an edit like any other, and it can be undone.'],
    ['Each event its own app', 'Every event is a compartment of its own, with its own sheets, columns, lists, wording and people, because no two events need the same shape. A change made for one event stays in that event.'],
    ['AI does the tidying', 'An assistant takes what people actually type or paste, however messy, cleans it up and files it in the right sheet, row and column. What it changes can be undone, the same as anyone’s edit.'],
    ['Not deterministic, but accountable', 'No two groups end up with the same app, and the same request can be met in more than one way. What keeps it trustworthy is the record: every change says who made it and when, and nothing is lost. An event is archived, never deleted.'],
    ['Approved before everyone gets it', 'Anyone can reshape their own event. Changes to the app itself reach everyone only once its designated admin approves them, and each one arrives as a new version, shown below.']]
    .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl></section>';
/* About: what the app is, and the version this page runs. The name is a setting; the letters of TA-DA are spelled out only while it is called that.
   Where the plan is kept is Settings' (Sharing), not About's. */
views['~about'] = () => {
  const name = appName(), version = (/\/v\/([0-9a-f]{12})\//.exec(import.meta.url) || [])[1] || '';
  return '<div class="about"><img src="icon-192.png" alt="" width="96" height="96"><h2>' + esc(name) + '</h2>' +
    (isTada() ? '<p class="acro"><span><b>T</b>asks</span> <span><b>A</b>ssignments</span> <span><b>D</b>ates</span> <span><b>A</b>ttendees</span></p>' : '') +
    '<p>Plan an event together: what happens when, who leads each part, what to buy and bring, who is coming and where they sleep. When it is all done: ta-da.</p>' +
    AMORPHIC + (version ? '<p class="muted num">Version ' + esc(version) + '</p>' : '') + '</div>';
};
views.about = () => views['~about']();      // under More, on an event too
