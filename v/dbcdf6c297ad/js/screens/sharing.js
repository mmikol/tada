/* A shared plan, on the edition with no server: invitations taken and sent, the key it opens with, and Settings' Sharing. */
import { $, data, esc } from '../base/html.js';
import { later, toast } from '../draw/notice.js';
import { S, views, acts, submits, X } from '../base/state.js';
import { render, appName } from '../draw/render.js';
import { head } from '../parts/ui.js';
import { known } from './across.js';
import { isDate } from '../base/model.js';
import { plural } from '../base/format.js';
import { askFirst, acceptInvite, pasteInvite, readInvite, inviteLink } from '../data/invite.js';
import { STATIC, demoOn, spaceInfo, dataRepo, keyFault } from '../data/place.js';
import { checkKey } from '../data/githubdrive.js';
import { connectSpace, leaveSpace } from '../data/join.js';

/* ---------- invitations, on the edition with no server ---------- */
/* What is wrong with an invitation, in words, or '' when it was taken (or needs a question answered first). */
export function inviteTrouble(r) {
  if (r.is === 'bad') return 'That invitation link is not complete. Ask for it to be sent again.';
  if (r.is === 'dead') return 'GitHub does not accept the key in that invitation, so nothing was changed. Ask for a new link.';
  if (r.is === 'unknown') return 'No connection, so that invitation could not be checked. It is kept, and tried again when the page is opened with a connection.';
  if (r.is === 'unkept') return 'This browser keeps nothing between visits, so it cannot stay in a shared plan. Open the link in an ordinary window.';
  if (r.is === 'address') return 'That is the address of an event, not an invitation. An invitation link comes from Settings, Sharing, on a device that is in the plan.';
  return '';
}
/* What became of an invitation, wherever the link came from. True when there was one. */
export function settleInvite(r) {
  if (!r) return false;
  const why = inviteTrouble(r);
  if (why) toast(why, r.is === 'unknown' ? { act: () => location.reload(), label: 'Try again', stay: true } : { stay: true });
  else if (askFirst(r)) { S.ask = r; S.screen = 'switch'; S.plan = null; S.ready = false; render(); }
  else location.reload();
  return true;
}
views.switch = () => S.ask.is === 'weaker'
  ? head('Keep editing on this device?') + '<p class="prose narrow">This device can change the shared plan <b>' + esc(S.ask.now) + '</b>. The link you opened is for the same plan, but it only lets you look. Use it only if this device should stop changing the plan.</p>' +
    '<div class="tools"><button type="button" class="btn pri" data-act="switch-no">Keep editing</button><button type="button" class="btn" data-act="switch-yes">Use the link that only looks</button></div>'
  : head('Open a different shared plan?') + '<p class="prose narrow">This device is in the shared plan <b>' + esc(S.ask.now) + '</b>. The link you opened is for another one, <b>' + esc(S.ask.repo) + '</b>. Switching makes this device forget the first, and the copy of it kept here.</p>' +
    '<div class="tools"><button type="button" class="btn pri" data-act="switch-no">Stay in ' + esc(S.ask.now) + '</button><button type="button" class="btn" data-act="switch-yes">Switch</button></div>';
acts['switch-no'] = () => { location.reload(); return false; };
acts['switch-yes'] = (d, t) => {
  if (S.ui.switching) return false;                      // one tap is enough: a second would find the invitation already being checked
  S.ui.switching = true; t.disabled = true; t.textContent = 'Checking…';
  acceptInvite().then(r => {
    if (r.is === 'gone') return;
    if (r.is === 'unkept') later(inviteTrouble(r), { stay: true });
    else if (r.is === 'dead') later('GitHub does not accept the key in that invitation, so this device stays as it was.', { stay: true });
    else if (r.is === 'unknown') later('No connection, so that invitation could not be checked. This device stays as it was for now; the link is kept and asked about again.', { stay: true });
    location.reload();
  });
  return false;
};
export const joinForm = id => '<form class="add join-form"' + data({ act: 'space-join', in: id }) + '><input id="' + id + '" placeholder="Paste an invitation link" aria-label="Invitation link" autocomplete="off"><button class="btn" type="submit">Open</button></form>';
submits['space-join'] = d => { pasteInvite($('#' + (d.in || 'sp-invite')).value).then(r => { if (!settleInvite(r)) toast('That is not an invitation link.'); }); return false; };

/* ---------- Settings, Sharing ---------- */
/* GitHub's form for a new key, filled in as far as GitHub allows: a name, what it is for, how long it lasts and what it may do. Which repository
   it opens cannot be filled in, so the steps say it. It lasts until two weeks after the last day of any event here (three months when no event has dates). */
