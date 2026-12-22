/* A shared plan's files as last read, kept in this browser so the plan can still be looked at when it cannot be reached. They go under the
   repository's name, so a device that changes plans never shows one for the other. A copy that cannot be kept, or read back, is done without. */
import { DeviceDrive } from './devicedrive.js';
import { heldOf } from './place.js';

const ANSWERED = '@at', EVERY = 60000;      // when the plan last answered, written down at most once a minute
export class KeptCopy {
  constructor(repo) { this.at = heldOf(repo); this.drive = new DeviceDrive(true); this.notedAt = 0; }
  hold(file, text, tag) { this.drive.hold(this.at + file, text, tag).catch(() => {}); }
  get(file) { return this.drive.get(this.at + file).catch(() => null); }
  drop(file) { this.drive.del(this.at + file).catch(() => {}); }
  clear() { return this.drive.clear(this.at).catch(() => {}); }
  sweep() { this.drive.sweep(this.at).catch(() => {}); }      // copies kept for any other plan are of no use now
  answered() { const now = Date.now(); if (this.notedAt > now - EVERY) return; this.notedAt = now; this.hold(ANSWERED, String(now), null); }
  async lastAnswer() { const f = await this.get(ANSWERED); return f ? Number(f.text) || 0 : 0; }
  holdBlob(path, blob) { this.drive.putBlob(this.at + path, blob).catch(() => {}); }
  getBlob(path) { return this.drive.getBlob(this.at + path).catch(() => null); }
}
