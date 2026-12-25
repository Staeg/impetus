/** One small particle pool for dust, rubble glints and embers. */
import * as THREE from "three";

const MAX = 700;
export class Sparks extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private pos = new Float32Array(MAX * 3);
  private look = new Float32Array(MAX * 4); // rgb, size
  private fade = new Float32Array(MAX * 2); // opacity, glow
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private kind = new Float32Array(MAX * 3); // drag, gravity, glow
  private next = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uScale: { value: 1 } },
      vertexShader: `attribute vec4 look; attribute vec2 fade; uniform float uScale; varying vec3 vC; varying vec2 vF;
        void main() { vC = look.rgb; vF = fade; vec4 p = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = fade.x > 0.0 ? look.a * uScale / -p.z : 0.0; }`,
      fragmentShader: `varying vec3 vC; varying vec2 vF;
        void main() { float m = smoothstep(0.5, mix(0.0, 0.25, vF.y), length(gl_PointCoord - 0.5)) * vF.x;
          m *= mix(0.45, 1.0, vF.y);
          gl_FragColor = vec4(vC * m, m * (1.0 - vF.y));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("look", new THREE.BufferAttribute(this.look, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("fade", new THREE.BufferAttribute(this.fade, 2).setUsage(THREE.DynamicDrawUsage));
    this.frustumCulled = false;
    this.renderOrder = 15;
  }

  emit(p: [number, number, number], v: [number, number, number], c: THREE.Color, size: number, span: number, o: { drag?: number; gravity?: number; glow?: number } = {}) {
    const i = this.next; this.next = (this.next + 1) % MAX;
    this.pos.set(p, i * 3); this.vel.set(v, i * 3);
    this.look.set([c.r, c.g, c.b, size], i * 4);
    this.kind.set([o.drag ?? 1.5, o.gravity ?? 0, o.glow ?? 0], i * 3);
    this.life[i] = this.span[i] = span;
  }

  hush() { this.life.fill(0); }

  update(dt: number, scale: number) {
    this.material.uniforms.uScale.value = scale;
    let live = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.fade[i * 2] = 0; continue; }
      live = true;
      this.life[i] -= dt;
      const j = i * 3, k = Math.exp(-this.kind[j] * dt), t = Math.min(1, 1 - this.life[i] / this.span[i]); // past 1 the fade below would be NaN, which bloom turns into a flash
      this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k - this.kind[j + 1] * dt; this.vel[j + 2] *= k;
      for (let a = 0; a < 3; a++) this.pos[j + a] += this.vel[j + a] * dt;
      this.fade[i * 2] = Math.max(0, Math.min(1, t * 8) * (1 - t) ** 1.3);
      this.fade[i * 2 + 1] = this.kind[j + 2];
    }
    this.visible = live;
    for (const a of Object.values(this.geometry.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
  }
}
