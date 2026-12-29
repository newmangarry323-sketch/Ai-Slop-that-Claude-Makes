/** The kick drops out for two bars: pull back and look at all of it. Then the last hit. */
import { CX, H, M, W, at, circle, fill, row, rrect, spark, text } from "../engine/draw";
import { TAU, clamp, hash, hit, inExpo, lerp, pulse, smooth, span } from "../engine/math";
import { CLAY, INK, INKS, PAPER, STAMEN } from "../engine/palette";
import { LAUNCHES, type Launch, daysBetween, prettyDate } from "../timeline";
import { petalPath } from "./trillium";
import type { Scene } from "./index";

const N = LAUNCHES.length;
const label = (l: Launch) => {
  if (l.no === 5) return "CLAUDE 3";
  if (l.no === 8) return "SONNET 3.5 NEW";
  if (l.no === 11) return "CLAUDE 4";
  const v = l.names[0].version.toUpperCase();
  return `${l.names.map((n) => n.name.toUpperCase()).join("+")} ${v}`.trim();
};
const inkFor = (f: Launch["names"][number]["family"]) =>
  f === "claude"
    ? { bg: "#DDD4C0", fg: INK }
    : f === "mythos"
      ? { bg: INK, fg: STAMEN }
      : { bg: INKS[f].flood, fg: INKS[f].type };

/** 29 rays, one per launch, one per sixteenth note: the whole history is one starburst. */
export const wheel: Scene = {
  id: "all 29 launches",
  color: CLAY,
  at: 152,
  len: 8,
  steady: true,
  draw: (g, b) => {
    fill(g, PAPER);
    const step = TAU / N;
    const q = b * 4;
    const now = Math.min(N - 1, Math.max(0, Math.floor(q)));
    const turned = Math.min(N - 1, now - 1 + hit(clamp(q - now, 0, 9) * 0.25, 22, 12));
    const pull = smooth(span(b, 2.4, 4.6));
    const exit = inExpo(span(b, 7.45, 8));
    const zoom = lerp(1.95, 1, pull) * (1 - exit * 0.96);
    const cx = lerp(20, CX, pull);
    const cy = lerp(960, 905, pull);
    at(g, cx, cy, -turned * step + exit * 1.6, zoom, () => {
      for (let i = 0; i <= now; i++) {
        const l = LAUNCHES[i];
        const e = hit((q - i) * 0.25, 13, 8);
        if (e <= 0) continue;
        const r0 = 112;
        const r1 = r0 + (372 + (hash(i * 3 + 1) - 0.5) * 34) * e;
        const w = (r: number) => 9 + (r - r0) * 0.097;
        const main = inkFor(l.names[0].family);
        g.save();
        g.rotate(i * step);
        // ray, with a second ink near the hub when two or three models shipped together
        const seg = (a: number, z: number, c: string, tip: boolean) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(a, -w(a));
          g.lineTo(z - (tip ? 22 : 0), -w(z));
          if (tip) g.quadraticCurveTo(z + 12, -w(z) * 0.55, z + 4, w(z) * 0.2);
          if (tip) g.quadraticCurveTo(z, w(z), z - 26, w(z));
          else g.lineTo(z, w(z));
          g.lineTo(a, w(a));
          g.fill();
        };
        seg(r0, r1, main.bg, true);
        const more = l.names.slice(1);
        more.forEach((n, k) => {
          const a = r0 + k * 48;
          if (r1 > a + 48) seg(a, a + 48, inkFor(n.family).bg, false);
        });
        // the label stays the right way up on both sides of the wheel
        const ang = i * step - turned * step;
        const flipped = Math.cos(ang) < -0.02;
        const s = label(l);
        const size = 37;
        const wd = s.length > 12 ? -0.86 : s.length > 9 ? -0.5 : -0.1;
        g.globalAlpha = clamp((q - i) * 1.5);
        if (flipped) {
          g.rotate(Math.PI);
          text(g, s, -(r1 - 26), size * 0.34, size, main.fg, { w: wd, g: 0.95 });
        } else text(g, s, r1 - 26, size * 0.34, size, main.fg, { w: wd, g: 0.95, align: "right" });
        g.restore();
      }
      spark(g, 0, 0, 92 * (1 + 0.08 * pulse(q * 0.5)), turned * step + b * 0.5, CLAY);
    });
    // two counters, squeezed to the same width whatever they say
    const l = LAUNCHES[now];
    const inn = hit(b, 8, 5) * (1 - exit);
    // keep the close-up inside its own window, clear of the counters
    const mask = 1 - pull;
    g.fillStyle = PAPER;
    if (mask > 0) {
      g.fillRect(-10, -10, W + 20, 330);
      g.fillRect(-10, 1476, W + 20, H - 1466);
    }
    const days = daysBetween(LAUNCHES[0].date, l.date);
    row(g, `${now + 1} ${now ? "LAUNCHES" : "LAUNCH"}`, M, 110 - (1 - inn) * 420, W - 2 * M, 176, INK);
    row(g, `${days.toLocaleString("en-US")} DAYS`, M, 1594 + (1 - inn) * 420, W - 2 * M, 176, INK);
    text(g, prettyDate(l.date), M, 1552 + (1 - inn) * 420, 60, CLAY, { w: 0, g: 0.95 });
  },
  fx: () => ({ slip: 0.5 }),
};

