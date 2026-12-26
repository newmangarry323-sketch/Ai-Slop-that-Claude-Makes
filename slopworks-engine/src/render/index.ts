// Everything that has to do with the picture.
import { component, Engine, F, publish, type System } from '../core/index';
import './assets';
import { Camera } from './camera';
import { Light } from './light';
import { Material, Shader } from './material';
import { Mesh } from './mesh';
import { keepQuality, QualitySettings } from './quality';
import { MeshFilter, MeshRenderer, Renderer } from './renderers';
import { Screen } from './screen';
import { Texture, Texture2D } from './texture';

const SHADOWS = [F.enum('shadowCastingMode', 'ShadowCastingMode', ['Off', 'On', 'TwoSided', 'ShadowsOnly'], { header: 'Shadows' }), F.bool('receiveShadows')];
component(MeshFilter, { name: 'MeshFilter', menu: 'Mesh/Mesh Filter', single: true, doc: 'Which shape the object has.', fields: [F.ref('sharedMesh', 'Mesh')] });
component(MeshRenderer, { name: 'MeshRenderer', menu: 'Mesh/Mesh Renderer', single: true, doc: 'Shows the shape, with one material for each of its parts.', fields: [F.array('sharedMaterials', { k: 'ref', name: 'Material' }), ...SHADOWS, F.int('sortingOrder', { tooltip: 'See-through things with a higher number are drawn later.' })] });
component(Light, {
  name: 'Light', menu: 'Rendering/Light', single: true, doc: 'A sun, a lamp or a spotlight.', fields: [
    F.enum('type', 'LightType', ['Spot', 'Directional', 'Point'], { tooltip: 'Directional is like the sun: the same everywhere.' }), F.color('color'), F.float('intensity', { min: 0 }), F.float('range', { min: 0, tooltip: 'How far a lamp reaches, in metres.' }), F.float('spotAngle', { range: [1, 179] }), F.float('innerSpotAngle', { range: [0, 179] }),
    F.enum('shadows', 'LightShadows', ['None', 'Hard', 'Soft'], { tooltip: 'Only the brightest directional light throws shadows.' }), F.float('shadowStrength', { range: [0, 1] }), F.int('cullingMask', { widget: 'layers' }),
  ],
});
component(Camera, {
  name: 'Camera', menu: 'Rendering/Camera', single: true, doc: 'The picture is taken from here. The main one needs the tag MainCamera.', fields: [
    F.enum('clearFlags', 'CameraClearFlags', ['Skybox', 'SolidColor', 'Depth', 'Nothing'], { values: [1, 2, 3, 4], tooltip: 'What is behind everything. Depth draws over the picture of the camera before.' }), F.color('backgroundColor'), F.int('cullingMask', { widget: 'layers', tooltip: 'Which layers it sees.' }),
    F.bool('orthographic', { tooltip: 'Without perspective: far things aren’t smaller.' }), F.float('orthographicSize', { min: 0.01 }), F.float('fieldOfView', { range: [1, 179] }), F.float('nearClipPlane', { min: 0.001 }), F.float('farClipPlane', { min: 0.01 }), F.float('depth', { tooltip: 'Cameras are drawn from low to high.' }), F.value('rect', 'Rect', { tooltip: 'Which part of the screen it fills, from 0 to 1.' }),
  ],
});
/** A game may change the picture quality. When it ends, the editor has its own again. */
class QualityKeeper implements System { private back: (() => void) | null = null; constructor(private readonly engine: Engine) { } reset() { this.back = keepQuality(); } end() { if (!this.engine.playing) { this.back?.(); this.back = null; } } }
Engine.parts.push(QualityKeeper);
for (const [name, cls] of Object.entries({ Renderer, Mesh, Material, Shader, Texture, Texture2D, Screen, QualitySettings })) publish(name, cls);

export * from './mesh'; export * from './primitives'; export * from './texture'; export * from './material'; export * from './light'; export * from './screen'; export * from './camera'; export * from './renderers'; export * from './quality'; export * from './gpu'; export * from './sky'; export * from './painter'; export * from './models'; export { TEXTURE_META } from './assets'; export * from './particles';
