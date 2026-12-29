/**
 * The shapes seen through each window. Every family is drawn from its literary form:
 *   Haiku  = 17 pieces in 5-7-5
 *   Sonnet = 14 lines (or slats, ridges, points, spokes)
 *   Opus   = orchestras, records, suns: big concentric works
 *   Mythos = a labyrinth
 * unless the launch's own fact makes a better picture (solved, desktop, twoWays, thirtyHours, eye).
 * Origin is the middle of the window; it is about 1080 x 1000. `b` = beats since it opened.
 */
import { type G, at, circle, critter, rrect, spark, text, withClip } from "../engine/draw";
import {
  TAU,
  after,
  clamp,
  fract,
  hash,
  hit,
  inCubic,
  lerp,
  noise,
  outBack,
  pulse,
  smooth,
  snap,
  span,
} from "../engine/math";
import { CLAY, INK, INKS, PAPER, STAMEN } from "../engine/palette";
import type { Form } from "./card";

const INKS_ORANGE = INKS.opus.flood;
const FIVE_SEVEN_FIVE: [number, number][] = [];
[5, 7, 5].forEach((n, r) => {
  for (let i = 0; i < n; i++) FIVE_SEVEN_FIVE.push([i - (n - 1) / 2, r - 1]);
});

/** Haiku 3: seventeen bars in 5-7-5, one per sixteenth note. */
export const tiles575: Form = (g, b, _box, inks) => {
  FIVE_SEVEN_FIVE.forEach(([cx, cy], i) => {
    const t = b - 0.05 - i / 8;
    const e = hit(t, 10, 9);
    if (e <= 0) return;
    const bounce = 1 + 0.16 * after(b, 2.2 + Math.abs(cx) * 0.04, 7);
    const w = 116;
    const h = 262 * e * bounce;
    rrect(g, cx * 138 - w / 2, cy * 296 - h / 2, w, h, 58, (i * 5) % 7 < 2 ? inks.pop : inks.flood);
  });
};

/** Haiku 3.5: the 500 problems of SWE-bench Verified as dots, 40.6% (203) of them solved. */
const ORDER = Array.from({ length: 500 }, (_, i) => i).sort((a, c) => hash(a * 13 + 5) - hash(c * 13 + 5));
export const solved =
  (share: number): Form =>
  (g, b, _box, inks) => {
    const cols = 20;
    const p = 46;
    const lit = Math.round(500 * share * smooth(span(b, 0, 2)));
    const rank = new Float32Array(500);
    ORDER.forEach((id, k) => (rank[id] = k));
    for (let i = 0; i < 500; i++) {
      const x = ((i % cols) - (cols - 1) / 2) * p;
      const y = (Math.floor(i / cols) - 12) * 38;
      const on = rank[i] < lit;
      const wave = pulse(b - Math.hypot(x, y) / 1500, 5);
      circle(g, x, y, on ? 16.5 + wave * 4 : 5, on ? inks.flood : inks.type === INK ? PAPER : inks.dark);
    }
  };

/** Haiku 4.5: three rings of petals, 5-7-5. */
export const flower575: Form = (g, b, _box, inks) => {
  const rings: [number, number, number, number, string][] = [
    [5, 330, 190, 118, inks.flood],
    [7, 216, 136, 74, INK],
    [5, 104, 100, 62, PAPER],
  ];
  rings.forEach(([n, r, len, wid, color], k) => {
    const dir = k % 2 ? -1 : 1;
    const rot = dir * (snap(b) * (TAU / n / 2)) + k;
    for (let i = 0; i < n; i++) {
      const e = hit(b - k * 0.12 - i * 0.03, 10, 9);
      at(g, 0, 0, rot + (i / n) * TAU, e * (1 + pulse(b) * 0.06), () => {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(0, -r, wid, len * 0.72, 0, 0, TAU);
        g.fill();
      });
    }
  });
  spark(g, 0, 0, 64 + pulse(b) * 10, b * 0.4, CLAY);
};

/** Haiku 5.5: 17 sparks sized by an effort slider with its five real settings. */
export const effort: Form = (g, b, _box, inks) => {
  const levels = ["low", "medium", "high", "xhigh", "max"];
  const pos = b < 0.25 ? 0 : Math.min(4, Math.floor((b - 0.25) / 0.55) + hit(fract((b - 0.25) / 0.55) * 0.55, 14, 9));
  const size = lerp(20, 78, pos / 4);
  FIVE_SEVEN_FIVE.forEach(([cx, cy], i) => {
    const e = hit(b - i * 0.02, 12, 8);
    spark(
      g,
      cx * 140,
      cy * 178 - 110,
      size * e * (1 + 0.12 * pulse(b * 2 + i * 0.05, 4)),
      b * (1 + pos * 0.8) + i,
      (i * 5) % 7 < 2 ? PAPER : inks.flood,
    );
  });
  const y = 336;
  rrect(g, -400, y - 9, 800, 18, 9, "#3A3A36");
  rrect(g, -400, y - 9, 200 * pos, 18, 9, inks.flood);
  levels.forEach((s, i) => {
    circle(g, -400 + i * 200, y, 15, i <= pos + 0.4 ? inks.flood : "#3A3A36");
    text(g, s, -400 + i * 200, y + 92, 42, Math.abs(i - pos) < 0.5 ? inks.flood : "#8C897F", {
      align: "center",
      w: 0,
      g: 0.75,
    });
  });
  circle(g, -400 + pos * 200, y, 38, PAPER);
};

