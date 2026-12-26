// What the engine knows about each kind of component: its name, its menu entry, and the
// values that are saved, copied and shown in the Inspector.
import type { FieldInfo, FieldType } from '../csharp/compiler';
import type { Cls } from './object';

export interface TypeInfo { name: string; /** For scripts: namespace and name. */ id: string; cls: Cls; fields: FieldInfo[]; doc?: string; /** For scripts: the C# file. */ script?: string }
export interface ComponentInfo extends TypeInfo {
  /** Where it is in the Add Component menu, such as 'Physics/Box Collider'. */
  menu?: string;
  /** An object can only have one. */
  single?: boolean;
  /** Components that have to be there as well. They are added by themselves. */
  requires?: string[];
}

const known = new Map<string, ComponentInfo>();
/** Every engine class that scripts can name. */
const classes = new Map<string, Cls>();
type WithInfo = { $info?: TypeInfo; $full?: string };
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Gives an engine class the name that scripts see. */
export function publish(name: string, cls: Cls) { if (!own(cls, '$full')) (cls as unknown as WithInfo).$full = 'Slopworks.' + name; classes.set(name, cls); }
export const engineClass = (name: string): Cls | null => classes.get(name) ?? null;
/** For the scripts: `$x.Light`. */
export const engineClasses = (): Record<string, Cls> => Object.fromEntries(classes);
/** Tells the engine about a kind of component. */
export function component(cls: Cls, info: Omit<ComponentInfo, 'cls' | 'id'> & { id?: string }): ComponentInfo {
  const full = { id: info.name, ...info, cls }; (cls as unknown as WithInfo).$info = full; publish(info.name, cls);
  known.set(info.name, full); return full;
}
/** For a class, or an object of it. Null for classes that can't be saved. */
export function describe(cls: Cls, info: TypeInfo) { (cls as unknown as WithInfo).$info = info; }
export function infoOf(x: object): ComponentInfo | null { const c = typeof x === 'function' ? x : x.constructor; return own(c, '$info') ? (c as unknown as WithInfo).$info as ComponentInfo : null; }
export const engineComponent = (name: string): ComponentInfo | null => known.get(name) ?? null;
export const engineComponents = () => [...known.values()];

// --- describing values ------------------------------------------------------------------

type More = Partial<Omit<FieldInfo, 'name' | 'js' | 'type'>>;
const field = (name: string, type: FieldType, more?: More): FieldInfo => ({ name, js: name, type, ...more });
/** Short ways to write down which values a component has. */
export const F = {
  float: (name: string, more?: More) => field(name, { k: 'float' }, more),
  int: (name: string, more?: More) => field(name, { k: 'int' }, more),
  bool: (name: string, more?: More) => field(name, { k: 'bool' }, more),
  string: (name: string, more?: More) => field(name, { k: 'string' }, more),
  value: (name: string, type: string, more?: More) => field(name, { k: 'value', name: type }, more),
  vector2: (name: string, more?: More) => field(name, { k: 'value', name: 'Vector2' }, more),
  vector3: (name: string, more?: More) => field(name, { k: 'value', name: 'Vector3' }, more),
  color: (name: string, more?: More) => field(name, { k: 'value', name: 'Color' }, more),
  /** Values count from 0, unless given. */
  enum: (name: string, type: string, names: string[], more?: More & { values?: number[] }) => { const { values = names.map((_, i) => i), ...rest } = more ?? {}; return field(name, { k: 'enum', name: type, names, values, flags: false }, rest); },
  /** An object of the scene, or an asset. */
  ref: (name: string, type: string, more?: More) => field(name, { k: 'ref', name: type }, more),
  object: (name: string, type: string, fields: FieldInfo[], make?: () => object, more?: More) => field(name, { k: 'object', name: type, id: type, fields, make }, more),
  array: (name: string, of: FieldType, make?: () => object, more?: More) => field(name, { k: 'list', of: of.k === 'object' ? { ...of, make } : of, array: true }, more),
  list: (name: string, of: FieldType, make?: () => object, more?: More) => field(name, { k: 'list', of: of.k === 'object' ? { ...of, make } : of, array: false }, more),
};