function keyForm(repo, look) {
  const last = (known() || []).flatMap(ix => (ix.secs || []).map(s => s.date)).filter(isDate).sort().pop(), ahead = last ? Math.ceil((Date.parse(last + 'T00:00:00Z') - Date.now()) / 864e5) + 14 : 0;
  const days = Math.max(90, Math.min(366, ahead));      // at least three months, longer for an event further off; GitHub's form lets the owner change it
  const q = { name: Array.from(appName() + (look ? ' (look only)' : '')).slice(0, 40).join(''), description: (repo ? 'Opens the shared plan ' + repo : 'Opens a shared plan') + (look ? ', to look at only' : ''), expires_in: String(days), contents: look ? 'read' : 'write' };
  if (repo) q.target_name = repo.split('/')[0];
  return 'github.com/settings/personal-access-tokens/new?' + Object.entries(q).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
}
const ext = (href, text) => '<a class="lnk" href="https://' + esc(href) + '" target="_blank" rel="noopener">' + esc(text || href) + '</a>';
export const keySteps = (repo, look) => 'Open ' + ext(keyForm(repo, look), 'GitHub’s form for a new key') + '. It comes with a name, an expiry date and the permission it needs (Contents, <b>' + (look ? 'Read-only' : 'Read and write') + '</b>) filled in. ' +
  'Under Repository access choose <b>Only select repositories</b> and pick ' + (repo ? '<b>' + esc(repo) + '</b>' : 'the plan’s repository') + ', and nothing else: not All repositories. Press Generate token and copy the key; GitHub shows it only once.';
