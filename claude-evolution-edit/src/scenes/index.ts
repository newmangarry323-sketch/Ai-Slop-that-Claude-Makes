/** The running order. `at` is a beat number: bar x 4. Cuts land on bar lines. */
import type { G } from "../engine/draw";
import type { Fx } from "../engine/post";
import { INK, INKS, PAPER, STAMEN } from "../engine/palette";
import { card } from "./card";
import * as F from "./forms";
import { end, wheel } from "./finale";
import { courtCard, digits, fermat, newest, ultraviolet } from "./specials";
import { bloom } from "./trillium";
import { bud, first, instant, second, twoPages } from "./year2023";

export type Scene = {
  /** label on the Remotion Studio timeline: launch number and name */
  id: string;
  /** colour of that label */
  color?: string;
  /** first beat, counted from the start of the video */
  at: number;
  /** length in beats */
  len: number;
  /** draw the scene at local beat b (0 = its first beat). Must depend on nothing but b. */
  draw: (g: G, b: number) => void;
  /** adjust the camera/press effects */
  fx?: (b: number, base: Fx) => Partial<Fx>;
  /** no camera punch (for fine patterns that would shimmer) */
  steady?: boolean;
  /** optional two-scene transition; p runs 0..1 across the cut */
  enter?: (g: G, p: number, prev: () => void, next: () => void) => void;
};

const { haiku, sonnet, opus, mythos, fable } = INKS;
const sonnetPaper = { ...sonnet, flood: PAPER, type: sonnet.flood, shade: "#DCD6C8" };
const opusInk = { ...opus, flood: INK, type: opus.flood, shade: "#33302A" };
const opusPaper = { ...opus, flood: PAPER, type: opus.flood, shade: "#DCD6C8" };
const terminal = { ...opus, flood: INK, type: PAPER, shade: "#33302A" };
const NIGHT = "#22201C";
const bar = (n: number) => n * 4;

// prettier-ignore
export const SCENES: Scene[] = [
  // build: 2023
  first, //        bars 0-1
  second, //       bars 2-3
  instant, //      bars 4-5
  twoPages, //     bar 6, the drum roll
  bud, //          bar 7, the break
  // drop: 2024-25
  bloom, //        bars 8-9
  card({ at: bar(10), no: 6, beats: [1, 1], entry: "zoom", inks: haiku, next: sonnet.flood, form: F.tiles575, numberFirst: true }),
  card({ at: bar(11), no: 7, entry: "side", inks: sonnet, next: PAPER, form: F.artifacts, numberFirst: true, flip: true }),
  card({ at: bar(13), no: 8, entry: "drop", open: "wide", inks: sonnetPaper, next: haiku.flood, form: F.desktop, numberFirst: true }),
  card({ at: bar(14), no: 9, entry: "cascade", open: "iris", inks: haiku, next: sonnet.flood, form: F.solved(0.406), numberFirst: true, flip: true }),
  card({ at: bar(15), no: 10, bars: 1, entry: "cascade", inks: sonnet, next: INK, form: F.twoWays, numberFirst: true }),
  card({ at: bar(16), no: 10, bars: 1, entry: "drop", name: "Claude", version: "Code", inks: terminal, next: NIGHT, form: F.critterHop, fact: ["same day, as a", "research preview"] }),
  card({ at: bar(17), no: 11, bars: 1, entry: "cascade", name: "Opus", inks: opus, next: sonnet.flood, form: F.orchestra }),
  card({ at: bar(18), no: 11, bars: 1, entry: "side", open: "wide", beats: [1, 1], name: "Sonnet", inks: sonnet, next: INK, form: F.slats }),
  card({ at: bar(19), no: 12, entry: "cascade", inks: opusInk, next: sonnet.flood, form: F.notches }),
  card({ at: bar(20), no: 13, entry: "side", open: "iris", inks: sonnet, next: haiku.flood, form: F.thirtyHours }),
  card({ at: bar(21), no: 14, entry: "drop", inks: haiku, next: opus.flood, form: F.flower575 }),
  card({ at: bar(22), no: 15, entry: "zoom", open: "iris", inks: opus, next: INK, form: F.record }),
  digits, //       bar 23, four stabs
  // second drop: 2026, one launch per bar
  card({ at: bar(24), no: 16, beats: [1, 1], entry: "cascade", inks: opus, next: sonnet.flood, form: F.million }),
  card({ at: bar(25), no: 17, entry: "side", open: "wide", inks: sonnet, next: INK, form: F.ridges }),
  card({ at: bar(26), no: 18, entry: "drop", inks: mythos, next: opus.flood, form: F.labyrinth }),
  card({ at: bar(27), no: 19, entry: "zoom", open: "iris", inks: opus, next: PAPER, form: F.eye }),
  card({ at: bar(28), no: 20, entry: "side", inks: opusPaper, next: STAMEN, form: F.eight, small: INK }),
  courtCard, //    bar 29
  card({ at: bar(30), no: 22, entry: "cascade", open: "iris", inks: sonnet, next: opus.flood, form: F.star14 }),
  card({ at: bar(31), no: 23, entry: "drop", inks: opus, next: fable.flood, form: F.halfSun }),
  ultraviolet, //  bar 32
  card({ at: bar(33), no: 25, entry: "side", open: "wide", inks: opus, next: sonnet.flood, form: F.lessTwenty }),
  card({ at: bar(34), no: 26, entry: "zoom", open: "iris", inks: sonnet, next: haiku.flood, form: F.rush }),
  card({ at: bar(35), no: 27, entry: "cascade", inks: haiku, next: INK, form: F.effort }),
  fermat, //       bar 36
  newest, //       bar 37
  // the kick stops
  wheel, //        bars 38-39
  end, //          bar 40, the last hit, ringing out to bar 44
];
