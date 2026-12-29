/** One-off set pieces that break the poster grid. */
import { type G, CX, CY, H, M, W, at, circle, fill, halftone, row, rrect, spark, text, withClip } from "../engine/draw";
import {
  after,
  TAU,
  clamp,
  fract,
  hash,
  hit,
  inExpo,
  lerp,
  noise,
  pulse,
  smooth,
  snap,
  span,
  track,
} from "../engine/math";
import { rowPath, textPath } from "../engine/font";
import { INK, INKS, PAPER, STAMEN } from "../engine/palette";
import { launch, prettyDate } from "../timeline";
import type { Scene } from "./index";

const { haiku, sonnet, opus, fable } = INKS;

/**
 * Four isolated stabs in the music, four digits. Their inks step DOWN in brightness (lime, gold,
 * pink, orange), so four full-screen cuts in 1.4 s do not strobe. The last one opens into Opus 4.6.
 */
export const digits: Scene = {
  id: "2 - 0 - 2 - 6",
  color: STAMEN,
  at: 92,
  len: 4,
  draw: (g, b) => {
    fill(g, INK);
    const i = Math.min(3, Math.max(0, Math.floor(b)));
    const f = b - i;
    const color = [haiku.flood, STAMEN, fable.flood, opus.flood][i];
    const e = hit(f + 0.06, 13, 8);
    // the off-beat stab squashes the digit like a spring
    const squash = 1 - 0.13 * after(f, 0.5, 7) * Math.cos((f - 0.5) * 16);
    const h = (H - 200) * squash;
    // dive into the body of the final 6: same orange as the next poster
    const dive = i === 3 ? inExpo(span(f, 0.72, 1)) : 0;
    at(g, CX, CY, 0, 1 + dive * 26, () => {
      g.translate(-CX, -lerp(CY, 1690, Math.min(1, dive * 9)));
      const x = M - 16 + (1 - e) * (i % 2 ? -260 : 260);
      row(g, "2026"[i], x, H - 100 - h, W - 2 * M + 32, h, color, { maxStretchX: 1.6 });
    });
  },
  fx: (b, base) => ({ slip: base.slip + 8 * Math.exp(-9 * fract(b)), slice: 50 * Math.exp(-16 * fract(b)) }),
};

/**
 * Fable 5 and Mythos 5 are the same underlying model with different safeguards, so they are
 * drawn as a court card: one figure, two heads. Turn it over and it is still the same card.
 */
export const courtCard: Scene = {
  id: "21. Fable 5 + Mythos 5",
  color: fable.flood,
  at: 116,
  len: 4,
  draw: (g, b) => {
    const l = launch(21);
    fill(g, STAMEN);
    for (let i = 0; i < 28; i++)
      at(g, CX, CY, (i / 28) * TAU + snap(b, 9, 6) * (TAU / 56), 1, () => {
        g.fillStyle = i % 2 ? "#F2A900" : STAMEN;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-140, -1300);
        g.lineTo(140, -1300);
        g.fill();
      });
    const slam = hit(b, 8, 7);
    const flip = Math.PI * hit(b - 2, 7, 6);
    const exit = inExpo(span(b, 3.72, 4));
    circle(g, CX, CY, 1300 * exit, sonnet.flood);
    const s = lerp(2.4, 1, slam) * (1 + 0.03 * pulse(b)) * (1 - exit * 0.98);
    at(g, CX, CY, -0.05 + (1 - slam) * 0.7 + flip + exit * 2, s, () => {
      const w = 900;
      const h = 1560;
      rrect(g, -w / 2 + 22, -h / 2 + 26, w, h, 70, "rgba(20,20,19,.28)");
      rrect(g, -w / 2, -h / 2, w, h, 70, PAPER);
      withClip(
        g,
        (q) => q.roundRect(-w / 2 + 26, -h / 2 + 26, w - 52, h - 52, 48),
        () => {
          half(g, "FABLE", fable.flood, INK, "#EE4C99", w, h, l.date);
          at(g, 0, 0, Math.PI, 1, () => half(g, "MYTHOS", INK, STAMEN, "#33302A", w, h, l.date));
          // the shared figure
          const r = 276 * (1 + 0.07 * pulse(b));
          const spin = snap(b, 9, 7) * (TAU / 12);
          circle(g, 0, 0, 316, PAPER);
          withClip(
            g,
            (q) => q.rect(-500, -500, 1000, 500),
            () => (circle(g, 0, 0, 292, fable.flood), spark(g, 0, 0, r, spin, INK)),
          );
          withClip(
            g,
            (q) => q.rect(-500, 0, 1000, 500),
            () => (circle(g, 0, 0, 292, INK), spark(g, 0, 0, r, spin, STAMEN)),
          );
        },
      );
    });
  },
};
const half = (g: G, name: string, bg: string, ink: string, shade: string, w: number, h: number, date: string) => {
  g.fillStyle = bg;
  g.fillRect(-w / 2, -h / 2, w, h / 2);
  halftone(g, shade, -w / 2, -h / 2, w, h / 2, 0, 0.6, 24, 1.8);
  const y = -h / 2 + 74;
  row(g, name, -w / 2 + 74, y, w - 148 - 170, 210, ink);
  row(g, "5", w / 2 - 74 - 134, y, 134, 210, ink);
  text(g, prettyDate(date), -w / 2 + 74, y + 286, 58, ink, { w: 0.05, g: 0.95 });
  text(g, "No. 21", w / 2 - 74, y + 286, 52, ink, { w: -0.12, g: 0.65, align: "right" });
  text(g, "same model, different safeguards", -w / 2 + 74, y + 352, 48, ink, { w: -0.34, g: 0.68 });
};

