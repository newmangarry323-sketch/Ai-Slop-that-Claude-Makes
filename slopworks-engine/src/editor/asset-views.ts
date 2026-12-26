// What the Inspector shows for a file of the project.
import type { FieldInfo } from '../csharp/compiler';
import { AudioClip, AudioSystem, type EngineObject, fileName, Font, GameObject, infoOf, type Json, Material, Mesh, plainName, PRESETS, SoundRecipe, Texture2D, TEXTURE_META } from '../engine';
import { paint } from './code-text';
import type { Desk } from './desk';
import { h, say } from './dom';
import { type Field, group, select } from './fields';
import { fileIcon, icon } from './icons';
import { waves } from './pictures';
import { labelOf } from './words';

type View = Field;
const row = (name: string, value: Node | string) => h('div', { class: 'field' }, h('span', { class: 'label' }, name), h('div', { class: 'value' }, value)), button = (text: string, f: () => void, more: object = {}) => h('button', { type: 'button', class: 'wide', onclick: f, ...more }, text), bytes = (n: number) => n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const about = (...all: (Node | string)[]) => h('div', { class: 'facts' }, ...all.map(a => typeof a === 'string' ? h('p', {}, a) : a));

/** The beginning of a script, in colours. */
const code = (text: string) => { const p = h('pre', { class: 'code' }); p.innerHTML = paint(text); return p; };

