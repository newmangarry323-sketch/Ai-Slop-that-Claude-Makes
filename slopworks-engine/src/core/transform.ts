// Where an object is, how it is turned and how large it is, and which object it hangs on.
import { fail, IndexOutOfRangeException, InvalidOperationException } from '../csharp/lib/exceptions';
import { mat4, type Mat4, Matrix4x4, Quaternion, Vector3 } from '../math/index';
import { Component } from './component';
import { state } from './object';

const local: Mat4 = new Float64Array(16);
/** `Space` in scripts. */
export const Space = { World: 0, Self: 1 } as const;

export class Transform extends Component {
  // All relative to the parent.
  _p = new Vector3(0, 0, 0);
  _q = Quaternion.identity;
  _s = new Vector3(1, 1, 1);
  /** The angles as they were typed in. A rotation can be written in more than one way, and people want theirs back. */
  private angles: Vector3 | null = null;
  _parent: Transform | null = null;
  _kids: Transform[] = [];
  private readonly world: Mat4 = mat4.identity();
  /** The world matrix has to be worked out again. If so, that is true for everything below it as well. */
  private stale = true;
  /** Goes up with every move, so that others can see whether something changed. Read `_matrix` first. */
  _version = 0;
  hasChanged = true;
  /** Parts of physics that want to know when it moves. */
  _watch: { _onMove(): void }[] | null = null;

  /** From this object's space to the world's. */
  get _matrix(): Mat4 {
    if (!this.stale) return this.world;
    if (this._parent) mat4.multiply(this._parent._matrix, mat4.trs(this._p, this._q, this._s, local), this.world); else mat4.trs(this._p, this._q, this._s, this.world);
    this.stale = false;
    return this.world;
  }
  _moved() {
    if (this._watch) for (const w of this._watch) w._onMove();
    if (this.stale) return;
    this.stale = true; this.hasChanged = true; this._version++;
    for (const k of this._kids) k._moved();
  }

  // --- in the world ---------------------------------------------------------------------

  get position(): Vector3 { const m = this._live()._matrix; return new Vector3(m[12], m[13], m[14]); }
  set position(v: Vector3) { this.localPosition = this._live()._parent ? mat4.transformPoint(mat4.invert(this._parent!._matrix), v) : v; }
  get rotation(): Quaternion { this._live(); return this._parent ? Quaternion.op_Multiply(this._parent.rotation, this._q) as Quaternion : this._q.$clone(); }
  set rotation(q: Quaternion) { this.localRotation = this._live()._parent ? Quaternion.op_Multiply(Quaternion.Inverse(this._parent!.rotation), q) as Quaternion : q; }
  get eulerAngles(): Vector3 { return this._parent ? this.rotation.eulerAngles : this.localEulerAngles; }
  set eulerAngles(v: Vector3) { if (this._parent) this.rotation = Quaternion.Euler(v); else this.localEulerAngles = v; }
  /** Size in the world. Only an estimate when a turned object hangs on a stretched one. */
  get lossyScale(): Vector3 {
    const m = this._matrix, r = mat4.trs(Vector3.zero, this.rotation, Vector3.one), axis = (i: number) => m[i] * r[i] + m[i + 1] * r[i + 1] + m[i + 2] * r[i + 2];
    return new Vector3(axis(0), axis(4), axis(8));
  }

  // --- relative to the parent --------------------------------------------------------------

  get localPosition(): Vector3 { return this._live()._p.$clone(); }
  set localPosition(v: Vector3) { if (!Number.isFinite(v.x + v.y + v.z)) this.refuse('position', v); this._live()._p.Set(v.x, v.y, v.z); this._moved(); }
  get localRotation(): Quaternion { return this._live()._q.$clone(); }
  set localRotation(q: Quaternion) { const n = q.normalized; if (!Number.isFinite(n.w)) this.refuse('rotation', q); this._live()._q = n; this.angles = null; this._moved(); }
  get localEulerAngles(): Vector3 { const a = this.angles ?? this._live()._q.eulerAngles, turn = (x: number) => x < 0 || x >= 360 ? x - Math.floor(x / 360) * 360 : x; return new Vector3(turn(a.x), turn(a.y), turn(a.z)); }
  set localEulerAngles(v: Vector3) { this.localRotation = Quaternion.Euler(v); this.angles = v.$clone(); }
  get localScale(): Vector3 { return this._live()._s.$clone(); }
  set localScale(v: Vector3) { if (!Number.isFinite(v.x + v.y + v.z)) this.refuse('scale', v); this._live()._s.Set(v.x, v.y, v.z); this._moved(); }
  /** For saving: the angles as typed. */
  get _angles(): Vector3 { return this.angles ?? this._q.eulerAngles; }
  private refuse(what: string, v: { ToString(): string }): never { return fail(InvalidOperationException, `The ${what} of '${this.name}' can't be ${v.ToString()}. Look for a division by zero in the calculation.`); }

