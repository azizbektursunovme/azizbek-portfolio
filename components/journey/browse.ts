/*
 * How a site is read on a screen in the walk. It begins at its first page and
 * stays there long enough to take it in, then moves on slowly and evenly, rests
 * at the foot and goes back up to begin again. A visitor may take over; it goes
 * on from there after a while. Counted in screenfuls, no scene in here, so it is
 * unit-tested.
 */
/** Rest on the first page, at the foot, and after a visitor's own move, in seconds. */
export const FIRST = 4, FOOT = 3, AFTER = 5;
/** Screenfuls a second; one takes about eight seconds to pass. */
export const PACE = 0.125;
const BACK = 2.4;

export class Browse {
  /** Screenfuls down from the top. */
  at = 0;
  private hold = FIRST;
  private speed = 0;
  /** Going back up: from where, and how far along that is. */
  private from = 0;
  private up = -1;

  /** From the first page again. */
  reset() { this.at = this.speed = this.from = 0; this.hold = FIRST; this.up = -1; }

  /** The visitor moves the page by so many screenfuls. */
  nudge(by: number, length: number) {
    this.at = Math.max(0, Math.min(length, this.at + by));
    this.speed = 0;
    this.up = -1;
    this.hold = AFTER;
  }

  /** `length`: how many screenfuls there are below the first one. */
  step(dt: number, length: number) {
    if (length < 0.02) { this.at = 0; return; }
    if (this.up >= 0) {
      this.up = Math.min(1, this.up + dt / BACK);
      const k = this.up;
      this.at = Math.max(0, this.from * (1 - k * k * k * (k * (k * 6 - 15) + 10)));
      if (k >= 1) this.reset();
      return;
    }
    if (this.hold > 0) { this.hold -= dt; return; }
    if (this.at >= length - 1e-4) { this.at = this.from = length; this.up = 0; return; }
    // Off gently, and to a halt at the foot just as gently.
    const want = PACE * Math.min(1, Math.max(0.12, (length - this.at) / 0.12));
    this.speed += (want - this.speed) * (1 - Math.exp(-2.2 * dt));
    this.at = Math.min(length, this.at + this.speed * dt);
    if (this.at >= length - 1e-4) { this.at = length; this.speed = 0; this.hold = FOOT; }
  }
}
