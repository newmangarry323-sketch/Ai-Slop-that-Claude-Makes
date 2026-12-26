// The Inspector: everything about what is selected, and what is there if nothing is. All of it can be changed here.
import type { FieldInfo } from '../csharp/compiler';
import { Behaviour, Component, engineComponents, GameObject, infoOf, isScript, type Json, MissingScript, placedIn, plainName, changesOf, SETTINGS, Transform } from '../engine';
import { fileView } from './asset-views';
import { type Desk, prefabItems } from './desk';
import { ask, type Choice, chooser, clear, draggable, h, iconButton, type Items, type Load, menu, say, set, toast, zone } from './dom';
import { type Field, group, numbers, select, type Slot } from './fields';
import { icon, PART_ICONS } from './icons';
import { className } from './start';
import { labelOf } from './words';

let count = 0; const numbersOf = new WeakMap<object, number>(), idOf = (o: object) => { let n = numbersOf.get(o); if (!n) numbersOf.set(o, n = ++count); return n; };
const SIZE = ['localScale', 'Scale'] as const;

export class Inspector {
  readonly el: HTMLElement; private readonly body = h('div', { class: 'scroll body' }); private readonly title = h('h2', {}, 'Inspector');
  private shape = ''; private all: { update(): void }[] = []; private readonly closed = new Set<string>(); private copied: { id: string; from: Component } | null = null;

  constructor(private readonly d: Desk) {
    const { ed } = d; this.el = h('section', { class: 'window inspector', 'aria-label': 'Inspector' }, h('header', {}, this.title), this.body); ed.on('change', () => this.update()); ed.on('pick', () => { this.update(); this.body.scrollTop = 0; }); ed.on('scripts', () => { this.shape = ''; this.update(); }); ed.on('files', () => { if (ed.pickedFiles.length) this.update(); });
    zone(this.body, { over: l => { const ok = l.kind === 'files' && ed.picked.length > 0; this.body.classList.toggle('target', ok); return ok; }, leave: () => this.body.classList.remove('target'), drop: l => { this.body.classList.remove('target'); for (const id of l.list as string[]) for (const g of [...ed.picked]) if (!ed.giveFile(id, g)) return; } });
  }

  /** Shows what is there now. It is only built again if there is something else to show, so that nobody loses their place. */
  update() {
    const { ed } = this.d, objects = ed.picked.filter(g => !g._dead), files = ed.pickedFiles.filter(id => ed.project.record(id)), parts = this.shared(objects);
    const shape = objects.length ? `objects ${objects.map(idOf)} ${ed.playing} ${objects.map(g => placedIn(g)?._prefab ?? '')} ${parts.map(p => p.map(idOf))}` : files.length ? `files ${files.map(id => { const o = ed.project.get(id); return `${ed.project.record(id)!.path} ${o ? idOf(o) : ''}`; })} ${ed.playing}` : `scene ${ed.doc} ${ed.playing} ${idOf(ed.engine.scene)}`;
    if (shape !== this.shape) { const top = this.body.scrollTop; this.shape = shape; clear(this.body); this.all = []; if (objects.length) this.objects(objects, parts); else if (files.length) this.files(files); else this.scene(); this.body.scrollTop = top; } for (const f of this.all) f.update();
  }
  private put(f: Field) { this.all.push(f); this.body.append(f.el); }

  // --- objects ------------------------------------------------------------------------------------------