  /** For files: sets only what is given, and doesn't tell anyone. */
  _set(p?: number[], angles?: number[], s?: number[]) {
    if (p) this._p.Set(p[0], p[1], p[2]);
    if (angles) { this.angles = new Vector3(angles[0], angles[1], angles[2]); this._q = Quaternion.Euler(this.angles); }
    if (s) this._s.Set(s[0], s[1], s[2]);
    this._moved();
  }
  /** For physics: a place in the world. */
  _put(x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number) {
    if (this._parent) { this.position = new Vector3(x, y, z); this.rotation = new Quaternion(qx, qy, qz, qw); return; }
    this._p.Set(x, y, z); this._q = new Quaternion(qx, qy, qz, qw); this.angles = null; this._moved();
  }
  _copyFrom(t: Transform) { this._p = t._p.$clone(); this._q = t._q.$clone(); this._s = t._s.$clone(); this.angles = t.angles && t.angles.$clone(); this._moved(); }

  // --- directions -----------------------------------------------------------------------------

  get forward(): Vector3 { return this.turned(0, 0, 1); }
  set forward(v: Vector3) { this.rotation = Quaternion.LookRotation(v); }
  get right(): Vector3 { return this.turned(1, 0, 0); }
  set right(v: Vector3) { this.rotation = Quaternion.FromToRotation(Vector3.right, v); }
  get up(): Vector3 { return this.turned(0, 1, 0); }
  set up(v: Vector3) { this.rotation = Quaternion.FromToRotation(Vector3.up, v); }
  private turned(x: number, y: number, z: number) { return Quaternion.op_Multiply(this.rotation, new Vector3(x, y, z)) as Vector3; }

  /** What `TransformPoint` does with a point, as a matrix. */
  get localToWorldMatrix(): Matrix4x4 { return new Matrix4x4(this._live()._matrix.slice()); }
  get worldToLocalMatrix(): Matrix4x4 { return new Matrix4x4(mat4.invert(this._live()._matrix)); }
  TransformPoint(p: Vector3) { return mat4.transformPoint(this._live()._matrix, p); }
  InverseTransformPoint(p: Vector3) { return mat4.transformPoint(mat4.invert(this._live()._matrix), p); }
  TransformVector(v: Vector3) { return mat4.transformVector(this._live()._matrix, v); }
  InverseTransformVector(v: Vector3) { return mat4.transformVector(mat4.invert(this._live()._matrix), v); }
  TransformDirection(v: Vector3) { return Quaternion.op_Multiply(this.rotation, v) as Vector3; }
  InverseTransformDirection(v: Vector3) { return Quaternion.op_Multiply(Quaternion.Inverse(this.rotation), v) as Vector3; }

  // --- moving ------------------------------------------------------------------------------------

