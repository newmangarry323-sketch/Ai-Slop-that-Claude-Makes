// Turns a sound recipe into sound: a wave, bent and filtered, that swells and dies away.

/** Everything a sound is made of. Times are in seconds, pitches in half steps of a piano. */
export interface Recipe {
  /** 0 sine, 1 square, 2 triangle, 3 saw, 4 noise. */
  wave: number;
  /** How high it is, in Hz. For noise: how fine. */
  tone: number;
  /** Goes up or down by this much, over this time. 0: over the whole sound. */
  slide: number; slideTime: number;
  /** From this moment on it is this much higher or lower. */
  jump: number; jumpTime: number;
  vibrato: number; vibratoSpeed: number;
  /** For the square wave: how much of it is up. */
  duty: number;
  /** Two more waves that are slightly off. */
  thick: number;
  /** Hiss that is mixed in. */
  noise: number;
  attack: number; hold: number; decay: number;
  /** Extra loud at the start. */
  punch: number;
  /** Takes away what is higher; moves to lowPassEnd (0: stays). */
  lowPass: number; lowPassEnd: number; resonance: number;
  /** Takes away what is lower. */
  highPass: number;
  /** Sounds like a throat. The vowels go from 0 (u) over o, a, e to 4 (i). */
  voice: number; vowel: number; vowelEnd: number;
  /** Gets louder and quieter this many times per second: growling, engines. */
  tremolo: number; tremoloSpeed: number;
  /** Rougher, like an old game. */
  crush: number;
  echo: number; echoTime: number;
  volume: number;
  /** Can be repeated without a gap. There is no attack and decay then. */
  seamless: boolean;
  seed: number;
}

export const RATE = 44100;
const LONGEST = 10, clamp = (x: number, a: number, b: number) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : x === Infinity ? b : a;
/** Deep, middle and high peak of a throat saying u, o, a, e, i. */
const VOWELS = [[330, 700, 2500], [480, 850, 2600], [720, 1150, 2650], [450, 1850, 2600], [300, 2250, 3000]];

/** A filter that can move while it runs. */
class Filter {
  private a = 0; private b = 0; private g = 0; private k = 1; private a1 = 0; private a2 = 0; private a3 = 0; low = 0; band = 0; high = 0;
  set(hz: number, sharp: number) { this.g = Math.tan(Math.PI * clamp(hz, 10, RATE * 0.45) / RATE); this.k = 2 - 1.92 * clamp(sharp, 0, 1); this.a1 = 1 / (1 + this.g * (this.g + this.k)); this.a2 = this.g * this.a1; this.a3 = this.g * this.a2; }
  run(x: number) { const c = x - this.b, v1 = this.a1 * this.a + this.a2 * c, v2 = this.b + this.a2 * this.a + this.a3 * c; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.low = v2; this.band = v1 * this.k; this.high = x - this.k * v1 - v2; }
}
/** Rounds off the jump in a square or saw wave a little; otherwise high notes would whistle. */
const soften = (t: number, d: number) => t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0;
function wave(kind: number, p: number, d: number, duty: number): number {
  switch (kind) {
    case 0: return Math.sin(2 * Math.PI * p);
    case 1: return (p < duty ? 1 : -1) + soften(p, d) - soften((p - duty + 1) % 1, d) - (2 * duty - 1);
    case 2: return 1 - 4 * Math.abs(p - 0.5);
    default: return 2 * p - 1 - soften(p, d);
  }
}

const parts = (r: Recipe) => {
  const attack = clamp(r.attack, 0, LONGEST), hold = clamp(r.hold, 0, LONGEST), decay = clamp(r.decay, 0, LONGEST), length = clamp(attack + hold + decay, 0.01, LONGEST), echo = r.seamless ? 0 : clamp(r.echo, 0, 1), gap = clamp(r.echoTime, 0.01, 1);
  return { attack, hold, decay, length, echo, gap, tail: echo > 0 ? Math.min(2, gap * Math.ceil(Math.log(0.03) / Math.log(echo * 0.7))) : 0 };
};
/** In seconds, with its echo. */
export const lengthOf = (r: Recipe) => { const { length, tail } = parts(r); return Math.round((length + tail) * RATE) / RATE; };

