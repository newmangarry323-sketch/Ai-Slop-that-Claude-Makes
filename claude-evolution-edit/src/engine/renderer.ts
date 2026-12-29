/** Ties it together: which scene is on, camera kicks, motion blur, post pass. */
import { SCENES, type Scene } from "../scenes";
import { FPS, secondsPerBeat, TOTAL_BEATS } from "../timeline";
import { type G, CX, CY, H, W } from "./draw";
import { clamp, fract, hash, TAU } from "./math";
import { type Fx, NO_FX, Post, makeSurface } from "./post";

/** How hard is the drum hitting right now? Matches the real drum pattern of the song. */
export const drum = (beat: number): { amp: number; since: number; id: number } => {
  const none = { amp: 0, since: 9, id: 0 };
  if (beat < 0) return none;
  const whole = Math.floor(beat);
  const f = fract(beat);
  if (beat < 16) return { amp: whole % 4 === 0 ? 0.8 : 0.55, since: f, id: whole };
  if (beat < 24) {
    const half = Math.floor(beat * 2);
    return { amp: half % 2 ? 0.4 : 0.7, since: fract(beat * 2) / 2, id: half };
  }
  if (beat < 28) {
    const q = Math.floor(beat * 4);
    return { amp: 0.45 + ((beat - 24) / 4) * 0.5, since: fract(beat * 4) / 4, id: q };
  }
  if (beat < 32) return { amp: 0.9, since: beat - 28, id: 28 };
  if (beat < 152) {
    const big = whole === 32 || whole === 96;
    return { amp: big ? 2 : whole % 4 === 0 ? 1.15 : 0.8, since: f, id: whole };
  }
  if (beat < 160) return none;
  return { amp: 1.7, since: beat - 160, id: 160 };
};

export const sceneAt = (beat: number) => {
  let i = 0;
  while (i < SCENES.length - 1 && beat >= SCENES[i + 1].at) i++;
  return i;
};

/** Beats of overlap before/after a cut in which both scenes are drawn. */
const LEAD = 0.17;
const TAIL = 0.07;

const drawScene = (g: G, s: Scene, beat: number) => {
  g.save();
  s.draw(g, beat - s.at);
  g.restore();
};

export const drawBeat = (g: G, beat: number) => {
  const i = sceneAt(beat);
  const cur = SCENES[i];
  const next = SCENES[i + 1];
  const d = drum(beat);
  const punch = cur.steady ? 0 : d.amp * Math.exp(-8 * d.since);
  const a = hash(d.id * 31 + 7) * TAU;
  // a slow push-in over each bar keeps the frame alive between hits
  const s = cur.steady ? 1 : 1.006 + 0.024 * fract(beat / 4) + punch * 0.034;
  g.save();
  g.translate(CX, CY);
  g.rotate(punch * 0.006 * (d.id & 1 ? 1 : -1));
  g.scale(s, s);
  g.translate(-CX + Math.cos(a) * punch * 7, -CY + Math.sin(a) * punch * 9);
  if (next?.enter && beat > next.at - LEAD) {
    const p = clamp((beat - (next.at - LEAD)) / (LEAD + TAIL));
    next.enter(
      g,
      p,
      () => drawScene(g, cur, beat),
      () => drawScene(g, next, beat),
    );
  } else if (cur.enter && i > 0 && beat < cur.at + TAIL) {
    const p = clamp((beat - (cur.at - LEAD)) / (LEAD + TAIL));
    cur.enter(
      g,
      p,
      () => drawScene(g, SCENES[i - 1], beat),
      () => drawScene(g, cur, beat),
    );
  } else drawScene(g, cur, beat);
  g.restore();
};

export const fxAt = (beat: number): Fx => {
  const i = sceneAt(beat);
  const s = SCENES[i];
  const d = drum(beat);
  const p = d.amp * Math.exp(-7 * d.since);
  const base: Fx = {
    ...NO_FX,
    slip: 0.7 + p * 7.5,
    slipAngle: hash(d.id * 17 + 3) * TAU,
    bulge: p * 0.045,
    zoom: d.amp > 1.5 ? 0.16 * Math.exp(-5 * d.since) : 0,
    sliceSeed: Math.floor(beat * 8),
  };
  // a breath of zoom blur into every cut
  const next = SCENES[i + 1];
  if (next?.enter && next.at - beat < 0.14) base.zoom = Math.max(base.zoom, 0.05 * (1 - (next.at - beat) / 0.14));
  return { ...base, ...(s.fx ? s.fx(beat - s.at, base) : {}) };
};

export class Edit {
  private post: Post;
  private surf = makeSurface(W, H);
  constructor(canvas: HTMLCanvasElement) {
    this.post = new Post(canvas, W, H);
  }
  /** Draw the video at a beat. `samples` sub-frames are blended for motion blur. */
  renderBeat(beat: number, samples = 4, shutter = 0.55) {
    const frameBeats = 1 / FPS / secondsPerBeat;
    this.post.begin();
    for (let k = 0; k < samples; k++) {
      const off = samples === 1 ? 0 : ((k + 0.5) / samples - 0.5) * shutter * frameBeats;
      const b = clamp(beat + off, 0, TOTAL_BEATS - 1e-4);
      this.surf.g.setTransform(1, 0, 0, 1, 0, 0);
      drawBeat(this.surf.g, b);
      this.post.add(this.surf.c, 1 / samples);
    }
    this.post.end(fxAt(clamp(beat, 0, TOTAL_BEATS - 1e-4)));
  }
  /**
   * Same, by video frame. Frame n is on screen from n/60 s to (n+1)/60 s, so it shows the
   * music at the end of that interval: a cut then lands on the frame that contains its beat.
   */
  renderFrame(frame: number, preview = false) {
    const beat = (frame + 0.9) / FPS / secondsPerBeat;
    this.renderBeat(beat, preview ? 1 : samplesFor(beat));
  }
}

/** Spend motion-blur samples where things move fast: just after hits and around cuts. */
export const samplesFor = (beat: number) => {
  const i = sceneAt(beat);
  const sinceCut = beat - SCENES[i].at;
  const toCut = SCENES[i + 1] ? SCENES[i + 1].at - beat : 9;
  const since = Math.min(drum(beat).since, fract(beat * 2) / 2);
  if (sinceCut < 0.2 || toCut < 0.22) return 14;
  if (since < 0.16 || since > 0.46) return 10;
  if (since < 0.32) return 6;
  return 4;
};