  /** Components that all of the selected objects have, each with the same one of the others. */
  private shared(objects: GameObject[]): Component[][] {
    const nth = (g: GameObject, id: string, n: number) => g._components.filter(c => (infoOf(c)?.id ?? '?') === id)[n], seen = new Map<string, number>(), out: Component[][] = []; for (const c of objects[0]?._components ?? []) { if (c instanceof Transform) continue; const id = infoOf(c)?.id ?? '?', n = seen.get(id) ?? 0; seen.set(id, n + 1); const all = objects.map(g => nth(g, id, n)); if (all.every(x => x) && (id !== '?' || objects.length === 1)) out.push(all); } return out;
  }
  private objects(objects: GameObject[], parts: Component[][]) {
    const { ed } = this.d, changed = (g: GameObject, k: string) => !ed.playing && !!placedIn(g) && k in changesOf(g), slot = (name: string, js: keyof GameObject, own: string, step: string, set: (g: GameObject, v: never) => void, more: Partial<Slot> = {}): Slot => ({ name, type: { k: 'string' }, info: {}, get: () => objects.map(g => g[js]), set: (f, on) => { for (const g of objects) set(g, f(g[js], 0) as never); ed.commit(step, on ? own : undefined); }, own: () => objects.some(g => changed(g, own)), menu: () => objects.some(g => changed(g, own)) ? [{ text: 'Back to the prefab’s value', do: () => ed.revertField(objects, own) }] : [], ...more });
    const active = h('input', { type: 'checkbox', 'aria-label': 'Active', title: 'Whether it is there at all', onchange: () => { for (const g of objects) g.SetActive(active.checked); ed.commit(active.checked ? 'Switch on' : 'Switch off'); } }), name = h('input', { type: 'text', class: 'title', 'aria-label': 'Name', spellcheck: 'false', autocomplete: 'off', onchange: () => { const v = name.value.trim(); if (!v) { name.value = objects[0]._name; return; } for (const g of objects) g._name = v; ed.commit('Rename'); }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') name.blur(); if (e.key === 'Escape') { name.value = objects[0]._name; name.blur(); } } });
    const fixed = h('input', { type: 'checkbox', 'aria-label': 'Static', onchange: () => { for (const g of objects) g.isStatic = fixed.checked; ed.commit('Static'); } }), same = <T>(f: (g: GameObject) => T) => objects.every(g => f(g) === f(objects[0]));
    const tag = select('Tag', ed.project.settings.tags.map(t => [t, t]), () => objects.map(g => g.tag), v => { for (const g of objects) g.tag = v; ed.commit('Tag'); }), layer = select('Layer', ed.project.settings.layers.map((n, i) => [String(i), n] as [string, string]).filter(([, n]) => n), () => objects.map(g => String(g.layer)), v => this.layer(objects, Number(v)));
    this.put({ el: h('div', { class: 'object' }, h('div', { class: 'line' }, active, name, h('label', { title: 'For things that never move. Scripts can ask for it.' }, fixed, 'Static')), h('div', { class: 'line' }, h('label', {}, 'Tag', tag.el), h('label', {}, 'Layer', layer.el))), update() { active.checked = objects[0].activeSelf; active.indeterminate = !same(g => g.activeSelf); if (document.activeElement !== name) { name.value = same(g => g._name) ? objects[0]._name : ''; name.placeholder = name.value ? '' : `${objects.length} objects`; } fixed.checked = objects[0].isStatic; fixed.indeterminate = !same(g => g.isStatic); tag.update(); layer.update(); } });
    if (objects.length === 1 && placedIn(objects[0])) this.put(this.prefab(objects[0]));
    // Where it is, how it is turned, how large it is. Things on the screen have a place of their own.
    const flat = objects.every(g => g._components.some(c => infoOf(c)?.menu?.startsWith('UI/'))), place = (js: 'localPosition' | 'localEulerAngles' | typeof SIZE[0], name: string, own: string, zero: number) => { const s = slot(name, 'name', own, name, () => { }); const now = (g: GameObject) => js === 'localEulerAngles' ? g._t._angles : g.transform[js]; s.type = { k: 'value', name: 'Vector3' }; s.get = () => objects.map(now); s.set = (f, on) => { for (const g of objects) g.transform[js] = f(now(g), 0); ed.commit(name, on ? own : undefined); }; const top = objects.every(g => placedIn(g) === g); if (top && own !== '$scale') s.own = () => false; const was = s.menu!; s.menu = () => [...was() ?? [], { text: `Reset ${name.toLowerCase()}`, do: () => s.set(v => { const c = v.$clone(); c.Set(zero, zero, zero); return c; }) }]; return numbers(s, ['x', 'y', 'z'], () => ed.history.seal()); };
    if (!flat) { const all = [place('localPosition', 'Position', '$position', 0), place('localEulerAngles', 'Rotation', '$rotation', 0), place(...SIZE, '$scale', 1)]; this.section('Transform', 'transform', 'Transform', all, objects.map(g => g._t), null); }
    for (const p of parts) this.component(p);
    const add = h('button', { type: 'button', class: 'wide', onclick: () => this.add(add) }, 'Add component'); this.body.append(h('div', { class: 'foot' }, add)); if (objects.length > 1 && objects.some(g => g._components.length - 1 > parts.length)) this.body.append(h('p', { class: 'empty' }, 'Components that only some of them have aren’t shown.'));
  }
  private layer(objects: GameObject[], n: number) { const { ed } = this.d, below = objects.flatMap(g => [...g._tree()].slice(1)).filter(g => g.layer !== n); for (const g of objects) g.layer = n; ed.commit('Layer'); if (below.length) toast(`Only the layer of ${objects.length > 1 ? 'the selected objects' : `“${objects[0]._name}”`} was changed.`, { button: 'Also what is inside', do: () => { for (const g of below) if (!g._dead) g.layer = n; ed.commit('Layer of everything inside'); } }); }
  private prefab(g: GameObject): Field {
    const { ed } = this.d, top = placedIn(g)!, path = ed.project.record(top._prefab)?.path ?? '', name = path ? plainName(path) : 'missing', more = iconButton('more', 'More about this prefab', () => menu(more, prefabItems(this.d, g, path))), mark = h('span', { class: 'more' }), el = h('div', { class: 'placed', role: 'group', 'aria-label': 'Prefab' }, icon('prefab'), h('span', { class: 'what' }, top === g ? `Prefab ${name}` : `Part of prefab ${name}`), mark, h('button', { type: 'button', onclick: () => ed.open(top._prefab) }, 'Open'), more);
    return { el, update() { const n = ed.playing ? 0 : [...top._tree()].reduce((n, x) => n + [x, ...x._components].reduce((m, o) => m + Object.keys(changesOf(o)).filter(k => o !== top || !['$name', '$position', '$rotation'].includes(k)).length, 0), 0); say(mark, n ? n > 1 ? `${n} changes` : '1 change' : ''); } };
  }

  /** One part of the Inspector, which can be closed. */
  private section(name: string, look: string, key: string, all: Field[], targets: Component[], items: (() => Items) | null, tip = '') {
    const { closed } = this, body = h('div', { class: 'inside' }, all.map(f => f.el)), b = h('button', { type: 'button', class: 'foldhead', 'aria-label': `${name} section`, title: tip, onclick: () => { if (closed.has(key)) closed.delete(key); else closed.add(key); show(); } }, h('span', { class: 'fold' }, icon('closed')), icon(look), h('span', { class: 'what' }, name)), head = h('header', {}, b), el = h('section', { class: 'part', role: 'group', 'aria-label': name }, head, body), show = () => { const on = !closed.has(key); set(b, 'aria-expanded', String(on)); body.hidden = !on; }; show();
    const switches = targets.filter(c => c instanceof Behaviour) as Behaviour[]; let on: HTMLInputElement | null = null; if (switches.length) { on = h('input', { type: 'checkbox', 'aria-label': `${name} on`, title: 'Switches it on and off', onchange: () => { for (const c of switches) c.enabled = on!.checked; this.d.ed.commit(`${on!.checked ? 'Switch on' : 'Switch off'} ${name}`); } }); head.append(on); }
    if (items) { const more = iconButton('more', `More about ${name}`, () => menu(more, items(), { label: name })); head.append(more); head.addEventListener('contextmenu', e => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, items(), { label: name }); }); }
    draggable(b, () => ({ kind: 'component', text: name, icon: look, list: targets })); this.body.append(el);
    if (items) zone(el, { over: (l, e) => { const ok = this.shifts(l, targets), low = ok && this.low(el, e); el.classList.toggle('above', ok && !low); el.classList.toggle('below', low); return ok; }, leave: () => el.classList.remove('above', 'below'), drop: (l, e) => { el.classList.remove('above', 'below'); const c = l.list[0] as Component, all = c._go._components, from = all.indexOf(c), to = all.indexOf(targets[0]) + (this.low(el, e) ? 1 : 0); this.d.ed.shiftComponent(c, (to > from ? to - 1 : to) - from); } });
    this.all.push({ update: () => { if (on) { on.checked = switches[0].enabled; on.indeterminate = switches.some(c => c.enabled !== switches[0].enabled); } if (!closed.has(key)) for (const f of all) f.update(); } });
  }
  private low(el: HTMLElement, e: PointerEvent) { const r = el.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; }
  private shifts(l: Load, targets: Component[]) { const c = l.list[0] as Component; return l.kind === 'component' && targets.length === 1 && !(c instanceof Transform) && c !== targets[0] && c._go === targets[0]._go; }