/** Fable 5.1 + Mythos 5.1: their text carries a watermark. Switch the lamp to ultraviolet and it glows. */
export const ultraviolet: Scene = {
  id: "24. Fable 5.1 + Mythos 5.1",
  color: fable.flood,
  at: 128,
  len: 4,
  draw: (g, b) => {
    const l = launch(24);
    const uv = b >= 1;
    let exit = 0;
    let lamp: [number, number] = [CX, CY];
    const rows: [string, string, number][] = [
      ["FABLE", "5.1", 118],
      ["MYTHOS", "5.1", 1000],
    ];
    const slam = hit(b, 11, 8);
    const letters = (g2: G) => {
      rows.forEach(([n, v, y], i) => {
        const off = (1 - slam) * (i ? 900 : -900);
        rowPath(g2, n, M + off, y, W - 2 * M, 300);
        rowPath(g2, v, M - off, y + 334, 560, 420);
      });
    };
    if (!uv) {
      fill(g, fable.flood);
      halftone(g, fable.shade, -60, H - 900, W + 120, 1000, 0, 0.65, 26, 1.5);
      g.fillStyle = INK;
      g.beginPath();
      letters(g);
      g.fill();
    } else {
      fill(g, "#12061F");
      g.fillStyle = "#3B1D5C";
      g.beginPath();
      letters(g);
      g.fill();
      const stops: [number, number][] = [
        [250, 330],
        [720, 620],
        [330, 1230],
        [760, 1560],
      ];
      const k = Math.min(3, Math.max(0, Math.floor(b)));
      const m = hit(b - k, 7, 5);
      const from = stops[Math.max(1, k) - 1];
      const to = stops[k];
      const x = lerp(from[0], to[0], b < 2 ? 1 : m);
      const y = lerp(from[1], to[1], b < 2 ? 1 : m);
      const R = 430 * hit(b - 1, 9, 8) + 30 * pulse(b);
      withClip(
        g,
        (q) => q.arc(x, y, R, 0, TAU),
        () => {
          fill(g, "#34106B");
          g.fillStyle = "#FF6FE0";
          g.beginPath();
          letters(g);
          g.fill();
          g.save();
          g.beginPath();
          letters(g);
          g.clip();
          // the hidden mark, repeated
          for (let j = -2; j < 26; j++)
            for (let i = -1; i < 11; i++) {
              const px = i * 116 + (j % 2 ? 58 : 0);
              const py = j * 84 + fract(b * 0.5) * 84;
              if (Math.hypot(px - x, py - y) > R + 60) continue;
              spark(g, px, py, 27, i + j + b * 0.8, "#D9FF3D");
            }
          g.restore();
        },
      );
      g.strokeStyle = "#B78CFF";
      g.lineWidth = 12;
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      g.stroke();
      exit = inExpo(span(b, 3.74, 4));
      lamp = [x, y];
    }
    const c = uv ? "#F4E9FF" : INK;
    const e = hit(b - 0.5, 10, 6);
    [prettyDate(l.date), ...l.fact].forEach((s, i) =>
      text(g, s, 664 + (1 - e) * 500, 520 + i * 66, i ? 52 : 50, c, { w: i ? -0.2 : -0.1, g: i ? 0.7 : 0.95 }),
    );
    text(g, `No. ${l.no}`, 664 + (1 - e) * 500, 1402, 52, c, { w: -0.12, g: 0.7 });
    circle(g, lamp[0], lamp[1], 1900 * exit, opus.flood);
  },
  fx: (b, base) => ({ slip: base.slip + (b > 1 ? 1.2 : 0) }),
};

