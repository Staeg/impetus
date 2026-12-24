/** Every glowing sign in the world (sigils, choices, war marks) drawn in one call. */
import * as THREE from "three";
import { SIGILS, type Sigil } from "./biomes";

export type AgendaSign = "trade" | "steal" | "expand" | "change";
export type Glyph = Sigil | "war" | "choice" | "mote" | "halo" | "fill" | "bar" | "coin" | AgendaSign;
const CELLS: Glyph[] = [...SIGILS, "war", "choice", "mote", "halo", "trade", "steal", "expand", "change", "fill", "bar", "coin"];
const COLS = 4, ROWS = 4, SIZE = 128, SHARP = 2;

export function sigilPath(c: CanvasRenderingContext2D, kind: Sigil, x: number, y: number, r: number) {
  c.beginPath();
  if (kind === "circle") c.arc(x, y, r * 0.86, 0, 7);
  const poly = (n: number, turn: number, k = (_: number) => 1) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, l = r * k(i);
      c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    c.closePath();
  };
  if (kind === "star") poly(10, -Math.PI / 2, (i) => (i % 2 ? 0.46 : 1.12));
  if (kind === "square") poly(4, Math.PI / 4, () => 1.08);
  if (kind === "diamond") poly(4, 0, (i) => (i % 2 ? 1.15 : 0.72));
  if (kind === "triangle") poly(3, -Math.PI / 2, () => 1.14);
}

/** Agenda signs, drawn in a 64 by 64 box. The interface uses the same drawing. */
export function agendaPath(c: CanvasRenderingContext2D, g: AgendaSign) {
  c.lineWidth = 6; c.lineCap = c.lineJoin = "round";
  const line = (...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? "lineTo" : "moveTo"](p[i], p[i + 1]); c.stroke(); };
  if (g === "trade") { line(8, 22, 54, 22); line(42, 10, 54, 22, 42, 34); line(56, 44, 10, 44); line(22, 32, 10, 44, 22, 56); }
  if (g === "steal") { line(12, 52, 44, 20); line(36, 8, 56, 8, 56, 28); line(10, 34, 28, 54); c.beginPath(); c.arc(46, 48, 7, 0, 7); c.fill(); }
  if (g === "expand") { line(32, 10, 32, 54); line(10, 32, 54, 32); line(24, 17, 32, 9, 40, 17); line(24, 47, 32, 55, 40, 47); line(17, 24, 9, 32, 17, 40); line(47, 24, 55, 32, 47, 40); }
  if (g === "change") { c.beginPath(); c.arc(32, 32, 20, -2.6, 0.4); c.stroke(); c.beginPath(); c.arc(32, 32, 20, 0.55, 3.5); c.stroke(); line(42, 34, 51, 40, 57, 30); line(22, 30, 13, 24, 7, 34); }
}

