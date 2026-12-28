// Cuts the part of the song this edit uses: node tools/clip-audio.mjs path/to/Trillium.mp3
// 44 bars from 2:13.140 (eight bars before the second drop) to the end, with a short fade-out.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
const song = process.argv[2];
if (!song) {
  console.error("usage: node tools/clip-audio.mjs <song.mp3>");
  process.exit(1);
}
const start = 133.14;
const seconds = (44 * 4 * 60) / 175;
mkdirSync("public", { recursive: true });
execFileSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-i",
    song,
    "-map",
    "0:a:0",
    "-af",
    `atrim=start=${start}:duration=${seconds},asetpts=PTS-STARTPTS,afade=t=in:d=0.004,afade=t=out:st=${seconds - 0.9}:d=0.9`,
    "-ar",
    "48000",
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    "public/clip.wav",
  ],
  { stdio: "inherit" },
);
console.log(`public/clip.wav: ${seconds.toFixed(3)} s`);