export function fileView(d: Desk, id: string): View {
  const { ed } = d, { project } = ed, r = project.record(id)!, el = h('div', { class: 'file' }), parts: { update(): void }[] = [], put = (...all: (Node | null)[]) => { for (const a of all) if (a) el.append(a); }, asset = project.get(id), folder = r.path.slice(0, r.path.lastIndexOf('/') + 1).replace(/\/$/, '');
  put(h('div', { class: 'object' }, h('div', { class: 'line' }, icon(fileIcon(r.path)), h('h3', {}, plainName(r.path))), h('p', {}, `${fileName(r.path)}${folder ? ` in ${folder}` : ''}, ${bytes(r.bytes?.length ?? new TextEncoder().encode(r.text ?? '').length)}`)));
  const picture = () => { const p = d.picture(id); if (p) put(h('div', { class: 'preview' }, p)); }, values = (o: EngineObject, fields: FieldInfo[], key: string) => { const g = group(() => [project.get(id) ?? o], fields, d, key, (f, more) => ed.editAsset(project.get(id)!, `${plainName(r.path)}: ${labelOf(f).toLowerCase()}`, more && more + id), f => ({ menu: () => [{ text: 'Reset', do: () => ed.resetField([project.get(id)!], f.js) }] })); parts.push(g); put(g.el); };
  const place = () => put(h('div', { class: 'foot' }, button('Put into the scene', () => { ed.place(id); })));

  if (r.path.endsWith('.cs')) {
    const lines = (r.text ?? '').split('\n'), wrong = h('div', { class: 'facts' }); put(h('div', { class: 'foot' }, button('Open', () => d.openFile(id))), wrong, code(lines.slice(0, 60).join('\n') + (lines.length > 60 ? '\n…' : ''))); parts.push({ update() { const n = ed.problems.filter(p => p.file === r.path && p.severity === 'error').length; say(wrong, n ? `There ${n > 1 ? `are ${n} mistakes` : 'is a mistake'} in it. The Console shows where.` : ''); } });
  } else if (r.path.endsWith('.scene')) {
    const { scenes } = project.settings, at = scenes.indexOf(id); put(h('div', { class: 'foot' }, button('Open', () => d.openFile(id))), about(at === 0 ? 'The game starts with this scene.' : at > 0 ? `Scripts can go here with SceneManager.LoadScene("${plainName(r.path)}").` : 'This scene isn’t part of the finished game. The Build window can change that.'), at === 0 ? '' as never : button('Start the game with this scene', () => { ed.change('First scene', () => { project.settings.scenes = [id, ...project.settings.scenes.filter(s => s !== id)]; }); d.showFile(id); }));
  } else if (r.path.endsWith('.prefab')) { picture(); put(h('div', { class: 'foot' }, button('Open', () => d.openFile(id)), button('Put into the scene', () => { ed.place(id); }))); const g = asset instanceof GameObject ? asset : null; if (g) put(about(`${[...g._tree()].length > 1 ? `${[...g._tree()].length} objects` : 'One object'} with ${[...new Set([...g._tree()].flatMap(x => x._components.map(c => labelOf(infoOf(c)?.name ?? ''))))].filter(n => n && n !== 'Transform').join(', ') || 'no components'}.`)); }
  else if (asset instanceof SoundRecipe) sound(asset); else if (asset instanceof AudioClip) { put(player(() => project.get(id) as AudioClip)); put(about(`${asset.length.toFixed(2)} seconds, ${asset.channels > 1 ? 'left and right' : 'one channel'}, ${asset.frequency} Hz`)); }
  else if (asset instanceof Texture2D) {
    picture(); put(row('Size', `${asset.width} × ${asset.height} pixels`)); for (const [key, names] of Object.entries(TEXTURE_META)) { const s = select(key === 'filter' ? 'Up close' : 'Past the edge', names.map(n => [n, n]), () => [String(project.record(id)?.meta?.[key] ?? names[0])], v => ed.editMeta(id, { ...project.record(id)!.meta, [key]: v }, key === 'filter' ? 'Up close' : 'Past the edge')); parts.push(s); put(row(key === 'filter' ? 'Up close' : 'Past the edge', s.el)); }
    const data = h('input', { type: 'checkbox', 'aria-label': 'Not a colour', onchange: () => ed.editMeta(id, { ...project.record(id)!.meta, data: data.checked } as Record<string, Json>, 'Not a colour') }); parts.push({ update() { data.checked = project.record(id)?.meta?.data === true; } }); const line = row('Not a colour', data); line.title = 'For pictures that hold numbers, such as normal maps.'; put(line);
  } else if (asset instanceof GameObject) {
    picture(); place(); const meshes = project.parts(id).filter(([, o]) => o instanceof Mesh).map(([, o]) => o as Mesh), n = meshes.reduce((n, m) => n + m._index.length / 3, 0); put(about(`${meshes.length} mesh${meshes.length === 1 ? '' : 'es'} with ${n.toLocaleString('en')} triangles, ${project.parts(id).filter(([, o]) => o instanceof Material).length} materials.`));
  } else if (asset instanceof Mesh) { picture(); place(); put(about(`${(asset._index.length / 3).toLocaleString('en')} triangles.`)); }
  else if (asset instanceof Font) { picture(); put(h('p', { class: 'sample', style: `font-family:${asset._family}` }, 'The quick brown fox jumps over the lazy dog. 0123456789')); }
  else if (asset && infoOf(asset)?.fields.length) { picture(); values(asset, infoOf(asset)!.fields, infoOf(asset)!.id); }
  else if (r.path.endsWith('.asset')) put(about('Its script isn’t in the project any more, or there is a mistake in it. Nothing in this file is lost.')); else put(h('div', { class: 'foot' }, button('Open', () => d.openFile(id))), h('pre', { class: 'code' }, (r.text ?? '').slice(0, 4000)));
  return { el, update() { for (const p of parts) p.update(); } };

  /** Listens to it, and shows how loud it is. */
  function player(clip: () => AudioClip) { const c = h('canvas', { width: 560, height: 120, class: 'wave' }), draw = () => waves(c.getContext('2d')!, clip(), c.width, c.height, '#7fb4ef'), b = button('Play sound', () => void AudioSystem.preview(clip())); let was = -1, of: AudioClip | null = null; parts.push({ update() { const s = clip(); if (s === of && s._version === was) return; of = s; was = s._version; draw(); } }); return h('div', { class: 'sound' }, c, h('div', { class: 'foot' }, b)); }
  function sound(s: SoundRecipe) {
    const now = () => project.get(id) as SoundRecipe, box = player(now), listen = h('input', { type: 'checkbox', checked: true }), hear = () => { if (listen.checked) void AudioSystem.preview(now()); };
    const start = (name: string) => { const s = now(), clean = new SoundRecipe(), v = s as unknown as Record<string, unknown>; ed.change(`Sound ${name.toLowerCase()}`, () => { for (const f of infoOf(s)!.fields) v[f.js] = (clean as unknown as Record<string, unknown>)[f.js]; Object.assign(s, PRESETS[name](Math.random)); s._changed(); ed.editAsset(s, name); }); hear(); };
    put(box, h('div', { class: 'presets', role: 'group', 'aria-label': 'Start with' }, h('p', {}, 'Start with one of these. Each click makes a new one.'), Object.keys(PRESETS).map(n => h('button', { type: 'button', onclick: () => start(n) }, labelOf(n)))), h('label', { class: 'check' }, listen, 'Play it after every change')); values(s, infoOf(s)!.fields, 'SoundRecipe'); el.addEventListener('change', e => { if ((e.target as Element).closest('.fields')) hear(); });
  }
}
