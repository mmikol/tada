/* The screens before the plan is open: while it loads, when it cannot be reached, and the passcode or a new invitation. */
import { $, esc } from '../base/html.js';
import { api } from '../data/store.js';
import { views, S, acts, submits } from '../base/state.js';
import { appName, isTada, render } from '../draw/render.js';
import { head } from '../parts/ui.js';
import { keySteps, inviteTrouble, settleInvite } from './sharing.js';
import { later } from '../draw/notice.js';
import { refused } from '../edit/write.js';
import { STATIC, spaceInfo } from '../data/place.js';
import { pasteInvite } from '../data/invite.js';

views.boot = () => '';
/* While an event loads: the logo hops, as on the first opening (index.html). */
views.loading = () => '<div class="loader" role="status"><span class="ld-hop"><img src="' + (isTada() ? 'logo.png' : 'mark.png') + '" alt="" width="72" height="72"></span><i class="ld-sh"></i><span class="ld-say">Opening…</span><span class="ld-late">A slow connection can take a little while.</span></div>';
views.failed = () => '<p class="empty">' + esc(S.failed || 'The server could not be reached.') + '</p><p><button type="button" class="btn" data-act="reload">Try again</button></p>';
const loginSays = () => S.ui.loginErr ? '<p class="bad prose narrow" role="alert" id="login-err">' + esc(S.ui.loginErr) + '</p>' : '';      // said in the form itself, where it is looked for
views.login = () => {
  if (!STATIC) return head(esc(appName())) + '<form class="add" data-act="login" style="max-width:22.5rem;margin-top:0.875rem"><input id="code" type="password" placeholder="Passcode" aria-label="Passcode" autocomplete="current-password"><button class="btn pri" type="submit">Open</button></form>' + loginSays();
  const s = spaceInfo();      // on the edition with no server, the way in is an invitation to a shared plan, and this screen means the one this device holds has stopped working
  return head(esc(appName())) + '<p class="prose narrow">' + esc(S.why || 'This invitation has stopped working.') + '</p>' +
    '<p class="muted prose narrow">Ask the person who invited you for a new link, and paste it here.' + (s ? '</p><p class="muted prose narrow">If the plan is yours, make a new key and paste it here instead: ' + keySteps(s.repo, false) + ' Then send everyone a new invitation link from Settings, Sharing.' : '') + '</p>' +
    '<form class="add" data-act="login" style="max-width:32.5rem"><input id="code" placeholder="Invitation link" aria-label="Invitation link, or a new key" autocomplete="off"><button class="btn pri" type="submit">Open</button></form>' + loginSays() +
    '<p style="margin-top:1.125rem"><button type="button" class="btn" data-act="logout">Use this device on its own instead</button></p>';
};
submits.login = () => {
  const code = $('#code').value.trim(), say = m => { S.ui.loginErr = m; render(); };
  if (STATIC && /join=/.test(code)) {                  // an invitation goes the way every invitation goes: checked, and asked about first where it would replace something
    pasteInvite(code).then(r => { const why = r && inviteTrouble(r); if (why) say(why); else settleInvite(r); }, () => say('That invitation could not be checked. Try again.'));
    return false;
  }
  api('api/login', { method: 'POST', body: { code } }).then(r => {
    if (r && r.newKey) later('The new key is in place. Everyone else needs a new invitation link: Settings, Sharing, Copy an invitation link.');
    location.reload();
  }, e => say(e.message));
  return false;
};
acts.logout = () => { api('api/logout', { method: 'POST', body: {} }).then(() => location.reload(), e => refused(e, 'Not signed out')); return false; };
acts.reload = () => { location.reload(); return false; };
