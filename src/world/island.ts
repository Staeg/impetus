/** One faction's land in the scene, with the light that runs along its rim when a spirit guides it. */
import * as THREE from "three";
import type { Biome } from "./biomes";
import { Field } from "./field";
import type { Hex } from "./hex";
import type { LandOutput } from "./landgen";
import { landMaterial, landShadow, shared, toGeometry, waterMaterial } from "./materials";

const land = landMaterial();
const water = waterMaterial();
const shadow = landShadow();

function ribbon(rim: Float32Array): THREE.BufferGeometry {
  const pos: number[] = [], v: number[] = [], index: number[] = [];
  for (let i = 0; i < rim.length; i += 6) {
    const k = pos.length / 3;
    for (const s of [0, 3]) for (const up of [-0.13, 0.05]) { pos.push(rim[i + s], rim[i + s + 1] + up, rim[i + s + 2]); v.push(up > 0 ? 1 : 0); }
    index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("v", new THREE.Float32BufferAttribute(v, 1));
  g.setIndex(index);
  return g;
}

export class Island extends THREE.Group {
  field: Field | null = null;
  hexes: Hex[] = [];
  private heights = new Map<number, number>();

  /** Ground height for things that walk: sampled once per small cell, then blended. */
  footing(x: number, z: number): number {
    const field = this.field;
    if (!field) return 0.07;
    const S = 0.05, gx = x / S, gz = z / S, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    const at = (a: number, b: number) => {
      const k = (a + 2000) * 4096 + b + 2000;
      let y = this.heights.get(k);
      if (y === undefined) this.heights.set(k, (y = field.ground(a * S, b * S)));
      return y;
    };
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  }
  private ground = new THREE.Mesh(new THREE.BufferGeometry(), land);
  private river = new THREE.Mesh(new THREE.BufferGeometry(), water);
  private rimU = { ...shared, uColour: { value: new THREE.Color(0, 0, 0) }, uShow: { value: 0 } };
  private rim = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.rimU,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute float v; varying float vV; varying vec3 vW; void main() { vV = v; vW = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.z += 0.03; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour; uniform float uTime, uShow; uniform sampler2D uNoise; varying float vV; varying vec3 vW;
      void main() {
        float flow = texture2D(uNoise, vW.xz * 0.3 + uTime * 0.03).g;
        float line = smoothstep(0.42, 0.62, vV) * (1.0 - smoothstep(0.86, 1.0, vV));
        float glow = smoothstep(0.0, 0.7, vV) * (1.0 - smoothstep(0.7, 1.0, vV));
        float a = (line * 0.95 + glow * 0.3) * uShow;
        gl_FragColor = vec4(uColour * (0.7 + 0.75 * flow), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));

  constructor(readonly biome: Biome) {
    super();
    this.ground.castShadow = this.ground.receiveShadow = true;
    this.ground.customDepthMaterial = shadow;
    this.rim.renderOrder = 5;
    this.river.renderOrder = 3;
    this.add(this.ground, this.river, this.rim);
  }

  /** `out` is null for a people without land. */
  set(hexes: Hex[], field: Field | null, out: LandOutput | null) {
    this.hexes = hexes;
    this.field = field;
    this.heights.clear();
    this.visible = !!out;
    if (!out) return;
    this.swap(this.ground, toGeometry(out.land));
    this.swap(this.river, out.water ? toGeometry(out.water) : new THREE.BufferGeometry());
    this.river.visible = !!out.water;
    this.swap(this.rim, ribbon(out.rim));
  }
  private swap(m: THREE.Mesh, g: THREE.BufferGeometry) { m.geometry.dispose(); m.geometry = g; }

  light(colour: THREE.Color | null, show: number) {
    if (colour) this.rimU.uColour.value.copy(colour);
    this.rimU.uShow.value = show;
    this.rim.visible = show > 0.01;
  }
}
