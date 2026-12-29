/** Drawing helpers shared by every scene. */
import { TAU, clamp } from "./math";
import { FaceName, TextOpts, rowPath, textPath } from "./font";

export type G = CanvasRenderingContext2D;
export const W = 1080;
export const H = 1920;
export const CX = W / 2;
export const CY = H / 2;
/** Left/right margin for lettering. */
export const M = 56;

/** Claude's starburst, from the simple-icons set (CC0 file; the mark belongs to Anthropic). */
export const SPARK_D =
  "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z";
/** Claude Code's pixel critter, same source. */
export const CRITTER_D =
  "M21 10.5h3v3h-3v3h-1.5v3H18v-3h-1.5v3H15v-3H9v3H7.5v-3H6v3H4.5v-3H3v-3H0v-3h3v-6h18Zm-15 0h1.5v-3H6Zm10.5 0H18v-3h-1.5z";

let sparkPath: Path2D | null = null;
let critterPath: Path2D | null = null;
/** Draw the starburst centred on (x, y) with radius r. */
export const spark = (g: G, x: number, y: number, r: number, rot: number, color: string) => {
  if (r <= 0) return;
  sparkPath ??= new Path2D(SPARK_D);
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(r / 12, r / 12);
  g.translate(-12, -12);
  g.fillStyle = color;
  g.fill(sparkPath);
  g.restore();
};
export const critter = (g: G, x: number, y: number, w: number, color: string, sx = 1, sy = 1) => {
  critterPath ??= new Path2D(CRITTER_D);
  g.save();
  g.translate(x, y);
  g.scale((w / 24) * sx, (w / 24) * sy);
  g.translate(-12, -19.5); // feet on (x, y)
  g.fillStyle = color;
  g.fill(critterPath, "evenodd");
  g.restore();
};

export const fill = (g: G, color: string) => {
  g.fillStyle = color;
  g.fillRect(-400, -400, W + 800, H + 800);
};
export const circle = (g: G, x: number, y: number, r: number, color: string) => {
  if (r <= 0) return;
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
export const rrect = (g: G, x: number, y: number, w: number, h: number, r: number, color: string) => {
  if (w <= 0 || h <= 0) return;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  g.fill();
};

/** Elastic lettering that fills a box. */
export const row = (
  g: G,
  s: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  opt: Parameters<typeof rowPath>[6] = {},
) => {
  if (w < 2 || h < 2) return;
  g.fillStyle = color;
  g.beginPath();
  rowPath(g, s, x, y, w, h, opt);
  g.fill();
};
/** Ordinary lettering. */
export const text = (
  g: G,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  opt: TextOpts & { align?: "left" | "center" | "right"; face?: FaceName } = {},
) => {
  g.fillStyle = color;
  g.beginPath();
  const w = textPath(g, s, x, y, size, opt);
  g.fill();
  return w;
};

/**
 * Halftone gradient: printed dots that grow along one axis. Cached as a tile, so
 * it is nearly free to draw.
 */
const tones = new Map<string, HTMLCanvasElement>();
export const halftone = (
  g: G,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  from: number,
  to: number,
  cell = 22,
  curve = 1,
) => {
  if (w <= 0 || h <= 0) return;
  const hh = Math.round(h);
  const key = [color, hh, from, to, cell, curve].join("|");
  let tile = tones.get(key);
  if (!tile) {
    tile = document.createElement("canvas");
    tile.width = cell * 2;
    tile.height = hh;
    const t = tile.getContext("2d") as G;
    t.fillStyle = color;
    t.beginPath();
    for (let j = -1; j * cell * 0.5 < hh + cell; j++) {
      const py = j * cell * 0.5;
      const f = clamp(py / hh);
      const tone = clamp(from + (to - from) * Math.pow(f, curve));
      const r = cell * 0.74 * Math.sqrt(tone);
      if (r < 0.6) continue;
      for (let i = -1; i < 4; i++) {
        const px = i * cell + (j & 1 ? cell / 2 : 0);
        t.moveTo(px + r, py);
        t.arc(px, py, r, 0, TAU);
      }
    }
    t.fill("nonzero");
    if (tones.size > 80) tones.clear();
    tones.set(key, tile);
  }
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const pat = g.createPattern(tile, "repeat-x") as CanvasPattern;
  pat.setTransform(new DOMMatrix([1, 0, 0, 1, 0, y]));
  g.fillStyle = pat;
  g.fillRect(x, y, w, h);
  g.restore();
};

export const withClip = (g: G, path: (g: G) => void, body: () => void) => {
  g.save();
  g.beginPath();
  path(g);
  g.clip();
  body();
  g.restore();
};
export const at = (g: G, x: number, y: number, rot: number, s: number, body: () => void) => {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (s !== 1) g.scale(s, s);
  body();
  g.restore();
};