  /** `Translate(move)`, `Translate(x, y, z)`, both with a Space or another object as last value. */
  Translate(a: Vector3 | number, b: number | Transform = 1, c = 0, space: number | Transform = 1) {
    const v = typeof a === 'number' ? new Vector3(a, b as number, c) : a, to = typeof a === 'number' ? space : b;
    this.position = Vector3.op_Addition(this.position, typeof to !== 'number' ? to.TransformDirection(v) : to === Space.Self ? this.TransformDirection(v) : v);
  }
  /** `Rotate(angles)`, `Rotate(x, y, z)`, both with a Space as last value. */
  Rotate(a: Vector3 | number, b = 1, c = 0, space = 1) {
    const q = Quaternion.Euler(typeof a === 'number' ? new Vector3(a, b, c) : a);
    if ((typeof a === 'number' ? space : b) === Space.Self) this.localRotation = Quaternion.op_Multiply(this._q, q) as Quaternion; else this.rotation = Quaternion.op_Multiply(q, this.rotation) as Quaternion;
  }
  /** `Rotate(axis, angle)` */
  RotateAxis(axis: Vector3, angle: number, space = 1) {
    const q = Quaternion.AngleAxis(angle, axis);
    if (space === Space.Self) this.localRotation = Quaternion.op_Multiply(this._q, q) as Quaternion; else this.rotation = Quaternion.op_Multiply(q, this.rotation) as Quaternion;
  }
  RotateAround(point: Vector3, axis: Vector3, angle: number) {
    const q = Quaternion.AngleAxis(angle, axis);
    this.position = Vector3.op_Addition(point, Quaternion.op_Multiply(q, Vector3.op_Subtraction(this.position, point)) as Vector3);
    this.rotation = Quaternion.op_Multiply(q, this.rotation) as Quaternion;
  }
  LookAt(target: Vector3 | Transform, up: Vector3 = Vector3.up) {
    const d = Vector3.op_Subtraction(target instanceof Transform ? target.position : target, this.position);
    if (d.sqrMagnitude > 1e-12) this.rotation = Quaternion.LookRotation(d, up);
  }
  SetPositionAndRotation(p: Vector3, q: Quaternion) { this.position = p; this.rotation = q; }
  SetLocalPositionAndRotation(p: Vector3, q: Quaternion) { this.localPosition = p; this.localRotation = q; }

  // --- the tree --------------------------------------------------------------------------------------

  get parent(): Transform | null { return this._live()._parent; }
  set parent(t: Transform | null) { this.SetParent(t); }
  get root(): Transform { let t: Transform = this._live(); while (t._parent) t = t._parent; return t; }
  get childCount() { return this._live()._kids.length; }
  GetChild(i: number): Transform { const k = this._live()._kids[i]; if (!k) fail(IndexOutOfRangeException, `Transform child out of bounds: '${this.name}' has ${this._kids.length} children, so there is no number ${i}.`); return k; }
  SetParent(to: Transform | null, worldPositionStays = true) {
    if (to && to._dead) to = null;
    if (to === this._live()._parent) return;
    for (let t = to; t; t = t._parent) if (t === this) fail(InvalidOperationException, `'${this.name}' can't be put inside itself.`);
    const p = this.position, q = this.rotation, s = this.lossyScale;
    this._place(to);
    if (!worldPositionStays) return;
    this.position = p; this.rotation = q;
    const above = to ? to.lossyScale : Vector3.one;
    this.localScale = new Vector3(s.x / (above.x || 1), s.y / (above.y || 1), s.z / (above.z || 1));
  }
  /** Hangs this object somewhere else in the tree. Its own numbers stay the same, so it may jump in the world. */
  _place(to: Transform | null, index = Infinity) {
    const go = this._go, scene = to ? to._go._scene : go._scene;
    if (this._parent) this._parent._kids.splice(this._parent._kids.indexOf(this), 1); else go._scene?._unroot(go);
    this._parent = to;
    if (to) to._kids.splice(index, 0, this); else scene?._root(go, index);
    this.stale = false; this._moved();
    go._enter(scene);
    state.engine.life.update(go);
  }
  GetSiblingIndex() { return this._live()._parent ? this._parent!._kids.indexOf(this) : Math.max(0, this._go._scene?.roots.indexOf(this._go) ?? 0); }
  SetSiblingIndex(i: number) {
    const list: unknown[] = this._live()._parent ? this._parent!._kids : this._go._scene?.roots ?? [], me = this._parent ? this : this._go, at = list.indexOf(me);
    if (at < 0) return; list.splice(at, 1); list.splice(Math.max(0, Math.min(i, list.length)), 0, me);
  }
  SetAsFirstSibling() { this.SetSiblingIndex(0); }
  SetAsLastSibling() { this.SetSiblingIndex(Infinity); }
  DetachChildren() { for (const k of [...this._live()._kids]) k.SetParent(null); }
  IsChildOf(t: Transform) { for (let x: Transform | null = this; x; x = x._parent) if (x === t) return true; return false; }
  /** By name or path: `Find("Arm/Hand")`. Looks at direct children only, for each part of the path. */
  Find(path: string): Transform | null {
    let t: Transform | undefined = this._live();
    for (const part of path.split('/')) { t = part === '..' ? t._parent ?? undefined : t._kids.find(k => k._go._name === part); if (!t) return null; }
    return t;
  }
  /** `foreach (Transform child in transform)` */
  [Symbol.iterator]() { return [...this._live()._kids][Symbol.iterator](); }
}