/** Fable 5.2: 1,000 agents formalised Fermat's Last Theorem in 30 hours. Here are the thousand. */
type P = { x: number; y: number; sx: number; sy: number; s: number };
let swarm: P[] | null = null;
export const makeSwarm = (): P[] => {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = 1200;
  const t = c.getContext("2d", { willReadFrequently: true }) as G;
  t.fillStyle = "#fff";
  t.fillRect(0, 0, W, 1200);
  t.fillStyle = "#000";
  const o = { face: "serif", g: 1 } as const;
  t.beginPath();
  // three lines: x^n / + y^n / is not z^n
  const it = { ...o, face: "italic" } as const;
  (
    [
      ["x", 330],
      ["y", 680],
      ["z", 1050],
    ] as const
  ).forEach(([v, y]) => {
    textPath(t, v, 420, y, 480, it);
    textPath(t, "n", 706, y - 160, 250, it);
  });
  t.fill();
  // plus, and an equals sign struck through
  t.lineCap = "round";
  t.lineWidth = 46;
  t.beginPath();
  [
    [120, 585, 330, 585],
    [225, 480, 225, 690],
    [120, 905, 330, 905],
    [120, 995, 330, 995],
  ].forEach(([x0, y0, x1, y1]) => {
    t.moveTo(x0, y0);
    t.lineTo(x1, y1);
  });
  t.stroke();
  t.lineWidth = 40;
  t.lineCap = "round";
  t.beginPath();
  t.moveTo(160, 1070);
  t.lineTo(290, 830);
  t.stroke();
  const d = t.getImageData(0, 0, W, 1200).data;
  const inside = (x: number, y: number) => d[(Math.floor(y) * W + Math.floor(x)) * 4] < 128;
  // tighten the grid until at least 1,000 points fit, then keep exactly 1,000
  let pts: [number, number][] = [];
  for (let step = 24; step > 6 && pts.length < 1000; step -= 0.5) {
    pts = [];
    for (let j = 0; j * step * 0.87 < 1200; j++)
      for (let i = 0; i * step < W; i++) {
        const x = i * step + (j % 2 ? step / 2 : 0);
        const y = j * step * 0.87;
        if (x < W && y < 1200 && inside(x, y)) pts.push([x, y]);
      }
  }
  pts = pts
    .map((p, i) => [p, hash(i * 3 + 1)] as const)
    .sort((a, z) => a[1] - z[1])
    .slice(0, 1000)
    .map((q) => q[0]);
  return pts.map(([x, y], i) => {
    const a = hash(i * 5 + 2) * TAU;
    const r = 200 + 900 * Math.sqrt(hash(i * 7 + 3));
    return { x, y: y + 300, sx: CX + Math.cos(a) * r * 0.75, sy: CY + Math.sin(a) * r, s: hash(i * 11 + 4) };
  });
};
export const fermat: Scene = {
  id: "28. Fable 5.2 + Mythos 5.2",
  color: fable.flood,
  at: 144,
  len: 4,
  draw: (g, b) => {
    const l = launch(28);
    fill(g, INK);
    swarm ??= makeSwarm();
    const burst = hit(b, 5, 2.5);
    const leave = inExpo(span(b, 3.6, 4));
    const wave = fract(b);
    for (let i = 0; i < swarm.length; i++) {
      const p = swarm[i];
      const go = smooth(clamp((b - 0.72 - p.s * 0.45) / 0.5));
      const wx = p.sx + noise(b * 1.4 + p.s * 90, 3) * 90;
      const wy = p.sy + noise(b * 1.4 + p.s * 70, 8) * 90;
      const swirl = (1 - go) * go * 5;
      let x = lerp(lerp(CX, wx, burst), p.x, go) + Math.cos(p.s * 40) * swirl * 60;
      let y = lerp(lerp(CY, wy, burst), p.y, go) + Math.sin(p.s * 40) * swirl * 60;
      x = lerp(x, CX, leave);
      y = lerp(y, CY, leave);
      const front = Math.exp(-Math.pow((p.y - 300) / 1200 - wave * 1.5 + 0.15, 2) * 60) * (go > 0.9 ? 1 : 0);
      circle(g, x, y, (7.4 + p.s * 2.4 + front * 5) * (1 - leave * 0.5), i % 2 ? fable.flood : STAMEN);
    }
    const t = hit(b, 11, 8) * (1 - leave);
    row(g, "FABLE 5.2", M, 112 - (1 - t) * 420, W - 2 * M, 176, fable.flood);
    row(g, "MYTHOS 5.2", M, 1630 + (1 - t) * 420, W - 2 * M, 176, STAMEN);
    const e = hit(b - 0.9, 10, 6) * (1 - leave);
    if (e > 0) {
      const off = (1 - e) * 800;
      text(g, prettyDate(l.date), M - off, 1454, 60, PAPER, { w: 0.05, g: 0.95 });
      text(g, `No. ${l.no}`, W - M + off, 1454, 54, PAPER, { align: "right", w: -0.12, g: 0.65 });
      text(g, "1,000 agents, 30 hours:", M - off, 1520, 54, PAPER, { w: -0.14, g: 0.65 });
      text(g, "Fermat, formalized", M - off, 1584, 54, PAPER, { w: -0.14, g: 0.65 });
      text(g, "(n > 2)", W - M + off, 1584, 54, "#A9A69B", { align: "right", w: -0.14, g: 0.65 });
    }
  },
};

