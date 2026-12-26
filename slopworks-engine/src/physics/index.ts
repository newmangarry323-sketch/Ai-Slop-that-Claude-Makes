// Physics: things that fall, bump into each other and can be asked about.
import { assetKind, component, describe, Engine, F, type Json, publish, readFields, state } from '../core/index';
import { CharacterController } from './character';
import { BoxCollider, CapsuleCollider, Collider, MeshCollider, SphereCollider } from './collider';
import { Collision, ContactPoint, ControllerColliderHit, RaycastHit } from './collision';
import { PhysicsMaterial } from './material';
import { Physics } from './physics';
import { surroundings } from '../render/index';
import { core, f64 } from '../wasm';
import { Rigidbody } from './rigidbody';
import { PhysicsWorld } from './world';

Engine.parts.push(PhysicsWorld);
// Particles fall and bounce too. They ask very often, so this skips everything that Physics.Raycast does for scripts.
surroundings.gravity = () => PhysicsWorld.now.gravity;
surroundings.hit = (x, y, z, dx, dy, dz, far) => { const w = PhysicsWorld.now; if (!core.ray(w.at, x, y, z, dx, dy, dz, far, ~4, 0)) return null; const F = f64(), h = core.hits(w.at) / 8; return { d: F[h + 1], x: F[h + 5], y: F[h + 6], z: F[h + 7] }; };
component(Rigidbody, {
  name: 'Rigidbody', menu: 'Physics/Rigidbody', single: true, doc: 'With this, the object falls and can be pushed.', fields: [
    F.float('mass', { min: 0.0001, tooltip: 'In kilograms.' }), F.float('linearDamping', { min: 0, tooltip: 'Slows down movement, like air does.' }), F.float('angularDamping', { min: 0, tooltip: 'Slows down turning.' }), F.bool('useGravity'),
    F.bool('isKinematic', { tooltip: 'Moves only when a script tells it to. Nothing can push it.' }), F.enum('interpolation', 'RigidbodyInterpolation', ['None', 'Interpolate'], { tooltip: 'Interpolate moves it smoothly at any frame rate.' }),
    F.int('constraints', { widget: 'constraints', tooltip: 'Directions it can’t move in or turn around.' }),
  ],
});
const COMMON = [F.bool('isTrigger', { tooltip: 'Things go through it, and scripts get OnTriggerEnter.' }), F.ref('sharedMaterial', 'PhysicsMaterial', { tooltip: 'How slippery and how bouncy.' })];
component(BoxCollider, { name: 'BoxCollider', menu: 'Physics/Box Collider', doc: 'A box that things bump into.', fields: [...COMMON, F.vector3('center'), F.vector3('size')] });
component(SphereCollider, { name: 'SphereCollider', menu: 'Physics/Sphere Collider', doc: 'A ball that things bump into.', fields: [...COMMON, F.vector3('center'), F.float('radius', { min: 0 })] });
component(CapsuleCollider, { name: 'CapsuleCollider', menu: 'Physics/Capsule Collider', doc: 'A tube with round ends that things bump into.', fields: [...COMMON, F.vector3('center'), F.float('radius', { min: 0 }), F.float('height', { min: 0 }), F.enum('direction', 'Axis', ['X', 'Y', 'Z'])] });
component(MeshCollider, { name: 'MeshCollider', menu: 'Physics/Mesh Collider', doc: 'Takes the exact shape of a mesh. For things that stand still.', fields: [...COMMON, F.ref('sharedMesh', 'Mesh')] });
component(CharacterController, {
  name: 'CharacterController', menu: 'Physics/Character Controller', single: true, doc: 'A body for people: it walks along walls and up steps. Move it from a script.', fields: [
    F.float('slopeLimit', { range: [0, 89], tooltip: 'Steeper than this can’t be walked up, in degrees.' }), F.float('stepOffset', { min: 0, tooltip: 'Steps up to this height are climbed.' }), F.vector3('center'), F.float('radius', { min: 0.01 }), F.float('height', { min: 0 }),
  ],
});
describe(PhysicsMaterial, { name: 'PhysicsMaterial', id: 'PhysicsMaterial', cls: PhysicsMaterial, fields: [
  F.float('dynamicFriction', { min: 0, tooltip: 'While something slides. 0 is ice, 1 is rubber.' }), F.float('staticFriction', { min: 0, tooltip: 'While something lies still.' }), F.float('bounciness', { range: [0, 1] }),
  ...['frictionCombine', 'bounceCombine'].map(n => F.enum(n, 'PhysicsMaterialCombine', ['Average', 'Multiply', 'Minimum', 'Maximum'])),
] });
assetKind({ type: 'PhysicsMaterial', ends: ['.physmat'], load(r, _, known) { const m = new PhysicsMaterial(); known(m); try { readFields(m, JSON.parse(r.text || '{}') as Record<string, Json>); } catch { state.engine.warn(`'${r.path}' is damaged and can't be read.`); } } });
for (const [name, cls] of Object.entries({ Collider, Collision, ContactPoint, ControllerColliderHit, RaycastHit, Physics, PhysicsMaterial })) publish(name, cls);

export * from './world'; export * from './collider'; export * from './rigidbody'; export * from './character'; export * from './collision'; export * from './material'; export * from './physics';
