/* Any page on paper. A page that has a paper of its own (a sheet, a list, a day, Groups, People) prints that: a plain page of what it shows, without
   its buttons and boxes. Print in the page's menu, or the browser's own Print, makes it: the paper is drawn just before printing and taken away
   after, so the screen does not change. A page without one prints as it looks. */
import { S, acts } from './state.js';
import { render } from './render.js';

export const papers = {};                             // a page's paper, by the page's name: (its argument) → HTML
let printing = false;
export const paperHTML = () => { const f = printing && !S.q && papers[S.view]; return f ? '<div class="paper pagepaper">' + f(S.arg) + '</div>' : ''; };
window.addEventListener('beforeprint', () => { if (!printing && papers[S.view] && !S.q) { printing = true; render(); } });
window.addEventListener('afterprint', () => { if (printing) { printing = false; render(); } });
acts['page-print'] = () => { window.print(); return false; };
export const printBtn = () => '<button type="button" class="btn" data-act="page-print">Print</button>';
