/**
 * THE DROP. A trillium has three petals; Claude 3 came as three models. Same number, so the
 * song's flower introduces the family: Haiku, Sonnet, Opus, one petal per kick. From here on
 * lime = Haiku, blue = Sonnet, orange = Opus.
 */
import { type G, CX, H, M, W, at, circle, fill, halftone, row, spark, text } from "../engine/draw";
import { TAU, after, clamp, hit, inExpo, lerp, pulse, snap, span } from "../engine/math";
import { INKS, INK, LEAF_DARK, PAPER, STAMEN } from "../engine/palette";
import { launch, prettyDate } from "../timeline";
import type { Scene } from "./index";

/** One petal, base at the origin, tip at (0, -1). */
export const petalPath = (g: G, fat = 0.5) => {
  const f = fat;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-0.44 * f, -0.06, -1.1 * f, -0.3, -1.02 * f, -0.58);
  g.bezierCurveTo(-0.98 * f, -0.72, -0.9 * f, -0.75, -0.72 * f, -0.84);
  g.bezierCurveTo(-0.42 * f, -0.93, -0.14 * f, -0.94, 0, -1.02);
  g.bezierCurveTo(0.12 * f, -0.95, 0.46 * f, -0.94, 0.76 * f, -0.82);
  g.bezierCurveTo(0.96 * f, -0.73, 1.0 * f, -0.68, 1.04 * f, -0.55);
  g.bezierCurveTo(1.1 * f, -0.28, 0.42 * f, -0.06, 0, 0);
  g.closePath();
};

const NAMES = ["HAIKU", "SONNET", "OPUS"] as const;
const FLOODS = [INKS.haiku.flood, INKS.sonnet.flood, INKS.opus.flood];
const petal = (g: G, k: number, L: number, paint: number, nameOn: number, vein: string) => {
  petalPath(g, 0.54);
  g.save();
  g.fillStyle = PAPER;
  g.fill();
  g.clip();
  // family ink floods the petal from its base outwards
  if (paint > 0) circle(g, 0, 0, paint * 1.25, FLOODS[k]);
  g.scale(1 / L, 1 / L);
  halftone(g, paint > 0.5 ? "rgba(20,20,19,.22)" : "#CFC8B6", -L * 0.6, -L * 0.52, L * 1.2, L * 0.54, 0, 0.55, 24, 1.5);
  g.scale(L, L);
  g.strokeStyle = vein;
  g.lineCap = "round";
  for (const v of [-0.86, -0.56, -0.28, 0, 0.28, 0.56, 0.86]) {
    g.lineWidth = v === 0 ? 0.007 : 0.0045;
    g.beginPath();
    g.moveTo(v * 0.05, -0.1);
    g.bezierCurveTo(v * 0.34, -0.3, v * 0.52, -0.55, v * 0.3, -0.9 + Math.abs(v) * 0.06);
    g.stroke();
  }
  g.restore();
  if (nameOn > 0.01) {
    const w = 0.72 * L;
    const h = 0.33 * L * nameOn;
    g.save();
    g.scale(1 / L, 1 / L);
    const ink = paint > 0.6 ? (k === 0 ? INK : PAPER) : INK;
    row(g, NAMES[k], -w / 2, -0.62 * L - h / 2, w, h, ink);
    g.restore();
  }
};

export const bloom: Scene = {
  id: "5. Claude 3 (the drop)",
  color: "#12925F",
  at: 32,
  len: 8,
  draw: (g, b) => {
    const l = launch(5);
    fill(g, "#0B6B49");
    halftone(g, LEAF_DARK, -60, H - 1100, W + 120, 1200, 0, 0.8, 30, 1.4);
    // Kicks 1-3: petals open one over another, still folded together. Kick 4: they fan out.
    // (Folding them this way, instead of spinning the flower, also keeps the drop from flickering.)
    const wide = hit(b - 3, 6.5, 5);
    const exit = inExpo(span(b, 7.45, 8));
    const L = lerp(lerp(1290, 545, wide), 6400, exit) * (1 + 0.035 * pulse(b));
    const cy = lerp(lerp(1500, 925, wide), 4200, exit);
    const sway = 0.05 * Math.sin((b - 3) * 0.9) * wide * (1 - exit);
    at(g, CX, cy, sway, L, () => {
      for (let k = 0; k < 3; k++)
        at(g, 0, 0, (k + 0.5) * (TAU / 3), 1.02 * wide, () => {
          petalPath(g, 0.5);
          g.fillStyle = k % 2 ? "#12925F" : "#0F8456";
          g.fill();
          g.strokeStyle = "rgba(7,53,42,.5)";
          g.lineWidth = 0.008;
          for (const v of [-0.7, -0.35, 0, 0.35, 0.7]) {
            g.beginPath();
            g.moveTo(0, -0.1);
            g.quadraticCurveTo(v * 0.5, -0.5, v * 0.24, -0.92);
            g.stroke();
          }
        });
      for (let k = 0; k < 3; k++) {
        if (b < k) continue;
        const open = b < 3 ? (k === 0 ? lerp(0.5, 1, hit(b, 11, 8)) : lerp(0.2, 1, hit(b - k + 0.05, 10, 7))) : 1;
        const paint = hit(b - 4 - k, 5, 2);
        const nod = 1 + 0.05 * after(b, 4 + k, 5); // the petal being inked jumps a little
        // names never overlap: a new petal hides the one below it
        const seen = (b < 3 ? hit(b - k - (k ? 0.04 : 0), 10, 7) : 1) * (1 - span(b, 7.5, 7.8));
        at(g, 0, 0, ((k * TAU) / 3) * wide, open * nod, () => {
          if (k && b < 3.4) {
            // a soft edge so white on white still reads as a new petal
            petalPath(g, 0.555);
            g.fillStyle = "rgba(20,20,19,.16)";
            g.fill();
          }
          petal(g, k, L, clamp(paint), seen, paint > 0.5 ? "rgba(20,20,19,.28)" : "#DAD3C1");
        });
      }
      // six stamens, and Claude's spark where the pistil would be
      const turn = snap(Math.min(b, 7), 8, 6) * (TAU / 12);
      for (let i = 0; i < 6; i++)
        at(g, 0, 0, (i / 6) * TAU + 0.26 + turn, 1, () => {
          g.fillStyle = STAMEN;
          g.beginPath();
          g.roundRect(-0.022, -0.27, 0.044, 0.2, 0.022);
          g.fill();
        });
      spark(g, 0, 0, 0.15 * (1 + 0.16 * pulse(b)), b * 0.6 - turn, INKS.opus.flood);
    });
    // lettering for the wide shot
    const t = hit(b - 3, 9, 7) * (1 - inExpo(span(b, 7.4, 7.75)));
    if (t > 0) {
      row(g, "CLAUDE 3", M, 118 - (1 - t) * 420, W - 2 * M, 232, PAPER);
      const y = 1648 + (1 - t) * 420;
      text(g, prettyDate(l.date), M, y, 74, PAPER, { w: 0.1, g: 1 });
      text(g, "three models, one family", M, y + 78, 58, PAPER, { w: -0.1, g: 0.65 });
      text(g, `No. ${l.no}`, W - M, y, 58, PAPER, { w: -0.1, g: 0.65, align: "right" });
    }
  },
  fx: (b) => ({ flash: 0.5 * Math.exp(-17 * b), zoom: 0.13 * Math.exp(-11 * b), zoomY: 0.75 }),
};
