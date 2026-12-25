/** Renderer, camera, light and the frame loop, with quality that steps down before frames stutter. */
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { forgeClouds } from "./forge";
import { landShadow, shared } from "./materials";
import { skyAt } from "./sky";
import { Void } from "./void";
import type { World } from "./world";

const LEVELS = [
  { dpr: 2, bloom: true, shadow: 2048 },
  { dpr: 1.25, bloom: true, shadow: 2048 },
  { dpr: 1, bloom: true, shadow: 1024 },
  { dpr: 0.8, bloom: false, shadow: 1024 },
] as const;

/** A short camera move over the player's own view: how much closer (0 to 1), how far round and how much lower, in radians. */
export interface Shot { points: THREE.Vector3[]; near: number; round: number; lower: number; secs: number }

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 220);
  readonly controls: MapControls;
  level = 0;
  /** The player has moved the camera, so it no longer follows the growing world. */
  touched = false;
  /** A level the player chose, or null to let speed decide. */
  fixed: number | null = null;
  onFrame: (dt: number) => void = () => {};
  /** Frame times in ms, newest last; read by the playtest. */
  readonly frames: number[] = [];

  private space = new Void();
  private sun = new THREE.DirectionalLight();
  private fill = new THREE.HemisphereLight();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private clock = { last: 0, slow: 0, grace: 3 };
  private dawn = 0;
  private hour = -1;
  private held: THREE.Vector3 | null = null;
  private wanted = 0;
  private world: World | null = null;
  private shot: (Shot & { t: number; eye: THREE.Vector3; target: THREE.Vector3 }) | null = null;
  private next: { s: Shot; free: Parameters<Stage["play"]>[1]; until: number } | null = null;
  private flight: { t: number; secs?: number; from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3] } | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    // Reading shader logs forces a wait on the graphics card; only worth it while developing.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.space, this.sun, this.sun.target, this.fill);

    this.controls = new MapControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.25, maxPolarAngle: 1.32, minDistance: 5, maxDistance: 34, zoomToCursor: true, screenSpacePanning: false });
    // A click alone is not moving the camera.
    this.controls.addEventListener("start", () => { this.cut(); this.held = this.camera.position.clone(); });
    this.controls.addEventListener("change", () => { if (this.held && this.camera.position.distanceTo(this.held) > 0.15) { this.flight = null; this.touched = true; } });
    this.controls.addEventListener("end", () => { this.held = null; });
    canvas.addEventListener("wheel", () => { this.shot = null; this.flight = null; this.touched = true; }, { passive: true });

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.45, 1.2);
    // Bloom would smear one broken pixel into a flash across the screen. The bits are tested because
    // clamp() and isnan() may let NaN through on Metal.
    const bright = this.bloom.materialHighPassFilter;
    bright.fragmentShader = bright.fragmentShader.replace("float v = luminance(", `if (any(equal(floatBitsToUint(texture2D(tDiffuse, vUv)) & 0x7f800000u, uvec4(0x7f800000u)))) texel = vec4(0.0);
			float v = luminance(`);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setHour(0.12, true);
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  async load() {
    const data = await forgeClouds();
    const t = new THREE.DataTexture(data, 256, 256);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true;
    shared.uNoise.value = t;
  }

  setWorld(w: World) { this.world = w; this.scene.add(w); this.fitSun(); }

  /** The menu's slow turn. */
  set turning(on: boolean) { this.controls.autoRotate = on; this.controls.autoRotateSpeed = 0.35; this.controls.enabled = !on; }

  /** True while the camera is flying somewhere. */
  get moving() { return this.flight !== null || this.shot !== null; }

  /** Plays a shot, unless the player holds the camera. It is softened until every point stays inside the free part of the window. */
  play(s: Shot, free: { top: number; bottom: number; left: number; right: number }) {
    if (this.touched || this.held || this.shot || !s.points.length) return;
    // Already on the way somewhere: arrive first, if that is soon enough to be worth it.
    if (this.flight) { this.next = { s, free, until: performance.now() + s.secs * 400 }; return; }
    const eye = this.camera.position.clone(), target = this.controls.target.clone(), cam = this.camera.clone(), p = new THREE.Vector3();
    const x0 = (free.left / innerWidth) * 2 - 1, x1 = 1 - (free.right / innerWidth) * 2, y0 = (free.bottom / innerHeight) * 2 - 1, y1 = 1 - (free.top / innerHeight) * 2;
    for (const k of [1, 0.8, 0.6, 0.4, 0.2]) {
      const shot = { ...s, near: s.near * k, round: s.round * (0.5 + k / 2), lower: s.lower * k, t: 0, eye, target };
      this.pose(shot, 1, cam); cam.updateMatrixWorld();
      if (s.points.every((q) => { p.copy(q).project(cam); return p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1; })) { this.shot = shot; return; }
    }
  }
  /** Where a shot has the camera at strength k. Returns what it looks at. */
  private pose(s: NonNullable<Stage["shot"]>, k: number, cam: THREE.Camera) {
    const mid = s.points.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(s.points.length).setY(0);
    const at = s.target.clone().lerp(mid, Math.max(0, s.near) * k * 1.2), arm = new THREE.Spherical().setFromVector3(s.eye.clone().sub(s.target));
    arm.radius *= 1 - s.near * k; arm.theta += s.round * k; arm.phi = Math.min(1.3, arm.phi + s.lower * k);
    cam.position.setFromSpherical(arm).add(at); cam.lookAt(at);
    return at;
  }
  /** Ends a shot at once and glides back to where it began. */
  cut() {
    this.next = null;
    const s = this.shot;
    if (!s) return;
    this.shot = null;
    this.flight = { t: 0, secs: 0.45, from: [this.camera.position.clone(), this.controls.target.clone()], to: [s.eye, s.target] };
  }

  /** Compiles every shader up front, so nothing stalls the first time it appears. */
  async warm() {
    const r = this.renderer, output = this.composer.passes.at(-1) as OutputPass;
    const shape = new THREE.PlaneGeometry().deleteAttribute("normal"); // as the passes draw it
    const quad = (m: THREE.Material) => new THREE.Mesh(shape, m);
    // The same shader compiles differently per render target, so each is warmed for the one it draws to.
    const inside = new THREE.Scene(), screen = new THREE.Scene();
    inside.add(...[this.bloom.materialHighPassFilter, ...this.bloom.separableBlurMaterials, this.bloom.compositeMaterial, this.bloom.blendMaterial].map(quad));
    Object.assign(output, { _outputColorSpace: r.outputColorSpace, _toneMapping: r.toneMapping });
    output.material.defines = { SRGB_TRANSFER: "", ACES_FILMIC_TONE_MAPPING: "" };
    screen.add(quad(output.material));
    const caster = landShadow();
    caster.side = THREE.BackSide; // as the shadow pass draws it
    const shadow = new THREE.Mesh((this.world!.islands.plains.children[0] as THREE.Mesh).geometry, caster);
    this.scene.add(shadow);
    r.setRenderTarget(this.composer.renderTarget1);
    const jobs = [r.compileAsync(this.scene, this.camera), r.compileAsync(inside, this.camera)];
    r.setRenderTarget(null);
    jobs.push(r.compileAsync(screen, this.camera));
    await Promise.all(jobs);
    shadow.removeFromParent();
    // One hidden frame uploads every buffer and builds the shadow map.
    this.applyHour();
    this.composer.render(0.016);
    await this.drained();
  }

  /** Resolves when the graphics card has really finished, without blocking the page. */
  private async drained(limit = 1500) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const from = performance.now();
    while (sync && performance.now() - from < limit && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((r) => setTimeout(r, 8));
    gl.deleteSync(sync);
  }

  setHour(h: number, now = false) { this.wanted = h; if (now) this.hour = -1; }
  get hourName() { return skyAt(this.wanted).name; }

  private applyHour() {
    if (Math.abs(this.hour - this.wanted) < 0.0005 && this.hour >= 0) return;
    this.hour = this.hour < 0 ? this.wanted : THREE.MathUtils.lerp(this.hour, this.wanted, 0.09);
    if (Math.abs(this.hour - this.wanted) < 0.001) this.hour = this.wanted;
    const s = skyAt(this.hour);
    this.space.setSky(s);
    this.sun.color.copy(s.sun); this.sun.intensity = s.sunPower;
    this.sun.position.copy(s.sunDir).multiplyScalar(30);
    this.fill.color.copy(s.above); this.fill.groundColor.copy(s.below); this.fill.intensity = s.fill;
    shared.uMist.value.copy(s.mist);
    shared.uLight.value.copy(s.sun).multiplyScalar(s.sunPower * 0.24).add(s.above.clone().multiplyScalar(s.fill * 0.2));
    this.renderer.shadowMap.needsUpdate = true;
  }

  private fitSun() {
    const r = (this.world?.state ? this.world.span : 4) + 0.6;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 5; c.far = 60;
    c.updateProjectionMatrix();
  }

  /** Moves the camera so these points fill the part of the window the interface leaves free. */
  frame(points: THREE.Vector3[], free = { top: 0, bottom: 0, left: 0, right: 0 }, now = false) {
    this.touched = false; this.shot = null;
    const w = innerWidth, h = innerHeight, tilt = 0.82;
    const x0 = (free.left / w) * 2 - 1, x1 = 1 - (free.right / w) * 2, y0 = (free.bottom / h) * 2 - 1, y1 = 1 - (free.top / h) * 2;
    const cam = this.camera.clone();
    cam.aspect = w / h; cam.updateProjectionMatrix();
    const dir = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)), target = new THREE.Vector3(), p = new THREE.Vector3();
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    let dist = 20;
    for (let i = 0; i < 24; i++) {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target); cam.updateMatrixWorld();
      let l = 9, r = -9, b = 9, t = -9;
      for (const q of points) { p.copy(q).project(cam); l = Math.min(l, p.x); r = Math.max(r, p.x); b = Math.min(b, p.y); t = Math.max(t, p.y); }
      target.x += ((l + r - x0 - x1) / 2) * dist * half * cam.aspect;
      target.z -= (((b + t - y0 - y1) / 2) * dist * half) / Math.sin(tilt);
      dist = THREE.MathUtils.clamp(dist * Math.max((r - l) / (x1 - x0), (t - b) / (y1 - y0)), 5, 80);
    }
    this.controls.maxDistance = Math.max(34, dist * 1.3);
    const pos = target.clone().addScaledVector(dir, dist);
    if (now) { this.flight = null; this.controls.target.copy(target); this.camera.position.copy(pos); this.controls.update(); return; }
    this.flight = { t: 0, from: [this.camera.position.clone(), this.controls.target.clone()], to: [pos, target] };
  }

  private resize() {
    const l = LEVELS[this.level], w = innerWidth, h = innerHeight;
    const dpr = Math.min(devicePixelRatio, l.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloom.enabled = l.bloom;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Quality from the settings: 0 best, null automatic. */
  choose(n: number | null) { this.fixed = n; if (n !== null && n !== this.level) this.setLevel(n); }

  setLevel(n: number) {
    this.level = Math.max(0, Math.min(LEVELS.length - 1, n));
    this.sun.shadow.mapSize.setScalar(LEVELS[this.level].shadow);
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.clock.grace = 2; this.clock.slow = 0;
    this.resize();
  }

  start() {
    this.renderer.setAnimationLoop((now) => {
      const raw = this.clock.last ? now - this.clock.last : 16;
      this.clock.last = now;
      this.frames.push(raw); if (this.frames.length > 2400) this.frames.shift();
      const dt = Math.min(raw / 1000, 0.05);
      // Sustained slow frames, not single hiccups, lower the quality.
      this.clock.grace -= dt;
      if (this.clock.grace < 0 && raw < 250) {
        this.clock.slow = Math.max(0, this.clock.slow + (raw > 21 ? 1 : -1.5));
        if (this.fixed === null && this.clock.slow > 45 && this.level < LEVELS.length - 1) this.setLevel(this.level + 1);
      }
      shared.uTime.value += dt;
      // The world fades up as light, not as a page effect, which would stall some frames.
      if (this.dawn < 1) { this.dawn = Math.min(1, this.dawn + dt / 0.8); this.renderer.toneMappingExposure = 0.12 + 0.88 * this.dawn; }
      this.applyHour();
      this.onFrame(dt);
      if (this.world) {
        const px = (this.renderer.domElement.height) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
        this.world.update(dt);
        this.world.sparks.update(dt, px);
        if (this.world.shadowsDirty) { this.fitSun(); this.renderer.shadowMap.needsUpdate = true; this.world.shadowsDirty = false; }
      }
      if (this.flight && !this.held) {
        const f = this.flight;
        f.t = Math.min(1, f.t + dt / (f.secs ?? 1.6));
        const k = f.t * f.t * (3 - 2 * f.t);
        this.camera.position.lerpVectors(f.from[0], f.to[0], k);
        this.controls.target.lerpVectors(f.from[1], f.to[1], k);
        if (f.t >= 1) { this.flight = null; const n = this.next; this.next = null; if (n && performance.now() < n.until) this.play(n.s, n.free); }
      }
      if (this.shot) {
        const s = this.shot, ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
        s.t = Math.min(1, s.t + dt / s.secs);
        this.controls.target.copy(this.pose(s, ease(s.t / 0.4) * ease((1 - s.t) / 0.35), this.camera));
        if (s.t >= 1) { this.camera.position.copy(s.eye); this.controls.target.copy(s.target); this.shot = null; }
      }
      this.controls.update();
      this.renderer.info.reset();
      this.composer.render(dt);
    });
  }
}
