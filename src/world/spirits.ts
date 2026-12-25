/** Players in the world: hooded shapes of light. The motes are their influence. Wisps are the same shape, tiny: one people's worship. */
import * as THREE from "three";
import { additive, shared } from "./materials";
import type { Glyphs } from "./glyphs";
import type { Player } from "./biomes";

const hood = (rows: number, sides: number) => {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    p.push(new THREE.Vector2(0.03 + 0.25 * Math.sin(Math.min(1, t * 2.1) * 1.57) - 0.07 * Math.max(0, t - 0.45) + 0.05 * t * t, 0.34 - t * 0.98));
  }
  return new THREE.LatheGeometry(p, sides);
};
const bell = hood(22, 28);
const shaft = new THREE.CylinderGeometry(0.1, 0.42, 1, 24, 1, true).translate(0, -0.5, 0);

/** Light with a little body, so it still shows on snow. */
const veiled = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const veilVertex = /* glsl */ `
  uniform float uTime; varying float vT, vRim; varying vec2 vUv; varying vec3 vColour;
  #ifdef USE_INSTANCING
    attribute vec4 soul;
  #else
    uniform float uPhase; uniform vec3 uColour;
  #endif
  void main() {
    #ifdef USE_INSTANCING
      float phase = soul.w; vColour = soul.rgb; mat4 view = modelViewMatrix * instanceMatrix;
    #else
      float phase = uPhase; vColour = uColour; mat4 view = modelViewMatrix;
    #endif
    vUv = uv; vT = uv.y; vec3 p = position; float a = atan(p.z, p.x);
    float low = smoothstep(0.25, 1.0, uv.y);
    p.xz *= 1.0 + low * (0.16 * sin(a * 6.0 + phase) + 0.1 * sin(uTime * 1.7 - uv.y * 6.0 + a * 3.0));
    p.x += low * 0.1 * sin(uTime * 1.1 + phase - uv.y * 3.0); p.y -= low * 0.09 * (0.5 + 0.5 * sin(a * 6.0 + uTime * 0.8));
    vec4 mv = view * vec4(p, 1.0);
    vRim = 1.0 - abs(dot(normalize(mat3(view) * normal), normalize(-mv.xyz)));
    #ifdef USE_INSTANCING
      mv.xyz *= 1.0 - LIFT / length(mv.xyz);
    #endif
    gl_Position = projectionMatrix * mv;
  }`;
const veilFragment = /* glsl */ `
  uniform float uTime, uShow; uniform sampler2D uNoise; varying float vT, vRim; varying vec2 vUv; varying vec3 vColour;
  void main() {
    float s = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.35 - uTime * 0.06)).b;
    float rim = max(vRim, 0.0); // rounding can take it just below 0, where pow() is undefined and Metal answers NaN
    float k = (0.1 + rim * rim * 0.95 + s * 0.35 + BODY) * (1.0 - smoothstep(0.35, 1.0, vT)) * uShow;
    gl_FragColor = vec4(vColour * k * 0.5, min(k * 0.45, 0.8));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const LIFT = 0.3;
/** Worship: small spirits wandering a people's land, drawn in one call. */
export class Wisps extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private soul: THREE.InstancedBufferAttribute;
  private o = new THREE.Object3D();
  constructor(readonly max = 260) {
    const g = hood(9, 12), soul = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("soul", soul);
    super(g, new THREE.ShaderMaterial({ ...veiled, defines: { LIFT: LIFT.toFixed(2), BODY: "0.55" }, uniforms: { ...shared, uShow: { value: 1 } }, vertexShader: veilVertex, fragmentShader: veilFragment }), max);
    this.soul = soul;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.frustumCulled = false; this.renderOrder = 12; this.count = 0;
  }
  begin() { this.count = 0; }
  put(g: Glyphs, x: number, y: number, z: number, size: number, c: THREE.Color, phase: number) {
    if (this.count >= this.max || size < 0.01) return;
    this.o.position.set(x, y, z); this.o.scale.setScalar(size); this.o.updateMatrix();
    this.soul.setXYZW(this.count, c.r, c.g, c.b, phase);
    this.setMatrixAt(this.count++, this.o.matrix);
    g.put("face", x, y + 0.12 * size, z, 0.62 * size, c, 0.95, { back: 0.9, lift: LIFT + 0.1 });
  }
  end() { this.instanceMatrix.needsUpdate = this.soul.needsUpdate = true; }
}

export class Spirit extends THREE.Group {
  readonly colour: THREE.Color;
  influence = 3;
  /** Height of the ground beneath; 0 shaft when drifting. */
  shaftLength = 0;
  private u;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private phase: number;

  constructor(readonly player: Player, index: number) {
    super();
    this.phase = index * 1.7;
    this.colour = new THREE.Color(player.light);
    this.u = { ...shared, uColour: { value: this.colour }, uPhase: { value: this.phase }, uShow: { value: 0 } };
    const veil = new THREE.Mesh(bell, new THREE.ShaderMaterial({ ...veiled, defines: { BODY: "0.12" }, uniforms: this.u, vertexShader: veilVertex, fragmentShader: veilFragment }));
    this.beam = new THREE.Mesh(shaft, new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `varying float vT; varying float vF; void main() { vT = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColour; uniform float uShow; varying float vT, vF; void main() { gl_FragColor = vec4(uColour * uShow * 0.17 * vF * vF * (0.25 + vT), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    veil.renderOrder = 12; this.beam.renderOrder = 11;
    veil.frustumCulled = this.beam.frustumCulled = false;
    this.add(veil, this.beam);
  }

  set show(v: number) { this.u.uShow.value = v; this.visible = v > 0.01; }
  get show() { return this.u.uShow.value; }

  draw(g: Glyphs, t: number) {
    if (!this.visible) return;
    const { x, y, z } = this.position;
    const bob = Math.sin(t * 1.1 + this.phase) * 0.04;
    this.children[0].position.y = bob;
    this.beam.visible = this.shaftLength > 0.05;
    this.beam.scale.set(1, Math.max(0.01, this.shaftLength), 1);
    this.beam.position.y = -0.35;
    g.put("halo", x, y + bob + 0.1, z, 1.0, this.colour, 0.16 * this.show);
    g.put("face", x, y + bob + 0.1, z, 0.56, this.colour, 0.95 * this.show, { back: 0.9 * this.show, lift: 0.3 });
    for (let i = 0; i < this.influence; i++) {
      const a = t * 0.9 + (i / 3) * 6.283;
      g.put("mote", x + Math.cos(a) * 0.46, y + bob - 0.02 + Math.sin(a * 2) * 0.03, z + Math.sin(a) * 0.46, 0.17, this.colour, 1.15 * this.show);
    }
  }
}
