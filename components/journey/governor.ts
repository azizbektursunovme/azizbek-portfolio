/*
 * Decides resolution and effects from measured frame times. A sharp picture
 * comes before a rich one: a little resolution goes first, then the costly
 * effects, and only then the rest of the resolution. No three.js in here, so
 * its judgement is unit-tested without a graphics card.
 */
export type Verdict = "lower" | "raise" | "slow" | "stuck" | null;

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

export class Governor {
  /** Share of the pixel budget in use. */
  scale = 1;
  /** 0 = every effect … LEVELS = the bare scene. */
  level = 0;
  static readonly LEVELS = 3;
  /** Share of the pixels below which softness starts to show, even enlarged with care. */
  static readonly CRISP = 0.6;
  private frames: number[] = [];
  private total = 0;
  private cut?: { ms: number; from: number; pixels: boolean };
  /** Fewer pixels did not help: the time goes elsewhere. */
  private pixelsFree = false;
  /** Frame time above which a frame counts as slow, ms. */
  private limit = 23;
  private good = 0;
  private bad = 0;
  private raised = 0;
  private locked = false;
  /** Samples of a steady 33 ms in a row, and what was drawn when they began. */
  private steady = 0;
  private before = { scale: 1, level: 0 };

  constructor(public floor: number) {}

  /** Feed one frame time. `quick` judges on fewer frames, for the check behind the loading veil. */
  sample(ms: number, quick = false): Verdict {
    this.frames.push(ms);
    this.total += ms;
    const n = this.frames.length;
    if (n < 3 || !(quick ? n >= 4 : (n >= 12 && this.total >= 350) || this.total >= 1000)) return null;
    const m = median(this.frames);
    const sorted = [...this.frames].sort((a, b) => a - b);
    const spread = sorted[Math.floor(n * 0.85)] - sorted[Math.floor(n * 0.15)];
    this.frames = [];
    this.total = 0;
    return m > this.limit ? this.tooSlow(m, spread) : this.fine(m);
  }

  /** Forget half-gathered frames, after a pause or a resize. */
  reset() {
    this.frames = [];
    this.total = 0;
  }

  /** Another world, another load: what was too much there may be fine here. */
  newScene() {
    this.locked = this.pixelsFree = false;
    this.bad = this.good = this.raised = 0;
    this.cut = undefined;
    this.reset();
  }

  private tooSlow(m: number, spread: number): Verdict {
    this.good = 0;
    // A step up that cost the frame rate is taken back, and not tried again.
    if (this.raised > 0) { this.raised = 0; this.locked = true; }
    if (this.cut && this.cut.pixels && m > this.cut.ms * 0.9) this.pixelsFree = true;
    // Steady 33 ms after fewer pixels and after fewer effects as well: the screen itself is held at 30 (battery saver).
    // One of the two alone proves nothing: a chip that needs 31 and then 21 ms shows the same time on a 60 Hz screen.
    if (m > 31 && m < 36 && spread < 4 && this.limit < 40) { if (!this.steady++) this.before = { scale: this.scale, level: this.level }; } else this.steady = 0;
    if (this.steady > 3) {
      this.steady = 0;
      this.limit = 42;
      Object.assign(this, this.before);
      this.cut = undefined;
      return "raise";
    }
    const from = this.scale;
    // Far too slow: go all the way down at once instead of making the visitor sit through the steps.
    if (m > 120 && (this.scale > this.floor * 1.02 || this.level < Governor.LEVELS)) {
      this.scale = this.floor;
      this.level = Governor.LEVELS;
      this.cut = undefined;
      return "lower";
    }
    // First down to where it is still crisp; past that only once two levels of effects are gone.
    const stop = this.level < 2 ? Math.max(this.floor, Governor.CRISP) : this.floor;
    if (!this.pixelsFree && this.scale > stop * 1.02) {
      this.scale = Math.max(stop, this.scale * Math.min(0.85, Math.max(0.35, 16 / m)));
      this.cut = { ms: m, from, pixels: true };
      return "lower";
    }
    if (this.level < Governor.LEVELS) {
      this.level++;
      this.cut = { ms: m, from, pixels: false };
      return "lower";
    }
    if (this.scale > this.floor * 1.02) {
      this.scale = this.floor;
      this.cut = undefined;
      return "lower";
    }
    this.bad++;
    if (m > 250) return "stuck";
    return m > 66 && this.bad >= 3 ? "slow" : null;
  }

  private fine(m: number): Verdict {
    this.bad = this.steady = 0;
    // Quicker than 30 a second: the screen is not held back, or not any more.
    if (m < 28) this.limit = 23;
    this.cut = undefined;
    if (this.raised > 0) this.raised--;
    if (m > 18.5 && this.limit < 40) { this.good = 0; return null; }
    if (++this.good < 6 || this.locked || (this.level === 0 && this.scale >= 1)) return null;
    this.good = 0;
    this.raised = 4;
    if (this.level === Governor.LEVELS) this.level--;
    else if (this.scale < Governor.CRISP) this.scale = Math.min(Governor.CRISP, this.scale * 1.35);
    else if (this.level > 0) this.level--;
    else this.scale = Math.min(1, this.scale * 1.35);
    return "raise";
  }
}
