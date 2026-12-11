/* The assistant: a panel opened from the round button at the bottom right of every screen. A request typed there goes to the model (Claude) with what
   is on the screen; it reads and changes the event through the tools in aitools.js. The app never calls it by the model's name.
   The key is the owner's own Claude API key, kept on this device only (never in the plan, never synced), and sent only to api.anthropic.com.
   The SDK (vendor/anthropic.js, the official one, bundled) is loaded the first time a message is sent. */
import { S, hooks } from '../base/state.js';
import { curOf } from '../edit/write.js';
import { titleOf } from '../base/rows.js';
import { esc } from '../base/html.js';
import { putSecret, secret } from '../base/vault.js';
import { outline, SYSTEM, TOOLS, runTool } from './aitools.js';
import { render } from '../draw/render.js';

const SOON = true;      // in development: the chat is under a cover that says so, and nothing in it can be used; false takes the cover off (README.md and docs/README-site.md say it is under one)
const MODEL = 'claude-opus-5-5', ROUNDS = 24;      // the key: vault.js keeps it
/* ---------- the conversation ---------- */
let client = null, convo = [], busy = null, told;      // told: the event whose outline the model has been sent
const keyNow = () => secret('claude') || '';
const page = () => {
  const h = document.querySelector('#view h2, #view h1'), ed = S.edit && S.edit.split('/'), d = ed && curOf(ed[0], ed[1]);
  return { page: (h && h.textContent.trim()) || S.view, view: S.view, arg: S.arg || '', open_form: d ? { ref: ed[0] + '/' + ed[1], title: titleOf(d) } : null };
};
const echo = content => { const last = content.map(b => b.type).lastIndexOf('fallback'); return last < 0 ? content : content.filter((b, i) => i >= last || b.type === 'text'); };      // past a refusal's fallback, its model's own blocks before the switch are left out
async function ask(text) {
  const el = ui(), ac = busy = new AbortController();      // busy from the first moment, so a second Send waits and Stop works while the SDK loads
  el.classList.add('busy');
  const ctx = (!convo.length || told !== S.plan ? '<event_outline>' + JSON.stringify(outline()) + '</event_outline>\n' : '') + '<screen>' + JSON.stringify(page()) + '</screen>\n\n';
  told = S.plan;
  convo.push({ role: 'user', content: ctx + text });
  try {
    if (!client) { const { Anthropic } = await import('../vendor/anthropic.js'); client = new Anthropic({ apiKey: keyNow(), dangerouslyAllowBrowser: true, maxRetries: 2 }); }
    for (let round = 0; round < ROUNDS; round++) {
      const out = bubble('ai');
      const stream = client.beta.messages.stream({ model: MODEL, max_tokens: 16000, thinking: { type: 'adaptive' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        cache_control: { type: 'ephemeral' }, system: SYSTEM, tools: TOOLS, messages: convo }, { signal: ac.signal });
      let said = '';
      stream.on('text', d => { said += d; out.innerHTML = prose(said); scroll(); });
      const m = await stream.finalMessage();
      if (!said.trim()) out.remove();
      if (m.stop_reason === 'refusal') { note('The assistant declined this one.'); trimOpen(); return; }
      const content = echo(m.content), uses = content.filter(b => b.type === 'tool_use');
      if (m.stop_reason === 'pause_turn') { convo.push({ role: 'assistant', content }); continue; }
      if (m.stop_reason === 'max_tokens' && uses.length) { note('That answer ran too long. Try asking for less at once.'); trimOpen(); return; }
      convo.push({ role: 'assistant', content });
      if (m.stop_reason !== 'tool_use' || !uses.length) return;
      const results = [];
      for (const u of uses) {
        const res = runTool(u.name, u.input);
        if (res.history) { render(); note(res.history.replace(/^Assistant: /, 'Changed: '), true); }
        results.push(Object.assign({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(res) }, res.error ? { is_error: true } : {}));
      }
      convo.push({ role: 'user', content: results });
    }
    note('Stopped after many steps. Ask again to go on.');
  } catch (e) {
    if (ac.signal.aborted) { note('Stopped.'); trimOpen(); return; }
    const st = e.status;
    if (!st) console.error(e);      // no answer from Claude, or a fault of this page's own
    note(st === 401 ? 'The key was refused. Put in a key that works.' : st === 429 || st === 529 ? 'The assistant is busy. Try again in a moment.' : st === 400 ? 'The assistant could not take that: ' + ((e.error && e.error.error && e.error.error.message) || e.message) : !navigator.onLine ? 'No connection.' : 'That did not go through: ' + (e && e.message || e));
    if (st === 401) { client = null; putSecret('claude', ''); show(); }
    trimOpen();
  } finally { busy = null; el.classList.remove('busy'); }
}
const trimOpen = () => { told = undefined; while (convo.length && !(convo[convo.length - 1].role === 'assistant' && !convo[convo.length - 1].content.some(b => b.type === 'tool_use'))) convo.pop(); };      // a turn cut off: back to the last whole answer, with the outline sent anew after it

/* ---------- the panel ---------- */
let el = null;
const prose = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const scroll = () => { const l = el && el.querySelector('.ai-log'); if (l) l.scrollTop = l.scrollHeight; };
const bubble = (who, html = '') => { const d = document.createElement('div'); d.className = 'ai-m ai-' + who; d.innerHTML = html; el.querySelector('.ai-log').appendChild(d); scroll(); return d; };
const note = (t, ok) => bubble(ok ? 'did' : 'note', esc(t));
function ui() {
  if (el) return el;
  el = document.createElement('div');
  el.innerHTML = '<section class="ai" role="dialog" aria-label="Assistant" hidden><header class="ai-h"><b>Assistant</b><span class="ai-sp"></span>' +
    '<button type="button" class="btn sm" data-ai="new">New chat</button><button type="button" class="btn sm" data-ai="key" title="This device\'s key">Key</button><button type="button" class="ai-x" data-ai="close" aria-label="Close">×</button></header>' +
    '<div class="ai-log" aria-live="polite"></div>' +
    '<form class="ai-key" hidden><label>API key<input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" aria-label="API key"></label><span class="ai-row"><button type="submit" class="btn pri sm">Save</button><a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">Get a key</a><button type="button" class="btn sm" data-ai="forget">Forget</button></span></form>' +
    '<form class="ai-in"><textarea rows="2" placeholder="Ask for a change" aria-label="Ask the assistant"></textarea><button type="submit" class="btn pri sm" data-ai="send">Send</button><button type="button" class="btn sm" data-ai="stop">Stop</button></form>' + (SOON ? '<div class="ai-soon"><b>In development</b></div>' : '') + '</section>';
  el.className = 'ai-root'; el.hidden = true;
  document.body.appendChild(el);
  if (SOON) cover();
  const box = el.querySelector('.ai'), ta = el.querySelector('.ai-in textarea'), kf = el.querySelector('.ai-key');
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-ai]'); if (!b) return;
    const a = b.dataset.ai;
    if (a === 'close') { box.hidden = true; fab(); document.getElementById('ai-open').focus(); }
    else if (a === 'new') { if (busy) busy.abort(); convo = []; el.querySelector('.ai-log').innerHTML = ''; ta.focus(); }
    else if (a === 'key') { kf.hidden = !kf.hidden; if (!kf.hidden) kf.querySelector('input').focus(); }
    else if (a === 'forget') { putSecret('claude', ''); client = null; kf.querySelector('input').value = ''; show(); }
    else if (a === 'stop' && busy) busy.abort();
  });
  kf.addEventListener('submit', e => { e.preventDefault(); const v = kf.querySelector('input').value.trim(); if (!v) return; if (!putSecret('claude', v)) { note('This browser keeps nothing, so the key cannot be kept.'); return; } client = null; kf.querySelector('input').value = ''; show(); ta.focus(); });
  el.querySelector('.ai-in').addEventListener('submit', e => { e.preventDefault(); const t = ta.value.trim(); if (!t || busy || !keyNow()) return; ta.value = ''; bubble('me', esc(t)); ask(t); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); el.querySelector('.ai-in').requestSubmit(); } });
  return el;
}
function cover() {      // what is under the cover takes no press, typing or focus
  el.querySelectorAll('.ai-log, .ai-key, .ai-in').forEach(n => { n.inert = true; });
  el.querySelectorAll('.ai-h .btn').forEach(n => { n.hidden = true; });
}
function show() {      // no key on this device: the key box first
  const k = !!keyNow(), kf = el.querySelector('.ai-key');
  kf.hidden = k;
  el.querySelector('.ai-in').hidden = !k;
  el.querySelector('[data-ai="forget"]').hidden = !k;
}
const fab = () => { const b = document.getElementById('ai-open'), on = !!el && !el.querySelector('.ai').hidden; b.setAttribute('aria-expanded', on); b.classList.toggle('on', on); };
const open = () => { ui().hidden = false; el.querySelector('.ai').hidden = false; fab(); show(); (SOON ? el.querySelector('.ai-x') : keyNow() ? el.querySelector('.ai-in textarea') : el.querySelector('.ai-key input')).focus(); };
export function mountAssistant() {
  document.getElementById('ai-open').addEventListener('click', () => { if (el && !el.querySelector('.ai').hidden) { el.querySelector('.ai').hidden = true; fab(); } else open(); });      // the button bottom right opens and closes it
  hooks.drawn.push(() => { document.getElementById('ai-open').hidden = false; });      // on every screen, at all times
}
