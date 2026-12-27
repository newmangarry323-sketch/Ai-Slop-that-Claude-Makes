// Cuts the song on the beat and joins the pieces: public/song.mp3 -> public/edit-audio.wav
// The slices are listed in src/song.json. Needs ffmpeg on your PATH.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const song = JSON.parse(readFileSync(`${root}src/song.json`, "utf8"));
const input = process.argv[2] ?? `${root}public/song.mp3`;
const output = `${root}public/edit-audio.wav`;
if (!existsSync(input)) {
  console.error(`No song at ${input}. Copy yours to public/song.mp3 first.`);
  process.exit(1);
}

const RATE = 48000;
// Cut 6 ms before each drum so its attack survives, and fade 3 ms at each join
// so the splice does not click.
const LEAD = 0.006;
const FADE = 0.003;
const at = (hit) => Math.max(0, song.firstHit + hit * song.secondsPerHit - LEAD);

const chains = song.slices.map((slice, i) => {
  const start = Math.round(at(slice.from) * RATE);
  const end = Math.round(at(slice.to) * RATE);
  const length = (end - start) / RATE;
  const fades = [
    i > 0 && `afade=t=in:d=${FADE}`,
    i === song.slices.length - 1
      ? `afade=t=out:st=${(length * 0.25).toFixed(4)}:d=${(length * 0.75).toFixed(4)}`
      : `afade=t=out:st=${(length - FADE).toFixed(6)}:d=${FADE}`,
  ].filter(Boolean);
  return `[0:a]atrim=start_sample=${start}:end_sample=${end},asetpts=PTS-STARTPTS,${fades.join(",")}[s${i}]`;
});
const joined = song.slices.map((_, i) => `[s${i}]`).join("");
const graph = [
  ...chains,
  // The MP3 peaks about 6 dB over full scale, so turn it down before writing PCM.
  `${joined}concat=n=${song.slices.length}:v=0:a=1,volume=${song.gainDb}dB[out]`,
].join(";");

execFileSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-i",
    input,
    "-filter_complex",
    graph,
    "-map",
    "[out]",
    "-ar",
    String(RATE),
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    output,
  ],
  { stdio: "inherit" },
);
console.log(`Wrote ${output}`);
