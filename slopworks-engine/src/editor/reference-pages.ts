// The scripting reference as data: every class that scripts can use, taken from the compiler's own list.
import type * as A from '../csharp/ast';
import type { TypeTable } from '../csharp/declare';
import { type Member, type Method, show, type Type, type TypeDef } from '../csharp/types';

export interface Entry { name: string; /** How it is written in C#. */ code: string; doc?: string }
export interface Group { title: string; items: Entry[] }
export interface Page { name: string; kind: string; /** What it is made from. */ is: string; doc?: string; /** The using line that it needs. */ using: string; groups: Group[] }

/** Functions that the engine looks for in scripts: what they are given, and when they run. */
export const MESSAGE_WORDS: Record<string, [string, string]> = {
  Awake: ['', 'Once, as soon as the object is there. Before every Start.'], OnEnable: ['', 'Each time the object or the script is switched on.'], Start: ['', 'Once, before the first Update.'],
  Update: ['', 'For every picture. Time.deltaTime says how long the last one took.'], FixedUpdate: ['', '50 times per second, right before the physics moves everything. The place for forces.'], LateUpdate: ['', 'For every picture, when all Updates are done. Good for cameras that follow something.'],
  OnDisable: ['', 'Each time it is switched off, and before it is destroyed.'], OnDestroy: ['', 'When the object is destroyed or the scene ends.'],
  OnCollisionEnter: ['Collision collision', 'Something with a collider begins to touch it. One of the two needs a Rigidbody.'], OnCollisionStay: ['Collision collision', 'In every physics step while they touch.'], OnCollisionExit: ['Collision collision', 'They don’t touch any more.'],
  OnTriggerEnter: ['Collider other', 'Something comes into a collider that has “Is trigger” on.'], OnTriggerStay: ['Collider other', 'In every physics step while it is inside.'], OnTriggerExit: ['Collider other', 'It is out again.'], OnControllerColliderHit: ['ControllerColliderHit hit', 'A CharacterController runs into something while it moves.'],
  OnMouseEnter: ['', 'The mouse comes over its collider.'], OnMouseOver: ['', 'For every picture while the mouse is over it.'], OnMouseExit: ['', 'The mouse isn’t over it any more.'], OnMouseDown: ['', 'A mouse button is pressed on it.'], OnMouseDrag: ['', 'For every picture while the button is held.'], OnMouseUp: ['', 'The button is let go, wherever the mouse is then.'], OnMouseUpAsButton: ['', 'The button is let go over the same object.'],
  OnGUI: ['', 'Draws on the screen with GUI.Label, GUI.Button and so on. More than once per picture.'], OnBecameVisible: ['', 'A camera begins to see it.'], OnBecameInvisible: ['', 'No camera sees it any more.'], OnDrawGizmos: ['', 'In the Scene window of the editor: draw helping lines with Gizmos.'], OnDrawGizmosSelected: ['', 'The same, but only while the object is selected.'],
  OnApplicationFocus: ['bool focus', 'The player comes to the game’s window or leaves it.'], OnApplicationPause: ['bool pause', 'The page is hidden, for example behind another tab, or shown again.'], OnApplicationQuit: ['', 'The game ends.'],
  OnValidate: ['', 'In the editor, when a value of the script was changed.'], Reset: ['', 'In the editor, when the script is put on an object or reset: sets first values.'], Generate: ['VoxelChunk chunk', 'In a VoxelGenerator: fills a piece of the block world.'],
};

