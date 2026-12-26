// How a scene as a whole looks: sky, light from all around, fog, and finishing touches.
import { Color } from '../math/index';
import { type EngineObject, state } from './object';
import { F } from './registry';

export class SceneSettings {
  sky = 0;
  /** The light that is the sun in the sky. Without one: the brightest directional light. */
  sun: EngineObject | null = null;
  skyTop = new Color(0.22, 0.42, 0.78);
  skyHorizon = new Color(0.66, 0.79, 0.92);
  skyGround = new Color(0.33, 0.33, 0.35);
  sunSize = 1;
  clouds = 0.35;
  stars = 1;
  /** Square sun, moon and clouds, for worlds made of blocks. */
  blockySky = false;
  ambientColor = new Color(1, 1, 1);
  ambientIntensity = 1;
  /** Colour of light from the block world's lamps. */
  lampColor = new Color(1, 0.78, 0.5);
  minimumLight = 0.15;
  fog = false;
  fogMode = 1;
  fogColor = new Color(0.66, 0.79, 0.92);
  fogMatchesSky = true;
  fogDensity = 0.01;
  fogStart = 40;
  fogEnd = 200;
  shadowDistance = 80;
  exposure = 1;
  bloom = 0.25;
  bloomThreshold = 1;
  vignette = 0;
}
export const SETTINGS = [
  F.enum('sky', 'SkyKind', ['Sky', 'Gradient', 'None'], { header: 'Sky', tooltip: 'Sky follows the sun: day, evening and night. Gradient is just the three colours.' }),
  F.ref('sun', 'Light', { tooltip: 'The light that is the sun in the sky. Without one: the brightest directional light.' }), F.bool('blockySky', { tooltip: 'Square sun, moon and clouds, for worlds made of blocks.' }),
  F.color('skyTop'), F.color('skyHorizon'), F.color('skyGround'), F.float('sunSize', { range: [0, 5] }), F.float('clouds', { range: [0, 1] }), F.float('stars', { range: [0, 2] }),
  F.color('ambientColor', { header: 'Light from all around' }), F.float('ambientIntensity', { range: [0, 3] }), F.color('lampColor', { tooltip: 'Light from lamps in a block world.' }), F.float('minimumLight', { range: [0, 1], tooltip: 'How much can be seen in a block world where no light reaches.' }),
  F.bool('fog', { header: 'Fog' }), F.enum('fogMode', 'FogMode', ['Linear', 'Exponential', 'ExponentialSquared']), F.bool('fogMatchesSky', { tooltip: 'Things fade into the sky behind them instead of into one colour.' }), F.color('fogColor'), F.float('fogDensity', { min: 0 }), F.float('fogStart', { min: 0 }), F.float('fogEnd', { min: 0 }),
  F.float('shadowDistance', { header: 'Picture', min: 0, tooltip: 'Shadows further away than this are left out.' }), F.float('exposure', { range: [0, 4] }), F.float('bloom', { range: [0, 2], tooltip: 'Glow around bright things.' }), F.float('bloomThreshold', { range: [0, 4] }), F.float('vignette', { range: [0, 2], tooltip: 'Darker corners.' }),
];

/** The same for scripts: `RenderSettings.fog = true` changes the scene that is open. */
export class RenderSettings { }
/** What other engines call some of them. */
const OTHER_NAMES: Record<string, string> = { ambientLight: 'ambientColor', fogStartDistance: 'fogStart', fogEndDistance: 'fogEnd' };
for (const [name, js] of [...SETTINGS.map(f => [f.js, f.js]), ...Object.entries(OTHER_NAMES)]) {
  const now = () => state.engine.scene.settings as unknown as Record<string, unknown>, copy = (v: unknown) => v instanceof Color ? v.$clone() : v;
  Object.defineProperty(RenderSettings, name, { configurable: true, get: () => copy(now()[js]), set: v => { now()[js] = copy(v); } });
}
