/* Any page on paper. A page that has a paper of its own (a sheet, a list, a day, the Agenda, the Run of show, Groups, People) prints that: a plain page
   of what it shows, without its buttons and boxes. The page's Print, or the browser's own, makes it: the paper is drawn just before printing and taken
   away after, so the screen does not change. A page without one prints as it looks. */
import { S, acts, chrome } from '../base/state.js';
import { render } from '../draw/render.js';

export const papers = {};                             // a page's paper, by the page's name: (its argument) → HTML
let printing = false;
acts['page-print'] = () => { window.print(); return false; };
export const printBtn = () => '<button type="button" class="btn" data-act="page-print">Print</button>';
/* held: whether something else is being printed instead (the Print window prints its own pages). */
export function mountPaper(held) {
  chrome.layers.push(() => { const f = printing && papers[S.view], h = f ? f(S.arg) : ''; return h ? '<div class="paper pagepaper">' + h + '</div>' : ''; });      // a page with nothing to print keeps itself
  window.addEventListener('beforeprint', () => { if (!printing && !held() && papers[S.view]) { printing = true; render(); } });
  window.addEventListener('afterprint', () => { if (printing) { printing = false; render(); } });
}
