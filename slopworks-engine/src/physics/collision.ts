// What scripts are told when things touch, or when a ray hits something.
import type { GameObject, Transform } from '../core/index';
import { Vector3, Vector3Int } from '../math/index';
import type { CharacterController } from './character';
import type { Collider } from './collider';
import type { Rigidbody } from './rigidbody';

/** One of the places where two things touch. */
export class ContactPoint {
  point = new Vector3(0, 0, 0);
  /** Straight away from the other thing. */
  normal = new Vector3(0, 0, 0);
  /** Less than 0: they overlap by that much. */
  separation = 0;
  impulse = new Vector3(0, 0, 0);
  constructor(readonly thisCollider: Collider, readonly otherCollider: Collider) { }
  $clone() { return this; }
}
/** `OnCollisionEnter(Collision c)`: everything about it is seen from the script's own object. */
export class Collision {
  /** How fast the other thing moves, seen from this one. */
  readonly relativeVelocity = new Vector3(0, 0, 0);
  /** All pushes together. Heavier and faster things give more. */
  readonly impulse = new Vector3(0, 0, 0);
  readonly contacts: ContactPoint[] = [];
  constructor(readonly collider: Collider) { }
  get rigidbody(): Rigidbody | null { return this.collider.attachedRigidbody; }
  get gameObject(): GameObject { return (this.rigidbody ?? this.collider).gameObject; }
  get transform(): Transform { return this.gameObject.transform; }
  get contactCount() { return this.contacts.length; }
  GetContact(i: number) { return this.contacts[i]; }
}
/** What a character bumped into. */
export class ControllerColliderHit {
  point = new Vector3(0, 0, 0); normal = new Vector3(0, 0, 0); moveDirection = new Vector3(0, 0, 0); moveLength = 0;
  constructor(readonly controller: CharacterController, readonly collider: Collider) { }
  get rigidbody() { return this.collider.attachedRigidbody; }
  get gameObject() { return this.collider.gameObject; }
  get transform() { return this.collider.transform; }
}
/** What a ray hit. */
export class RaycastHit {
  point = new Vector3(0, 0, 0); normal = new Vector3(0, 0, 0); distance = 0; collider: Collider | null = null;
  /** Which triangle of a mesh, or -1. */
  triangleIndex = -1;
  /** Which block of a block world. */
  block = new Vector3Int(0, 0, 0);
  get rigidbody(): Rigidbody | null { return this.collider ? this.collider.attachedRigidbody : null; }
  /** The object of the Rigidbody, if there is one; otherwise that of the collider. */
  get transform(): Transform | null { return this.collider ? (this.rigidbody ?? this.collider).transform : null; }
  $clone() { const h = new RaycastHit(); h.point = this.point.$clone(); h.normal = this.normal.$clone(); h.distance = this.distance; h.collider = this.collider; h.triangleIndex = this.triangleIndex; h.block = this.block.$clone(); return h; }
}