/** A sonnet: 14 lines of iambic pentameter (short-LONG x5). The last block of each line is coloured by its rhyme. */
const RHYME = "ABABCDCDEFEFGG";
const RHYME_INK: Record<string, string> = {
  A: INKS_ORANGE,
  B: "#CDEB3B",
  C: "#FF7DBB",
  D: STAMEN,
  E: INKS_ORANGE,
  F: "#CDEB3B",
  G: "#FF7DBB",
};
export const iambic = (g: G, b: number, w: number, h: number, ink: string, speed = 1) => {
  const pitch = h / 14;
  const unit = w / (5 * (1 + 2.1) + 9 * 0.24);
  for (let l = 0; l < 14; l++) {
    let x = -w / 2;
    const y = -h / 2 + pitch * (l + 0.5);
    for (let s = 0; s < 10; s++) {
      const long = s % 2 === 1;
      const bw = unit * (long ? 2.1 : 1);
      const t = (b * speed - (l * 10 + s) / 75) * 5;
      const e = clamp(t);
      if (e > 0) {
        const end = s === 9;
        const nod = 1 + 0.25 * pulse(b - l * 0.03, 7) * (long ? 1 : 0.3);
        const bh = pitch * 0.62 * (long ? 1 : 0.62) * nod;
        rrect(g, x, y - bh / 2, bw * outBack(e), bh, bh / 2, end ? RHYME_INK[RHYME[l]] : ink);
      }
      x += bw + unit * 0.24;
    }
  }
};

/** Sonnet 3.5: the poem, then (bar two) a panel opens beside it: Artifacts. */
export const artifacts: Form = (g, b, _box, inks) => {
  const open = hit(b - 3, 10, 7);
  at(g, lerp(0, -262, open), 0, 0, 1, () => iambic(g, b, lerp(940, 440, open), 900, inks.flood, 1));
  if (open <= 0) return;
  const x = lerp(620, -4, open);
  rrect(g, x + 12, -438, 510, 900, 34, "#D8D3C6");
  rrect(g, x, -450, 510, 900, 34, inks.flood);
  rrect(g, x + 18, -374, 474, 806, 20, PAPER);
  [0, 1, 2].forEach((i) => circle(g, x + 46 + i * 36, -412, 11, [INKS_ORANGE, STAMEN, "#CDEB3B"][i]));
  // the artifact builds itself, one part per beat
  const cx = x + 255;
  const parts = b - 3.4;
  withClip(
    g,
    (q) => q.roundRect(x + 18, -374, 474, 806, 20),
    () => {
      const stem = span(parts, 0, 0.8);
      g.strokeStyle = "#0D5A3F";
      g.lineWidth = 22;
      g.beginPath();
      g.moveTo(cx, 440);
      g.quadraticCurveTo(cx - 40, 260, cx, 440 - 480 * smooth(stem));
      g.stroke();
      for (let i = 0; i < 3; i++)
        miniPetal(g, cx, -40, (i / 3) * TAU + Math.PI, hit(parts - 0.8 - i * 0.12, 9, 8) * 150, "#0D5A3F", 0.42);
      for (let i = 0; i < 3; i++)
        miniPetal(
          g,
          cx,
          -40,
          (i / 3) * TAU,
          hit(parts - 1.55 - i * 0.14, 9, 8) * 235,
          [inks.flood, INKS_ORANGE, "#CDEB3B"][i],
          0.62,
        );
      spark(g, cx, -40, hit(parts - 2.3, 9, 9) * 74, b, STAMEN);
    },
  );
};
const miniPetal = (g: G, x: number, y: number, rot: number, len: number, color: string, fat: number) => {
  if (len <= 1) return;
  at(g, x, y, rot, len, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-fat * 1.2, -0.3, -fat * 0.7, -0.85, 0, -1);
    g.bezierCurveTo(fat * 0.7, -0.85, fat * 1.2, -0.3, 0, 0);
    g.fill();
  });
};

