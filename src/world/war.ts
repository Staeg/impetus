/** A war over one stretch of chasm: bridges out, both sides meet over the gap, one breaks. */
import * as THREE from "three";
import { CLOTH, WAR_LIGHT, type Biome } from "./biomes";
import { DIRS, centre, type Hex } from "./hex";
import { clamp01, hash, mix, smooth } from "./noise";
import { additive, bowed, shared } from "./materials";
import type { Banners, Crowd, Pose } from "./people";
import type { Glyphs } from "./glyphs";
import type { Sparks } from "./sparks";

export interface WarSpec { id: number; a: Biome; b: Biome; ha: Hex; hb: Hex; /** Fighters a side. */ size: number }
/** Seconds from the order to fight until the bridges are gone. */
export const WAR_LENGTH = 3.6;
const red = new THREE.Color(WAR_LIGHT);
const shot = new THREE.Color(0xf2d49a);
const ember = new THREE.Color(0xff5a20);
const turnTo = (x: number, z: number) => Math.atan2(x, z);

/** Both camps gather and wait until `resolve`; then they meet, one side breaks, and the bridges fall. */
export class War extends THREE.Group {
  t = 0;
  /** Seconds since the fight began, or -1 while the camps wait. */
  r = -1;
  private winner: Biome | null = null;
  readonly mid: [number, number];
  private n: [number, number];
  private s: [number, number];
  private fire: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private bridges: THREE.Matrix4[] = [];
  private cloth: [THREE.Color, THREE.Color];
  private spark = 0;
  bridgeScale = 0;
  /** How far the land around has bowed. */
  bow = 0;

