// Plays sounds: how loud, from which side, and for how long.
import { Behaviour, type Engine, state, type System } from '../core/index';
import { Quaternion, Vector3 } from '../math/index';
import { Camera } from '../render/index';
import type { AudioClip } from './clip';

/** Something that is sounding. */
interface Voice { source: AudioSource | null; clip: AudioClip; /** Started by PlayOneShot or PlayClipAtPoint. */ single: boolean; at: Vector3; volume: number; /** Slightly different each time. */ tune: number; pos: number; loop: boolean; paused: boolean; nodes: Nodes | null }
interface Nodes { from: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; g: number; p: number; speed: number }
const MOST = 48;

export class AudioListener extends Behaviour {
  /** For all sounds together, from 0 to 1. */
  static volume = 1;
  static pause = false;
}

export class AudioSource extends Behaviour {
  clip: AudioClip | null = null;
  playOnAwake = true; loop = false; mute = false;
  volume = 1; pitch = 1;
  /** -1 left, 1 right. */
  panStereo = 0;
  /** 0: the same everywhere, like music. 1: comes from where the object is. */
  spatialBlend = 0;
  /** Up to here it has its full loudness, and from there on it gets quieter. */
  minDistance = 1; maxDistance = 500;
  /** 0 as in nature, 1 evenly. */
  rolloffMode = 0;
  _voice: Voice | null = null;
  private start = 0;

  override _attach() { if (state.engine.playing && this.playOnAwake && this.clip) this.Play(); }
  override _detach() { AudioSystem.now.silence(this); }
  private get system() { return AudioSystem.now; }
  private missing() { state.engine.warn(`The AudioSource of '${this.name}' has no clip, so there is nothing to play.`, this); }
  Play() { if (!this.clip) { this.missing(); return; } if (!this._on) return; this.system.stop(this._voice); this._voice = this.system.start({ source: this, clip: this.clip, single: false, at: Vector3.zero, volume: 1, pos: this.start }); this.start = 0; }
  Stop() { this.system.stop(this._voice); this._voice = null; this.start = 0; }
  Pause() { if (this._voice) this._voice.paused = true; }
  UnPause() { if (this._voice) this._voice.paused = false; }
  /** On top of what is playing already. */
  PlayOneShot(clip: AudioClip | null, volume = 1) { if (!clip) { this.missing(); return; } if (this._on) this.system.start({ source: this, clip, single: true, at: Vector3.zero, volume, pos: 0 }); }
  static PlayClipAtPoint(clip: AudioClip | null, at: Vector3, volume = 1) { if (!clip) { state.engine.warn('PlayClipAtPoint got no clip, so there is nothing to play.'); return; } AudioSystem.now.start({ source: null, clip, single: true, at: at.$clone(), volume, pos: 0 }); }
  get isPlaying() { return !!this._voice && !this._voice.paused; }
  /** In seconds from the start of the clip. */
  get time() { return this._voice?.pos ?? this.start; }
  set time(v: number) { v = Math.max(0, Number.isFinite(v) ? v : 0); if (this._voice) { this._voice.pos = v; this.system.restart(this._voice); } else this.start = v; }
}

export class AudioSystem implements System {
  static get now(): AudioSystem { return state.engine.part(AudioSystem); }
  /** The browser's sound system. All engines on a page share one, and there is none before the first click or key. */
  static context: AudioContext | null = null;
  private static out: GainNode | null = null; private static touched = false;
  readonly voices: Voice[] = [];
  private hushed = false;
  constructor(private readonly engine: Engine) { }

  /** Browsers only allow sound after somebody clicked or pressed a key. Before that, sounds pass silently. */
  static wake(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null; const seen = globalThis.navigator?.userActivation?.hasBeenActive ?? AudioSystem.touched; if (!seen) return null;
    if (!AudioSystem.context) { const c = AudioSystem.context = new AudioContext({ latencyHint: 'interactive' }), even = c.createDynamicsCompressor(), out = AudioSystem.out = c.createGain(); even.threshold.value = -10; even.knee.value = 8; even.ratio.value = 10; even.attack.value = 0.003; even.release.value = 0.2; out.connect(even).connect(c.destination); }
    return AudioSystem.context;
  }
  /** For browsers that can't say whether there was a click. */
  static clicked() { AudioSystem.touched = true; }
  /** Silence while the game is halted, or its page can't be seen. */
  hush(on: boolean) { this.hushed = on; const c = AudioSystem.context; if (c) if (on) void c.suspend(); else void c.resume(); }

  // --- voices --------------------------------------------------------------------------------