/** Sonnet 3.5 (new): computer use. The cursor clicks once per beat, and the clicks do things. */
export const cursorPath = (g: G, x: number, y: number, s: number, down: number) => {
  g.save();
  g.translate(x, y);
  g.scale(s * (1 - down * 0.14), s * (1 - down * 0.14));
  g.beginPath();
  [
    [0, 0],
    [0, 17.2],
    [4.1, 13.4],
    [6.9, 19.8],
    [9.9, 18.5],
    [7.1, 12.2],
    [12.6, 12.2],
  ].forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.lineJoin = "round";
  g.strokeStyle = PAPER;
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = INK;
  g.fill();
  g.restore();
};
export const desktop: Form = (g, b, _box, inks) => {
  const win = (x: number, y: number, w: number, h: number, e: number, bar: string, body: string, inner: () => void) => {
    if (e <= 0) return;
    at(g, x, y, 0, e, () => {
      rrect(g, -w / 2 + 14, -h / 2 + 16, w, h, 22, "rgba(20,20,19,.22)");
      rrect(g, -w / 2, -h / 2, w, h, 22, bar);
      rrect(g, -w / 2 + 12, -h / 2 + 66, w - 24, h - 78, 12, body);
      [0, 1, 2].forEach((i) => circle(g, -w / 2 + 38 + i * 32, -h / 2 + 34, 10, PAPER));
      inner();
    });
  };
  const blue = "#2B50F0";
  win(-190, -170, 560, 480, hit(b + 0.05, 10, 8), blue, PAPER, () => {
    for (let i = 0; i < 5; i++) {
      const on = b > 1 && i < 1 + Math.floor((b - 1) * 4);
      rrect(g, -240, -130 + i * 66, 40, 40, 10, on ? blue : "#D5D0C3");
      rrect(g, -180, -122 + i * 66, 360 - ((i * 73) % 130), 24, 12, on ? blue : "#D5D0C3");
    }
  });
  win(230, 150, 520, 420, hit(b - 0.95, 10, 8), INKS_ORANGE, PAPER, () => {
    const press = after(b, 1.95, 9);
    rrect(g, -150, -34 + press * 10, 300, 124, 62, b > 1.95 ? blue : INK);
    text(g, b > 1.95 ? "done" : "run", 0, 48 + press * 10, 66, PAPER, { align: "center", w: 0.1, g: 0.9 });
  });
  const stops: [number, number, number][] = [
    [-0.4, 420, 560],
    [0, -214, -236],
    [0.95, 120, -20],
    [1.95, 330, 214],
    [2.9, -220, 330],
  ];
  let x = stops[0][1];
  let y = stops[0][2];
  for (let i = 1; i < stops.length; i++) {
    const t = smooth(span(b, stops[i][0] - 0.62, stops[i][0] - 0.04));
    x = lerp(x, stops[i][1], t);
    y = lerp(y, stops[i][2], t);
  }
  win(-220, 270, 470, 380, hit(b - 1.95, 10, 8), INK, "#CDEB3B", () => {
    spark(g, 0, 32, 116 * (1 + 0.25 * after(b, 2.9, 6)), b * 1.5, INK);
  });
  const click = Math.max(after(b, 0, 9), after(b, 0.95, 9), after(b, 1.95, 9), after(b, 2.9, 9));
  if (click > 0.04)
    for (let i = 0; i < 9; i++)
      at(g, x, y, (i / 9) * TAU + 0.35, 1, () =>
        rrect(g, 46 + (1 - click) * 70, -8 * click, 74 * click, 16 * click, 8, INK),
      );
  cursorPath(g, x, y, 11.5, click);
  void inks;
};

/** Sonnet 3.7: one model, two ways to think. Left: straight there, every beat. Right: the long way round. */
export const twoWays: Form = (g, b) => {
  const blue = "#2B50F0";
  const lime = "#CDEB3B";
  g.fillStyle = lime;
  g.fillRect(-600, -1100, 600, 2200);
  g.fillStyle = PAPER;
  g.fillRect(0, -1100, 600, 2200);
  g.lineCap = "round";
  g.lineJoin = "round";
  const top = -330;
  const end = 352;
  // near-instant
  const q = fract(b);
  const d = clamp(q * 5);
  const y = lerp(top, end, d);
  for (const [dx, w, c] of [
    [-150, 14, INK],
    [-75, 26, INK],
    [0, 74, INK],
    [75, 26, INK],
    [150, 14, INK],
  ] as const) {
    const lag = Math.abs(dx) * 1.1;
    const y1 = Math.max(top, y - lag);
    const y0 = lerp(top, y1, smooth(clamp(q * 1.7 - 0.55)));
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-270 + dx, y0);
    g.lineTo(-270 + dx, y1);
    if (y1 - y0 > 2) g.stroke();
  }
  spark(g, -270, end, 96 * (0.55 + 0.6 * Math.exp(-5 * Math.max(0, q - 0.2)) * (q > 0.2 ? 1 : 0.2)), b * 2, blue);
  // extended thinking: one line that wanders, loops, doubles back and arrives
  const N = 460;
  const upto = N * clamp(b / 2.8);
  g.strokeStyle = blue;
  g.lineWidth = 19;
  g.beginPath();
  let hx = 0;
  let hy = 0;
  for (let i = 0; i <= upto; i++) {
    const t = i / N;
    const fade = Math.min(1, t * 9, (1 - t) * 9);
    const a = t * TAU * 6.5;
    const r = (120 + 52 * Math.sin(t * 17)) * fade;
    hx = 270 + Math.sin(a) * r + Math.sin(t * 9) * 40 * fade;
    hy = lerp(top, end, t) - Math.cos(a) * r * 0.75 + r * 0.75 * (1 - fade);
    if (i) g.lineTo(hx, hy);
    else g.moveTo(hx, hy);
  }
  g.stroke();
  spark(g, hx, hy, 74 + pulse(b) * 14, b * 2, INKS_ORANGE);
  text(g, "near-instant", -270, -404, 62, INK, { align: "center", w: -0.15, g: 0.85 });
  text(g, "step-by-step", 270, -404, 62, INK, { align: "center", w: -0.15, g: 0.85 });
};

