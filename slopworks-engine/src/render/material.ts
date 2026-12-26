// What a surface looks like.
import { Color, Vector2 } from '../math/index';
import { copyValues, describe, EngineObject, F, state } from '../core/index';
import type { Texture2D } from './texture';

export const MODES = ['Opaque', 'Cutout', 'Transparent', 'Additive'];
export class Shader extends EngineObject {
  constructor(name = 'Standard') { super(); this._name = name; }
  /** There is one shader with switches. These are Unity's names for some positions of those switches. */
  static Find(name: string): Shader | null { return /^(Standard|Universal Render Pipeline\/Lit|Unlit\/(Color|Texture|Transparent|Transparent Cutout)|Universal Render Pipeline\/Unlit|Sprites\/Default|Particles\/.+|Legacy Shaders\/.+)$/.test(name) ? new Shader(name) : null; }
}

/** Materials with the same number can be drawn together. */
const keys = new Map<string, number>();
const linear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export const toLinear = linear;

export class Material extends EngineObject {
  /** Opaque: solid. Cutout: with holes where the picture is see-through. Transparent: like glass. Additive: adds light, for fire and lasers. */
  mode = 0;
  color = new Color(1, 1, 1, 1);
  mainTexture: Texture2D | null = null;
  mainTextureScale = new Vector2(1, 1);
  mainTextureOffset = new Vector2(0, 0);
  metallic = 0;
  smoothness = 0.3;
  normalMap: Texture2D | null = null;
  normalStrength = 1;
  emission = new Color(0, 0, 0, 1);
  emissionIntensity = 1;
  emissionMap: Texture2D | null = null;
  cutoff = 0.5;
  /** Ignores all light: shows exactly its colour. */
  unlit = false;
  doubleSided = false;
  private last: unknown[] = [];
  private key = 0;
  /** For painter.ts: the values as the shader wants them, renewed once per picture. */
  readonly _values = new Float32Array(16);
  private stamp = -1;

  constructor(from: Material | Shader | null = null) {
    super(); this._name = 'New Material'; if (from instanceof Material) { copyValues(from, this); this._name = from._name; }
    if (from instanceof Shader) this.shader = from;
  }
  get shader(): Shader { return new Shader(this.unlit ? 'Unlit/Texture' : 'Standard'); }
  set shader(s: Shader | null) { const n = s?.name ?? ''; this.unlit = /Unlit|Sprites|Particles/.test(n); if (/Transparent$|Sprites|Fade|Particles/.test(n)) this.mode = 2; if (/Cutout/.test(n)) this.mode = 1; if (/Additive/.test(n)) this.mode = 3; }

  _batch(): number {
    const l = this.last, now = [this.mode, this.mainTexture, this.normalMap, this.emissionMap, this.unlit, this.doubleSided, this.mode === 1 ? this.cutoff : 0, this.normalMap ? this.normalStrength : 0];
    if (l.length && now.every((x, i) => x === l[i])) return this.key;
    this.last = now; const k = now.map(x => x instanceof EngineObject ? x.GetInstanceID() : x).join(); let n = keys.get(k); if (n === undefined) keys.set(k, n = keys.size + 1); return this.key = n;
  }
  _update(stamp: number): Float32Array {
    if (this.stamp === stamp) return this._values; this.stamp = stamp;
    const v = this._values, c = this.color, e = this.emission, i = this.emissionIntensity, s = this.mainTextureScale, o = this.mainTextureOffset;
    v[0] = linear(c.r); v[1] = linear(c.g); v[2] = linear(c.b); v[3] = c.a; v[4] = linear(e.r) * i; v[5] = linear(e.g) * i; v[6] = linear(e.b) * i; v[7] = this.metallic; v[8] = s.x; v[9] = s.y; v[10] = o.x; v[11] = o.y; v[12] = this.smoothness; return v;
  }
  override _copy() { return new Material(this); }

  // The names Unity's own shaders use.
  SetColor(name: string, c: Color) { if (/^_(Base)?Color$|^_TintColor$/.test(name)) this.color = c.$clone(); else if (name === '_EmissionColor') this.emission = c.$clone(); else this.unknown(name); }
  GetColor(name: string) { return (name === '_EmissionColor' ? this.emission : this.color).$clone(); }
  SetFloat(name: string, v: number) { const k = NUMBERS[name]; if (k) (this as unknown as Record<string, number>)[k] = v; else this.unknown(name); }
  GetFloat(name: string): number { const k = NUMBERS[name]; return k ? (this as unknown as Record<string, number>)[k] : (this.unknown(name), 0); }
  SetTexture(name: string, t: Texture2D | null) { if (/^_(MainTex|BaseMap)$/.test(name)) this.mainTexture = t; else if (name === '_BumpMap') this.normalMap = t; else if (name === '_EmissionMap') this.emissionMap = t; else this.unknown(name); }
  GetTexture(name: string) { return name === '_BumpMap' ? this.normalMap : name === '_EmissionMap' ? this.emissionMap : this.mainTexture; }
  HasProperty(name: string) { return name in NUMBERS || /^_(Base)?(Color|Map)$|^_(MainTex|BumpMap|EmissionMap|EmissionColor)$/.test(name); }
  EnableKeyword(_: string) { } DisableKeyword(name: string) { if (name === '_EMISSION') this.emission = new Color(0, 0, 0, 1); }
  private unknown(name: string) { state.engine.warn(`Materials have no value called '${name}'. There are: _Color, _MainTex, _Metallic, _Smoothness, _EmissionColor, _EmissionMap, _BumpMap, _Cutoff.`, this); }
}
const NUMBERS: Record<string, string> = { _Metallic: 'metallic', _Smoothness: 'smoothness', _Glossiness: 'smoothness', _Cutoff: 'cutoff', _BumpScale: 'normalStrength', _EmissionIntensity: 'emissionIntensity' };

describe(Material, {
  name: 'Material', id: 'Material', cls: Material, fields: [
    F.enum('mode', 'RenderMode', MODES, { tooltip: 'Opaque is solid. Cutout has holes where the picture is see-through. Transparent is like glass. Additive adds light, for fire and lasers.' }),
    F.bool('unlit', { tooltip: 'Ignores all light and shows exactly its colour.' }), F.bool('doubleSided', { tooltip: 'Also visible from behind.' }),
    F.color('color', { header: 'Surface' }), F.ref('mainTexture', 'Texture2D'), F.vector2('mainTextureScale', { tooltip: 'How often the picture is repeated.' }), F.vector2('mainTextureOffset'),
    F.float('metallic', { range: [0, 1] }), F.float('smoothness', { range: [0, 1] }), F.ref('normalMap', 'Texture2D', { tooltip: 'A picture of small bumps.' }), F.float('normalStrength', { range: [0, 3] }), F.float('cutoff', { range: [0, 1], tooltip: 'For Cutout: more see-through than this becomes a hole.' }),
    F.color('emission', { header: 'Own light' }), F.float('emissionIntensity', { min: 0 }), F.ref('emissionMap', 'Texture2D'),
  ],
});
