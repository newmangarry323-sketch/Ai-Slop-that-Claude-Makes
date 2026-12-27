import * as THREE from "three";
import type { RGB } from "./math";

/**
 * Draws thousands of rounded boxes in one go. The bevel stays the same width
 * whatever the box size, because corners are placed in the vertex shader.
 */
export class BoxBatch {
  static STRIDE = 24;
  readonly geometry = new THREE.InstancedBufferGeometry();
  private data: Float32Array;
  private buffer: THREE.InstancedInterleavedBuffer;
  count = 0;

  constructor(
    private bevelSegments: number,
    readonly capacity: number,
  ) {
    const n = bevelSegments * 2 + 1;
    const cube = new THREE.BoxGeometry(1, 1, 1, n, n, n);
    const pos = cube.getAttribute("position");
    const flat = cube.getAttribute("normal");
    const corner = new Float32Array(pos.count * 3);
    const normal = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const sx = Math.sign(v.x);
      const sy = Math.sign(v.y);
      const sz = Math.sign(v.z);
      corner.set([sx, sy, sz], i * 3);
      if (bevelSegments === 0) v.fromBufferAttribute(flat, i);
      else v.set(v.x - (sx * 0.5) / n, v.y - (sy * 0.5) / n, v.z - (sz * 0.5) / n);
      v.normalize();
      normal.set([v.x, v.y, v.z], i * 3);
    }
    this.geometry.setIndex(cube.getIndex());
    this.geometry.setAttribute("aCorner", new THREE.BufferAttribute(corner, 3));
    this.geometry.setAttribute("aNrm", new THREE.BufferAttribute(normal, 3));
    this.data = new Float32Array(capacity * BoxBatch.STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, BoxBatch.STRIDE);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ["iM0", "iM1", "iM2", "iHalf", "iCol", "iMisc"].forEach((name, i) =>
      this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    );
    this.geometry.instanceCount = 0;
  }

  push(
    m: ArrayLike<number>,
    hx: number,
    hy: number,
    hz: number,
    bevel: number,
    color: RGB,
    glow: number,
    gloss: number,
    unlit: boolean,
  ) {
    if (this.count >= this.capacity) return;
    const d = this.data;
    let o = this.count++ * BoxBatch.STRIDE;
    for (let row = 0; row < 3; row++) {
      d[o++] = m[row];
      d[o++] = m[row + 4];
      d[o++] = m[row + 8];
      d[o++] = m[row + 12];
    }
    d[o++] = hx;
    d[o++] = hy;
    d[o++] = hz;
    d[o++] = this.bevelSegments === 0 ? 0 : bevel;
    d[o++] = color[0];
    d[o++] = color[1];
    d[o++] = color[2];
    d[o++] = glow;
    d[o++] = gloss;
    d[o++] = unlit ? 1 : 0;
  }

  upload() {
    this.geometry.instanceCount = this.count;
    if (!this.count) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * BoxBatch.STRIDE);
    this.buffer.needsUpdate = true;
  }
}

/** Soft flat sprites: glows, flares, shadows, rings. */
export class SpriteBatch {
  static STRIDE = 12;
  readonly geometry = new THREE.InstancedBufferGeometry();
  private data: Float32Array;
  private buffer: THREE.InstancedInterleavedBuffer;
  count = 0;

  constructor(readonly capacity: number) {
    this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.geometry.setAttribute(
      "aQuad",
      new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2),
    );
    this.data = new Float32Array(capacity * SpriteBatch.STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, SpriteBatch.STRIDE);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ["iPos", "iAxis", "iCol"].forEach((name, i) =>
      this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    );
    this.geometry.instanceCount = 0;
  }

  push(
    x: number,
    y: number,
    z: number,
    spin: number,
    w: number,
    h: number,
    shape: number,
    flat: boolean,
    color: RGB,
    alpha: number,
  ) {
    if (this.count >= this.capacity) return;
    this.data.set(
      [x, y, z, spin, w, h, shape, flat ? 1 : 0, color[0], color[1], color[2], alpha],
      this.count++ * SpriteBatch.STRIDE,
    );
  }

  upload() {
    this.geometry.instanceCount = this.count;
    if (!this.count) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * SpriteBatch.STRIDE);
    this.buffer.needsUpdate = true;
  }
}