/** Claude Code arrives the same day. The critter keeps time, then jumps into the camera. */
export const critterHop: Form = (g, b) => {
  const len = 3;
  const f = fract(b);
  const jump = Math.sin(Math.min(1, f * 1.15) * Math.PI);
  const squash = 1 + 0.2 * Math.exp(-9 * f) - 0.1 * jump;
  const side = Math.floor(b) % 2 ? 1 : -1;
  const x = lerp(-side * 120, side * 120, smooth(f)) * (b > 2 ? 1 - smooth(span(b, 2, 2.5)) : 1);
  const go = inCubic(span(b, len - 0.34, len));
  // prompt line
  const cmd = "claude".slice(0, Math.floor(clamp(b * 1.6) * 6.99));
  g.globalAlpha = 1 - clamp(go * 3);
  const w = text(g, `> ${cmd}`, -470, -372, 92, PAPER, { w: -0.2, g: 0.55 });
  if (Math.floor(b * 2) % 2 === 0 || b < 0.7) rrect(g, -470 + w + 20, -444, 44, 88, 4, CLAY);
  for (let i = 0; i < 9; i++) rrect(g, -560 + i * 132 - fract(b * 0.5) * 132, 372, 86, 14, 7, "#4A4740");
  g.globalAlpha = 1;
  rrect(g, x - 230 + jump * 60, 338, 460 - jump * 120, 26, 13, "rgba(0,0,0,.5)");
  const size = 640 * hit(b + 0.05, 10, 8) * (1 + go * 16);
  critter(g, x, 342 - jump * 170 + go * 2600, size, go > 0 ? INKS_ORANGE : CLAY, squash, 2 - squash);
};

/** Opus 4: an orchestra seating plan. Rows of players light up from the podium outwards. */
export const orchestra: Form = (g, b, _box, inks) => {
  const oy = 430;
  for (let k = 0; k < 6; k++) {
    const r = 210 + k * 118;
    const n = 7 + k * 4;
    const e = hit(b - k * 0.07, 9, 8);
    for (let i = 0; i < n; i++) {
      const a = Math.PI + ((i + 0.5) / n) * Math.PI;
      const wave = Math.exp(-6 * Math.max(0, fract(b) - k * 0.09)) * (fract(b) >= k * 0.09 ? 1 : 0);
      const arc = Math.PI / n;
      // after the first sweep the players nod in a slightly lighter orange, not white: 6 rows
      // flashing white on every beat would be too much
      g.strokeStyle =
        wave > 0.3 && b > 0.3 ? (b < 1.2 ? PAPER : "#F58558") : (i + k) % 5 === 0 ? "#DB5A28" : inks.flood;
      g.lineWidth = (88 + wave * 16) * e;
      g.beginPath();
      g.arc(0, oy, r * (0.6 + 0.4 * e), a - arc * 0.41, a + arc * 0.41);
      g.stroke();
    }
  }
  spark(g, 0, oy - 6, 118 + pulse(b) * 20, snap(b) * 0.52, PAPER);
};

/**
 * Sonnet 4: a 14-slat turning billboard. The three faces differ in hue but match in brightness,
 * so a full-width flip is a change of colour, not a flash.
 */
