// How a scene as a whole looks: sky, light from all around, fog, and finishing touches.
import { Color } from '../math/index';
import { F } from './registry';

export class SceneSettings {
  sky = 0;
  skyTop = new Color(0.22, 0.42, 0.78);
  skyHorizon = new Color(0.66, 0.79, 0.92);
  skyGround = new Color(0.33, 0.33, 0.35);
  sunSize = 1;
  clouds = 0.35;
  stars = 1;
  ambientColor = new Color(1, 1, 1);
  ambientIntensity = 1;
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
}
export const SETTINGS = [
  F.enum('sky', 'SkyKind', ['Sky', 'Gradient', 'None'], { header: 'Sky', tooltip: 'Sky follows the sun: day, evening and night. Gradient is just the three colours.' }),
  F.color('skyTop'), F.color('skyHorizon'), F.color('skyGround'), F.float('sunSize', { range: [0, 5] }), F.float('clouds', { range: [0, 1] }), F.float('stars', { range: [0, 2] }),
  F.color('ambientColor', { header: 'Light from all around' }), F.float('ambientIntensity', { range: [0, 3] }),
  F.bool('fog', { header: 'Fog' }), F.enum('fogMode', 'FogMode', ['Linear', 'Exponential', 'ExponentialSquared']), F.bool('fogMatchesSky', { tooltip: 'Things fade into the sky behind them instead of into one colour.' }), F.color('fogColor'), F.float('fogDensity', { min: 0 }), F.float('fogStart', { min: 0 }), F.float('fogEnd', { min: 0 }),
  F.float('shadowDistance', { header: 'Picture', min: 0, tooltip: 'Shadows further away than this are left out.' }), F.float('exposure', { range: [0, 4] }), F.float('bloom', { range: [0, 2], tooltip: 'Glow around bright things.' }), F.float('bloomThreshold', { range: [0, 4] }),
];
