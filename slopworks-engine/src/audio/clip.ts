// Sounds: from files, from recipes, or made by scripts.
import { ArgumentException, fail } from '../csharp/lib/exceptions';
import { type AssetRecord, assetKind, describe, EngineObject, F, type Json, plainName, readFields, state } from '../core/index';
import { lengthOf, RATE, type Recipe, render } from './synth';

export class AudioClip extends EngineObject {
  channels = 1;
  /** How many numbers make up one second. */
  frequency = RATE;
  /** Goes up when the sound changed. */
  _version = 0;
  _data: Float32Array<ArrayBuffer>[] = [new Float32Array(1)];
  private made: { version: number; context: unknown; buffer: AudioBuffer } | null = null;

  static Create(name: string, samples: number, channels: number, frequency: number, _stream = false) {
    if (!(samples >= 1 && channels >= 1 && channels <= 2 && frequency >= 3000 && frequency <= 192000)) fail(ArgumentException, `A sound needs at least 1 sample, 1 or 2 channels, and a frequency between 3000 and 192000.`);
    const c = new AudioClip(); c._name = name; c.channels = channels; c.frequency = frequency; c._data = Array.from({ length: channels }, () => new Float32Array(samples)); return c;
  }
  get samples() { return this._samples()[0].length; }
  /** In seconds. */
  get length() { return this.samples / this.frequency; }
  _samples(): Float32Array<ArrayBuffer>[] { return this._data; }
  /** Numbers from -1 to 1. With two channels: left, right, left, right… */
  SetData(data: ArrayLike<number>, offset: number) { const d = this._samples(), n = this.channels; for (let i = 0; i < data.length; i++) { const at = Math.floor(i / n) + offset; if (at < d[0].length) d[i % n][at] = data[i]; } this._version++; return true; }
  GetData(data: number[], offset: number) { const d = this._samples(), n = this.channels; for (let i = 0; i < data.length; i++) data[i] = d[i % n][Math.floor(i / n) + offset] ?? 0; return true; }
  LoadAudioData() { this._samples(); return true; }
  /** How differently it sounds each time, in half steps. */
  get _variation() { return 0; }
  /** As the browser's sound system wants it. */
  _buffer(c: BaseAudioContext): AudioBuffer { let m = this.made; if (!m || m.version !== this._version || m.context !== c) { const d = this._samples(), b = c.createBuffer(d.length, d[0].length, this.frequency); d.forEach((x, i) => b.copyToChannel(x, i)); this.made = m = { version: this._version, context: c, buffer: b }; } return m.buffer; }
}

/** A sound that is made from numbers instead of a recording. */
export class SoundRecipe extends AudioClip implements Recipe {
  wave = 1; tone = 440; slide = 0; slideTime = 0; jump = 0; jumpTime = 0.1; vibrato = 0; vibratoSpeed = 6; duty = 0.5; thick = 0; noise = 0; attack = 0; hold = 0.1; decay = 0.2; punch = 0; lowPass = 20000; lowPassEnd = 0; resonance = 0; highPass = 0; voice = 0; vowel = 2; vowelEnd = 2; tremolo = 0; tremoloSpeed = 8; crush = 0; echo = 0; echoTime = 0.2; volume = 0.8; seamless = false; seed = 1;
  /** Each time it is played, it is up to this many half steps higher or lower. */
  variation = 0;
  private ready = false;
  override _samples() { if (!this.ready) { this.ready = true; this._data = [render(this)]; this.channels = 1; this.frequency = RATE; } return this._data; }
  override get length() { return this.ready ? super.length : lengthOf(this); }
  override get _variation() { return this.variation; }
  _changed() { this.ready = false; this._version++; }
}

