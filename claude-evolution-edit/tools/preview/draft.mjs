// Fast draft of a frame range: node tools/preview/draft.mjs out.mp4 <from> <to> [every=2] [samples=1] [scale=0.5]
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const here = dirname(fileURLToPath(import.meta.url));
const [out, from, to, every = "2", samples = "1", scale = "0.5"] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "draft-"));
await esbuild.build({
  entryPoints: [join(here, "entry.ts")],
  bundle: true,
  outfile: join(dir, "b.js"),
  format: "iife",
  logLevel: "error",
});
writeFileSync(join(dir, "i.html"), "<body><script src=b.js></script></body>");
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", String(e)));
await p.goto("file://" + join(dir, "i.html"));
const ff = spawn(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    String(60 / +every),
    "-c:v",
    "mjpeg",
    "-i",
    "-",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    out,
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
for (let f = +from; f < +to; f += +every) {
  const s = await p.evaluate(([f, n, k]) => window.small(f, n, k), [f, +samples, +scale]);
  if (!ff.stdin.write(Buffer.from(s.slice(23), "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await b.close();