export function render(r: Recipe): Float32Array<ArrayBuffer> {
  const { attack, hold, decay, length, echo, gap, tail } = parts(r), n = Math.round(length * RATE), out = new Float32Array(Math.round((length + tail) * RATE)), seam = r.seamless ? Math.floor(Math.min(n / 3, RATE / 3)) : 0, extra = new Float32Array(seam);
  const kind = clamp(Math.round(r.wave), 0, 4), tone = clamp(r.tone, 1, 20000), slide = clamp(r.slide, -120, 120), slideTime = clamp(r.slideTime, 0, LONGEST), jump = clamp(r.jump, -60, 60), vibrato = clamp(r.vibrato, 0, 36), duty = clamp(r.duty, 0.03, 0.97), thick = clamp(r.thick, 0, 1), hiss = clamp(r.noise, 0, 1), punch = clamp(r.punch, 0, 1);
  const lowA = clamp(r.lowPass, 20, 20000), lowB = r.lowPassEnd > 0 ? clamp(r.lowPassEnd, 20, 20000) : lowA, useLow = lowA < 19999 || lowB < 19999, useHigh = r.highPass > 10, voice = clamp(r.voice, 0, 1), vowelA = clamp(r.vowel, 0, 4), vowelB = clamp(r.vowelEnd, 0, 4), tremolo = clamp(r.tremolo, 0, 1), crush = clamp(r.crush, 0, 1), steps = 2 ** (15 - 13 * crush), every = 1 + Math.round(crush * 14);
  let seed = (Math.trunc(clamp(r.seed, 0, 1e9)) * 2654435761 + 1) >>> 0 || 1; const random = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2147483648 - 1; };
  const low = new Filter(), high = new Filter(), throat = [new Filter(), new Filter(), new Filter()]; if (useHigh) high.set(r.highPass, 0.3);
  let p1 = 0, p2 = 0.33, p3 = 0.71, still = random(), kept = 0;
  for (let i = 0; i < n + seam; i++) {
    const t = i / RATE, part = Math.min(1, t / length);
    if (i % 32 === 0) { if (useLow) low.set(lowA * (lowB / lowA) ** part, r.resonance); if (voice) { const v = Math.min(3.999, vowelA + (vowelB - vowelA) * part), a = VOWELS[Math.floor(v)], b = VOWELS[Math.floor(v) + 1]; throat.forEach((f, k) => f.set(a[k] + (b[k] - a[k]) * (v % 1), 0.9)); } }
    let up = slide * (slideTime ? Math.min(1, t / slideTime) : part); if (jump && t >= r.jumpTime) up += jump; if (vibrato) up += vibrato * Math.sin(2 * Math.PI * r.vibratoSpeed * t);
    const f = Math.min(20000, tone * 2 ** (up / 12)), d = f / RATE; p1 += d; let x: number;
    if (kind === 4) { if (p1 >= 1) { p1 %= 1; still = random(); } x = still; }
    else { p1 %= 1; x = wave(kind, p1, d, duty); if (thick) { p2 = (p2 + d * (1 + 0.011 * thick)) % 1; p3 = (p3 + d * (1 - 0.013 * thick)) % 1; x = (x + thick * (wave(kind, p2, d, duty) + wave(kind, p3, d, duty))) / (1 + 2 * thick); } }
    if (hiss) x = x * (1 - hiss) + random() * hiss;
    if (voice) { let y = 0; throat.forEach((f, k) => { f.run(x); y += f.band * [3, 2.2, 0.9][k]; }); x = x * (1 - voice) + y * voice; }
    if (useLow) { low.run(x); x = low.low; } if (useHigh) { high.run(x); x = high.high; }
    if (tremolo) x *= 1 - tremolo * (0.5 + 0.5 * Math.sin(2 * Math.PI * r.tremoloSpeed * t));
    if (!seam) { const s = t - attack; let e = s < 0 ? t / attack : s < hold || !decay ? 1 : (1 - Math.min(1, (s - hold) / decay)) ** 2; if (punch && s >= 0) e *= 1 + 2 * punch * Math.exp(-s * 35); x *= e * Math.min(1, (n - 1 - i) / 60); }
    if (crush) { if (i % every === 0) kept = Math.round(x * steps) / steps; x = kept; }
    if (!Number.isFinite(x)) x = 0; if (i < n) out[i] = x; else extra[i - n] = x;
  }
  for (let i = 0; i < seam; i++) { const a = i / seam * Math.PI / 2; out[i] = out[i] * Math.sin(a) + extra[i] * Math.cos(a); }
  if (echo) for (let i = Math.round(gap * RATE), d = i; i < out.length; i++) out[i] += out[i - d] * echo * 0.7;
  let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x)); const k = peak > 1e-5 ? 0.95 * clamp(r.volume, 0, 1) / peak : 0; for (let i = 0; i < out.length; i++) out[i] *= k; return out;
}

