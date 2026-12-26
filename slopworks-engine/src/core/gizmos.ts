// Lines that scripts draw in the editor, to show what can't be seen: how far an enemy looks, where a path goes.
import { Color, Matrix4x4, Vector3 } from '../math/index';
import type { DebugLine } from './log';

const ROUND = 32;
export class Gizmos {
  static color = new Color(1, 1, 1);
  private static way = Matrix4x4.identity;
  /** Where the lines go. */
  static _lines: DebugLine[] | null = null;
  /** Moves, turns and stretches everything that is drawn after it. */
  static get matrix() { return Gizmos.way.$clone(); } static set matrix(m: Matrix4x4) { Gizmos.way = m.$clone(); }
  static _begin(into: DebugLine[] | null) { Gizmos._lines = into; Gizmos.color = new Color(1, 1, 1); Gizmos.way = Matrix4x4.identity; }
  static DrawLine(from: Vector3, to: Vector3) { Gizmos._lines?.push({ a: Gizmos.way.MultiplyPoint3x4(from), b: Gizmos.way.MultiplyPoint3x4(to), color: Gizmos.color.$clone(), until: 0 }); }
  static DrawRay(from: Vector3, direction: Vector3) { Gizmos.DrawLine(from, Vector3.op_Addition(from, direction)); }
  static DrawWireCube(center: Vector3, size: Vector3) {
    const at = (i: number) => new Vector3(center.x + size.x * ((i & 1) - 0.5), center.y + size.y * ((i >> 1 & 1) - 0.5), center.z + size.z * ((i >> 2) - 0.5));
    for (let i = 0; i < 8; i++) for (const step of [1, 2, 4]) if (!(i & step)) Gizmos.DrawLine(at(i), at(i | step));
  }
  static DrawWireSphere(center: Vector3, radius: number) {
    for (const [a, b] of [['x', 'y'], ['y', 'z'], ['z', 'x']] as const) {
      const at = (i: number) => { const p = center.$clone(); p[a] += Math.cos(i / ROUND * 2 * Math.PI) * radius; p[b] += Math.sin(i / ROUND * 2 * Math.PI) * radius; return p; };
      for (let i = 0; i < ROUND; i++) Gizmos.DrawLine(at(i), at(i + 1));
    }
  }
  /** Lines only, like everything here. */
  static DrawCube(center: Vector3, size: Vector3) { Gizmos.DrawWireCube(center, size); }
  static DrawSphere(center: Vector3, radius: number) { Gizmos.DrawWireSphere(center, radius); }
}
