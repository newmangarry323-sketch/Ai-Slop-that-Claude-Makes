/**
 * The poster card: one launch, one bar (or two).
 *
 *   beat 0    family name slams in, stretched tall
 *   beat 0.5  version number takes over (on the off-beat bass)
 *   beat 1    a window opens between them: the family's shape, date and fact
 *   beat 4    the window swallows the screen and becomes the next poster
 */
import { type G, H, M, W, circle, fill, halftone, row, text, withClip } from "../engine/draw";
import { hit, inExpo, lerp, span, track } from "../engine/math";
import { INKS, type Inks } from "../engine/palette";
import { type Launch, launch, prettyDate } from "../timeline";
import type { Scene } from "./index";

export type Form = (
  g: G,
  b: number,
  box: { x: number; y: number; w: number; h: number },
  inks: Inks,
  next: string,
) => void;
export type CardOpts = {
  no: number;
  at: number;
  bars?: number;
  inks: Inks;
  /** colour seen through the window = flood colour of whatever comes next */
  next: string;
  form: Form;
  name?: string;
  version?: string;
  /** Claude 3.x put the number first ("3.5 Sonnet"); from Claude 4 the name leads. */
  numberFirst?: boolean;
  /** put the info block on the left */
  flip?: boolean;
  /** how the lettering arrives */
  entry?: "side" | "drop" | "cascade" | "zoom";
  /** how the window opens */
  open?: "tall" | "wide" | "iris";
  /** beats at which number and window arrive */
  beats?: [number, number];
  /** replaces the launch's own fact lines */
  fact?: string[];
  /** colour of the small text, if the lettering colour is too weak for it */
  small?: string;
};

const TOP = 118;
const BOT = 1770;
const GAP = 34;

export const info = (
  g: G,
  l: Launch,
  x: number,
  y: number,
  b: number,
  color: string,
  align: "left" | "right" = "left",
  size = 46,
  fact = l.fact,
) => {
  const lines = [`No. ${l.no}`, prettyDate(l.date), ...fact];
  lines.forEach((s, i) => {
    const e = hit(b - i * 0.06, 12, 5);
    if (e <= 0) return;
    const big = i === 1;
    text(
      g,
      s,
      x + (align === "left" ? 1 : -1) * (1 - e) * 120,
      y + i * (size * 1.28),
      big ? size * 1.06 : size,
      color,
      {
        w: big ? 0.05 : -0.12,
        g: big ? 0.92 : 0.6,
        align,
      },
    );
  });
};

export const card = (o: CardOpts): Scene => {
  const l = launch(o.no);
  const n = l.names[l.names.length === 1 ? 0 : l.names.findIndex((q) => q.name === o.name)];
  const NAME = (o.name ?? n.name).toUpperCase();
  const VER = (o.version ?? n.version).toUpperCase();
  const len = (o.bars ?? l.bars) * 4;
  const [bNum, bWin] = o.beats ?? [0.5, 1];
  const { inks } = o;
  const short = VER.length === 1;
  const numW = short ? 270 : 452;
  const entry = o.entry ?? "side";
  // lettering starts moving a hair early so the downbeat frame is already full
  const EARLY = 0.07;
  return {
    id: `${o.no}. ${o.name ?? n.name} ${o.version ?? n.version}`,
    color: n.family === "mythos" ? INKS.mythos.type : INKS[n.family].flood,
    at: o.at,
    len,
    draw: (g, b) => {
      // the last sliver before the next downbeat: the window bursts open
      const out = inExpo(span(b, len - 0.2, len));
      fill(g, inks.flood);
      halftone(g, inks.shade, -60, H - 760, W + 120, 860, 0, 0.62, 26, 1.6);
      const total = BOT - TOP - GAP;
      const slam = hit(b + EARLY, 12, 9);
      const nameH = track(b, [
        [-1, 1010],
        [bNum, 236],
        [bWin, 236],
      ]);
      const numH = track(b, [
        [-1, total - 1010],
        [bNum, total - 236],
        [bWin, 318],
      ]);
      const numWNow = track(b, [
        [-1, W - 2 * M],
        [bWin, numW],
      ]);
      const open = track(
        b,
        [
          [-1, 0],
          [bWin, 1],
        ],
        11,
        7,
      );
      // geometry, name on top
      const winH = lerp(0, BOT - TOP - 236 - 318 - GAP * 2, open);
      let nameY = TOP;
      let numY = TOP + nameH + GAP + winH + (open > 0.001 ? GAP * Math.min(1, open) : 0);
      let winY = TOP + nameH + GAP;
      if (o.numberFirst) {
        numY = TOP;
        nameY = BOT - nameH;
        winY = TOP + numH + GAP;
      }
      const wy0 = lerp(winY, -80, out);
      const wy1 = lerp(o.numberFirst ? BOT - nameH - GAP : winY + winH, H + 80, out);
      const away = 1 - slam;
      const inX = entry === "side" ? away * -W * 0.62 : 0;
      const inY = entry === "drop" ? away * -H * 0.55 : 0;
      const nameUp = o.numberFirst ? 1 : -1;
      // lettering
      g.save();
      if (entry === "zoom" && b < 0.6) {
        const z = 1 + away * 2.4;
        g.translate(W / 2, H * 0.46);
        g.scale(z, z);
        g.translate(-W / 2, -H * 0.46);
      }
      const ny = nameY + nameUp * (out * 420 + inY);
      if (entry === "cascade" && b < 0.62) {
        // one letter after another, alternately from above and below
        Array.from(NAME).forEach((_, i) => {
          const e = hit(b + EARLY - i * 0.05, 13, 8);
          if (e > 0.02) row(g, NAME, M, ny + (1 - e) * (i % 2 ? 900 : -900), W - 2 * M, nameH, inks.type, { only: i });
        });
      } else row(g, NAME, M + inX, ny, W - 2 * M, nameH, inks.type);
      const numX = o.flip ? W - M - numWNow : M;
      row(g, VER, numX - inX, numY - nameUp * (out * 520 + inY), numWNow, numH, inks.type);
      g.restore();
      if (b > bWin) {
        const ix = o.flip ? M : M + numW + 44;
        info(
          g,
          l,
          ix,
          numY + 44 + (o.numberFirst ? -1 : 1) * out * 520,
          b - bWin - 0.1,
          o.small ?? inks.type,
          "left",
          short ? 52 : 47,
          o.fact ?? n.fact ?? l.fact,
        );
      }
      // window
      if (open > 0.002 && wy1 > wy0) {
        withClip(
          g,
          (q) => {
            const how = out > 0 ? "tall" : (o.open ?? "tall");
            if (how === "wide") {
              const ww = (W + 160) * Math.min(1, open);
              q.rect(o.flip ? W + 80 - ww : -80, wy0, ww, wy1 - wy0);
            } else q.rect(-80, wy0, W + 160, wy1 - wy0);
          },
          () => {
            fill(g, o.next);
            if (o.open === "iris" && open < 0.999 && b < bWin + 0.5) {
              // the colour spreads from the middle; the old flood shows around it
              fill(g, inks.shade);
              circle(g, W / 2, (wy0 + wy1) / 2, 900 * open, o.next);
            }
            const cy = (winY + (o.numberFirst ? BOT - nameH - GAP : winY + winH)) / 2;
            g.translate(W / 2, cy);
            const z = (0.4 + 0.6 * open) * (1 + out * 2.6);
            g.scale(z, z);
            o.form(g, b - bWin, { x: -W / 2, y: -500, w: W, h: 1000 }, inks, o.next);
          },
        );
      }
    },
  };
};
