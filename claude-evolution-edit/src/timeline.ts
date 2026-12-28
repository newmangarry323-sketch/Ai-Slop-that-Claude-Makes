/**
 * THE EDIT, AS DATA. This is the file to change if you want to change the video.
 *
 * The song runs at exactly 175 BPM, 4 beats to a bar, so 1 bar = 1.3714 s.
 * Every launch below gets a whole number of bars and the cuts land on bar lines.
 * If you change `bars` for one launch, give or take the difference from a neighbour
 * so the total stays the same, or everything after it slides off the drop.
 */
import type { Family } from "./engine/palette";

export const BPM = 175;
export const BEATS_PER_BAR = 4;
export const FPS = 60;
/** Where the clip starts inside the full song, in seconds (see tools/clip-audio.mjs). */
export const SONG_START = 133.14;
/** 44 bars: 8 build + 16 drop + 16 drop + 4 ring-out. */
export const TOTAL_BARS = 44;
export const TOTAL_BEATS = TOTAL_BARS * BEATS_PER_BAR;
export const secondsPerBeat = 60 / BPM;
export const DURATION_FRAMES = Math.round(TOTAL_BEATS * secondsPerBeat * FPS);

export type Launch = {
  /** order of launch, 1 = first */
  no: number;
  date: string; // ISO, checked against `sources`
  names: { family: Family; name: string; version: string; fact?: string[] }[];
  /** one short, checkable fact, split into lines for the screen */
  fact: string[];
  bars: number;
  /** where the date and the fact come from */
  sources: string[];
};

/** Anthropic's own release notes: the reference for every launch date from June 2024 on. */
const NOTES = "https://platform.claude.com/docs/en/release-notes/overview";
const NEWS = "https://www.anthropic.com/news/";

