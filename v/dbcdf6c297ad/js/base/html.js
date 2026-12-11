/* The smallest pieces every screen builds with: find a node, escape text for HTML, make an id from a name, and the view the screens draw into. */
export const $ = (s, r = document) => r.querySelector(s);
/* Part of an element id that stands for one item, whatever its name holds: a box keeps its id when the items around it change. */
export const idOf = v => String(v == null ? '' : v).replace(/[^A-Za-z0-9-]/g, c => '_' + c.charCodeAt(0).toString(36) + '_');
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* What a control carries, as attributes: data({ act: 'row-del', id }) is data-act="row-del" data-id="…". */
export const data = o => Object.entries(o).map(([k, v]) => ' data-' + k + '="' + esc(v) + '"').join('');
export const view = () => document.getElementById('view');
/* Whether a node takes typing: a text box, but not a tick box, a button or a file picker. */
export const isTextBox = n => !!n && (n.tagName === 'TEXTAREA' || n.isContentEditable || (n.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit)$/.test(n.type)));