  private component(list: Component[]) {
    const { ed } = this.d, c = list[0], info = infoOf(c); if (c instanceof MissingScript || !info) { this.missing(c as MissingScript); return; }
    const name = labelOf(info.name), placed = !ed.playing && list.some(x => x._instance); let changes: Record<string, Json>[] = []; const own = (f: FieldInfo) => changes.some(x => f.name in x || f.js in x), key = (f: FieldInfo) => Object.keys(changes.find(x => f.name in x || f.js in x) ?? {}).find(k => k === f.name || k === f.js)!;
    const fields = group(() => list, info.fields, this.d, info.id, (f, more) => ed.commit(`${name} ${labelOf(f).toLowerCase()}`, more), f => ({ own: () => own(f), menu: (): Items => [{ text: 'Reset', do: () => ed.resetField(list, f.js) }, own(f) && { text: 'Back to the prefab’s value', do: () => ed.revertField(list, key(f)) }] })), all: Field[] = [{ el: h('div', {}), update: () => { changes = placed ? list.map(x => changesOf(x)) : []; } }, fields]; if (!info.fields.some(f => !f.hidden)) all.push({ el: h('p', { class: 'empty' }, isScript(c) ? 'This script has no public fields. A “public float speed = 5;” in it would show up here.' : 'There is nothing to set here.'), update() { } });
    const at = c._go._components.indexOf(c), script = info.script, one = list.length === 1; this.section(name, PART_ICONS[info.name] ?? (script ? 'script' : 'part'), info.id, all, list, () => [
      ...script ? [{ text: 'Edit script', icon: 'script', do: () => { const r = ed.project.at(script); if (r) this.d.openFile(r.id); } }, '-' as const] : [{ text: 'What does it do?', icon: 'book', do: () => this.d.explain(info.name) }, '-' as const],
      { text: 'Reset', do: () => ed.resetComponents(list) }, { text: 'Copy values', do: () => { this.copied = { id: info.id, from: c }; } }, { text: 'Paste values', off: this.copied?.id !== info.id || this.copied.from._dead || list.includes(this.copied.from), do: () => ed.copyComponent(this.copied!.from, list) }, '-', { text: 'Move up', off: !one || at < 2, do: () => ed.shiftComponent(c, -1) }, { text: 'Move down', off: !one || at >= c._go._components.length - 1, do: () => ed.shiftComponent(c, 1) }, '-', { text: 'Remove', bad: true, do: () => ed.removeComponents(list) },
    ], info.doc);
  }
  private missing(c: MissingScript) {
    const { ed } = this.d, s = c._saved, path = s?.script ?? '', r = ed.project.at(path), text = !r ? `Its script ${path || s?.type || ''} isn’t in the project any more.` : ed.broken ? `${path} can’t be used until the mistakes in the scripts are corrected. The Console shows them.` : `There is no component called ${s?.type} in ${path} any more.`;
    this.section(s?.type ?? 'Missing script', 'warning', 'missing', [{ el: h('div', { class: 'empty' }, h('p', {}, text), h('p', {}, 'What was set here is kept for when it is back.'), r && h('button', { type: 'button', onclick: () => this.d.openFile(r.id) }, 'Open the script')), update() { } }], [c], () => [{ text: 'Remove', bad: true, do: () => ed.removeComponents([c]) }]);
  }