  start(v: Omit<Voice, 'tune' | 'loop' | 'paused' | 'nodes'>): Voice {
    const s = v.source, r = v.clip._variation, voice: Voice = { ...v, tune: r ? 2 ** ((Math.random() * 2 - 1) * r / 12) : 1, loop: !v.single && !!s?.loop, paused: false, nodes: null };
    if (this.voices.length >= MOST) { let worst: Voice | null = null, least = Infinity; for (const o of this.voices) { const g = o.single ? this.place(o).gain : o.loop ? Infinity : 10; if (g < least) { least = g; worst = o; } } this.stop(worst); }
    this.voices.push(voice); this.sound(voice); return voice;
  }
  stop(v: Voice | null) { if (!v) return; const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); this.cut(v); if (v.source?._voice === v) v.source._voice = null; }
  /** Everything that comes from a source. */
  silence(s: AudioSource) { for (const v of this.voices.filter(v => v.source === s)) this.stop(v); }
  restart(v: Voice) { this.cut(v); this.sound(v); }
  private cut(v: Voice) { const n = v.nodes; v.nodes = null; if (!n) return; const c = AudioSystem.context!; n.gain.gain.setTargetAtTime(0, c.currentTime, 0.008); n.from.stop(c.currentTime + 0.05); }
  /** Makes it audible, if there is a sound system and it is worth it. */
  private sound(v: Voice) {
    const c = AudioSystem.wake(); if (!c || c.state !== 'running' || v.nodes || v.paused || AudioListener.pause || v.pos >= v.clip.length && !v.loop) return; const { gain, pan } = this.place(v), speed = this.speed(v), from = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner();
    from.buffer = v.clip._buffer(c); from.loop = v.loop; from.playbackRate.value = speed; g.gain.value = gain; p.pan.value = pan; from.connect(g).connect(p).connect(AudioSystem.out!); from.start(0, v.pos % Math.max(0.001, v.clip.length)); v.nodes = { from, gain: g, pan: p, g: gain, p: pan, speed }; from.onended = () => { from.disconnect(); g.disconnect(); p.disconnect(); };
  }
  private speed(v: Voice) { return Math.max(0.02, Math.min(16, Math.abs(v.source?.pitch ?? 1) * v.tune)); }

  private ear() { const l = this.engine.scene.all(AudioListener)[0] ?? Camera.main; return l ? { at: l.transform.position, turn: l.transform.rotation } : { at: Vector3.zero, turn: Quaternion.identity }; }
  /** How loud it is for the listener, and from which side it comes: -1 left, 1 right. */
  place(v: Voice): { gain: number; pan: number } {
    const s = v.source; if (s?.mute) return { gain: 0, pan: 0 }; const blend = s ? Math.max(0, Math.min(1, s.spatialBlend)) : 1, loud = (s?.volume ?? 1) * v.volume; if (!blend) return { gain: loud, pan: s!.panStereo };
    const { at, turn } = this.ear(), to = Vector3.op_Subtraction(s ? s.transform.position : v.at, at), d = to.magnitude, min = Math.max(0.01, s?.minDistance ?? 1), max = Math.max(min + 0.01, s?.maxDistance ?? 500);
    const far = s?.rolloffMode ? 1 - (d - min) / (max - min) : min / Math.max(min, d) * Math.min(1, (max - d) / (max * 0.1)), right = Quaternion.op_Multiply(turn, Vector3.right) as Vector3;
    return { gain: loud * (1 - blend + blend * Math.max(0, Math.min(1, far))), pan: d > 1e-6 ? Vector3.Dot(right, to) / d * Math.min(1, d) * 0.85 * blend : 0 };
  }

  // --- every frame ----------------------------------------------------------------------------

  /** The scene goes away. Sounds of objects that stay go on. */
  end() { for (const v of this.voices.filter(v => !v.source)) this.stop(v); if (!this.engine.playing) this.reset(); }
  begin() { if (!this.engine.playing) for (const v of [...this.voices]) this.stop(v); }
  reset() { AudioListener.volume = 1; AudioListener.pause = false; }
  late() {
    const c = AudioSystem.wake(), dt = this.engine.clock.realDelta; if (c && c.state === 'suspended' && !this.hushed) void c.resume(); if (AudioSystem.out && c) { const g = AudioSystem.out.gain, to = Math.max(0, AudioListener.volume); if (Math.abs(g.value - to) > 1e-3) g.setTargetAtTime(to, c.currentTime, 0.02); }
    for (const v of [...this.voices]) {
      const s = v.source, still = v.paused || AudioListener.pause; if (!v.single && s) v.loop = s.loop;
      if (still) { this.cut(v); continue; } const speed = this.speed(v), length = v.clip.length; v.pos += dt * speed;
      if (v.pos >= length) { if (!v.loop) { v.nodes = null; this.stop(v); continue; } v.pos %= Math.max(0.001, length); } // it plays its last moments by itself
      if (!v.nodes) { if (v.loop || length - v.pos > 0.5) this.sound(v); continue; }
      const n = v.nodes, { gain, pan } = this.place(v), now = c!.currentTime; n.from.loop = v.loop; if (Math.abs(gain - n.g) > 0.002) { n.gain.gain.setTargetAtTime(gain, now, 0.02); n.g = gain; } if (Math.abs(pan - n.p) > 0.01) { n.pan.pan.setTargetAtTime(pan, now, 0.02); n.p = pan; } if (Math.abs(speed - n.speed) > 0.001) { n.from.playbackRate.setTargetAtTime(speed, now, 0.01); n.speed = speed; }
    }
  }

  // --- for the editor ----------------------------------------------------------------------------

  private static heard: AudioBufferSourceNode | null = null;
  /** Lets somebody hear a clip without playing the game. */
  static async preview(clip: AudioClip) { AudioSystem.quiet(); const c = AudioSystem.wake(); if (!c) return; await c.resume(); const n = AudioSystem.heard = c.createBufferSource(); n.buffer = clip._buffer(c); n.connect(AudioSystem.out!); n.start(); }
  static quiet() { try { AudioSystem.heard?.stop(); } catch { /* it had ended already */ } AudioSystem.heard = null; }
}
