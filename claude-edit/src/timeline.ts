import type { Shot } from "./engine/engine";
import * as pause from "./shots/break";
import * as drop1 from "./shots/drop1";
import * as drop2 from "./shots/drop2";
import * as end from "./shots/finale";
import * as intro from "./shots/intro";
import { verbs } from "./shots/verbs";
import { worlds } from "./shots/worlds";

/** Pictures used by the shots, from public/footage. */
export const PICTURES = [
  ...["01", "02", "03", "04", "05", "06", "07", "08", "10", "12"].map((n) => `os-${n}`),
  "mod-1",
  "mod-2",
  "mod-3",
  "cadence",
];

/**
 * The whole edit. Times are drum hits, not seconds: change a number here and
 * the cut still lands on the beat.
 */
export const SHOTS: Shot[] = [
  // Quiet intro
  { name: "typing", from: 0, to: 9, draw: intro.typing, samples: 12 },
  { name: "spinner", from: 9, to: 17, draw: intro.spinner, samples: 12 },
  { name: "repoName", from: 17, to: 26, draw: intro.repoName, cuts: 2 },
  { name: "darkEyes", from: 26, to: 29, draw: intro.darkEyes },
  { name: "okThen", from: 29, to: 33, draw: intro.okThen, samples: 4 },
  // First drop
  { name: "reveal", from: 33, to: 37, draw: drop1.reveal },
  { name: "closeUps", from: 37, to: 41, draw: drop1.closeUps },
  { name: "strut", from: 41, to: 49, draw: drop1.strut, cuts: 2 },
  { name: "wroteAnOS", from: 49, to: 51, draw: drop1.wroteAnOS },
  { name: "osScreens", from: 51, to: 55, draw: drop1.osScreens, cuts: 2 },
  { name: "noLinux", from: 55, to: 57, draw: drop1.noLinux },
  { name: "minecraft", from: 57, to: 59, draw: drop1.minecraft, cuts: 2 },
  { name: "player", from: 59, to: 61, draw: drop1.player },
  { name: "welder", from: 61, to: 62, draw: drop1.welder },
  { name: "retroPC", from: 62, to: 63, draw: drop1.retroPC },
  { name: "deadpan", from: 63, to: 65, draw: drop1.deadpan },
  // Break
  { name: "mistakes", from: 65, to: 73, draw: pause.mistakes },
  { name: "youreRight", from: 73, to: 81, draw: pause.youreRight },
  { name: "drumRoll", from: 81, to: 85, draw: pause.drumRoll, cuts: 2 },
  // Second drop
  { name: "giant", from: 85, to: 89, draw: drop2.giant },
  { name: "army", from: 89, to: 97, draw: drop2.army },
  { name: "verbs", from: 97, to: 113, draw: verbs },
  { name: "montage", from: 113, to: 121, draw: (stage, k) => end.montage(stage, k, SHOTS), cuts: 2 },
  { name: "worlds", from: 121, to: 125, draw: worlds, cuts: 4 },
  { name: "finale", from: 125, to: 129, draw: end.finale },
  { name: "endCard", from: 129, to: 135, draw: end.endCard, samples: 4 },
];
