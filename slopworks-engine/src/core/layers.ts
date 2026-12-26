// Choosing layers: `Physics.Raycast(from, way, 100, LayerMask.GetMask("Ground"))`.
import { state } from './object';
import { value } from './values';

const layers = () => state.engine.project.settings.layers;
/** A choice of layers: a number with one bit for each. */
export class LayerMask {
  value: number;
  constructor(value = 0) { this.value = value | 0; }
  /** −1 if there is none with this name. */
  static NameToLayer(name: string) { return name ? layers().indexOf(name) : -1; }
  static LayerToName(layer: number) { return layers()[layer] ?? ''; }
  static GetMask(...names: string[]) { return names.reduce((m, n) => { const i = LayerMask.NameToLayer(n); if (i < 0) state.engine.warn(`There is no layer called '${n}'. Layers get their names in the project settings.`); return i < 0 ? m : m | 1 << i; }, 0); }
  static op_Implicit_int(m: LayerMask) { return m.value; }
  static op_Implicit_LayerMask(n: number) { return new LayerMask(n); }
  Equals(o: unknown) { return o instanceof LayerMask && o.value === this.value; }
  $clone() { return new LayerMask(this.value); }
  GetHashCode() { return this.value; }
}
value('LayerMask', { cls: LayerMask, write: v => v.value, read: j => typeof j === 'number' ? new LayerMask(j) : undefined, copy: v => v.$clone(), zero: () => new LayerMask() });
