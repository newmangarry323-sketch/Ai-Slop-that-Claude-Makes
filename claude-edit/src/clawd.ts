import type * as THREE from "three";
import { clamp, hex, PALETTE, type RGB } from "./engine/math";
import type { Stage, V3 } from "./engine/stage";

/**
 * Claude Code's little terminal mascot, rebuilt in 3D from the characters
 *
 *    ▐▛███▜▌
 *   ▝▜█████▛▘
 *     ▘▘ ▝▝
 *
 * One unit here is half a character wide. The body is 12 x 8 units, the eyes
 * are the two notches in the top row, and its feet stand at height 0.
 */
export type Pose = {
  at?: V3;
  /** Tip forward, turn, lean. Radians. */
  turn?: V3;
  size?: number;
  /** 1 is normal, less is flatter and wider. */
  squash?: number;
  /** Steps taken; one step per whole number. */
  walk?: number;
  stride?: number;
  /** Arms: 0 straight out, positive is up. Radians. */
  armL?: number;
  armR?: number;
  /** 1 open, 0 shut. */
  eyes?: number;
  angry?: number;
  /** Draws the eyes as two crosses. */
  knockedOut?: boolean;
  look?: [number, number];
  eyeColor?: RGB;
  eyeGlow?: number;
  color?: RGB;
  gloss?: number;
  detail?: "hero" | "crowd";
  /** Darkness of the soft shadow under it. */
  contact?: number;
  legs?: boolean;
};

export const ORANGE = hex(PALETTE.orange);
const EYE = hex("#0B0605");
const LEGS: [x: number, z: number, phase: number][] = [
  [-4.5, 1.9, 0],
  [-2.5, -1.9, 0.5],
  [2.5, -1.9, 0],
  [4.5, 1.9, 0.5],
];

export const clawdMatrix = (stage: Stage, p: Pose) => {
  const q = p.squash ?? 1;
  const s = p.size ?? 1;
  const wide = 1 / Math.sqrt(q);
  return stage.place(p.at ?? [0, 0, 0], p.turn ?? [0, 0, 0], [s * wide, s * q, s * wide]);
};

export const clawd = (stage: Stage, p: Pose = {}) => {
  const color = p.color ?? ORANGE;
  const detail = p.detail ?? "hero";
  const gloss = p.gloss ?? 0.45;
  const walk = (p.walk ?? 0) * Math.PI;
  const stride = p.stride ?? (p.walk === undefined ? 0 : 1);
  const bob = Math.abs(Math.sin(walk)) * 0.55 * stride;
  const sway = Math.sin(walk) * 0.055 * stride;

  const root = clawdMatrix(stage, p);
  const body = stage.place([0, bob, 0], [0, 0, sway], 1, root);
  const solid = (at: V3, size: V3, turn?: V3, parent = body, bevel = 0.3) =>
    stage.box(stage.place(at, turn, 1, parent), size, { color, gloss, detail, bevel });

  solid([0, 6, 0], [12, 8, 7]);
  // Arms hinge where they meet the body.
  const arm = (side: 1 | -1, angle: number) => {
    const hinge = stage.place([side * 5.8, 5, 0], [0, 0, side * angle], 1, body);
    solid([side * 1.2, 0, 0], [2.4, 2, 3], undefined, hinge);
  };
  arm(-1, (p.armL ?? 0) + Math.sin(walk) * 0.25 * stride);
  arm(1, (p.armR ?? 0) - Math.sin(walk) * 0.25 * stride);

  if (p.legs !== false) {
    for (const [x, z, phase] of LEGS) {
      const swing = Math.sin(walk + phase * 2 * Math.PI) * 0.55 * stride;
      const lift = Math.max(0, Math.cos(walk + phase * 2 * Math.PI)) * 0.7 * stride;
      const hip = stage.place([x, 2.3 + lift * 0.6, z], [swing, 0, 0], 1, root);
      solid([0, -1.15, 0], [1, 2.3, 1.3], undefined, hip, 0.18);
    }
  }

  const open = clamp(p.eyes ?? 1, 0.06, 1.4);
  const angry = p.angry ?? 0;
  const eyeColor = p.eyeColor ?? EYE;
  const glow = p.eyeGlow ?? 0;
  const [lx, ly] = p.look ?? [0, 0];
  for (const side of [-1, 1] as const) {
    if (p.knockedOut) {
      for (const spin of [-0.8, 0.8]) {
        const bar = stage.place([side * 3.5, 6.8, 3.5], [0, 0, spin], 1, body);
        stage.box(bar, [0.5, 2.3, 0.16], { color: eyeColor, unlit: true, bevel: 0.05, detail });
      }
      continue;
    }
    const at = stage.place(
      [side * 3.5 + lx, 7 + ly - angry * 0.35, 3.5],
      [0, 0, side * angry * 0.5],
      1,
      body,
    );
    stage.box(at, [1 + angry * 0.9, 2 * open * (1 - angry * 0.62), 0.16], {
      color: eyeColor,
      unlit: true,
      glow,
      bevel: 0.05,
      detail,
    });
    if (glow > 0) {
      const e = at.elements;
      const k = (0.55 + 0.1 * Math.min(6, glow)) * (p.size ?? 1);
      const halo: RGB = [eyeColor[0] * glow, eyeColor[1] * glow, eyeColor[2] * glow];
      stage.glow([e[12] + e[8] * 0.6, e[13] + e[9] * 0.6, e[14] + e[10] * 0.6], 2.6 * k, 2.2 * k, halo, {
        alpha: 0.22,
      });
    }
  }
  if (p.contact) {
    const [x, , z] = p.at ?? [0, 0, 0];
    const s = p.size ?? 1;
    stage.contact(x, z, 9.5 * s, 6.4 * s, p.contact, p.turn?.[1] ?? 0);
  }
  return body;
};