  constructor(readonly spec: WarSpec, private groundOf: (b: Biome) => (x: number, z: number) => number) {
    super();
    const d = DIRS.findIndex(([q, r]) => q === spec.hb[0] - spec.ha[0] && r === spec.hb[1] - spec.ha[1]);
    const a = (d * Math.PI) / 3;
    const [cx, cz] = centre(...spec.ha);
    this.n = [Math.cos(a), Math.sin(a)];
    this.s = [-this.n[1], this.n[0]];
    this.mid = [cx + this.n[0] * 0.866, cz + this.n[1] * 0.866];
    this.cloth = [new THREE.Color(CLOTH[spec.a]), new THREE.Color(CLOTH[spec.b])];

    const g = new THREE.PlaneGeometry(1.02, 1, 16, 1).translate(0, 0.5, 0);
    this.fire = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide,
      uniforms: { ...shared, uShow: { value: 0 }, uSeed: { value: cx * 0.37 + cz * 0.71 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uShow, uSeed; uniform sampler2D uNoise; varying vec2 vUv;
        void main() {
          float a = texture2D(uNoise, vec2(vUv.x * 0.55 + uSeed, vUv.y * 0.32 - uTime * 0.38)).g;
          float b = texture2D(uNoise, vec2(vUv.x * 1.1 - uSeed, vUv.y * 0.5 - uTime * 0.6)).r;
          float ends = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          float f = smoothstep(vUv.y * 0.95 + 0.12, vUv.y * 0.95 + 0.42, (a * 0.65 + b * 0.5) * ends) * uShow * smoothstep(0.0, 0.12, vUv.y);
          vec3 c = mix(vec3(1.0, 0.05, 0.02), vec3(1.0, 0.34, 0.06), f * f);
          gl_FragColor = vec4(c * f * 1.9, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.fire.position.set(this.mid[0], -0.55, this.mid[1]);
    this.fire.rotation.y = Math.atan2(-this.s[1], this.s[0]);
    this.fire.scale.y = 1.0;
    this.fire.renderOrder = 8;
    this.fire.frustumCulled = false;
    this.add(this.fire);
  }

  resolve(winner: Biome | null) { this.winner = winner; this.r = 0; }
  get over() { return this.r > WAR_LENGTH; }

  bridgeMatrices(): THREE.Matrix4[] {
    this.bridges.length = 0;
    const o = new THREE.Object3D();
    for (const k of [-0.24, 0.02, 0.28]) {
      o.position.set(this.mid[0] + this.s[0] * k, 0.02, this.mid[1] + this.s[1] * k);
      o.rotation.set(0, turnTo(this.n[0], this.n[1]), 0);
      o.scale.set(1.15, 1, Math.max(0.001, 0.52 * this.bridgeScale));
      o.updateMatrix();
      this.bridges.push(o.matrix.clone());
    }
    return this.bridges;
  }

  update(dt: number, crowd: (b: Biome) => Crowd, flags: Banners, g: Glyphs, sparks: Sparks) {
    this.t += dt;
    if (this.r >= 0) this.r += dt;
    const t = this.t, r = this.r;
    const meet = smooth(0, 0.8, r), over = smooth(1.9, 2.25, r), leave = smooth(3, WAR_LENGTH, r);
    this.bridgeScale = Math.min(1.12, smooth(0.3, 0.9, t) * 1.12) * (1 - leave);
    this.fire.material.uniforms.uShow.value = smooth(0, 0.8, t) * (1 - over) * (r < 0 ? 0.75 : 1);
    this.bow = smooth(0, 0.7, t) * (1 - leave);
    const heat = smooth(0, 0.6, t) * (1 - over), pulse = 1 + 0.12 * Math.sin(t * 5);
    const [mx, mz] = this.mid;
    if (heat > 0.02) {
      g.put("halo", mx, 0.02, mz, 2.1, red, 0.3 * heat, { flat: true, back: 0 });
      g.put("war", mx, 1.02 + 0.03 * Math.sin(t * 2), mz, 0.46 * pulse, red, 1.25 * heat, { back: 0.9 * heat, lift: 0.5 });
    }
    this.spark -= dt * heat;
    if (this.spark < 0) {
      this.spark = 0.07;
      const k = (Math.random() - 0.5) * 0.9;
      sparks.emit([mx + this.s[0] * k, -0.1, mz + this.s[1] * k], [(Math.random() - 0.5) * 0.2, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 0.2], ember, 0.035, 0.9, { glow: 1, drag: 0.6 });
    }

    for (const side of [0, 1] as const) {
      const who = side ? this.spec.b : this.spec.a, people = crowd(who).people;
      const f = side ? 1 : -1; // which way "home" lies along n
      const flat = this.groundOf(who);
      const ground = (x: number, z: number) => bowed(flat(x, z), this.bow);
      const wins = this.winner === who, draw = this.winner === null;
      const fx = -f * this.n[0], fz = -f * this.n[1]; // facing the enemy
      const back = 0.42;
      const bx = mx + this.n[0] * f * back + this.s[0] * f * 0.4, bz = mz + this.n[1] * f * back + this.s[1] * f * 0.4;
      const flagUp = smooth(0.1, 0.6, t) * (wins ? 1 - leave : 1 - over);
      flags.put(bx, ground(bx, bz) - 0.02, bz, 0.25 * f, 1.12 * flagUp, this.cloth[side]);

      const size = Math.max(3, Math.round(this.spec.size * people.pack)), half = Math.ceil(size / 2);
      for (let i = 0; i < size; i++) {
        const v = hash(i, side, Math.round(mx * 100));
        const front = i < half, cols = front ? half : size - half;
        const slot = (((front ? i : i - half) + 0.5) / cols - 0.5) * 0.78 + (v - 0.5) * 0.05 + f * 0.02;
        const line = (front ? 0.085 : 0.27) + v * 0.03 + (people.volley && !front ? 0.06 : 0);
        const camp = 0.36 + v * 0.1 + (front ? 0 : 0.14);
        let away = mix(mix(0.75, camp, smooth(0, 0.9, t)), line, meet);
        // The front rows push each other to and fro.
        away += f * 0.045 * Math.sin(t * 1.6 + mx) * meet * (1 - over);
        const p: Pose = { walk: (r >= 0 && meet < 0.99) || t < 0.9 ? 1 : 0, attack: smooth(0.8, 1, meet) * (1 - over) * (front || people.volley ? 1 : 0.35), cheer: r < 0 ? 0.12 * Math.max(0, Math.sin(t * 2 + v * 9)) : 0, fall: 0 };
        let heading = turnTo(fx, fz);
        let scale = people.size;
        if (over > 0) {
          if (wins) p.cheer = over * (1 - leave);
          else if (!draw && front && v < 0.7) { p.fall = over; scale *= 1 - smooth(2.7, 3.2, r); }
          else {
            const run = clamp01((r - 1.95 - v * 0.2) / 1.1);
            away += run * 0.55; p.walk = run < 1 ? 1.2 : 0; p.attack = 0;
            heading += Math.PI * smooth(0, 0.15, run); scale *= 1 - smooth(0.7, 1, run);
          }
        }
        if (leave > 0) scale *= 1 - leave;
        const x = mx + this.n[0] * f * away + this.s[0] * slot, z = mz + this.n[1] * f * away + this.s[1] * slot;
        crowd(who).put(x, away < 0.13 ? 0.025 : ground(x, z), z, heading + (v - 0.5) * 0.3, scale, this.cloth[side], v, p);
        // Archers and fae loose bright shots over the front line.
        if (people.volley && p.attack > 0.9 && Math.random() < dt * 0.8)
          sparks.emit([x, ground(x, z) + 0.22, z], [fx * 1.5 + (Math.random() - 0.5) * 0.2, 0.5, fz * 1.5 + (Math.random() - 0.5) * 0.2], shot, 0.05, 0.5, { glow: 1, drag: 0, gravity: 1.6 });
      }
    }
  }
  dispose() { this.fire.geometry.dispose(); this.fire.material.dispose(); }
}
