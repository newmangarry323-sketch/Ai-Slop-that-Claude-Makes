import * as THREE from "three";
import { BoxBatch, SpriteBatch } from "./batches";
import { hex, PALETTE, rand, srand, type RGB } from "./math";
import * as S from "./shaders";
import { WordCache, type Voice } from "./words";

export type V3 = [number, number, number];

export type Post = {
  /** 0 film, 1 terminal characters, 2 print dots, 3 heat, 4 big pixels, 5 outlines */
  look: number;
  exposure: number;
  bloom: number;
  bloomFrom: number;
  rays: number;
  raysFrom: [number, number];
  raysLength: number;
  fringe: number;
  split: number;
  bulge: number;
  vignette: number;
  grain: number;
  saturation: number;
  contrast: number;
  scan: number;
  fade: number;
  ink: RGB;
  paper: RGB;
  flash: RGB;
  flashAmount: number;
};

const defaultPost = (): Post => ({
  look: 0,
  exposure: 1,
  bloom: 0.55,
  bloomFrom: 0.8,
  rays: 0,
  raysFrom: [0.5, 0.6],
  raysLength: 0.55,
  fringe: 0.012,
  split: 0,
  bulge: 0,
  vignette: 0.45,
  grain: 0.045,
  saturation: 1.05,
  contrast: 1.06,
  scan: 0,
  fade: 1,
  ink: hex(PALETTE.ink),
  paper: hex(PALETTE.cream),
  flash: [0.94, 0.93, 0.9], // already screen colour
  flashAmount: 0,
});

export type Lamp = { from: V3; color: RGB };
export type LightRig = {
  key?: Lamp;
  fill?: Lamp;
  rimA?: Lamp;
  rimB?: Lamp;
  sky?: RGB;
  ground?: RGB;
  fog?: RGB;
  fogDensity?: number;
  /** Half-width of the area that receives shadows; 0 turns shadows off. */
  shadow?: number;
  shadowAt?: V3;
  shadowSoftness?: number;
};

type BoxLook = {
  color?: RGB;
  bevel?: number;
  glow?: number;
  gloss?: number;
  unlit?: boolean;
  detail?: "hero" | "crowd" | "dust";
};

type WordLook = {
  voice?: Voice;
  size?: number;
  color?: RGB;
  alpha?: number;
  align?: "left" | "center" | "right";
  spin?: number;
  stretchX?: number;
  stretchY?: number;
  glitch?: number;
  seed?: number;
  wipe?: number;
};

/** Offsets that differ between the sub-frames averaged into one frame. */
export type Jitter = {
  pixel: [number, number];
  lens: [number, number];
  light: [number, number];
  floor: [number, number];
};

const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [1, 1, 1];

/**
 * Shots draw onto the stage from scratch for every moment in time: nothing is
 * remembered from one frame to the next, so any frame can be rendered alone.
 */
export class Stage {
  readonly words = new WordCache();
  readonly scene = new THREE.Scene();
  readonly overlay = new THREE.Scene();
  readonly shadowScene = new THREE.Scene();
  readonly dummyCamera = new THREE.Camera();
  post = defaultPost();
  tick = 0;
  jitter: Jitter = { pixel: [0, 0], lens: [0, 0], light: [0, 0], floor: [0, 0] };
  shadowOn = false;
  /** Turn off to borrow a shot without its words. */
  captions = true;