/** Last hit. The opening title page again, four years older and in flower. */
export const end: Scene = {
  id: "end card",
  color: CLAY,
  at: 160,
  len: 16,
  draw: (g, b) => {
    fill(g, PAPER);
    const cx = CX;
    const cy = 640;
    const slam = hit(b, 7, 7);
    // the arpeggio echoes away: the flower nods with it, less each time
    const echo = pulse(b * 2, 3) * Math.exp(-b * 0.28) * (b > 0.4 ? 1 : 0);
    const inks = [INKS.haiku.flood, INKS.sonnet.flood, INKS.opus.flood];
    const drift = b * 0.012;
    for (let k = 0; k < 3; k++) {
      const e = hit(b - 0.4, 6, 5);
      if (e > 0)
        at(g, cx, cy, ((k + 0.5) * TAU) / 3 + drift, 430 * e, () => {
          petalPath(g, 0.44);
          g.fillStyle = "#12825A";
          g.fill();
        });
    }
    for (let k = 0; k < 3; k++) {
      const e = hit(b - 0.5 - k * 0.5, 7, 7);
      if (e > 0)
        at(g, cx, cy, (k * TAU) / 3 + drift + (1 - e) * -0.6, 432 * e * (1 + 0.03 * echo), () => {
          petalPath(g, 0.5);
          g.fillStyle = inks[k];
          g.fill();
          g.strokeStyle = k === 0 ? "rgba(20,20,19,.16)" : "rgba(250,249,245,.26)";
          g.lineWidth = 0.008;
          g.lineCap = "round";
          for (const v of [-0.7, -0.36, 0, 0.36, 0.7]) {
            g.beginPath();
            g.moveTo(v * 0.1, -0.2);
            g.bezierCurveTo(v * 0.34, -0.36, v * 0.46, -0.6, v * 0.26, -0.9);
            g.stroke();
          }
        });
    }
    // each echo of the arpeggio shakes a little pollen loose, fewer every time
    for (let k = 1; k < 24; k++) {
      const t = b - 0.5 - k * 0.5;
      if (t <= 0 || t > 6) continue;
      const n = Math.max(1, Math.round(9 * Math.exp(-k * 0.13)));
      for (let i = 0; i < n; i++) {
        const id = k * 37 + i * 11;
        const a = hash(id) * TAU;
        const go = 1 - Math.exp(-t * 0.9);
        const r = 190 + go * (260 + 240 * hash(id + 1));
        const size = (9 + 15 * hash(id + 2)) * Math.min(1, t * 6) * (1 - smooth(clamp(t / 6)));
        spark(
          g,
          cx + Math.cos(a) * r,
          cy + Math.sin(a) * r * 0.94 - t * 9,
          size,
          a + t,
          [...inks, STAMEN, CLAY][Math.floor(hash(id + 3) * 5)],
        );
      }
    }
    circle(g, cx, cy, 176 * hit(b - 0.5, 8, 7), PAPER);
    spark(
      g,
      cx,
      cy,
      lerp(980, lerp(330, 150, hit(b - 0.5, 8, 6)), slam) * (1 + 0.09 * echo),
      drift * 6 + (1 - slam) * 2,
      CLAY,
    );
    const show = (t: number) => smooth(clamp((b - t) * 2.2));
    const lift = (t: number) => (1 - hit(b - t, 6, 3)) * 46;
    g.globalAlpha = show(1);
    text(g, "Claude", CX, 1322 + lift(1), 306, INK, { face: "serif", align: "center", g: 0.12 });
    g.globalAlpha = show(2);
    rrect(g, CX - 60, 1404, 120, 5, 2.5, CLAY);
    text(g, "March 14, 2023 \u2013 December 21, 2026", CX, 1484 + lift(2), 54, INK, {
      face: "serif",
      align: "center",
      g: 0.25,
    });
    text(g, "29 launches and counting", CX, 1560 + lift(2.2), 58, INK, { face: "italic", align: "center", g: 0.1 });
    g.globalAlpha = show(4);
    text(
      g,
      "music: S3RL feat. Sara, \u201cTrillium\u201d".replace(/[\u201c\u201d]/g, "'"),
      CX,
      1702 + lift(4),
      40,
      "#6E6A60",
      { face: "serif", align: "center", g: 0.3 },
    );
    text(g, "dates and facts: anthropic.com and its release notes", CX, 1756 + lift(4), 40, "#6E6A60", {
      face: "serif",
      align: "center",
      g: 0.3,
    });
    text(g, "a fan edit, not made by Anthropic", CX, 1810 + lift(4), 40, "#6E6A60", {
      face: "serif",
      align: "center",
      g: 0.3,
    });
    g.globalAlpha = 1;
  },
  fx: (b, base) => ({
    flash: 0.5 * Math.exp(-11 * b),
    slip: 0.5 + 12 * Math.exp(-6 * b),
    zoom: base.zoom,
    zoomY: 0.35,
  }),
};
