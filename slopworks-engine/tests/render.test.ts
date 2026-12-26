import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Quaternion, Vector2, Vector3 } from '../src/math/index';
import { Engine, GameObject, Project } from '../src/core/index';
import { Camera, importGlb, importObj, Material, Mesh, MeshFilter, MeshRenderer, primitive, PRIMITIVES, setScreenSize } from '../src/render/index';

const near = (a: Vector3, x: number, y: number, z: number, eps = 1e-6) => assert.ok(Math.abs(a.x - x) < eps && Math.abs(a.y - y) < eps && Math.abs(a.z - z) < eps, `${[a.x, a.y, a.z]} is not ${[x, y, z]}`);
let engine: Engine; beforeEach(() => { engine = new Engine(new Project()); setScreenSize(800, 600); });

/** For every triangle: does its front, seen clockwise, agree with the normals? */
function checkFaces(m: Mesh, name: string) {
  const p = m.vertices, n = m.normals, t = m.triangles; assert.ok(t.length > 0); assert.equal(p.length, n.length);
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [p[t[i]], p[t[i + 1]], p[t[i + 2]]], face = Vector3.Cross(Vector3.op_Subtraction(b, a), Vector3.op_Subtraction(c, a)); if (face.magnitude < 1e-9) continue;
    for (const k of [0, 1, 2]) assert.ok(Vector3.Dot(face.normalized, n[t[i + k]]) > 0.5, `${name}: triangle ${i / 3} faces the wrong way`);
  }
  for (const v of n) assert.ok(Math.abs(v.magnitude - 1) < 1e-5, `${name}: a normal isn't 1 long`);
}

test('every basic shape has its outside on the outside, and Unity’s size', () => {
  const size: Record<string, number[]> = { Cube: [1, 1, 1], Sphere: [1, 1, 1], Capsule: [1, 2, 1], Cylinder: [1, 2, 1], Plane: [10, 0, 10], Quad: [1, 1, 0] };
  for (const name of PRIMITIVES) {
    const m = primitive(name); checkFaces(m, name); near(m.bounds.center, 0, 0, 0, 1e-6); near(m.bounds.size, ...size[name] as [number, number, number], 0.02);
    for (const u of m.uv) assert.ok(u.x >= -1e-6 && u.x <= 1 + 1e-6 && u.y >= -1e-6 && u.y <= 1 + 1e-6);
  }
  assert.deepEqual(primitive('Quad').normals.map(n => n.z), [-1, -1, -1, -1]);
});

test('meshes can be made by a script', () => {
  const m = new Mesh(); m.vertices = [new Vector3(0, 0, 0), new Vector3(0, 1, 0), new Vector3(1, 1, 0), new Vector3(1, 0, 0)]; m.triangles = [0, 1, 2, 0, 2, 3] as never; m.RecalculateNormals(); m.RecalculateBounds();
  for (const n of m.normals) near(n, 0, 0, -1); near(m.bounds.center, 0.5, 0.5, 0); assert.equal(m.vertexCount, 4); m.uv = [new Vector2(0, 0), new Vector2(0, 1), new Vector2(1, 1), new Vector2(1, 0)]; assert.equal(m.uv[2].x, 1); m.colors = [Color.red, Color.red, Color.red, Color.blue]; assert.equal(m.colors[3].b, 1);
  m.subMeshCount = 2; m.SetTriangles([0, 1, 2] as never, 0); m.SetTriangles([0, 2, 3] as never, 1); assert.deepEqual([...m.GetTriangles(1)], [0, 2, 3]); assert.deepEqual([...m.triangles], [0, 1, 2, 0, 2, 3]);
  assert.throws(() => { m.triangles = [0, 1, 9] as never; }, /9.*4|4.*9/); m.Clear(); assert.equal(m.vertexCount, 0);
});

test('a camera turns screen points into rays and back', () => {
  const g = new GameObject('c'), c = g.AddComponent(Camera)!; g.transform.position = new Vector3(3, 4, 5); g.transform.rotation = Quaternion.Euler(20, 130, 0);
  const middle = c.ScreenPointToRay(new Vector3(400, 300, 0)), f = g.transform.forward; near(middle.direction, f.x, f.y, f.z);
  for (const ortho of [false, true]) {
    c.orthographic = ortho; for (const [x, y] of [[0, 0], [800, 600], [123, 456]]) { const s = c.WorldToScreenPoint(c.ScreenPointToRay(new Vector3(x, y, 0)).GetPoint(7)); assert.ok(Math.abs(s.x - x) < 1e-3 && Math.abs(s.y - y) < 1e-3 && s.z > 0, `${s.ToString()} is not ${x}, ${y}`); }
  }
  c.orthographic = false; const w = c.ScreenToWorldPoint(new Vector3(10, 20, 6)), s = c.WorldToScreenPoint(w); near(s, 10, 20, 6, 1e-3); near(c.WorldToViewportPoint(w), 10 / 800, 20 / 600, 6, 1e-4);
  assert.ok(c.WorldToScreenPoint(Vector3.op_Subtraction(g.transform.position, f)).z < 0); assert.equal(c.pixelWidth, 800);
});