// prettier-ignore
export const LAUNCHES: Launch[] = [
  // ---- the build: 2023 ------------------------------------------------------
  { no: 1, date: "2023-03-14", names: [{ family: "claude", name: "Claude", version: "" }], fact: ["the first release"], bars: 2, sources: [NEWS + "introducing-claude"] },
  { no: 2, date: "2023-07-11", names: [{ family: "claude", name: "Claude", version: "2" }], fact: ["100K tokens", "per prompt"], bars: 2, sources: [NEWS + "claude-2"] },
  { no: 3, date: "2023-08-09", names: [{ family: "claude", name: "Instant", version: "1.2" }], fact: ["86.7% on GSM8K"], bars: 2, sources: [NEWS + "releasing-claude-instant-1-2"] },
  { no: 4, date: "2023-11-21", names: [{ family: "claude", name: "Claude", version: "2.1" }], fact: ["200K tokens"], bars: 1, sources: [NEWS + "claude-2-1"] },
  // (1 bar: the break before the drop)
  // ---- the drop: 2024 and 2025 ----------------------------------------------
  { no: 5, date: "2024-03-04", names: [{ family: "haiku", name: "Haiku", version: "3" }, { family: "sonnet", name: "Sonnet", version: "3" }, { family: "opus", name: "Opus", version: "3" }], fact: ["three models,", "one family"], bars: 2, sources: [NEWS + "claude-3-family"] },
  { no: 6, date: "2024-03-13", names: [{ family: "haiku", name: "Haiku", version: "3" }], fact: ["out nine days", "after Opus 3"], bars: 1, sources: [NEWS + "claude-3-haiku"] },
  { no: 7, date: "2024-06-20", names: [{ family: "sonnet", name: "Sonnet", version: "3.5" }], fact: ["arrives with", "Artifacts"], bars: 2, sources: [NOTES, NEWS + "claude-3-5-sonnet"] },
  { no: 8, date: "2024-10-22", names: [{ family: "sonnet", name: "Sonnet", version: "3.5" }], fact: ["the upgrade:", "computer use, beta"], bars: 1, sources: [NEWS + "3-5-models-and-computer-use"] },
  { no: 9, date: "2024-11-04", names: [{ family: "haiku", name: "Haiku", version: "3.5" }], fact: ["40.6% on SWE-", "bench Verified"], bars: 1, sources: [NOTES, NEWS + "3-5-models-and-computer-use"] },
  { no: 10, date: "2025-02-24", names: [{ family: "sonnet", name: "Sonnet", version: "3.7" }], fact: ["one model, two", "ways to think"], bars: 2, sources: [NEWS + "claude-3-7-sonnet", NOTES] },
  { no: 11, date: "2025-05-22", names: [{ family: "opus", name: "Opus", version: "4" }, { family: "sonnet", name: "Sonnet", version: "4", fact: ["72.7% on", "SWE-bench"] }], fact: ["72.5% on", "SWE-bench"], bars: 2, sources: [NEWS + "claude-4"] },
  { no: 12, date: "2025-08-05", names: [{ family: "opus", name: "Opus", version: "4.1" }], fact: ["74.5% on SWE-", "bench Verified"], bars: 1, sources: [NEWS + "claude-opus-4-1"] },
  { no: 13, date: "2025-09-29", names: [{ family: "sonnet", name: "Sonnet", version: "4.5" }], fact: ["30+ hours of", "sustained focus"], bars: 1, sources: [NEWS + "claude-sonnet-4-5"] },
  { no: 14, date: "2025-10-15", names: [{ family: "haiku", name: "Haiku", version: "4.5" }], fact: ["one-third the", "cost of Sonnet 4"], bars: 1, sources: [NEWS + "claude-haiku-4-5"] },
  { no: 15, date: "2025-11-24", names: [{ family: "opus", name: "Opus", version: "4.5" }], fact: ["$5 in, $25 out", "per 1M tokens"], bars: 1, sources: [NEWS + "claude-opus-4-5"] },
  // (1 bar: 2 - 0 - 2 - 6 on the four stabs)
  // ---- the second drop: 2026, one launch per bar ----------------------------
  { no: 16, date: "2026-02-05", names: [{ family: "opus", name: "Opus", version: "4.6" }], fact: ["first Opus with", "1M context"], bars: 1, sources: [NEWS + "claude-opus-4-6"] },
  { no: 17, date: "2026-02-17", names: [{ family: "sonnet", name: "Sonnet", version: "4.6" }], fact: ["1M context,", "in beta"], bars: 1, sources: [NEWS + "claude-sonnet-4-6"] },
  { no: 18, date: "2026-04-07", names: [{ family: "mythos", name: "Mythos", version: "Preview" }], fact: ["invitation only"], bars: 1, sources: ["https://www.anthropic.com/glasswing", NOTES] },
  { no: 19, date: "2026-04-16", names: [{ family: "opus", name: "Opus", version: "4.7" }], fact: ["images up to", "3.75 megapixels"], bars: 1, sources: [NEWS + "claude-opus-4-7"] },
  { no: 20, date: "2026-05-28", names: [{ family: "opus", name: "Opus", version: "4.8" }], fact: ["1M context", "by default"], bars: 1, sources: [NEWS + "claude-opus-4-8", NOTES] },
  { no: 21, date: "2026-06-09", names: [{ family: "fable", name: "Fable", version: "5" }, { family: "mythos", name: "Mythos", version: "5" }], fact: ["same model, different", "safeguards"], bars: 1, sources: [NEWS + "claude-fable-5-mythos-5"] },
  { no: 22, date: "2026-06-30", names: [{ family: "sonnet", name: "Sonnet", version: "5" }], fact: ["adaptive thinking", "on by default"], bars: 1, sources: [NEWS + "claude-sonnet-5", NOTES] },
  { no: 23, date: "2026-07-24", names: [{ family: "opus", name: "Opus", version: "5" }], fact: ["half the price", "of Fable 5"], bars: 1, sources: [NEWS + "claude-opus-5"] },
  { no: 24, date: "2026-09-01", names: [{ family: "fable", name: "Fable", version: "5.1" }, { family: "mythos", name: "Mythos", version: "5.1" }], fact: ["text carries", "a watermark"], bars: 1, sources: [NOTES] },
  { no: 25, date: "2026-09-22", names: [{ family: "opus", name: "Opus", version: "5.5" }], fact: ["tokens cost 20%", "less than Opus 5"], bars: 1, sources: [NEWS + "claude-opus-5-5"] },
  { no: 26, date: "2026-09-28", names: [{ family: "sonnet", name: "Sonnet", version: "5.5" }], fact: ["runs 30%+ faster", "than Sonnet 5"], bars: 1, sources: [NEWS + "claude-sonnet-5-5"] },
  { no: 27, date: "2026-10-07", names: [{ family: "haiku", name: "Haiku", version: "5.5" }], fact: ["first Haiku with", "an effort setting"], bars: 1, sources: [NEWS + "claude-haiku-5-5"] },
  { no: 28, date: "2026-11-09", names: [{ family: "fable", name: "Fable", version: "5.2" }, { family: "mythos", name: "Mythos", version: "5.2" }], fact: ["1,000 agents. 30 hours.", "Fermat, formalized."], bars: 1, sources: ["https://www.anthropic.com/claude-fable-and-mythos-5-2"] },
  { no: 29, date: "2026-12-21", names: [{ family: "opus", name: "Opus", version: "5.6" }, { family: "sonnet", name: "Sonnet", version: "5.6" }], fact: ["the newest", "Claude"], bars: 1, sources: [NEWS + "claude-opus-5-6"] },
];

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const prettyDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const launch = (no: number) => LAUNCHES[no - 1];