export const slats: Form = (g, b, _box, inks) => {
  const n = 14;
  const w = 1080 / n;
  const face = (bg: string, ink: string, turn: number) => () => {
    g.fillStyle = bg;
    g.fillRect(-560, -520, 1120, 1040);
    spark(g, 0, 0, 430, 0.2 + turn, ink);
  };
  const faces = [
    face(inks.flood, PAPER, 0),
    face("#0E7F4F", "#CDEB3B", Math.PI / 12),
    face("#C2377F", STAMEN, Math.PI / 6),
  ];
  for (let i = 0; i < n; i++) {
    const s = b - i * 0.02;
    const turn = (s < 0 ? 0 : Math.floor(s) + hit(fract(s), 8, 5)) * (TAU / 3);
    const cx = -540 + (i + 0.5) * w;
    for (let f = 0; f < 3; f++) {
      const a = turn - (f * TAU) / 3;
      const c = Math.cos(a);
      if (c <= 0.02) continue;
      // face f of a triangular prism: centre sin(a)*r, width scaled by cos(a)
      const fx = cx - Math.sin(a) * w * 0.29;
      const fw = w * c * 1.02;
      withClip(
        g,
        (q) => q.rect(fx - fw / 2, -520, fw, 1040),
        () => {
          g.translate(fx, 0);
          g.scale(c, 1);
          g.translate(-cx, 0);
          faces[f]();
        },
      );
      g.fillStyle = `rgba(20,20,19,${0.5 * (1 - c)})`;
      g.fillRect(fx - fw / 2, -520, fw, 1040);
    }
  }
};

/** Opus 4.1: seven rings, each turning by one notch per beat. An incremental update. */
export const notches: Form = (g, b, _box, inks) => {
  for (let k = 0; k < 7; k++) {
    const r = 92 + k * 58;
    const n = 3 + ((k * 2) % 5);
    const rot = (k % 2 ? -1 : 1) * snap(b - k * 0.03) * (TAU / 12) + k * 0.9;
    const e = hit(b - k * 0.04, 10, 8);
    g.lineWidth = 42 * e;
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * TAU;
      g.strokeStyle = (i + k) % 3 === 0 ? PAPER : inks.type;
      g.beginPath();
      g.arc(0, 0, r, a0, a0 + (TAU / n) * (0.55 + 0.3 * hash(k * 9 + i)));
      g.stroke();
    }
  }
  spark(g, 0, 0, 56 + pulse(b) * 10, snap(b) * (TAU / 12), PAPER);
};

/** Sonnet 4.5: thirty hours on a twelve-hour clock is two and a half turns. */
export const thirtyHours: Form = (g, b, _box, inks) => {
  const p = clamp(b / 2.6);
  const hours = p * 30;
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    at(g, 0, 0, (i / 60) * TAU, 1, () => rrect(g, major ? -9 : -4, -466, major ? 18 : 8, major ? 56 : 28, 6, INK));
  }
  for (let h = 0; h < Math.ceil(hours); h++) {
    const f = clamp(hours - h);
    const r = 366 - Math.floor(h / 12) * 104;
    const a0 = -Math.PI / 2 + ((h % 12) / 12) * TAU;
    g.strokeStyle = h % 2 ? inks.flood : inks.shade;
    g.lineWidth = 92;
    g.beginPath();
    g.arc(0, 0, r, a0 + 0.018, a0 + (TAU / 12) * f - 0.018);
    if (f > 0.1) g.stroke();
  }
  at(g, 0, 0, (hours / 12) * TAU, 1, () => rrect(g, -11, -430, 22, 440, 11, INKS_ORANGE));
  circle(g, 0, 0, 104, INK);
  text(g, `${Math.min(30, Math.floor(hours))}h`, 0, 30, 96, PAPER, { align: "center", w: -0.3, g: 1 });
};

/** Opus 4.5: pressed as a record, scratched on the beat. */
export const record: Form = (g, b, _box, inks) => {
  const scratch = snap(b, 7, 14) * 1.35;
  const e = hit(b, 9, 8);
  at(g, 0, 0, 0, e, () => {
    circle(g, 0, 0, 470, inks.flood);
    g.strokeStyle = inks.shade;
    for (let k = 0; k < 24; k++) {
      g.lineWidth = k % 6 === 5 ? 9 : 3;
      g.beginPath();
      g.arc(0, 0, 196 + k * 11.2, 0, TAU);
      g.stroke();
    }
    // light glancing off the grooves
    for (const a of [0.5, 0.5 + Math.PI]) {
      const gl = 0.16 + 0.05 * Math.sin(b * 5);
      g.fillStyle = "rgba(250,249,245,.30)";
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 462, a - gl, a + gl);
      g.fill();
    }
    g.rotate(scratch);
    circle(g, 0, 0, 178, PAPER);
    spark(g, 0, 0, 128, 0, CLAY);
    circle(g, 0, 0, 13, INK);
    rrect(g, -5, -462, 10, 92, 5, PAPER);
  });
};

