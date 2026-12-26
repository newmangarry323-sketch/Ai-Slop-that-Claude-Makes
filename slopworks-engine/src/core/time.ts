// Time, as scripts see it.
import { clock as mathClock } from '../math/index';
import { state } from './object';

/** The engine's clock. Physics runs in steps of a fixed length, however fast pictures are drawn. */
export class Clock {
  time = 0; real = 0; delta = 0; realDelta = 0; scale = 1; frame = 0;
  /** `delta` without its jumps. */
  smooth = 0;
  fixed = 0.02; fixedTime = 0;
  /** A very slow frame counts as at most this long, so that physics doesn't fall further and further behind. */
  longest = 1 / 3;
  /** Inside a fixed step. */
  inFixed = false;
  private owed = 0;

  advance(dt: number) {
    this.realDelta = Math.max(0, dt); this.real += this.realDelta; this.delta = Math.min(this.realDelta, this.longest) * this.scale;
    this.time += this.delta; this.owed += this.delta; this.smooth = this.frame ? this.smooth + (this.delta - this.smooth) * 0.1 : this.delta; this.frame++; mathClock.deltaTime = this.delta;
  }
  /** Is it time for another fixed step? */
  next(): boolean { if (this.owed + 1e-9 < this.fixed) return false; this.owed -= this.fixed; this.fixedTime += this.fixed; this.inFixed = true; mathClock.deltaTime = this.fixed; return true; }
  endFixed() { this.inFixed = false; mathClock.deltaTime = this.delta; }
  /** How far the picture is between the last two fixed steps, from 0 to 1. */
  get between() { return Math.max(0, Math.min(1, this.owed / this.fixed)); }
}

export class Time {
  private static get c() { return state.engine.clock; }
  static get time() { return Time.c.inFixed ? Time.c.fixedTime : Time.c.time; }
  static get deltaTime() { return Time.c.inFixed ? Time.c.fixed : Time.c.delta; }
  /** The average of the last frames, for showing how fast the game runs. */
  static get smoothDeltaTime() { return Time.c.smooth; }
  static get unscaledTime() { return Time.c.real; }
  static get unscaledDeltaTime() { return Time.c.realDelta; }
  static get fixedTime() { return Time.c.fixedTime; }
  static get fixedDeltaTime() { return Time.c.fixed; }
  static set fixedDeltaTime(v: number) { Time.c.fixed = Math.max(0.001, v); }
  static get timeScale() { return Time.c.scale; }
  static set timeScale(v: number) { Time.c.scale = Math.max(0, Math.min(100, v)); }
  static get maximumDeltaTime() { return Time.c.longest; }
  static set maximumDeltaTime(v: number) { Time.c.longest = Math.max(Time.c.fixed, v); }
  static get frameCount() { return Time.c.frame; }
  static get realtimeSinceStartup() { return Time.c.real; }
  static get timeSinceLevelLoad() { return Time.c.time - state.engine.loadedAt; }
  static get inFixedTimeStep() { return Time.c.inFixed; }
}