/** The newest pair: an orange sun and a blue planet of fourteen bands, sharing one number. */
export const newest: Scene = {
  id: "29. Opus 5.6 + Sonnet 5.6",
  color: opus.flood,
  at: 148,
  len: 4,
  draw: (g, b) => {
    const l = launch(29);
    const nameH = track(b, [
      [-1, 880],
      [1, 250],
    ]);
    const exit = inExpo(span(b, 3.7, 4));
    const part = exit * (CY + 60); // the two halves draw apart like a curtain
    fill(g, PAPER);
    g.fillStyle = opus.flood;
    g.fillRect(-200, -200 - part, W + 400, CY + 200);
    g.fillStyle = sonnet.flood;
    g.fillRect(-200, CY + part, W + 400, CY + 400);
    if (!exit) halftone(g, sonnet.shade, -60, H - 700, W + 120, 800, 0, 0.7, 26, 1.5);
    const a = hit(b + 0.08, 12, 8);
    const c = hit(b - 0.44, 12, 8);
    row(g, "OPUS", M - (1 - a) * W, 92 - part, W - 2 * M, nameH - 20, PAPER);
    if (b > 0.45) row(g, "SONNET", M + (1 - c) * W, H - 112 - nameH + 20 + part, W - 2 * M, nameH - 20, PAPER);
    const r = 372 * hit(b - 1, 8, 7) * (1 + 0.045 * pulse(b)) * (1 - exit);
    if (r > 1) {
      const rays = snap(b, 9, 6) * (TAU / 48);
      withClip(
        g,
        (q) => q.rect(-200, -200, W + 400, CY + 200),
        () => {
          for (let i = 0; i < 24; i++)
            at(g, CX, CY, rays + (i / 24) * TAU, r / 372, () =>
              rrect(
                g,
                -20,
                -486 - 34 * pulse(b + i * 0.5),
                40,
                112 + 34 * pulse(b + i * 0.5),
                20,
                i % 2 ? STAMEN : PAPER,
              ),
            );
          circle(g, CX, CY, r, STAMEN);
          circle(g, CX, CY, r * 0.86, "#FFD968");
        },
      );
      withClip(
        g,
        (q) => q.rect(-200, CY, W + 400, CY + 400),
        () => {
          circle(g, CX, CY, r + 14, PAPER);
          withClip(
            g,
            (q) => q.arc(CX, CY, r, 0, TAU),
            () => {
              fill(g, sonnet.shade);
              for (let i = 0; i < 14; i++) {
                const y = CY + (i / 14) * r;
                g.fillStyle = i % 2 ? "#6E8BFF" : "#CDEB3B";
                for (let k = -1; k < 3; k++) {
                  const x = CX - r + (((hash(i * 9) + b * 0.35) % 1) + k) * r * 1.4;
                  g.beginPath();
                  g.roundRect(x, y, r * (0.5 + 0.6 * hash(i * 5)), r / 14 + 1, r / 28);
                  g.fill();
                }
              }
            },
          );
        },
      );
      for (const [y0, c] of [
        [-200, INK],
        [CY, PAPER],
      ] as const)
        withClip(
          g,
          (q) => q.rect(-200, y0, W + 400, y0 < 0 ? CY + 200 : CY + 400),
          () => row(g, "5.6", CX - r * 0.74, CY - r * 0.36, r * 1.48, r * 0.72, c),
        );
    }
    const e = hit(b - 1.1, 10, 6) * (1 - exit);
    if (e > 0) {
      text(g, prettyDate(l.date), M - (1 - e) * 800, 428, 66, PAPER, { w: 0.05, g: 1 });
      text(g, `No. ${l.no}`, W - M + (1 - e) * 400, 428, 58, PAPER, { align: "right", w: -0.1, g: 0.7 });
      text(g, "the newest Claude", W - M + (1 - e) * 900, 1540, 66, PAPER, { align: "right", w: -0.05, g: 0.85 });
    }
  },
};