/* Where the plan is kept, on the edition that runs with no server: in this browser only, or in a shared space that others join by invitation. */
export const sharing = () => !STATIC || demoOn() ? '' : '<h3>Sharing</h3>' + (spaceInfo() ? shared(spaceInfo()) : alone());
const KEYS_AT = 'github.com/settings/personal-access-tokens';
const fold = (k, text) => '<button type="button" class="btn"' + data({ act: 'ui', k }) + ' aria-expanded="' + !!S.ui[k] + '">' + text + '</button>';
const keyBox = (act, id, label, button) => '<form class="add join-form" data-act="' + act + '"><input id="' + id + '" type="password" placeholder="github_pat_" aria-label="' + label + '" autocomplete="off"><button class="btn" type="submit">' + button + '</button></form>';
/* In a shared plan: links to send, a new key, and the way out. */
function shared(s) {
  const leaving = S.confirm === 'space';
  return '<p class="prose">This device works in the shared plan <b>' + esc(s.repo) + '</b>, a private GitHub repository. Everyone with an invitation link sees the same plan, and a change reaches the others within a few seconds.</p>' +
    '<div class="tools"><button type="button" class="btn pri" data-act="space-copy">Copy an invitation link</button>' + fold('spaceOther', 'A link that only looks') + fold('spaceKey', 'Replace the key') +
    (leaving ? '' : '<button type="button" class="btn" data-act="space-leave">Leave on this device</button>') + '</div>' +
    (leaving ? '<p class="prose"><span class="bad">Leave the shared plan on this device?</span> The plan stays where it is and the others can still open it. This device forgets the key and the copy of the plan kept here, so copy an invitation link first if you want to come back.</p>' +
      '<div class="tools"><button type="button" class="btn danger" data-act="space-leave">Leave</button><button type="button" class="btn" data-act="cancel-confirm">Stay</button></div>' : '') +
    (S.ui.invite ? '<p class="muted prose">Send this privately. ' + esc(S.ui.inviteSays || CHANGES) + '</p><div class="ed"><label class="wide" for="sp-link">Invitation link<textarea id="sp-link" class="line" rows="1" readonly>' + esc(S.ui.invite) + '</textarea></label></div>' : '') +
    (S.ui.spaceOther ? '<p class="muted prose">For people who should see the plan but not change it, make a second key: ' + keySteps(s.repo, true) + ' Enter it here for a link of its own. ' +
      'To see what that link shows, open it in a private window or on another device: opened here, it would offer to replace this device’s key.</p>' + keyBox('space-other', 'sp-other', 'Another key for this repository', 'Make its link') : '') +
    (S.ui.spaceKey ? '<p class="muted prose">When the key runs out, or after you delete it on GitHub, make a new one: ' + keySteps(s.repo, false) + ' Enter it here, then send everyone a new invitation link: the old links carry the old key.</p>' +
      keyBox('space-key', 'sp-newkey', 'New key', 'Save') : '') +
    '<p class="muted prose">Every invitation link carries a key: the plan’s own, or one made for a link that only looks. GitHub stops taking a key on the date it was made to run out, so give it one after the event. To stop sharing, delete the keys at ' + ext(KEYS_AT) + ' (the plan’s own, and any made for links that only look); a device keeps its copy of the plan until it next connects. To let people back in, make a new key and paste it here under Replace the key (or, once the old one has stopped working, on the screen the app then opens with), and send new links.</p>';
}
/* On this device only: the way into someone's plan, and the steps to set up one of your own. */
function alone() {
  return '<p class="prose">Your events are kept on this device only. To plan with others, open an invitation link, or set up a shared plan.</p>' + joinForm('sp-invite') +
    '<div class="tools">' + fold('spaceNew', 'Set up a shared plan') + '</div>' + (S.ui.spaceNew ? setUp(dataRepo(), X.events.length) : '');
}
function setUp(made, mine) {
  const ui = S.ui;
  return '<div class="box"><div class="pad"><p style="max-width:70ch;margin:0.625rem 0 0">A shared plan lives in a private GitHub repository, and a key opens it. Both are made on GitHub, signed in to your account.</p>' +
    '<ol class="steps"><li>' + (made ? 'The private repository <b>' + esc(made) + '</b> was made for this when the site was published, so this step is done. (Any other empty private repository works too: make one at ' + ext('github.com/new') + '.)'
      : 'Open ' + ext('github.com/new') + '. Give the repository a name, choose <b>Private</b>, and press Create repository. Leave it empty.') + '</li>' +
    '<li>' + keySteps(made, false) + '</li>' +
    '<li>Enter both here and press Connect. Then copy an invitation link from this page and send it, privately, to each person.</li></ol>' +
    '<form class="ed beside" data-act="space-new"><label for="sp-repo">Repository<input id="sp-repo" placeholder="your-name/plan-data" value="' + esc(made) + '" autocomplete="off" required></label><label for="sp-token">Key<input id="sp-token" type="password" placeholder="github_pat_" autocomplete="off" required></label>' +
    (mine ? '<label class="chk wide" for="sp-carry"><input type="checkbox" id="sp-carry" checked> Bring the ' + (mine === 1 ? 'event' : mine + ' events') + ' on this device into it</label>' : '') +
    '<div class="wide row"><button class="btn pri" type="submit"' + (ui.spaceBusy ? ' disabled' : '') + '>Connect</button></div>' +
    '<p class="wide ' + (ui.spaceError ? 'bad' : 'muted') + '" id="sp-say" role="status" style="margin:0">' + esc(ui.spaceError || ui.spaceSays || '') + '</p></form></div></div>';
}
/* What a link lets whoever opens it do. */
const CHANGES = 'Anyone who opens it can read and change the plan.', LOOKS = 'Anyone who opens it can look at the plan, but not change it.';
export const missedSay = n => n ? ' ' + plural(n, 'photo') + ' could not be sent; add ' + (n === 1 ? 'it' : 'them') + ' again from the row.' : '';
submits['space-new'] = () => {
  if (S.ui.spaceBusy) return false;
  const raw = $('#sp-repo').value.trim(), token = $('#sp-token').value.trim(), box = $('#sp-carry'), carry = !!(box && box.checked);
  const inv = readInvite(raw) ? raw : readInvite(token) ? token : '';
  if (inv) { pasteInvite(inv).then(settleInvite); return false; }      // an invitation pasted into these boxes is taken as one
  const repo = raw.replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const say = m => { S.ui.spaceSays = m; const n = $('#sp-say'); if (n) { n.textContent = m; n.className = 'wide muted'; } };
  S.ui.spaceBusy = true; S.ui.spaceError = ''; S.ui.spaceSays = 'Connecting…'; render();
  connectSpace({ repo, token }, carry, say).then(r => {
    later('Connected.' + (carry ? ' ' + (r.n ? plural(r.n, 'event') + ' came along.' : 'Nothing needed bringing.') : '') + missedSay(r.missed) + ' Copy an invitation link under Settings to bring people in.', { stay: r.missed > 0 });
    location.reload();
  },
    e => { S.ui.spaceBusy = false; S.ui.spaceSays = ''; S.ui.spaceError = 'Not connected. ' + e.message; render(); });
  return false;
};
submits['space-other'] = () => {
  const s = spaceInfo(), token = $('#sp-other').value.trim(), bad = keyFault(token);
  if (bad) { toast(bad, { stay: true }); return false; }
  if (token === s.token) { toast('That is the key this device uses. Copy an invitation link for it instead.'); return false; }
  toast('Checking that key…');
  checkKey({ repo: s.repo, token }).then(k => {         // a link is made only for a key that opens this plan and nothing more, and says what it lets people do
    if (k.is !== 'ok') { toast('No link made. ' + k.why, { stay: true }); return; }
    S.ui.invite = inviteLink({ repo: s.repo, token }); S.ui.spaceOther = false;
    S.ui.inviteSays = k.edits === 'yes' ? CHANGES : k.edits === 'no' ? LOOKS : 'Whether it lets people change the plan could not be told just now.';
    render(); toast('The link for that key is below. Send it privately.');
  });
  return false;
};
submits['space-key'] = () => {
  const s = spaceInfo(), token = $('#sp-newkey').value.trim(), bad = keyFault(token);
  if (bad) { toast(bad, { stay: true }); return false; }
  toast('Checking the new key…');
  connectSpace({ repo: s.repo, token }, false).then(() => {
    later('The new key is in place. Send everyone a new invitation link: the old links carry the old key.');
    location.reload();
  }, e => toast('Not changed. ' + e.message, { stay: true }));
  return false;
};
acts['space-copy'] = () => {
  const link = S.ui.invite = inviteLink(spaceInfo());
  S.ui.inviteSays = S.connection.readonly ? LOOKS : S.connection.checked ? CHANGES : 'Anyone who opens it can do what this device’s key allows.';
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('Invitation link copied. Send it privately.'), () => toast('Select the link and copy it.'));
};
acts['space-leave'] = () => { if (S.confirm !== 'space') { S.confirm = 'space'; return; } leaveSpace().then(() => location.reload()); return false; };