  private hero = new BoxBatch(3, 400);
  private crowd = new BoxBatch(1, 6000);
  private dust = new BoxBatch(0, 9000);
  private glows = new SpriteBatch(1500);
  private blobs = new SpriteBatch(700);
  private pictures = new Map<string, THREE.Texture>();
  private cam = new THREE.PerspectiveCamera(35, 1, 0.5, 1200);
  private m = new THREE.Matrix4();
  private m2 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, "YXZ");
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  // Uniforms shared by every 3D material.
  readonly world: Record<string, THREE.IUniform> = {
    uVP: { value: new THREE.Matrix4() },
    uCam: { value: new THREE.Vector3() },
    uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
    uKeyCol: { value: new THREE.Color() },
    uFillDir: { value: new THREE.Vector3(0, 1, 0) },
    uFillCol: { value: new THREE.Color() },
    uRimDirA: { value: new THREE.Vector3(0, 1, 0) },
    uRimColA: { value: new THREE.Color() },
    uRimDirB: { value: new THREE.Vector3(0, 1, 0) },
    uRimColB: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() },
    uFogDensity: { value: 0 },
    uShadowOn: { value: 0 },
    uShadow: { value: null },
    uShadowM: { value: new THREE.Matrix4() },
    uRight: { value: new THREE.Vector3(1, 0, 0) },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
  };
  private overlayVP: THREE.IUniform = { value: new THREE.Matrix4() };
  readonly shadowVP: THREE.IUniform = { value: new THREE.Matrix4() };

  private backdropMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private floorMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private burstMeshes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private mirrored: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private worldQuads: Quads;
  private overlayQuads: Quads;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    const material = (
      vertexShader: string,
      fragmentShader: string,
      own: Record<string, THREE.IUniform> = {},
      extra: Partial<THREE.ShaderMaterialParameters> = {},
    ) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { ...this.world, ...own },
        // Everything goes in one list so `renderOrder` alone decides the order.
        transparent: true,
        blending: THREE.NoBlending,
        ...extra,
      });
    const add = <T extends THREE.ShaderMaterial>(
      scene: THREE.Scene,
      geometry: THREE.BufferGeometry,
      mat: T,
      order: number,
    ) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      return mesh;
    };
    const over = {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
    } as const;
    const plus = {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthWrite: false,
    } as const;

    this.backdropMesh = add(
      this.scene,
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: S.SCREEN_VERT,
        fragmentShader: S.BACKDROP_FRAG,
        uniforms: {
          uInner: { value: new THREE.Color() },
          uOuter: { value: new THREE.Color() },
          uSpot: { value: new THREE.Vector4() },
          uTime: { value: 0 },
          uSmoke: { value: 0 },
        },
        transparent: true,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
      -100,
    );

    const burst = burstGeometry();
    this.burstMeshes = [0, 1].map((i) =>
      add(
        this.scene,
        burst,
        material(
          S.BURST_VERT,
          S.BURST_FRAG,
          {
            uCore: { value: new THREE.Color() },
            uTip: { value: new THREE.Color() },
            uAlpha: { value: 1 },
          },
          { ...plus, side: THREE.DoubleSide },
        ),
        i ? -60 : -50,
      ),
    );

    const up = { uMirror: { value: 1 } };
    const down = { uMirror: { value: -1 } };
    const mirrorVP = { uVP: { value: new THREE.Matrix4() } };
    this.mirrored = [];
    for (const batch of [this.hero, this.crowd, this.dust]) {
      this.mirrored.push(
        add(
          this.scene,
          batch.geometry,
          material(S.BOX_VERT, S.BOX_FRAG, { ...down, ...mirrorVP }, { side: THREE.BackSide }),
          -40,
        ),
      );
      add(this.scene, batch.geometry, material(S.BOX_VERT, S.BOX_FRAG, up), 0);
      add(
        this.shadowScene,
        batch.geometry,
        new THREE.ShaderMaterial({
          vertexShader: S.BOX_VERT,
          fragmentShader: S.BOX_DEPTH_FRAG,
          uniforms: { uVP: this.shadowVP, ...up },
          colorWrite: false,
        }),
        0,
      );
    }

    const plane = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2);
    this.floorMesh = add(
      this.scene,
      plane,
      material(
        S.FLOOR_VERT,
        S.FLOOR_FRAG,
        {
          ...up,
          uCol: { value: new THREE.Color() },
          uPoolCol: { value: new THREE.Color() },
          uTileCol: { value: new THREE.Color() },
          uPool: { value: new THREE.Vector4() },
          uReflect: { value: 0 },
          uTiles: { value: 0 },
          uTileSize: { value: 5 },
          uTick: { value: 0 },
          uBeat: { value: 0 },
          uShadowDark: { value: 0 },
        },
        {
          blending: THREE.CustomBlending,
          blendSrc: THREE.SrcAlphaFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        },
      ),
      -30,
    );

    add(
      this.scene,
      this.blobs.geometry,
      material(
        S.SPRITE_VERT,
        S.SPRITE_FRAG,
        {},
        {
          ...over,
          side: THREE.DoubleSide,
        },
      ),
      -20,
    );
    add(
      this.scene,
      this.glows.geometry,
      material(
        S.SPRITE_VERT,
        S.SPRITE_FRAG,
        {},
        {
          ...plus,
          side: THREE.DoubleSide,
        },
      ),
      20,
    );

    this.worldQuads = new Quads(this.scene, 10, { uVP: this.world.uVP }, { ...over, side: THREE.DoubleSide });
    this.overlayQuads = new Quads(
      this.overlay,
      0,
      { uVP: this.overlayVP },
      { ...over, depthTest: false, side: THREE.DoubleSide },
    );
  }

  addPicture(name: string, texture: THREE.Texture) {
    this.pictures.set(name, texture);
  }

  setShadowMap(texture: THREE.Texture) {
    this.world.uShadow.value = texture;
  }

  /** Clears the stage before a shot draws one moment. */
  begin(tick: number, jitter: Jitter) {
    this.tick = tick;
    this.jitter = jitter;
    this.post = defaultPost();
    this.hero.count = this.crowd.count = this.dust.count = 0;
    this.glows.count = this.blobs.count = 0;
    this.worldQuads.reset();
    this.overlayQuads.reset();
    this.backdropMesh.visible = this.floorMesh.visible = false;
    this.burstMeshes.forEach((b) => (b.visible = false));
    this.mirrored.forEach((b) => (b.visible = false));
    this.shadowOn = false;
    this.captions = true;
    this.light({});
    this.shakeOverlay(0, 0, 0, 1);
  }

  end() {
    [this.hero, this.crowd, this.dust, this.glows, this.blobs].forEach((b) => b.upload());
  }

  // ---------------------------------------------------------------- camera

  /**
   * `shake` moves the picture in screen heights, `roll` is in radians.
   * `lens` is the size of the lens opening: bigger means blurrier backgrounds.
   */
  camera(o: {
    from: V3;
    to: V3;
    fov?: number;
    roll?: number;
    shake?: [number, number];
    lens?: number;
    focus?: number;
  }) {
    const cam = this.cam;
    cam.fov = o.fov ?? 35;
    cam.aspect = this.width / this.height;
    cam.position.set(...o.from);
    cam.up.set(0, 1, 0);
    cam.lookAt(...o.to);
    cam.rotateZ(o.roll ?? 0);
    cam.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const distance = o.focus ?? this.v.set(...o.to).distanceTo(cam.position);
    const lens = o.lens ?? 0;
    const lx = this.jitter.lens[0] * lens;
    const ly = this.jitter.lens[1] * lens;
    cam.position.addScaledVector(right, lx).addScaledVector(up, ly);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const p = cam.projectionMatrix.elements;
    // Slide the frustum back so the plane in focus stays put.
    p[8] -= (lx / distance) * p[0];
    p[9] -= (ly / distance) * p[5];
    p[8] += (this.jitter.pixel[0] * 2) / this.width - (o.shake?.[0] ?? 0) * 2 * (this.height / this.width);
    p[9] += (this.jitter.pixel[1] * 2) / this.height - (o.shake?.[1] ?? 0) * 2;
    this.world.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.world.uCam.value.copy(cam.position);
    this.world.uRight.value.copy(right);
    this.world.uUp.value.copy(up);
    // The floor reflection is a mirrored copy, smeared a little by the jitter.
    const smear = new THREE.Matrix4().set(
      1,
      this.jitter.floor[0],
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      this.jitter.floor[1],
      1,
      0,
      0,
      0,
      0,
      1,
    );
    this.mirrored.forEach((mesh) =>
      mesh.material.uniforms.uVP.value.multiplyMatrices(this.world.uVP.value, smear),
    );
    this.smear = smear;
  }
  private smear = new THREE.Matrix4();

  /** Where a point in the world lands on the picture, 0..1 from bottom left. */
  project(p: V3): [number, number] {
    this.v.set(...p).applyMatrix4(this.world.uVP.value);
    return [this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5];
  }

  /** Moves words and pictures that sit on the screen. Units: 1080 x 1920. */
  shakeOverlay(x: number, y: number, roll: number, zoom: number) {
    const W = 1080;
    const H = (1080 * this.height) / this.width;
    const c = Math.cos(roll) * zoom;
    const s = Math.sin(roll) * zoom;
    const jx = this.jitter.pixel[0] * (W / this.width);
    const jy = this.jitter.pixel[1] * (H / this.height);
    this.overlayVP.value.set(
      (c * 2) / W,
      (-s * 2) / W,
      0,
      ((x + jx) * 2) / W,
      (s * 2) / H,
      (c * 2) / H,
      0,
      ((y + jy) * 2) / H,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
    );
  }

  // ---------------------------------------------------------------- light

  light(o: LightRig) {
    const w = this.world;
    const lamp = (dir: string, col: string, l?: Lamp) => {
      w[dir].value.set(...(l?.from ?? [0, 1, 0])).normalize();
      w[col].value.setRGB(...(l?.color ?? BLACK));
    };
    lamp("uKeyDir", "uKeyCol", o.key);
    lamp("uFillDir", "uFillCol", o.fill);
    lamp("uRimDirA", "uRimColA", o.rimA);
    lamp("uRimDirB", "uRimColB", o.rimB);
    w.uSky.value.setRGB(...(o.sky ?? BLACK));
    w.uGround.value.setRGB(...(o.ground ?? BLACK));
    w.uFogCol.value.setRGB(...(o.fog ?? BLACK));
    w.uFogDensity.value = o.fogDensity ?? 0;
    this.shadowOn = !!(o.shadow && o.key);
    w.uShadowOn.value = this.shadowOn ? 1 : 0;
    if (this.shadowOn && o.key) {
      const size = o.shadow!;
      const soft = o.shadowSoftness ?? 0.08;
      const at = new THREE.Vector3(...(o.shadowAt ?? [0, 4, 0]));
      const dir = new THREE.Vector3(...o.key.from).normalize();
      const side = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
      const upv = new THREE.Vector3().crossVectors(dir, side);
      dir
        .addScaledVector(side, this.jitter.light[0] * soft)
        .addScaledVector(upv, this.jitter.light[1] * soft)
        .normalize();
      const cam = new THREE.OrthographicCamera(-size, size, size, -size, 1, size * 8);
      cam.position.copy(at).addScaledVector(dir, size * 4);
      cam.lookAt(at);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      this.shadowVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      w.uShadowM.value.copy(this.shadowVP.value);
    }
  }

  // ---------------------------------------------------------------- set

  backdrop(o: {
    inner: RGB;
    outer: RGB;
    at?: [number, number];
    size?: number;
    smoke?: number;
    time?: number;
  }) {
    const u = this.backdropMesh.material.uniforms;
    this.backdropMesh.visible = true;
    u.uInner.value.setRGB(...o.inner);
    u.uOuter.value.setRGB(...o.outer);
    u.uSpot.value.set(o.at?.[0] ?? 0.5, o.at?.[1] ?? 0.5, o.size ?? 0.5, 0);
    u.uSmoke.value = o.smoke ?? 0;
    u.uTime.value = o.time ?? 0;
  }

  floor(o: {
    color: RGB;
    pool?: RGB;
    poolAt?: [number, number];
    poolSize?: number;
    reflect?: number;
    tiles?: number;
    tileColor?: RGB;
    tileSize?: number;
    beat?: number;
    shadow?: number;
  }) {
    const u = this.floorMesh.material.uniforms;
    this.floorMesh.visible = true;
    u.uCol.value.setRGB(...o.color);
    u.uPoolCol.value.setRGB(...(o.pool ?? BLACK));
    u.uPool.value.set(o.poolAt?.[0] ?? 0, o.poolAt?.[1] ?? 0, o.poolSize ?? 30, 0);
    u.uReflect.value = o.reflect ?? 0;
    u.uTiles.value = o.tiles ?? 0;
    u.uTileSize.value = o.tileSize ?? 5;
    u.uTileCol.value.setRGB(...(o.tileColor ?? BLACK));
    u.uTick.value = this.tick;
    u.uBeat.value = o.beat ?? 0;
    u.uShadowDark.value = o.shadow ?? 0;
    this.mirrored.forEach((m) => (m.visible = (o.reflect ?? 0) > 0));
  }

  burst(o: {
    at: V3;
    size: number;
    spin?: number;
    core?: RGB;
    tip?: RGB;
    alpha?: number;
    mirror?: number;
    tilt?: number;
  }) {
    this.burstMeshes.forEach((mesh, i) => {
      const alpha = (o.alpha ?? 1) * (i ? (o.mirror ?? 0) : 1);
      mesh.visible = alpha > 0;
      if (!mesh.visible) return;
      const u = mesh.material.uniforms;
      u.uCore.value.setRGB(...(o.core ?? [9, 4.2, 1.6]));
      u.uTip.value.setRGB(...(o.tip ?? [5, 1.1, 0.22]));
      u.uAlpha.value = alpha;
      this.e.set(o.tilt ?? 0, 0, o.spin ?? 0);
      mesh.matrix.compose(
        this.v.set(...o.at),
        this.q.setFromEuler(this.e),
        new THREE.Vector3(o.size, o.size, o.size),
      );
      if (i) {
        mesh.matrix.premultiply(this.m2.makeScale(1, -1, 1)).premultiply(this.smear);
      }
      mesh.matrixWorld.copy(mesh.matrix);
    });
  }

  // ---------------------------------------------------------------- props

  /** A moved, turned and scaled place to put things. Angles in radians. */
  place(p: V3, turn: V3 = [0, 0, 0], scale: number | V3 = 1, parent?: THREE.Matrix4) {
    const s =
      typeof scale === "number" ? this.one.clone().multiplyScalar(scale) : new THREE.Vector3(...scale);
    this.e.set(...turn);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), this.q.setFromEuler(this.e), s);
    return parent ? m.premultiply(parent) : m;
  }

  /** `size` is the full width, height and depth. */
  box(at: THREE.Matrix4 | V3, size: V3, o: BoxLook = {}) {
    const m = Array.isArray(at) ? this.m.makeTranslation(...at) : at;
    const batch = o.detail === "dust" ? this.dust : o.detail === "crowd" ? this.crowd : this.hero;
    batch.push(
      m.elements,
      size[0] / 2,
      size[1] / 2,
      size[2] / 2,
      o.bevel ?? 0.22,
      o.color ?? WHITE,
      o.glow ?? 0,
      o.gloss ?? 0.5,
      o.unlit ?? false,
    );
  }

  /** Adds light. shape: 0 round, 1 streak, 3 ring, 4 solid tile. */
  glow(
    at: V3,
    w: number,
    h: number,
    color: RGB,
    o: { shape?: number; spin?: number; flat?: boolean; alpha?: number } = {},
  ) {
    this.glows.push(
      at[0],
      at[1],
      at[2],
      o.spin ?? 0,
      w,
      h,
      o.shape ?? 0,
      o.flat ?? false,
      color,
      o.alpha ?? 1,
    );
  }

  /** A soft dark patch on the floor, so things look like they touch it. */
  contact(x: number, z: number, w: number, d: number, dark: number, spin = 0) {
    this.blobs.push(x, 0.02, z, -spin, w, d, 2, true, BLACK, dark);
  }

  /** A word in the 3D world; `size` is the font size in world units. */
  sign(text: string, at: THREE.Matrix4, size: number, o: Omit<WordLook, "size"> = {}) {
    this.putWord(this.worldQuads, text, at, size, 640, o);
  }

  /** A word on the screen. Middle is 0,0; the picture is 1080 x 1920. */
  word(text: string, x: number, y: number, o: WordLook = {}) {
    if (!this.captions) return;
    const size = o.size ?? 100;
    const at = this.place([x, y, 0], [0, 0, o.spin ?? 0]);
    this.putWord(this.overlayQuads, text, at, size, size, o);
  }

  private putWord(quads: Quads, text: string, at: THREE.Matrix4, size: number, detail: number, o: WordLook) {
    if (!text || (o.alpha ?? 1) <= 0) return;
    const voice = o.voice ?? "black";
    const w = this.words.get(text, voice, detail);
    const line = this.words.measure(text, voice, size);
    const align = o.align ?? "center";
    const shift = align === "center" ? 0 : align === "left" ? line / 2 : -line / 2;
    const sx = o.stretchX ?? 1;
    const sy = o.stretchY ?? 1;
    const m = new THREE.Matrix4().makeTranslation(shift, w.lift * size * sy, 0);
    m.multiply(this.m2.makeScale(w.width * size * sx, w.height * size * sy, 1));
    m.premultiply(at);
    quads.put(m, w.texture, {
      color: o.color ?? hex(PALETTE.cream),
      alpha: o.alpha ?? 1,
      text: true,
      glitch: o.glitch ?? 0,
      seed: o.seed ?? 0,
      wipe: o.wipe ?? 1,
    });
  }

  /** Spinner star, frame 0..5, on the screen. */
  star(frame: number, x: number, y: number, size: number, color: RGB, spin = 0, alpha = 1) {
    if (!this.captions) return;
    this.overlayQuads.put(this.place([x, y, 0], [0, 0, spin], [size, size, 1]), this.words.star(frame), {
      color,
      alpha,
      text: true,
    });
  }

  /** A picture in the world (`onScreen: false`) or flat on the screen. */
  picture(
    name: string,
    at: THREE.Matrix4,
    w: number,
    o: {
      onScreen?: boolean;
      bright?: number;
      alpha?: number;
      crop?: [number, number, number, number];
      aspect?: number;
      round?: number;
      glitch?: number;
      seed?: number;
      tint?: RGB;
    } = {},
  ) {
    const texture = this.pictures.get(name);
    if (!texture) throw new Error(`No picture called ${name}`);
    const image = texture.image as { width: number; height: number };
    const crop = o.crop ?? [0, 0, 1, 1];
    const aspect = o.aspect ?? (image.width * (crop[2] - crop[0])) / (image.height * (crop[3] - crop[1]));
    const m = new THREE.Matrix4().makeScale(w, w / aspect, 1).premultiply(at);
    const b = o.bright ?? 1;
    const tint = o.tint ?? WHITE;
    (o.onScreen ? this.overlayQuads : this.worldQuads).put(m, texture, {
      color: [tint[0] * b, tint[1] * b, tint[2] * b],
      alpha: o.alpha ?? 1,
      text: false,
      crop,
      aspect,
      round: o.round ?? 0.02,
      glitch: o.glitch ?? 0,
      seed: o.seed ?? 0,
    });
  }

  /** A flat rectangle of colour on the screen. */
  panel(
    x: number,
    y: number,
    w: number,
    h: number,
    color: RGB,
    o: { round?: number; alpha?: number; spin?: number } = {},
  ) {
    this.overlayQuads.put(this.place([x, y, 0], [0, 0, o.spin ?? 0], [w, h, 1]), this.whitePixel, {
      color,
      alpha: o.alpha ?? 1,
      text: false,
      aspect: w / h,
      round: (o.round ?? 0) / h,
    });
  }
  private whitePixel = (() => {
    const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  })();

  /** Sparks drifting up. */
  embers(
    count: number,
    o: { spread: V3; rise?: number; color?: RGB; size?: number; seed?: number; center?: V3 },
  ) {
    const t = this.tick;
    const c = o.center ?? [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const s = o.seed ?? 0;
      const speed = (0.6 + rand(i, 2, s)) * (o.rise ?? 1);
      const y = (((rand(i, 1, s) * o.spread[1] + t * speed) % o.spread[1]) + o.spread[1]) % o.spread[1];
      const x = srand(i, 3, s) * o.spread[0] + Math.sin(t * 0.7 + i) * 0.8;
      const z = srand(i, 4, s) * o.spread[2] + Math.cos(t * 0.6 + i * 1.7) * 0.8;
      const blink = 0.55 + 0.45 * Math.sin(t * (1 + rand(i, 5, s) * 3) + i);
      const size = (o.size ?? 0.35) * (0.4 + rand(i, 6, s));
      const k = blink * Math.min(1, y / 4) * Math.min(1, (o.spread[1] - y) / 8);
      const col = o.color ?? [7, 2.1, 0.5];
      this.glow([c[0] + x, c[1] + y, c[2] + z], size, size, col, { alpha: k });
    }
  }
}