/** Opus 4.6: pull back from one 100K page to ten of them. */
export const million: Form = (g, b, _box, inks) => {
  const stage = b < 0.9 ? 0 : b < 1.8 ? 1 : 2;
  const zoom = lerp(lerp(2.35, 1.72, hit(b - 0.9, 10, 7)), 0.74, hit(b - 1.8, 10, 6));
  const label = ["100K", "200K", "1M"][stage];
  g.save();
  g.translate(0, -56);
  g.scale(zoom, zoom);
  for (let i = 0; i < 10; i++) {
    const col = i % 5;
    const rowN = Math.floor(i / 5);
    const slot = [2, 1, 3, 0, 4][col];
    const order = rowN * 5 + col;
    const born = order === 0 ? -1 : order === 1 ? 0.9 : 1.8 + (order - 2) * 0.05;
    const e = hit(b - born, 11, 7);
    if (e <= 0) continue;
    const single = lerp(0, 1, hit(b - 1.8, 10, 6));
    const px = lerp(order === 0 ? lerp(0, -132, hit(b - 0.9, 10, 7)) : 132, (slot - 2) * 264, order < 2 ? single : 1);
    const py = lerp(0, (rowN - 0.5) * 414, single);
    at(g, px, py, 0, e, () => {
      g.fillStyle = i % 2 ? PAPER : inks.flood;
      g.fillRect(-125, -200, 250, 400);
      g.fillStyle = "rgba(43,80,240,.55)";
      const line = zoom > 1.2 ? 4 : 10;
      for (let k = line; k < 400; k += line * 2) g.fillRect(-125, -200 + k, 250, line * 0.5);
      for (let k = line; k < 250; k += line * 2) g.fillRect(-125 + k, -200, line * 0.5, 400);
    });
  }
  g.restore();
  const y = 452;
  rrect(g, -190, y - 104, 380, 132, 66, INK);
  text(g, label, 0, y - 2, 108, PAPER, { align: "center", w: 0.1, g: 1 });
};

/** Sonnet 4.6: fourteen ridgelines. */
export const ridges: Form = (g, b, _box, inks, next) => {
  const kick = 0.55 + 0.75 * pulse(b, 4);
  g.lineJoin = "round";
  for (let k = 0; k < 14; k++) {
    const y0 = -330 + k * 56;
    const e = hit(b - k * 0.035, 9, 6);
    const ridge = new Path2D();
    for (let i = 0; i <= 90; i++) {
      const u = i / 90;
      const x = (u - 0.5) * 900;
      const env = Math.exp(-Math.pow((u - 0.5) * 4.6, 2));
      const n = Math.abs(noise(u * 13 + k * 5.3, 2)) * 0.72 + Math.abs(noise(u * 31 + b * 2.4 + k * 2, 5)) * 0.42;
      const y = y0 - env * n * 268 * kick * e - noise(u * 40 + k, 9) * 4;
      if (i) ridge.lineTo(x, y);
      else ridge.moveTo(x, y);
    }
    const body = new Path2D(ridge);
    body.lineTo(450, y0 + 60);
    body.lineTo(-450, y0 + 60);
    body.closePath();
    g.fillStyle = next;
    g.fill(body);
    g.strokeStyle = k % 4 === 3 ? "#7E97FF" : PAPER;
    g.lineWidth = 9;
    g.lineCap = "round";
    g.stroke(ridge);
  }
  void inks;
};

/** Mythos Preview: a round labyrinth, black on terracotta like a Greek vase. The gate stays shut. */
export const labyrinth: Form = (g, b, _box, inks) => {
  const dark = inks.flood;
  const n = 8;
  g.lineCap = "butt";
  const spin = snap(b, 8, 5) * 0.32;
  for (let k = 0; k < n; k++) {
    const r = 84 + k * 50;
    const e = hit(b - k * 0.05, 8, 6);
    const gap = 0.36 / (0.5 + k * 0.28);
    const a = spin * (k % 2 ? -1 : 1) + k * 2.4;
    g.strokeStyle = dark;
    g.lineWidth = 24;
    g.beginPath();
    g.arc(0, 0, r, a + gap, a + gap + (TAU - gap * 2) * e);
    g.stroke();
    if (k < n - 1) {
      // a wall joining this ring to the next
      for (const off of [1.1, 3.4]) {
        const wa = a + off;
        g.beginPath();
        g.moveTo(Math.cos(wa) * (r - 10), Math.sin(wa) * (r - 10));
        g.lineTo(Math.cos(wa) * (r + 60 * e), Math.sin(wa) * (r + 60 * e));
        g.stroke();
      }
    }
  }
  spark(g, 0, 0, 52 + 9 * pulse(b), -b * 0.6, PAPER);
  // meander borders
  for (const s of [-1, 1]) {
    for (let i = -9; i < 9; i++) {
      const x = i * 66 + fract(b * 0.5) * 66 * s;
      const y = s * 484;
      g.strokeStyle = dark;
      g.lineWidth = 9;
      g.beginPath();
      const q = 22;
      [
        [-33, q],
        [-33, -q],
        [22, -q],
        [22, 8],
        [-8, 8],
        [-8, -4],
        [6, -4],
      ].forEach(([px, py], j) => (j ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)));
      g.moveTo(x - 33, y + q);
      g.lineTo(x + 33, y + q);
      g.stroke();
    }
  }
};

