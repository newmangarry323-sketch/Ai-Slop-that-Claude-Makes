// Contact sheet: node tools/preview/sheet.mjs out.png <beat,beat,...|from:to:step> [cols] [scale] [samples]
import { createRequire } from "node:module";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const here = dirname(fileURLToPath(import.meta.url));
const [out, spec, cols = "6", scale = "0.25", samples = "4"] = process.argv.slice(2);
const beats = spec.includes(":")
  ? (() => {
      const [a, b, s] = spec.split(":").map(Number);
      const r = [];
      for (let x = a; x < b - 1e-6; x += s) r.push(+x.toFixed(4));
      return r;
    })()
  : spec.split(",").map(Number);
const dir = mkdtempSync(join(tmpdir(), "edit-"));
await esbuild.build({
  entryPoints: [join(here, "entry.ts")],
  bundle: true,
  outfile: join(dir, "b.js"),
  format: "iife",
  loader: { ".json": "json" },
  logLevel: "error",
});
writeFileSync(join(dir, "i.html"), "<body style='margin:0;background:#888'><script src=b.js></script></body>");
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.goto("file://" + join(dir, "i.html"));
const t0 = Date.now();
const shots = [];
for (const x of beats) shots.push([x, await p.evaluate(([x, s]) => window.shot(x, s, 0.92), [x, +samples])]);
const ms = (Date.now() - t0) / beats.length;
if (errs.length) console.log("PAGE ERRORS\n" + errs.slice(0, 5).join("\n"));
const w = Math.round(1080 * +scale),
  h = Math.round(1920 * +scale),
  n = +cols;
const q = await b.newPage({ viewport: { width: n * (w + 8) + 8, height: Math.ceil(shots.length / n) * (h + 26) + 8 } });
await q.setContent(
  `<body style="margin:8px 0 0 8px;background:#777;display:grid;grid-template-columns:repeat(${n},${w}px);gap:8px;font:12px monospace;color:#fff">${shots.map(([x, s]) => `<div><img src="${s}" width=${w} height=${h} style="display:block">beat ${x}  bar ${Math.floor(x / 4)}.${(x % 4).toFixed(2)}</div>`).join("")}</body>`,
);
await q.waitForTimeout(150);
await q.screenshot({ path: out });
await b.close();
console.log(`${beats.length} frames, ${ms.toFixed(0)} ms each -> ${out}`);