  // --- adding ----------------------------------------------------------------------------------------------

  private add(at: HTMLElement) {
    const { ed } = this.d, to = ed.picked, all: Choice[] = []; for (const t of ed.engine.scriptTypes()) if (t.cls.prototype instanceof Component) all.push({ text: labelOf(t.name), more: t.doc?.split('\n')[0], group: 'Your scripts', icon: 'script', do: () => ed.addComponent(to, t.id, t.script) });
    const own = engineComponents().filter(t => t.menu).sort((a, b) => a.menu! < b.menu! ? -1 : 1); for (const t of own) { all.push({ text: labelOf(t.name), group: t.menu!.split('/')[0], icon: PART_ICONS[t.name] ?? 'part', do: () => ed.addComponent(to, t.name) }); }
    const make = (name: string) => { const r = ed.newScript(name || 'NewScript', to); if (r) this.d.openFile(r.id); }; all.push({ text: 'New script…', group: 'New', icon: 'plus', do: () => ask('New script', 'NewScript', 'Create', make) }); chooser(at, 'Add component', all, { other: text => text && !all.some(c => c.text.toLowerCase() === text.toLowerCase()) ? { text: `New script “${className(text)}”`, icon: 'plus', do: () => make(className(text)) } : null });
  }

  // --- files, and nothing at all ------------------------------------------------------------------------------

  private files(ids: string[]) {
    const { ed } = this.d; if (ids.length > 1) { this.body.append(h('div', { class: 'object' }, h('h3', {}, `${ids.length} files`)), h('div', { class: 'foot' }, h('button', { type: 'button', class: 'wide', onclick: () => ed.duplicateFiles(ids) }, 'Duplicate'), h('button', { type: 'button', class: 'wide bad', onclick: () => ed.deleteFiles(ids) }, 'Delete'))); return; }
    this.put(fileView(this.d, ids[0]));
  }
  private scene() {
    const { ed } = this.d, { scene } = ed.engine; this.body.append(h('div', { class: 'object' }, h('h3', {}, ed.inPrefab ? `Prefab ${scene.name}` : `Scene ${scene.name}`), h('p', {}, ed.inPrefab ? 'Changes here are for all that were placed. Select an object to see what it is made of.' : 'Nothing is selected. This is what the whole scene looks like.'))); if (ed.inPrefab) return;
    this.put(group(() => [scene.settings], SETTINGS, this.d, 'scene', (f, more) => ed.commit(labelOf(f), more), f => ({ menu: () => [{ text: 'Reset', do: () => { const now = scene.settings as unknown as Record<string, unknown>; now[f.js] = (new (scene.settings.constructor as new () => typeof scene.settings)() as unknown as Record<string, unknown>)[f.js]; ed.commit(`Reset ${labelOf(f.name).toLowerCase()}`); } }] })));
  }
}

