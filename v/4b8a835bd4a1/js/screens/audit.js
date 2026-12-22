/* Audit trail: every change saved to the event, newest first, day by day: when, who made it (the name the device that made it gives under Settings,
   This device), what it was, and the row it was on, to open. */
import { esc } from '../base/html.js';
import { findBox } from '../parts/find.js';
import { S, X, views } from '../base/state.js';
import { clock, fmtDate } from '../base/format.js';
import { go } from '../parts/fields.js';
import { bits, head, tag } from '../parts/ui.js';
import { curOf } from '../edit/write.js';
import { isoDate } from '../base/model.js';

const day = ms => isoDate(new Date(ms));
views.audit = () => {
  const list = X.log.filter(e => !S.undo.pruned.has(e.id));
  let h = head('Audit trail') + (list.length > 1 ? '<div class="tools">' + findBox('the audit trail') + '</div>' : ''), at = '';
  for (const e of list) {
    const d = day(e.ms), r = e.rc && e.rid ? curOf(e.rc, e.rid) : null, off = e.undone || S.undo.undone.has(e.id);
    if (d !== at) { h += (at ? '</div>' : '') + '<h3>' + esc(fmtDate(d)) + '</h3><div class="box audit">'; at = d; }
    h += '<div class="rr' + (off ? ' undone' : '') + '"><div class="who"><span class="lb">' + esc(e.label) + '</span>' + bits(['<span class="num">' + esc(clock(e.ms)) + '</span>', e.by ? esc(e.by) : '<span class="muted">No name</span>',
      e.row ? tag(r ? go(e.rc, r, e.row) : esc(e.row)) : '', off ? '<span class="muted">Undone</span>' : '']) + '</div></div>';
  }
  return h + (at ? '</div>' : '<p class="empty">No changes yet.</p>');
};
