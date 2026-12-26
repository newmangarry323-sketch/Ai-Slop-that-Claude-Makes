// Components that show something.
import { Bounds, Vector3 } from '../math/index';
import { Behaviour, Component, EngineObject, GameObject, state } from '../core/index';
import { Material } from './material';
import type { Mesh } from './mesh';
import { PRIMITIVES } from './primitives';
import type { Painter } from './painter';

export class MeshFilter extends Component {
  sharedMesh: Mesh | null = null;
  /** A mesh of the project is copied first, so that changes only show here. */
  get mesh(): Mesh | null { if (this.sharedMesh?._asset) { const n = this.sharedMesh.name; this.sharedMesh = EngineObject.Instantiate(this.sharedMesh); this.sharedMesh.name = n + ' (Instance)'; } return this.sharedMesh; }
  set mesh(m: Mesh | null) { this.sharedMesh = m; }
}

export class Renderer extends Behaviour {
  sharedMaterials: (Material | null)[] = [];
  /** 0 off, 1 on, 2 from both sides, 3 only the shadow. */
  shadowCastingMode = 1;
  receiveShadows = true;
  /** See-through things with a higher number are drawn later. */
  sortingOrder = 0;
  /** The middle of its box in the world, then half its size. */
  readonly _box = new Float64Array(6);
  /** Light of the block world where it is: from the sky, and from lamps. */
  _sky = 1; _lamp = 0;
  /** When it was last on screen, and whether scripts know. */
  _seen = -1; _shown = false;
  private readonly own = new Set<Material>();

  get sharedMaterial(): Material | null { return this.sharedMaterials[0] ?? null; }
  set sharedMaterial(m: Material | null) { this.sharedMaterials[0] = m; }
  /** Its own copy: changing it doesn't change other things with the same material. */
  get material(): Material | null { return this.unique(0); }
  set material(m: Material | null) { this.sharedMaterials[0] = m; }
  get materials(): (Material | null)[] { return this.sharedMaterials.map((_, i) => this.unique(i)); }
  set materials(m: (Material | null)[]) { this.sharedMaterials = [...m]; }
  private unique(i: number) { const m = this.sharedMaterials[i]; if (!m || this.own.has(m)) return m ?? null; const c = new Material(m); c._name = m._name.replace(/ \(Instance\)$/, '') + ' (Instance)'; this.own.add(c); this.sharedMaterials[i] = c; return c; }

  get bounds(): Bounds { this._measure(); const b = this._box; return new Bounds(new Vector3(b[0], b[1], b[2]), new Vector3(b[3] * 2, b[4] * 2, b[5] * 2)); }
  get isVisible() { return this._shown; }
  /** Fills in `_box`. False: there is nothing to show. */
  _measure(): boolean { const p = this._go._t._matrix; this._box.set([p[12], p[13], p[14], 0, 0, 0]); return false; }
}

export class MeshRenderer extends Renderer {
  _mesh: Mesh | null = null;
  private seen = [-1, -1];
  override _measure(): boolean {
    let f: MeshFilter | null = null; for (const c of this._go._components) if (c instanceof MeshFilter) { f = c; break; }
    const mesh = this._mesh = f?.sharedMesh && !f.sharedMesh._dead ? f.sharedMesh : null; if (!mesh || !mesh._index.length) return super._measure();
    const m = this._go._t._matrix, v = this._go._t._version, s = this.seen; if (s[0] === v && s[1] === mesh._version * 4e6 + mesh._parts[0].id) return true; s[0] = v; s[1] = mesh._version * 4e6 + mesh._parts[0].id;
    const { center: c, extents: e } = mesh._box, b = this._box;
    for (let i = 0; i < 3; i++) { b[i] = m[i] * c.x + m[i + 4] * c.y + m[i + 8] * c.z + m[i + 12]; b[i + 3] = Math.abs(m[i]) * e.x + Math.abs(m[i + 4]) * e.y + Math.abs(m[i + 8]) * e.z; }
    return true;
  }
}

/** For components that draw in their own way: the block world, particles. */
export class CustomRenderer extends Renderer {
  /** Once per picture, before anything is drawn. */
  _prepare(_: Painter) { }
  /** Solid things. */
  _drawSolid(_: Painter) { }
  /** Into the shadow map. */
  _drawShadow(_: Painter, _map: number) { }
  /** See-through things. `late`: after the other see-through things. */
  _drawClear(_: Painter, _late: boolean) { }
}

const COLLIDERS = ['SphereCollider', 'CapsuleCollider', 'CapsuleCollider', 'BoxCollider', 'MeshCollider', 'MeshCollider'];
/** `GameObject.CreatePrimitive(PrimitiveType.Cube)` */
GameObject.CreatePrimitive = (type: number) => {
  const e = state.engine, name = PRIMITIVES[type], g = new GameObject(name), get = (id: string) => e.project.get('builtin:' + id);
  g.AddComponent(MeshFilter)!.sharedMesh = get(name) as Mesh; g.AddComponent(MeshRenderer)!.sharedMaterials = [get('Default material') as Material];
  const C = e.kind(COLLIDERS[type]); if (C) g.AddComponent(C); return g;
};