/** Reusable textured rectangles. */
class Quads {
  private pool: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private used = 0;
  private plane = new THREE.PlaneGeometry(1, 1);
  constructor(
    private scene: THREE.Scene,
    private order: number,
    private shared: Record<string, THREE.IUniform>,
    private params: Partial<THREE.ShaderMaterialParameters>,
  ) {}
  reset() {
    this.used = 0;
    this.pool.forEach((m) => (m.visible = false));
  }
  put(
    matrix: THREE.Matrix4,
    texture: THREE.Texture,
    o: {
      color: RGB;
      alpha: number;
      text: boolean;
      glitch?: number;
      seed?: number;
      wipe?: number;
      crop?: [number, number, number, number];
      aspect?: number;
      round?: number;
    },
  ) {
    let mesh = this.pool[this.used];
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.plane,
        new THREE.ShaderMaterial({
          vertexShader: S.QUAD_VERT,
          fragmentShader: S.QUAD_FRAG,
          transparent: true,
          uniforms: {
            ...this.shared,
            tMap: { value: null },
            uColor: { value: new THREE.Color() },
            uAlpha: { value: 1 },
            uGlitch: { value: 0 },
            uSeed: { value: 0 },
            uText: { value: 0 },
            uRound: { value: 0 },
            uAspect: { value: 1 },
            uWipe: { value: 1 },
            uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
          },
          ...this.params,
        }),
      );
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.pool.push(mesh);
    }
    mesh.renderOrder = this.order + this.used * 0.01;
    this.used++;
    mesh.visible = true;
    mesh.matrix.copy(matrix);
    mesh.matrixWorld.copy(matrix);
    const u = mesh.material.uniforms;
    u.tMap.value = texture;
    u.uColor.value.setRGB(...o.color);
    u.uAlpha.value = o.alpha;
    u.uText.value = o.text ? 1 : 0;
    u.uGlitch.value = o.glitch ?? 0;
    u.uSeed.value = o.seed ?? 0;
    u.uWipe.value = o.wipe ?? 1;
    u.uAspect.value = o.aspect ?? 1;
    u.uRound.value = o.round ?? 0;
    u.uCrop.value.set(...(o.crop ?? [0, 0, 1, 1]));
  }
}

/** Twelve uneven rays, drawn by hand in code. */
const burstGeometry = () => {
  const shapes: THREE.Shape[] = [];
  const N = 12;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + srand(i, 11) * 0.09;
    const length = 0.8 + rand(i, 12) * 0.2;
    const tip = 0.052 + rand(i, 13) * 0.018;
    const root = 0.03;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const at = (along: number, across: number): [number, number] => [
      dx * along - dy * across,
      dy * along + dx * across,
    ];
    const s = new THREE.Shape();
    s.moveTo(...at(0, -root));
    s.lineTo(...at(length * 0.93, -tip));
    s.lineTo(...at(length * 0.985, -tip * 0.7));
    s.lineTo(...at(length, 0));
    s.lineTo(...at(length * 0.985, tip * 0.7));
    s.lineTo(...at(length * 0.93, tip));
    s.lineTo(...at(0, root));
    shapes.push(s);
  }
  return new THREE.ShapeGeometry(shapes);
};
