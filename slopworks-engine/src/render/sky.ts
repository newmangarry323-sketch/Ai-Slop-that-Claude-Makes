// Which colours the sky has right now, and how much light comes from it.
import { Vector3 } from '../math/index';
import type { Scene } from '../core/index';
import type { Light } from './light';
import { toLinear } from './material';

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);
const times = (a: number[], b: number | number[]) => a.map((x, i) => x * (typeof b === 'number' ? b : b[i]));
export interface SkyColors { top: number[]; horizon: number[]; ground: number[]; glow: number[]; cloud: number[]; up: number[]; down: number[]; sun: Vector3; /** What the sky turns around. */ side: Vector3; day: number }

/** `main` is the light that belongs to the sun in the sky, unless the settings name another one. */
export function skyColors(scene: Scene, main: Light | null): SkyColors {
  const s = scene.settings, lin = (c: { r: number; g: number; b: number }) => [toLinear(c.r), toLinear(c.g), toLinear(c.b)], tint = times(lin(s.ambientColor), s.ambientIntensity), l = (s.sun && !s.sun._dead ? s.sun as Light : null) ?? main;
  if (s.sky === 2) return { top: tint, horizon: tint, ground: tint, glow: [0, 0, 0], cloud: tint, up: tint, down: tint, sun: new Vector3(0, 1, 0), side: new Vector3(1, 0, 0), day: 1 };
  let top = lin(s.skyTop), horizon = lin(s.skyHorizon), ground = lin(s.skyGround), glow = [0, 0, 0], day = 1, sun = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0);
  if (l) { const f = l._go._t.forward; sun = new Vector3(-f.x, -f.y, -f.z); side = l._go._t.right; }
  if (s.sky === 0) {
    const h = sun.y, dusk = Math.exp(-(((h - 0.04) / 0.16) ** 2)); day = smooth(-0.14, 0.2, h);
    top = mix([0.0025, 0.0045, 0.013], top, day); horizon = mix(mix([0.007, 0.011, 0.024], horizon, day), [0.75, 0.33, 0.14], dusk * 0.45); ground = times(ground, 0.02 + 0.98 * day); glow = times([1.0, 0.42, 0.13], dusk * 1.1); if (day > 0.5) glow = mix(glow, [0.25, 0.22, 0.15], (day - 0.5) * 0.6);
  }
  const all = mix(top, horizon, 0.55); return { top, horizon, ground, glow, cloud: times(mix(horizon, [1, 1, 1], 0.55 * day), 0.12 + 0.88 * day), up: times(times(all, tint), 1.1), down: times(times(mix(ground, horizon, 0.25), tint), 0.9), sun, side, day };
}