/** A value that is used if nothing is given. */
function text(e: A.Expr | undefined): string { if (!e) return ''; const x = e as unknown as { k: string; value?: unknown; name?: string; e?: A.Expr; of?: A.Expr; obj?: A.Expr; op?: string; type?: string }; if (x.k === 'lit') return typeof x.value === 'string' ? JSON.stringify(x.value) : String(x.value); if (x.k === 'name') return x.name!; if (x.k === 'member') return `${text(x.obj ?? x.of ?? x.e)}.${x.name}`; if (x.k === 'un') return `${x.op}${text(x.e)}`; return '…'; }
const args = (m: Method) => m.params.map((p, i) => `${m.isExtension && !i ? 'this ' : ''}${p.mode ? p.mode + ' ' : ''}${show(p.type)} ${p.name}${p.def ? ` = ${text(p.def)}` : ''}`).join(', '), types = (m: Method) => m.tps.length ? `<${m.tps.map(p => p.name).join(', ')}>` : '';
function entry(m: Member): Entry {
  const { doc } = m; if (m.k === 'method') return { name: m.name, code: `${show(m.ret)} ${m.name}${types(m)}(${args(m)})`, doc };
  if (m.k === 'prop') return { name: m.name === 'Item' || m.name === 'this' ? '[ ]' : m.name, code: `${show(m.type)} ${m.params.length ? `this[${m.params.map(p => `${show(p.type)} ${p.name}`).join(', ')}]` : m.name} { ${m.get ? 'get; ' : ''}${m.set ? 'set; ' : ''}}`, doc }; return { name: m.name, code: `${m.isConst ? 'const ' : m.isEvent ? 'event ' : ''}${show(m.type)} ${m.name}`, doc };
}
const plain = (n: string) => !n.startsWith('_') && !n.startsWith('$'), about = (t: Type | null) => t && t.k === 'named' && t.def.name !== 'Object' || t && t.k === 'named' && t.def.ns !== 'System' ? show(t) : '';
function page(d: TypeDef): Page {
  const all = [...d.members].filter(([n]) => plain(n)).flatMap(([, ms]) => ms).filter(m => m.access === 'public' && plain(m.name)), of = (f: (m: Member) => boolean) => all.filter(f).map(entry), groups: Group[] = [], put = (title: string, items: Entry[]) => { if (items.length) groups.push({ title, items }); }, name = show(d.self);
  if (d.kind === 'enum') put('One of these', all.map(m => ({ name: m.name, code: `${name}.${m.name}`, doc: m.doc }))); else {
    put('Made with', d.abstract || d.isStatic ? [] : d.ctors.filter(c => c.access === 'public').map(c => ({ name: d.name, code: `new ${name}(${args(c)})`, doc: c.doc }))); put('Values', of(m => !m.isStatic && m.k !== 'method')); put('Functions', of(m => !m.isStatic && m.k === 'method')); put(d.isStatic ? 'What it has' : `Used as ${d.name}.…`, of(m => m.isStatic));
  }
  return { name, kind: d.delegate ? 'delegate' : d.kind, is: [about(d.base), ...d.ifaces.map(about)].filter(x => x).join(', '), doc: d.doc, using: d.ns, groups };
}
/** Everything there is, the engine's own classes first. */
export function pages(api: TypeTable): Page[] {
  const first: Page = { name: 'What the engine calls', kind: 'functions', is: '', using: 'UnityEngine', doc: 'Write a function with one of these names in your script, and the engine runs it at the right time.', groups: [{ title: 'In every MonoBehaviour', items: Object.entries(MESSAGE_WORDS).map(([name, [args, doc]]) => ({ name, code: `void ${name}(${args})`, doc })) }] };
  const all: TypeDef[] = [], add = (d: TypeDef) => { if (!plain(d.name) || d.access !== 'public') return; all.push(d); for (const n of d.nested.values()) add(n); }; for (const d of api.all) if (!d.outer) add(d); const own = (d: TypeDef) => d.ns.startsWith('System') || !d.ns ? 1 : 0;
  return [first, ...all.sort((a, b) => own(a) - own(b) || a.name.localeCompare(b.name)).map(page)];
}
export interface Found { page: Page; item: Entry | null }
/** Looks for a class or something in it, the best first. */
export function find(all: Page[], word: string): Found[] {
  const w = word.trim().toLowerCase(), out: [number, Found][] = [], fit = (n: string) => { const s = n.replace(/<.*/, '').toLowerCase(); return s === w ? 0 : s.startsWith(w) ? 2 : s.includes(w) ? 4 : 9; }; if (!w) return []; const dot = w.lastIndexOf('.'); if (dot > 0) { const p = all.find(p => p.name.toLowerCase() === w.slice(0, dot)), rest = w.slice(dot + 1), items = p?.groups.flatMap(g => g.items).filter(i => i.name.toLowerCase().startsWith(rest)); if (p && items?.length) return items.map(item => ({ page: p, item })); }
  all.forEach((page, i) => { const s = fit(page.name), late = page.using.startsWith('System') ? 0.6 : 0; if (i && s < 9) out.push([s + late, { page, item: null }]); const seen = new Set<string>(); for (const g of page.groups) for (const item of g.items) { const s = fit(item.name); if (s < 9 && !seen.has(item.name) && g.title !== 'Made with') { seen.add(item.name); out.push([s + (i ? 1 + (item.doc ? 0 : 0.3) : 0) + late, { page, item }]); } } });
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