/** Opus 4.7: an eye whose resolution jumps on every beat. */
let eyeSmall: HTMLCanvasElement | null = null;
const drawEye = (g: G, b: number, flood: string, bg: string) => {
  g.fillStyle = bg;
  g.fillRect(-560, -520, 1120, 1040);
  const lid = (g2: G) => {
    g2.moveTo(-500, 20);
    g2.quadraticCurveTo(0, -470, 500, 20);
    g2.quadraticCurveTo(0, 430, -500, 20);
  };
  g.fillStyle = "#FFFFFF";
  g.beginPath();
  lid(g);
  g.fill();
  const look = [
    [-90, 10],
    [96, -8],
    [0, 0],
    [0, 0],
  ][Math.min(3, Math.floor(b))];
  const prev = [
    [0, 0],
    [-90, 10],
    [96, -8],
    [0, 0],
  ][Math.min(3, Math.floor(b))];
  const m = hit(fract(b), 9, 6);
  const x = lerp(prev[0], look[0], m);
  const y = lerp(prev[1], look[1], m);
  withClip(g, lid, () => {
    circle(g, x, y, 236, INK);
    circle(g, x, y, 220, flood);
    for (let i = 0; i < 48; i++)
      at(g, x, y, (i / 48) * TAU, 1, () => rrect(g, -5, -214, 10, 60 + 60 * hash(i), 5, i % 2 ? "#CF4E1F" : STAMEN));
    circle(g, x, y, 116 + pulse(b) * 12, INK);
    spark(g, x, y, 84, b * 0.8, PAPER);
    circle(g, x + 84, y - 96, 30, "#fff");
  });
  g.strokeStyle = INK;
  g.lineWidth = 34;
  g.lineJoin = "round";
  g.beginPath();
  lid(g);
  g.stroke();
  for (let i = -4; i <= 4; i++)
    at(g, i * 98, -238 + Math.abs(i) ** 1.7 * 17, i * 0.17, 1, () => rrect(g, -15, -118, 30, 118, 15, INK));
};
export const eye: Form = (g, b, _box, inks, next) => {
  const res = b < 1 ? 22 : b < 2 ? 62 : 0;
  if (!res) return drawEye(g, b, inks.flood, next);
  eyeSmall ??= document.createElement("canvas");
  const c = eyeSmall;
  c.width = res;
  c.height = Math.round((res * 1040) / 1120);
  const s = c.getContext("2d", { willReadFrequently: true }) as G;
  s.scale(res / 1120, res / 1120);
  s.translate(560, 520);
  drawEye(s, b, inks.flood, next);
  g.imageSmoothingEnabled = false;
  g.drawImage(c, -560, -520, 1120, 1040);
  g.imageSmoothingEnabled = true;
};

/** Opus 4.8: two ring systems overlap into an 8. */
export const eight: Form = (g, b, _box, inks) => {
  const step = 31;
  const grow = fract(b * 0.5) * step * 2;
  const e = hit(b, 9, 7);
  const cy = 218 * e;
  g.beginPath();
  for (const s of [-1, 1])
    for (let k = 0; k < 9; k++) {
      const r = k * step * 2 * 0.5 + (grow % step);
      if (r < 2 || r > 262) continue;
      g.moveTo(r, s * cy);
      g.arc(0, s * cy, r, 0, TAU);
      const r2 = r + step / 2;
      g.moveTo(r2, s * cy);
      g.arc(0, s * cy, r2, 0, TAU);
    }
  g.fillStyle = INK;
  g.fill("evenodd");
  g.strokeStyle = INKS_ORANGE;
  g.lineWidth = 34 + pulse(b) * 14;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(0, s * cy, 268, 0, TAU);
    g.stroke();
  }
  void inks;
};

/** Sonnet 5: a star with fourteen points. */
export const star14: Form = (g, b, _box, inks) => {
  const cols = [inks.flood, PAPER, inks.flood, "#CDEB3B", inks.dark];
  cols.forEach((c, k) => {
    const R = (560 - k * 112) * hit(b - k * 0.06, 9, 9) * (1 + 0.07 * pulse(b - k * 0.04));
    const rot = (k % 2 ? -1 : 1) * snap(b - k * 0.03, 9, 6) * (TAU / 28) + k * 0.1;
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 28; i++) {
      const a = rot + (i / 28) * TAU;
      const r = i % 2 ? R * 0.62 : R;
      if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  });
  spark(g, 0, 0, 74 + 12 * pulse(b), b, PAPER);
};