test('Camera.main is the one with the tag, or else the first', () => {
  assert.equal(Camera.main, null); const a = new GameObject('a').AddComponent(Camera)!, b = new GameObject('b').AddComponent(Camera)!; assert.equal(Camera.main, a); b.tag = 'MainCamera'; assert.equal(Camera.main, b); assert.equal(Camera.allCameras.length, 2);
});

test('a renderer knows the space it takes up, and gets its own material when asked', () => {
  const g = GameObject.CreatePrimitive(3), r = g.GetComponent(MeshRenderer)!; assert.equal(g.name, 'Cube'); g.transform.position = new Vector3(5, 0, 0); g.transform.localScale = new Vector3(2, 4, 2); near(r.bounds.center, 5, 0, 0); near(r.bounds.size, 2, 4, 2); g.transform.rotation = Quaternion.Euler(0, 0, 90); near(r.bounds.size, 4, 2, 2, 1e-5);
  const h = GameObject.CreatePrimitive(3).GetComponent(MeshRenderer)!; assert.equal(r.sharedMaterial, h.sharedMaterial); r.material!.color = Color.red; assert.notEqual(r.sharedMaterial, h.sharedMaterial); assert.equal(h.sharedMaterial!.color.g > 0.5, true); assert.equal(r.material, r.material); assert.match(r.material!.name, /\(Instance\)/);
});

test('materials are files, and answer to Unity’s names', () => {
  const p = engine.project, id = p.add('Red.mat', '{}').id, m = p.get(id) as Material; assert.ok(m instanceof Material); assert.equal(m.name, 'Red'); m.SetColor('_Color', new Color(1, 0, 0, 1)); assert.equal(m.color.g, 0); m.SetFloat('_Metallic', 0.5); assert.equal(m.metallic, 0.5); assert.equal(m.GetFloat('_Glossiness'), m.smoothness); m.EnableKeyword('_EMISSION'); m.SetColor('_EmissionColor', Color.blue); assert.equal(m.emission.b, 1);
  const c = new Material(m); assert.equal(c.metallic, 0.5); c.color = Color.green; assert.equal(m.color.g, 0);
});

test('OBJ files', () => {
  const m = importObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nusemtl a\nf 1/1 2/2 3/3 4/4\n# a comment\nusemtl b\nf -4 -2 -1\n'); assert.equal(m.subMeshCount, 2); assert.equal(m.triangles.length, 9); checkFaces(m, 'obj'); near(m.bounds.min, -1, 0, 0); near(m.normals[0], 0, 0, 1);
});

test('GLB files', () => {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), idx = new Uint16Array([0, 1, 2]), bin = new Uint8Array(44); bin.set(new Uint8Array(pos.buffer), 0); bin.set(new Uint8Array(idx.buffer), 36);
  const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Tri', mesh: 0, translation: [1, 2, 3], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }], materials: [{ name: 'Gold', pbrMetallicRoughness: { baseColorFactor: [1, 0.5, 0, 1], metallicFactor: 0.9, roughnessFactor: 0.2 } }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 6 }], buffers: [{ byteLength: 44 }] });
  const j = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4)), file = new Uint8Array(12 + 8 + j.length + 8 + bin.length), v = new DataView(file.buffer); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, file.length, true); v.setUint32(12, j.length, true); v.setUint32(16, 0x4e4f534a, true); file.set(j, 20); v.setUint32(20 + j.length, bin.length, true); v.setUint32(24 + j.length, 0x004e4942, true); file.set(bin, 28 + j.length);
  const model = importGlb(file); assert.equal(model.meshes.length, 1); assert.equal(model.materials[0].metallic, 0.9); assert.ok(Math.abs(model.materials[0].smoothness - 0.8) < 1e-9); checkFaces(model.meshes[0], 'glb'); near(model.meshes[0].normals[0], 0, 0, 1);
  const id = engine.project.add('Thing.glb', file).id, g = engine.project.get(id) as GameObject; assert.ok(g instanceof GameObject); const tri = g.transform.GetChild(0); near(tri.localPosition, -1, 2, 3); near(tri.forward, -1, 0, 0, 1e-5); assert.equal(tri.GetComponent(MeshFilter)!.sharedMesh!.vertexCount, 3); assert.equal(engine.project.get(id + '#mesh0'), tri.GetComponent(MeshFilter)!.sharedMesh); assert.equal((engine.project.get(id + '#material0') as Material).name, 'Gold');
});

test('a ray finds the triangle it hits', () => {
  const m = primitive('Cube'), hit = m._raycast(new Vector3(0.2, 0.1, -5), new Vector3(0, 0, 1)); assert.ok(hit && Math.abs(hit.distance - 4.5) < 1e-6); near(hit.normal, 0, 0, -1); assert.equal(m._raycast(new Vector3(2, 0, -5), new Vector3(0, 0, 1)), null);
});