/** One cube of the voxel version. */
export type Voxel = {
  /** Position before anything moves it. */
  x: number;
  y: number;
  z: number;
  index: number;
  eye: boolean;
};

const VOXELS: Voxel[] = (() => {
  const list: Voxel[] = [];
  const add = (x: number, y: number, z: number, eye = false) =>
    list.push({ x, y, z, index: list.length, eye });
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 8; j++)
      for (let k = 0; k < 7; k++) {
        const outside = i === 0 || i === 11 || j === 0 || j === 7 || k === 0 || k === 6;
        const eye = k === 6 && (i === 2 || i === 9) && (j === 4 || j === 5);
        if (outside) add(i - 5.5, j + 2.5, k - 3, eye);
      }
  for (const side of [-1, 1])
    for (const x of [6.5, 7.5]) for (const y of [4.5, 5.5]) for (const z of [-1, 0, 1]) add(side * x, y, z);
  for (const [x, z] of LEGS) for (const y of [0.5, 1.5]) add(x, y, z);
  return list;
})();

/**
 * The same mascot made of about 400 loose cubes, so it can fall apart.
 * `move` says where each cube has gone.
 */
export const voxelClawd = (
  stage: Stage,
  p: Pose,
  move: (v: Voxel) => { by?: V3; turn?: V3; size?: number; glow?: number; color?: RGB },
) => {
  const root: THREE.Matrix4 = clawdMatrix(stage, p);
  const color = p.color ?? ORANGE;
  for (const v of VOXELS) {
    const m = move(v);
    const s = m.size ?? 1;
    if (s <= 0.01) continue;
    const [dx, dy, dz] = m.by ?? [0, 0, 0];
    stage.box(stage.place([v.x + dx, v.y + dy, v.z + dz], m.turn, s, root), [0.97, 0.97, 0.97], {
      color: v.eye ? (p.eyeColor ?? EYE) : (m.color ?? color),
      glow: v.eye ? (p.eyeGlow ?? 0) : (m.glow ?? 0),
      unlit: v.eye,
      gloss: p.gloss ?? 0.4,
      bevel: 0.1,
      detail: "crowd",
    });
  }
};
