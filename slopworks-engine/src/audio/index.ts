// Sound.
import { component, Engine, F, publish } from '../core/index';
import { AudioListener, AudioSource, AudioSystem } from './audio';
import { AudioClip, SoundRecipe } from './clip';

Engine.parts.push(AudioSystem);
component(AudioSource, {
  name: 'AudioSource', menu: 'Audio/Audio Source', doc: 'Plays a sound.', fields: [
    F.ref('clip', 'AudioClip'), F.bool('playOnAwake', { tooltip: 'Starts by itself.' }), F.bool('loop', { tooltip: 'Over and over.' }), F.bool('mute'), F.float('volume', { range: [0, 1] }), F.float('pitch', { range: [0.1, 3], tooltip: 'Faster and higher, or slower and lower.' }), F.float('panStereo', { range: [-1, 1], tooltip: 'Left or right.' }),
    F.float('spatialBlend', { header: 'In the world', range: [0, 1], tooltip: '0: the same everywhere, like music. 1: comes from where the object is.' }), F.float('minDistance', { min: 0, tooltip: 'Up to here it has its full loudness.' }), F.float('maxDistance', { min: 0, tooltip: 'From here on it can’t be heard.' }), F.enum('rolloffMode', 'AudioRolloffMode', ['Logarithmic', 'Linear'], { tooltip: 'How it gets quieter: as in nature, or evenly.' }),
  ],
});
component(AudioListener, { name: 'AudioListener', menu: 'Audio/Audio Listener', single: true, doc: 'Sounds are heard from here. Without one, from the camera.', fields: [] });
publish('AudioClip', AudioClip); publish('SoundRecipe', SoundRecipe);

export * from './audio'; export * from './clip'; export * from './synth';
