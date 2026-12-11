/* Runs before anything else is fetched, so the page never jumps or flashes as it is drawn. */

/* How this device looks: what it keeps of its own settings (devicebox.js), put on <html>. Run here before the page is drawn, and again whenever one of
   them changes. Answers what is chosen; a device that never chose, or keeps something unknown, has the first of each (deviceLook.usual). */
(function () {
  function kept(k) { try { return localStorage.getItem('app.' + k); } catch (e) { return null; } }      // a browser that keeps nothing gets the usual look
  var CHOICES = { theme: ['', 'light', 'dark'], glass: ['subtle', 'off', 'full'], tint: ['clear', 'ocean', 'sunset', 'mint', 'lilac'], whimsy: ['some', 'off', 'lots'] };
  var root = document.documentElement, ua = navigator.userAgentData, w = Number(kept('sideW'));
  function deviceLook() {
    var look = { plain: kept('plain') === '1' }, ui = Number(kept('ui')), d = root.dataset, theme;
    for (var k in CHOICES) look[k] = CHOICES[k].indexOf(kept(k)) > 0 ? kept(k) : CHOICES[k][0];
    look.ui = ui >= 0.75 && ui <= 1.5 ? ui : 1;
    theme = look.plain ? 'light' : look.theme;      // an old web page (plain.css), whatever else is chosen
    if (look.ui === 1) root.style.removeProperty('--ui'); else root.style.setProperty('--ui', String(look.ui));
    if (theme) d.theme = theme; else delete d.theme;
    if (look.plain) d.plain = '1'; else delete d.plain;
    d.glass = look.plain ? 'off' : look.glass; d.whimsy = look.plain ? 'off' : look.whimsy; d.tint = look.tint;
    return look;
  }
  deviceLook.usual = { ui: 1 };
  for (var c in CHOICES) deviceLook.usual[c] = CHOICES[c][0];
  window.deviceLook = deviceLook;
  deviceLook();
  if (w >= 120 && w <= 900) root.style.setProperty('--side-w', w + 'px');      // the side list's width (drawer.js)
  /* data-lens: a browser that can bend what is behind a pane of glass through an SVG filter, which only Chromium does; anywhere else the panes blur without bending. */
  if (ua && ua.brands && ua.brands.some(function (b) { return /Chromium/.test(b.brand); })) root.dataset.lens = '1';
})();
/* An invitation's key is taken out of the address bar at once and kept in this tab only, until the app picks it up. */
(function () {
  var m = /^#join=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (!m || !document.querySelector('meta[name="planner-backend"][content="static"]')) return;
  try { sessionStorage.setItem('app.join', m[1]); } catch (e) { return; }      // nowhere to keep it: the app reads it from the address instead
  try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) { location.hash = '#/'; }
})();
