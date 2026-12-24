/** Collects flat-shaded, vertex-coloured triangles into compact arrays. No Three.js here. */
import { hash, mix, type Rng } from "./noise";
import type { Rgb } from "./biomes";

export type V3 = readonly [number, number, number];

export interface MeshData {
  position: Float32Array;
  normal: Int8Array;
  color: Uint8Array;
  /** x: ground height it grows from, y: how far it sways in the wind. */
  aux: Float32Array;
}

export const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const ico = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const n = (v: number[]): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  const p = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(n);
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const d0 = f.map(([a, b, c]) => [p[a], p[b], p[c]]);
  const m = (a: V3, b: V3) => n([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
  const d1 = d0.flatMap(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
  return [d0, d1];
})();

export class Mesher {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private a: number[] = [];
  base = 0;
  sway = 0;

  get triangles() { return this.p.length / 9; }

  /** Adds a triangle, wound so that it faces along `out`. `k` darkens each corner. */
  tri(a: V3, b: V3, c: V3, out: V3, col: Rgb, k: readonly [number, number, number] = [1, 1, 1]) {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    let q = [a, b, c];
    let s = [k[0], k[1], k[2]];
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) {
      q = [a, c, b]; s = [k[0], k[2], k[1]];
      nx = -nx; ny = -ny; nz = -nz;
    }
    for (let i = 0; i < 3; i++) {
      this.p.push(q[i][0], q[i][1], q[i][2]);
      this.n.push((nx / l) * 127, (ny / l) * 127, (nz / l) * 127, 0);
      this.c.push(Math.min(255, col[0] * s[i] * 255), Math.min(255, col[1] * s[i] * 255), Math.min(255, col[2] * s[i] * 255), 255);
      this.a.push(this.base, this.sway);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, out: V3, col: Rgb, k: readonly [number, number, number, number] = [1, 1, 1, 1]) {
    this.tri(a, b, c, out, col, [k[0], k[1], k[2]]);
    this.tri(a, c, d, out, col, [k[0], k[2], k[3]]);
  }

  /** Lumpy ball: leaves, boulders, beards. Darker underneath, like soft occlusion. */
  blob(at: V3, r: V3, col: Rgb, opts: { detail?: 0 | 1; lump?: number; seed?: number; dark?: number } = {}) {
    const { detail = 1, lump = 0.18, seed = 0, dark = 0.45 } = opts;
    const place = (v: V3): V3 => {
      const j = 1 + (hash(Math.round(v[0] * 50), Math.round(v[1] * 50) + Math.round(v[2] * 50) * 131, seed) - 0.5) * 2 * lump;
      return [at[0] + v[0] * r[0] * j, at[1] + v[1] * r[1] * j, at[2] + v[2] * r[2] * j];
    };
    const k = (v: V3) => mix(dark, 1, v[1] * 0.5 + 0.5);
    for (const [a, b, c] of ico[detail])
      this.tri(place(a), place(b), place(c), [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]], col, [k(a), k(b), k(c)]);
  }

  /** Upright prism or cone. `wobble` makes the outline irregular. */
  prism(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, side: Rgb, top: Rgb = side,
    opts: { turn?: number; wobble?: number; seed?: number; lean?: readonly [number, number]; dark?: number } = {}) {
    const { turn = 0, wobble = 0, seed = 0, lean = [0, 0], dark = 0.75 } = opts;
    const ring = (y: number, r: number, dx: number, dz: number): V3[] => Array.from({ length: sides }, (_, i) => {
      const a = turn + (i / sides) * Math.PI * 2;
      const k = r * (1 + (hash(i, 7, seed) - 0.5) * 2 * wobble);
      return [x + dx + Math.cos(a) * k, y, z + dz + Math.sin(a) * k];
    });
    const lo = ring(y0, r0, 0, 0);
    const hi = ring(y1, Math.max(r1, 0.0001), lean[0], lean[1]);
    const tip: V3 = [x + lean[0], y1, z + lean[1]];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const out: V3 = [lo[i][0] + lo[j][0] - 2 * x, 0.001, lo[i][2] + lo[j][2] - 2 * z];
      if (r1 <= 0) this.tri(lo[i], lo[j], tip, out, side, [dark, dark, 1]);
      else {
        this.quad(lo[i], lo[j], hi[j], hi[i], out, side, [dark, dark, 1, 1]);
        this.tri(hi[i], hi[j], tip, [0, 1, 0], top);
      }
    }
  }

  /** Box from its centre, size and heading. */
  box(at: V3, size: V3, col: Rgb, turn = 0, dark = 0.7) {
    const c = Math.cos(turn), s = Math.sin(turn);
    const v = (x: number, y: number, z: number): V3 => {
      const px = x * size[0] / 2, pz = z * size[2] / 2;
      return [at[0] + px * c + pz * s, at[1] + y * size[1] / 2, at[2] - px * s + pz * c];
    };
    const o = (x: number, y: number, z: number): V3 => [x * c + z * s, y, -x * s + z * c];
    const side = [dark, dark, 1, 1] as const;
    this.quad(v(-1, 1, -1), v(1, 1, -1), v(1, 1, 1), v(-1, 1, 1), [0, 1, 0], col);
    this.quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), [0, -1, 0], col, [dark, dark, dark, dark]);
    this.quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), o(0, 0, 1), col, side);
    this.quad(v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), o(0, 0, -1), col, side);
    this.quad(v(1, -1, -1), v(1, -1, 1), v(1, 1, 1), v(1, 1, -1), o(1, 0, 0), col, side);
    this.quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), o(-1, 0, 0), col, side);
  }

  data(): MeshData {
    return {
      position: new Float32Array(this.p),
      normal: new Int8Array(this.n),
      color: new Uint8Array(this.c),
      aux: new Float32Array(this.a),
    };
  }
}

export const pick = <T>(r: Rng, items: readonly T[]): T => items[Math.floor(r() * items.length)];
