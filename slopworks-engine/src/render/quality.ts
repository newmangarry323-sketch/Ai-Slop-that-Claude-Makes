// How much work goes into a picture. Slower graphics cards need less.
export interface Quality {
  name: string;
  /** Size of the picture before it is stretched to the screen. */
  scale: number;
  /** Smooth edges: samples per pixel. */
  samples: number;
  /** Size of the shadow maps. 0: no shadows. */
  shadows: number;
  softShadows: boolean;
  bloom: boolean;
}
export const QUALITIES: Quality[] = [
  { name: 'Low', scale: 0.75, samples: 0, shadows: 1024, softShadows: false, bloom: false },
  { name: 'Medium', scale: 1, samples: 2, shadows: 1024, softShadows: true, bloom: true },
  { name: 'High', scale: 1, samples: 4, shadows: 2048, softShadows: true, bloom: true },
];
/** What is used now. Its values can be changed one by one. */
export const quality: Quality = { ...QUALITIES[2] };
let level = 2;

/** Remembers the quality of now. Gives back a function that brings it back. */
export const keepQuality = () => { const l = level, was = { ...quality }; return () => { level = l; Object.assign(quality, was); }; };

export class QualitySettings {
  static get names() { return QUALITIES.map(q => q.name); }
  static GetQualityLevel() { return level; }
  static SetQualityLevel(n: number) { level = Math.max(0, Math.min(QUALITIES.length - 1, n)); Object.assign(quality, QUALITIES[level]); }
  static get antiAliasing() { return quality.samples; }
  static set antiAliasing(n: number) { quality.samples = Math.max(0, n); }
}