/** Opus 5: half the price, half the sun. */
export const halfSun: Form = (g, b, _box, inks) => {
  const cut = hit(b - 1, 8, 5);
  const drop = inCubic(span(b, 1.0, 2.1)) * 1300;
  const rot = snap(b, 9, 6) * (TAU / 36);
  const disc = (color: string, ring: string) => {
    for (let i = 0; i < 18; i++)
      at(g, 0, 0, rot + (i / 18) * TAU, 1, () => rrect(g, -24, -486 - pulse(b) * 22, 48, 128, 24, ring));
    circle(g, 0, 0, 330, color);
  };
  withClip(
    g,
    (q) => q.rect(-700, -700, 1400, 700 + cut * 0),
    () => disc(inks.flood, inks.flood),
  );
  withClip(
    g,
    (q) => q.rect(-700, 0 + drop, 1400, 900),
    () => at(g, 0, drop, cut * 0.06 + drop * 0.0003, 1, () => disc(PAPER, PAPER)),
  );
  if (b > 1) {
    rrect(g, -540 * cut, -9, 1080 * cut, 18, 9, INK);
    const e = hit(b - 1.15, 10, 7);
    text(g, "1/2", 0, 60 + 250 * e, 330, INK, { align: "center", w: 0.1, g: 1 });
  }
};

/** Opus 5.5: tokens cost 20% less, so a fifth of the disc leaves. */
export const lessTwenty: Form = (g, b, _box, inks) => {
  const pop = hit(b - 0.9, 8, 8);
  const go = inCubic(span(b, 1.7, 2.9));
  const e = hit(b, 9, 8);
  const a0 = -Math.PI / 2 + 0.35;
  const a1 = a0 + TAU * 0.2;
  const mid = (a0 + a1) / 2;
  at(g, 0, 0, snap(b, 9, 6) * 0.05, e, () => {
    g.fillStyle = inks.flood;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 436, a1, a0 + TAU);
    g.fill();
    for (let k = 1; k < 5; k++) {
      g.strokeStyle = inks.shade;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(0, 0, 436 - k * 70, a1, a0 + TAU);
      g.stroke();
    }
    const d = pop * 74 + go * 900;
    at(g, Math.cos(mid) * d, Math.sin(mid) * d, go * 1.2, 1, () => {
      g.fillStyle = PAPER;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 436, a0, a1);
      g.fill();
      at(g, Math.cos(mid) * 292, Math.sin(mid) * 292 + 30, 0, 1, () =>
        text(g, "20%", 0, 0, 104, inks.flood, { align: "center", w: -0.45, g: 1 }),
      );
    });
  });
  spark(g, 0, 0, 84 + pulse(b) * 14, b * 0.7, PAPER);
};

/**
 * Sonnet 5.5: fourteen spokes, everything rushing past. The spokes hold still and the streaks
 * are close to them in brightness: it feels fast without flickering (see "Flashing" in the README).
 */
export const rush: Form = (g, b, _box, inks) => {
  const turn = snap(b, 8, 5) * (TAU / 56) + b * 0.03;
  const wedge = (a: number, half: number, r0: number, r1: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(Math.cos(a - half) * r0, Math.sin(a - half) * r0);
    g.lineTo(Math.cos(a - half) * r1, Math.sin(a - half) * r1);
    g.lineTo(Math.cos(a + half) * r1, Math.sin(a + half) * r1);
    g.lineTo(Math.cos(a + half) * r0, Math.sin(a + half) * r0);
    g.fill();
  };
  const streaks = (a: number, half: number, c: string, seed: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const v = 1.25 + 0.5 * hash(seed + k * 3);
      const f = fract(b * v + k / n + hash(seed * 7 + k));
      const r0 = 70 * Math.pow(15, f);
      const off = (hash(seed * 5 + k * 11) - 0.5) * half * 1.3;
      wedge(a + off, half * 0.13, r0, r0 * (1.35 + 0.7 * f), c);
    }
  };
  for (let i = 0; i < 14; i++) {
    const a = turn + (i / 14) * TAU;
    const half = TAU / 56;
    wedge(a, half, 40, 1500, i % 7 === 3 ? PAPER : i % 7 === 6 ? INKS_ORANGE : inks.flood);
    streaks(a, half, i % 7 === 3 ? "#E9E5DA" : i % 7 === 6 ? "#F58A5E" : "#4767F5", i, 4);
    streaks(a + TAU / 28, half, "#BFDD30", i + 40, 4);
  }
  // rings leave the hub on every kick
  const f = fract(b);
  g.strokeStyle = INK;
  g.lineWidth = 26 * (1 - f);
  g.beginPath();
  g.arc(0, 0, 120 + 620 * f, 0, TAU);
  if (f < 0.9) g.stroke();
  circle(g, 0, 0, 104 + pulse(b) * 24, INK);
  spark(g, 0, 0, 76 + pulse(b) * 18, b * 3, PAPER);
};