/** Starting points. `rnd` gives numbers from 0 to 1, so that each one is a little different. */
export const PRESETS: Record<string, (rnd: () => number) => Partial<Recipe>> = {
  Pickup: r => ({ wave: 1, tone: 500 + r() * 500, jump: 5 + Math.round(r() * 7), jumpTime: 0.06 + r() * 0.04, attack: 0, hold: 0.06, decay: 0.25 + r() * 0.1, punch: 0.4, duty: 0.3 + r() * 0.2 }),
  Laser: r => ({ wave: r() < 0.5 ? 1 : 3, tone: 900 + r() * 900, slide: -24 - r() * 20, attack: 0, hold: 0.05, decay: 0.15 + r() * 0.15, duty: 0.2 + r() * 0.3, highPass: 150 }),
  Explosion: r => ({ wave: 4, tone: 3000 + r() * 4000, slide: -30, noise: 0.2, attack: 0, hold: 0.12, decay: 0.8 + r() * 0.6, punch: 0.8, lowPass: 3000 + r() * 2000, lowPassEnd: 120, echo: 0.35, echoTime: 0.11 }),
  Shot: r => ({ wave: 4, tone: 14000, attack: 0, hold: 0.015, decay: 0.22 + r() * 0.1, punch: 1, lowPass: 7000, lowPassEnd: 300 + r() * 200, highPass: 60, echo: 0.3, echoTime: 0.07 + r() * 0.03 }),
  PowerUp: r => ({ wave: 1, tone: 260 + r() * 160, slide: 12 + r() * 14, vibrato: 0.4 * r(), vibratoSpeed: 9, attack: 0.01, hold: 0.2, decay: 0.35, duty: 0.4 }),
  Hit: r => ({ wave: 3, tone: 190 + r() * 120, slide: -20, noise: 0.45, attack: 0, hold: 0.03, decay: 0.12 + r() * 0.06, punch: 0.6, lowPass: 3000 }),
  Jump: r => ({ wave: 1, tone: 220 + r() * 160, slide: 10 + r() * 8, attack: 0, hold: 0.08, decay: 0.16, duty: 0.25 + r() * 0.25, lowPass: 5000 }),
  Click: r => ({ wave: 2, tone: 900 + r() * 500, slide: -12, attack: 0, hold: 0.008, decay: 0.045 }),
  Step: r => ({ wave: 4, tone: 9000, attack: 0.004, hold: 0.01, decay: 0.09, lowPass: 700 + r() * 700, lowPassEnd: 200, variation: 2 }),
  Growl: r => ({ wave: 3, tone: 70 + r() * 30, slide: -6, thick: 0.8, noise: 0.12, vibrato: 0.6, vibratoSpeed: 5, tremolo: 0.55, tremoloSpeed: 26 + r() * 8, voice: 0.85, vowel: 0.6 + r(), vowelEnd: 2, attack: 0.12, hold: 0.45, decay: 0.5, lowPass: 3500, variation: 2 }),
  Wind: r => ({ wave: 4, tone: 16000, attack: 0, hold: 4, decay: 0, lowPass: 420 + r() * 200, resonance: 0.55, tremolo: 0.45, tremoloSpeed: 0.25, seamless: true, volume: 0.5 }),
};
