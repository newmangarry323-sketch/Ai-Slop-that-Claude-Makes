import * as THREE from "three";
import { FPS, secondsToTicks } from "../song";
import * as S from "./shaders";
import { Stage, type Jitter } from "./stage";
import { loadFonts } from "./words";

export type Shot = {
  /** Shown in the cut list near the end of the video. */
  name: string;
  /** Where it starts and ends, in drum hits from the start of the edit. */
  from: number;
  to: number;
  /** Draws one moment. `k` = hits since this shot began, `tick` = since the start. */
  draw: (stage: Stage, k: number, tick: number) => void;
  /** Sub-frames averaged into each frame (smoother blur, slower render). */
  samples?: number;
  /** Pictures per hit inside this shot, if it cuts faster than the drum. */
  cuts?: number;
};

const halton = (i: number, base: number) => {
  let f = 1;
  let r = 0;
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
};
const jitters = (n: number): Jitter[] =>
  Array.from({ length: n }, (_, i) => {
    if (n === 1) return { pixel: [0, 0], lens: [0, 0], light: [0, 0], floor: [0, 0] };
    const disc = (r: number, a: number): [number, number] => [
      Math.sqrt(r) * Math.cos(a),
      Math.sqrt(r) * Math.sin(a),
    ];
    const golden = i * 2.399963;
    return {
      pixel: [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5],
      lens: disc((i + 0.5) / n, golden),
      light: disc((((i * 5) % n) + 0.5) / n, golden * 1.7),
      floor: [(halton(i + 1, 5) - 0.5) * 0.16, (halton(i + 1, 7) - 0.5) * 0.3],
    };
  });

/** Runs the shots and develops the picture. */
export class Engine {
  readonly stage: Stage;
  private renderer: THREE.WebGLRenderer;
  private sub: THREE.WebGLRenderTarget;
  private sum: THREE.WebGLRenderTarget;
  private shadow: THREE.WebGLRenderTarget;
  private bloom: THREE.WebGLRenderTarget[] = [];
  private rays: THREE.WebGLRenderTarget[];
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private quadScene = new THREE.Scene();
  private addPass: THREE.ShaderMaterial;
  private brightPass: THREE.ShaderMaterial;
  private downPass: THREE.ShaderMaterial;
  private upPass: THREE.ShaderMaterial;
  private raysPass: THREE.ShaderMaterial;
  private looks = new Map<number, THREE.ShaderMaterial>();
  private glyphs: THREE.Texture | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    readonly width: number,
    readonly height: number,
    private shots: Shot[],
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(width, height, false);
    this.renderer.autoClear = false;
    this.stage = new Stage(width, height);

