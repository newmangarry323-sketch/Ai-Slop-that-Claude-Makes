// Lights.
import { Color } from '../math/index';
import { Behaviour } from '../core/index';

export class Light extends Behaviour {
  /** In Unity's order: 0 spot, 1 directional, 2 point. */
  type = 2;
  color = new Color(1, 1, 1);
  intensity = 1;
  range = 10;
  spotAngle = 30;
  innerSpotAngle = 20;
  /** 0 none, 1 hard, 2 soft. Only for the brightest directional light. */
  shadows = 0;
  shadowStrength = 1;
  cullingMask = -1;
}