const hz = { min: 20, max: 20000, widget: 'log' }, half = (tooltip: string) => ({ range: [-48, 48] as [number, number], tooltip });
describe(SoundRecipe, { name: 'SoundRecipe', id: 'SoundRecipe', cls: SoundRecipe, fields: [
  F.enum('wave', 'Wave', ['Sine', 'Square', 'Triangle', 'Saw', 'Noise'], { header: 'Tone' }), F.float('tone', { range: [20, 20000], widget: 'log', tooltip: 'How high it is, in Hz.' }), F.float('slide', half('How many half steps it goes up or down.')), F.float('slideTime', { range: [0, 2], tooltip: 'How long that takes. 0: the whole sound.' }), F.float('jump', half('Suddenly this much higher or lower.')), F.float('jumpTime', { range: [0, 1] }),
  F.float('vibrato', { range: [0, 12] }), F.float('vibratoSpeed', { range: [0, 40] }), F.float('duty', { range: [0.05, 0.95], tooltip: 'Changes how a square wave sounds.' }), F.float('thick', { range: [0, 1], tooltip: 'Two more waves that are slightly off.' }), F.float('noise', { range: [0, 1], tooltip: 'Hiss that is mixed in.' }),
  F.float('attack', { header: 'Loudness', range: [0, 2], tooltip: 'How long it takes to become loud.' }), F.float('hold', { range: [0, 4] }), F.float('decay', { range: [0, 4], tooltip: 'How long it takes to die away.' }), F.float('punch', { range: [0, 1], tooltip: 'Extra loud at the start.' }), F.float('volume', { range: [0, 1] }), F.float('tremolo', { range: [0, 1], tooltip: 'Gets louder and quieter all the time.' }), F.float('tremoloSpeed', { range: [0, 60] }),
  F.float('lowPass', { header: 'Filters', range: [hz.min, hz.max], widget: 'log', tooltip: 'Takes away what is higher than this.' }), F.float('lowPassEnd', { range: [0, hz.max], tooltip: 'Where that is at the end. 0: the same.' }), F.float('resonance', { range: [0, 1] }), F.float('highPass', { range: [0, 8000], tooltip: 'Takes away what is lower than this.' }),
  F.float('voice', { range: [0, 1], tooltip: 'Sounds like a throat.' }), F.float('vowel', { range: [0, 4], tooltip: 'From u over o, a and e to i.' }), F.float('vowelEnd', { range: [0, 4] }), F.float('crush', { header: 'Effects', range: [0, 1], tooltip: 'Rougher, like an old game.' }), F.float('echo', { range: [0, 1] }), F.float('echoTime', { range: [0.02, 1] }),
  F.bool('seamless', { tooltip: 'Can be repeated without a gap, for wind or engines.' }), F.float('variation', { range: [0, 12], tooltip: 'Each time, it is up to this many half steps higher or lower.' }), F.int('seed', { tooltip: 'Another number gives other noise.' }),
] });
assetKind({ type: 'AudioClip', ends: ['.sound'], lasting: true, load(r, _, known) { const s = new SoundRecipe(); known(s); try { readFields(s, JSON.parse(r.text || '{}') as Record<string, Json>); } catch { state.engine.warn(`'${r.path}' is damaged and can't be read.`); } } });

// Recordings. The browser unpacks them, before anything is loaded.
const unpacked = new WeakMap<AssetRecord, { bytes: Uint8Array; buffer: AudioBuffer }>();
assetKind({
  type: 'AudioClip', ends: ['.wav', '.mp3', '.ogg', '.m4a', '.flac'], lasting: true,
  async prepare(r) { if (!r.bytes || unpacked.get(r)?.bytes === r.bytes || typeof OfflineAudioContext === 'undefined') return; try { unpacked.set(r, { bytes: r.bytes, buffer: await new OfflineAudioContext(1, 1, RATE).decodeAudioData(r.bytes.slice().buffer as ArrayBuffer) }); } catch { state.engine.warn(`'${r.path}' isn't a sound that this browser can read. Try .wav or .mp3.`); } },
  load(r, _, known) { const c = new AudioClip(), b = unpacked.get(r)?.buffer; c._name = plainName(r.path); if (b) { c.channels = b.numberOfChannels; c.frequency = b.sampleRate; c._data = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i) as Float32Array<ArrayBuffer>); } known(c); },
});