function atlas() {
  const cv = document.createElement("canvas");
  cv.width = COLS * SIZE * SHARP; cv.height = ROWS * SIZE * SHARP;
  const c = cv.getContext("2d")!;
  c.scale(SHARP, SHARP);
  c.fillStyle = "#000"; c.fillRect(0, 0, cv.width, cv.height);
  c.globalCompositeOperation = "lighter";
  // Red holds the sign itself; green holds a dark backing that keeps it readable on any land.
  CELLS.forEach((g, i) => {
    const x = (i % COLS + 0.5) * SIZE, y = (Math.floor(i / COLS) + 0.5) * SIZE;
    c.save();
    c.beginPath(); c.rect(x - SIZE / 2 + 1, y - SIZE / 2 + 1, SIZE - 2, SIZE - 2); c.clip();
    const back = (r: number, k: number) => {
      const f = c.createRadialGradient(x, y, r * 0.45, x, y, r);
      f.addColorStop(0, `rgba(0,255,0,${k})`); f.addColorStop(1, "rgba(0,255,0,0)");
      c.fillStyle = f; c.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
    };
    const soft = (r: number, k: number) => {
      const f = c.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, `rgba(255,0,0,${k})`); f.addColorStop(0.35, `rgba(255,0,0,${k * 0.3})`); f.addColorStop(1, "rgba(255,0,0,0)");
      c.fillStyle = f; c.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
    };
    c.strokeStyle = c.fillStyle = "#f00";
    c.lineCap = "round"; c.lineJoin = "round";
    if (g === "war") {
      back(62, 1);
      // Blue holds a pale edge, so the mark survives without colour.
      for (const [ink, width] of [["#00f", 16], ["#f00", 9]] as const) for (const s of [-1, 1]) {
        c.strokeStyle = ink; c.lineWidth = width;
        c.beginPath(); c.moveTo(x - s * 24, y + 26); c.lineTo(x + s * 28, y - 32); c.stroke();
        c.beginPath(); c.moveTo(x - s * 30, y + 6); c.lineTo(x - s * 5, y + 28); c.stroke();
      }
    } else if (g === "choice") {
      c.lineWidth = 3.5; c.beginPath();
      for (let k = 0; k <= 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; c[k ? "lineTo" : "moveTo"](x + Math.cos(a) * 54, y + Math.sin(a) * 54); }
      c.stroke(); soft(46, 0.34);
    } else if (g === "mote") { soft(56, 1); c.fillStyle = "#f00"; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); }
    else if (g === "halo") soft(62, 0.8);
    else if (g === "fill") {
      const hex = (r: number) => { c.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; c[k ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r); } };
      hex(60); c.fillStyle = "rgba(255,0,0,.42)"; c.fill(); hex(57); c.lineWidth = 4; c.strokeStyle = "rgba(255,0,0,.5)"; c.stroke();
    } else if (g === "bar") { back(62, 1); c.lineWidth = 8; c.beginPath(); c.arc(x, y, 30, 0, 7); c.moveTo(x - 21, y - 21); c.lineTo(x + 21, y + 21); c.stroke(); }
    else if (g === "coin") { back(56, 1); c.lineWidth = 8; c.beginPath(); c.arc(x, y, 26, 0, 7); c.stroke(); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    else if (g === "trade" || g === "steal" || g === "expand" || g === "change") { back(62, 1); c.strokeStyle = c.fillStyle = "#f00"; c.save(); c.translate(x - 32, y - 32); agendaPath(c, g); c.restore(); }
    else { back(62, 1); c.fillStyle = "#f00"; sigilPath(c, g, x, y, 34); c.fill(); }
    c.restore();
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const MAX = 900;
export class Glyphs extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  private place = new Float32Array(MAX * 4);
  private tint = new Float32Array(MAX * 4);
  private info = new Float32Array(MAX * 4);
  private n = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv);
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uMap: { value: atlas() } },
      vertexShader: /* glsl */ `
        attribute vec4 place, tint, info; varying vec2 vUv; varying vec4 vT; varying float vBack;
        void main() {
          float cell = info.x; vec2 cr = vec2(mod(cell, 4.0), floor(cell / 4.0));
          vUv = vec2((cr.x + uv.x) / 4.0, 1.0 - (cr.y + 1.0 - uv.y) / 4.0);
          vT = tint; vBack = info.z;
          vec4 p;
          if (info.y > 0.5) { p = viewMatrix * vec4(place.xyz + vec3(position.x, 0.0, -position.y) * place.w, 1.0); p.xyz *= 1.0 - 0.22 / length(p.xyz); }
          else { p = viewMatrix * vec4(place.xyz, 1.0); p.xyz *= 1.0 - info.w / length(p.xyz); p.xy += position.xy * place.w; }
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; varying vec4 vT; varying float vBack;
        void main() {
          vec3 t = texture2D(uMap, vUv).rgb; vec2 m = t.rg; float edge = t.b * (1.0 - t.r) * min(vT.a, 1.0);
          gl_FragColor = vec4(vT.rgb * m.r * vT.a, max(m.g * vBack, m.r * min(vT.a, 1.0) * step(0.01, vBack)));
          gl_FragColor = mix(gl_FragColor, vec4(1.0, 0.86, 0.8, 1.0) * 0.95, edge);
          if (m.r + m.g < 0.004) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    for (const [k, a] of [["place", this.place], ["tint", this.tint], ["info", this.info]] as const)
      g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    this.frustumCulled = false;
    this.renderOrder = 20;
  }

  begin() { this.n = 0; }
  /** `back` darkens behind the sign; `flat` lays it on the ground; `lift` pulls it towards the camera. */
  put(g: Glyph, x: number, y: number, z: number, size: number, colour: THREE.Color, power = 1, opts: { flat?: boolean; back?: number; lift?: number } = {}) {
    if (this.n >= MAX) return;
    const i = this.n++ * 4;
    this.place.set([x, y, z, size], i);
    this.tint.set([colour.r, colour.g, colour.b, power], i);
    this.info.set([CELLS.indexOf(g), opts.flat ? 1 : 0, opts.back ?? 0, opts.lift ?? 0], i);
  }
  end() {
    this.geometry.instanceCount = this.n;
    for (const k of ["place", "tint", "info"]) this.geometry.attributes[k].needsUpdate = true;
  }
}