    const target = (w: number, h: number, depthBuffer = false) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer,
      });
    this.sub = target(width, height, true);
    this.sum = target(width, height);
    for (let i = 1; i <= 6; i++) this.bloom.push(target(width / 2 ** i, height / 2 ** i));
    this.rays = [target(width / 4, height / 4), target(width / 4, height / 4)];
    this.shadow = new THREE.WebGLRenderTarget(1024, 1024, {
      depthTexture: new THREE.DepthTexture(1024, 1024),
    });
    this.stage.setShadowMap(this.shadow.depthTexture!);

    const pass = (
      fragmentShader: string,
      uniforms: Record<string, unknown>,
      extra: Partial<THREE.ShaderMaterialParameters> = {},
    ) =>
      new THREE.ShaderMaterial({
        vertexShader: S.SCREEN_VERT,
        fragmentShader,
        uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        ...extra,
      });
    this.addPass = pass(
      S.ADD_FRAG,
      { tMap: null, uK: 1 },
      {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      },
    );
    this.brightPass = pass(S.BRIGHT_FRAG, { tMap: null, uPx: new THREE.Vector2(), uK: 0.8 });
    this.downPass = pass(S.DOWN_FRAG, { tMap: null, uPx: new THREE.Vector2() });
    this.upPass = pass(
      S.UP_FRAG,
      { tMap: null, uPx: new THREE.Vector2(), uK: 1 },
      {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      },
    );
    this.raysPass = pass(S.RAYS_FRAG, { tMap: null, uFrom: new THREE.Vector2(), uK: 0.5 });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.addPass);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Loads fonts and pictures. `url` turns "footage/a.jpg" into an address. */
  async load(url: (path: string) => string, pictures: string[]) {
    await loadFonts(url);
    const loader = new THREE.TextureLoader();
    await Promise.all(
      pictures.map(async (name) => {
        const texture = await loader.loadAsync(url(`footage/${name}.jpg`));
        texture.colorSpace = THREE.NoColorSpace;
        texture.anisotropy = 4;
        this.stage.addPicture(name, texture);
      }),
    );
    this.glyphs = this.stage.words.glyphRamp();
  }

  dispose() {
    this.renderer.dispose();
  }

  shotAt(tick: number): Shot | undefined {
    return this.shots.find((s) => tick >= s.from && tick < s.to);
  }

  private screen(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = false) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    if (clear) this.renderer.clear();
    this.renderer.render(this.quadScene, this.stage.dummyCamera);
  }

  render(frame: number, quality: { samples?: number } = {}) {
    const { renderer, stage } = this;
    // A cut belongs to the frame that is on screen when the drum sounds.
    const lastTick = secondsToTicks((frame + 0.999) / FPS);
    const shot = this.shotAt(Math.max(0, lastTick));
    if (!shot) {
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      return;
    }
    // Blur stays on the new side of a cut, so two pictures never mix.
    const cuts = shot.cuts ?? 1;
    const start = Math.max(shot.from, Math.floor(lastTick * cuts) / cuts);
    const end = Math.min(shot.to, start + 1 / cuts) - 1e-4;
    const n = Math.max(1, quality.samples ?? shot.samples ?? 8);
    const jitter = jitters(n);
    renderer.setClearColor(0x000000, 0);
    for (let i = 0; i < n; i++) {
      const tick = Math.min(end, Math.max(start, secondsToTicks((frame + (i + 0.5) / n) / FPS)));
      stage.begin(tick, jitter[i]);
      shot.draw(stage, tick - shot.from, tick);
      stage.end();
      if (stage.shadowOn) {
        renderer.setRenderTarget(this.shadow);
        renderer.clear();
        renderer.render(stage.shadowScene, stage.dummyCamera);
      }
      renderer.setRenderTarget(this.sub);
      renderer.clear();
      renderer.render(stage.scene, stage.dummyCamera);
      renderer.render(stage.overlay, stage.dummyCamera);
      this.addPass.uniforms.tMap.value = this.sub.texture;
      this.addPass.uniforms.uK.value = 1 / n;
      this.screen(this.addPass, this.sum, i === 0);
    }
    this.develop(frame);
  }

  /** Glow, light rays, lens and film. */
  private develop(frame: number) {
    const p = this.stage.post;
    const px = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) =>
      m.uniforms.uPx.value.set(1 / t.width, 1 / t.height);

    const levels = this.bloom;
    this.brightPass.uniforms.tMap.value = this.sum.texture;
    this.brightPass.uniforms.uK.value = p.bloomFrom;
    px(this.brightPass, this.sum);
    this.screen(this.brightPass, levels[0]);
    for (let i = 1; i < levels.length; i++) {
      this.downPass.uniforms.tMap.value = levels[i - 1].texture;
      px(this.downPass, levels[i - 1]);
      this.screen(this.downPass, levels[i]);
    }
    // Climb back up, adding each blurrier copy to the sharper one below it.
    for (let i = levels.length - 1; i > 0; i--) {
      this.upPass.uniforms.tMap.value = levels[i].texture;
      this.upPass.uniforms.uK.value = 0.85;
      px(this.upPass, levels[i]);
      this.screen(this.upPass, levels[i - 1]);
    }

    if (p.rays > 0) {
      const u = this.raysPass.uniforms;
      u.uFrom.value.set(...p.raysFrom);
      u.tMap.value = levels[1].texture;
      u.uK.value = p.raysLength;
      this.screen(this.raysPass, this.rays[0]);
      u.tMap.value = this.rays[0].texture;
      u.uK.value = p.raysLength / 12;
      this.screen(this.raysPass, this.rays[1]);
    }

    let final = this.looks.get(p.look);
    if (!final) {
      final = new THREE.ShaderMaterial({
        vertexShader: S.SCREEN_VERT,
        fragmentShader: S.finalFrag(p.look),
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        uniforms: Object.fromEntries(
          [
            "tMap",
            "tBloom",
            "tRays",
            "tGlyphs",
            "uRes",
            "uBloom",
            "uRays",
            "uFringe",
            "uSplit",
            "uVignette",
            "uGrain",
            "uExposure",
            "uSat",
            "uContrast",
            "uScan",
            "uFrame",
            "uBulge",
            "uFade",
            "uFlash",
            "uInk",
            "uPaper",
            "uFlashK",
          ].map((k) => [k, { value: null }]),
        ),
      });
      this.looks.set(p.look, final);
    }
    const v3 = (c: [number, number, number]) => new THREE.Vector3(...c);
    const set = (values: Record<string, unknown>) =>
      Object.entries(values).forEach(([k, v]) => (final!.uniforms[k].value = v));
    set({
      tMap: this.sum.texture,
      tBloom: levels[0].texture,
      tRays: this.rays[1].texture,
      tGlyphs: this.glyphs,
      uRes: new THREE.Vector2(this.width, this.height),
      uBloom: p.bloom * 0.16,
      uRays: p.rays,
      uFringe: p.fringe,
      uSplit: p.split,
      uVignette: p.vignette,
      uGrain: p.grain,
      uExposure: p.exposure,
      uSat: p.saturation,
      uContrast: p.contrast,
      uScan: p.scan,
      uFrame: frame,
      uBulge: p.bulge,
      uFade: p.fade,
      uFlash: v3(p.flash),
      uInk: v3(p.ink),
      uPaper: v3(p.paper),
      uFlashK: p.flashAmount,
    });
    this.screen(final, null);
  }
}
