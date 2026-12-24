/**
 * The shape of one faction's land as pure maths: where its rim is, how high the ground stands
 * and how deep the rock hangs. Neighbouring hexes of the same faction agree along shared edges,
 * which is what makes them fuse into a single island.
 */
import { CORNERS, DIRS, NORMALS, centre, hexAt, key, type Hex } from "./hex";
import { clamp01, fbm, hash, mix, noise, smooth } from "./noise";
import type { Biome } from "./biomes";

/** Flat, clear spots on every hex. Local offsets towards the default camera, so relief never hides them. */
export const PADS = {
  idol: { x: 0, z: 0.56, r: 0.25 },
  camp: { x: 0.5, z: 0.17, r: 0.21 },
  shrine: { x: -0.5, z: 0.17, r: 0.2 },
} as const;
export const PAD_Y = 0.07;
const REACH = 0.85;

interface Edge { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }
interface Peak { x: number; z: number; r: number; h: number; twist: number }
interface Seg { ax: number; az: number; bx: number; bz: number }

const segDist = (x: number, z: number, s: Seg) => {
  const dx = s.bx - s.ax, dz = s.bz - s.az;
  const t = clamp01(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
};

export class Field {
  private owned: Set<string>;
  private edges = new Map<string, Edge[]>();
  private peaks = new Map<string, Peak[]>();
  private streams = new Map<string, Seg[]>();
  private exitDirs = new Map<string, number[]>();

  constructor(readonly biome: Biome, readonly seed: number, readonly hexes: readonly Hex[]) {
    this.owned = new Set(hexes.map(([q, r]) => key(q, r)));
  }

  has(q: number, r: number) { return this.owned.has(key(q, r)); }
  exposed([q, r]: Hex) { return DIRS.map(([a, b]) => !this.has(q + a, r + b)); }

  private around<T>([q, r]: Hex, cache: Map<string, T[]>, make: (h: Hex) => T[]): T[] {
    const k = key(q, r);
    let v = cache.get(k);
    if (!v) {
      v = make([q, r]);
      for (const [a, b] of DIRS) if (this.has(q + a, r + b)) v = v.concat(make([q + a, r + b]));
      cache.set(k, v);
    }
    return v;
  }

  private rimEdges(h: Hex) {
    return this.around(h, this.edges, (g) => {
      const [cx, cz] = centre(...g);
      return this.exposed(g).flatMap((open, i) => {
        if (!open) return [];
        const a = CORNERS[i], b = CORNERS[(i + 1) % 6], n = NORMALS[i];
        return [{ ax: cx + a[0], az: cz + a[1], bx: cx + b[0], bz: cz + b[1], nx: -n[0], nz: -n[1] }];
      });
    });
  }

  /** Distance to the nearest open edge, capped. */
  inset(x: number, z: number, h: Hex): number {
    let d = REACH;
    for (const e of this.rimEdges(h)) d = Math.min(d, segDist(x, z, e));
    return d;
  }

  /** Pulls the rim inwards to leave a ragged chasm, and loosens the grid so it does not look like one. */
  warp(x: number, z: number, h: Hex): [number, number] {
    let px = (noise(x * 5.1, z * 5.1, this.seed + 5) - 0.5) * 0.07;
    let pz = (noise(x * 5.1, z * 5.1, this.seed + 6) - 0.5) * 0.07;
    const gap = 0.07 + 0.075 * noise(x * 4.3, z * 4.3, this.seed + 9);
    for (const e of this.rimEdges(h)) {
      const w = clamp01(1 - segDist(x, z, e) / 0.4);
      px += e.nx * gap * w * w;
      pz += e.nz * gap * w * w;
    }
    return [x + px, z + pz];
  }

  // --- features --------------------------------------------------------------

  peaksNear(h: Hex): Peak[] {
    return this.around(h, this.peaks, ([q, r]) => {
      const [cx, cz] = centre(q, r);
      const v = (i: number) => hash(q * 31 + i, r * 17 - i, this.seed);
      const out: Peak[] = [
        { x: cx + (v(1) - 0.5) * 0.25, z: cz - 0.2 + (v(2) - 0.5) * 0.12, r: 0.6, h: 0.95 + v(3) * 0.5, twist: v(4) * 6 },
        { x: cx - 0.42, z: cz - 0.36, r: 0.36, h: 0.4 + v(5) * 0.3, twist: v(6) * 6 },
        { x: cx + 0.45, z: cz - 0.3, r: 0.34, h: 0.35 + v(7) * 0.35, twist: v(8) * 6 },
      ];
      // Saddles on shared edges join single peaks into a range.
      DIRS.forEach(([a, b], i) => {
        if (i < 3 || !this.has(q + a, r + b)) return;
        const m = NORMALS[i];
        out.push({ x: cx + m[0] * 0.86, z: cz + m[1] * 0.86, r: 0.4, h: 0.5 + v(20 + i) * 0.3, twist: v(30 + i) * 6 });
      });
      return out;
    });
  }

  /** Open edges where a stream leaves the island as a waterfall. */
  falls(h: Hex): number[] {
    const k = key(...h);
    let v = this.exitDirs.get(k);
    if (!v) {
      const open = this.exposed(h).flatMap((o, i) => (o ? [i] : []));
      const links = 6 - open.length;
      const want = links === 0 ? 2 : links === 1 ? 1 : 0;
      // Prefer the sides facing the default camera, where falls can be seen.
      open.sort((a, b) => NORMALS[b][1] - NORMALS[a][1] + (hash(h[0] * 7 + b, h[1], this.seed) - hash(h[0] * 7 + a, h[1], this.seed)) * 0.6);
      v = want === 2 ? [open[0], open.find((o) => (o - open[0] + 6) % 6 === 3 || (o - open[0] + 6) % 6 === 2) ?? open[1]] : open.slice(0, want);
      this.exitDirs.set(k, v);
    }
    return v;
  }

  private streamsNear(h: Hex): Seg[] {
    return this.around(h, this.streams, (g) => {
      const [cx, cz] = centre(...g);
      const falls = this.falls(g);
      const mid: [number, number] = [cx, cz - 0.12];
      return this.exposed(g).flatMap((open, i) => (open && !falls.includes(i) ? [] : [{
        ax: mid[0], az: mid[1], bx: cx + NORMALS[i][0] * 0.866, bz: cz + NORMALS[i][1] * 0.866,
      }]));
    });
  }

  /** Distance from the middle of the nearest stream, in stream widths (1 = the bank). */
  stream(x: number, z: number, h: Hex): number {
    const wx = x + (noise(x * 2.7, z * 2.7, this.seed + 40) - 0.5) * 0.22;
    const wz = z + (noise(x * 2.7, z * 2.7, this.seed + 41) - 0.5) * 0.22;
    let d = 9;
    for (const s of this.streamsNear(h)) d = Math.min(d, segDist(wx, wz, s));
    const [cx, cz] = centre(...h);
    return Math.min(d / 0.2, Math.hypot(wx - cx, wz - cz + 0.12) / 0.34);
  }

  /** 1 on a clear spot, 0 away from them. */
  pad(x: number, z: number, h: Hex): number {
    const [cx, cz] = centre(...h);
    let m = 0;
    for (const p of Object.values(PADS)) {
      const d = Math.hypot(x - cx - p.x, z - cz - p.z);
      m = Math.max(m, 1 - smooth(p.r * 0.75, p.r * 1.35, d));
    }
    return m;
  }

  private relief(x: number, z: number, h: Hex, d: number): number {
    const s = this.seed;
    switch (this.biome) {
      case "mountain": {
        let y = 0.05 + 0.08 * noise(x * 4, z * 4, s);
        for (const p of this.peaksNear(h)) {
          const dx = x - p.x, dz = z - p.z;
          const a = Math.atan2(dz, dx);
          const l = (Math.hypot(dx, dz) / p.r) * (1 + 0.16 * Math.sin(a * 5 + p.twist) + 0.08 * Math.sin(a * 9 - p.twist));
          if (l < 1) y = Math.max(y, p.h * (1 - l) ** 1.12);
        }
        return y * mix(0.45, 1, smooth(0, 0.3, d));
      }
      case "mesa": return 0.05 + 0.07 * noise(x * 3, z * 3, s);
      case "sand": {
        const n = fbm(x * 0.9, z * 0.9, s, 2);
        const t = (x * 0.55 + z * 0.95) * 1.45 + n * 2.6;
        const f = t - Math.floor(t);
        const crest = f < 0.68 ? f / 0.68 : (1 - f) / 0.32;
        return 0.02 + 0.3 * smooth(0, 1, crest) * mix(0.35, 1, noise(x * 1.7, z * 1.7, s + 3)) * mix(0.3, 1, smooth(0, 0.25, d));
      }
      case "plains": return 0.04 + 0.13 * fbm(x * 1.6, z * 1.6, s, 2);
      case "river": {
        const bank = 0.08 + 0.07 * noise(x * 3.3, z * 3.3, s);
        return mix(-0.17, bank, smooth(0.62, 1.15, this.stream(x, z, h)));
      }
      case "jungle": return 0.04 + 0.12 * noise(x * 2.4, z * 2.4, s);
    }
  }

  /** Ground height at a grid point (before warping). */
  height(x: number, z: number, h: Hex): number {
    const d = this.inset(x, z, h);
    const y = mix(this.relief(x, z, h, d), PAD_Y, this.pad(x, z, h));
    return y - 0.07 * (1 - smooth(0, 0.1, d));
  }

  /** Where something standing at (x, z) should stand. */
  ground(x: number, z: number): number {
    const h = hexAt(x, z);
    return this.has(...h) ? Math.max(0, this.height(x, z, h)) : PAD_Y;
  }

  /** How far the rock hangs below the surface. */
  depth(x: number, z: number, d: number): number {
    const spike = 1 - Math.abs(noise(x * 3.1, z * 3.1, this.seed + 60) * 2 - 1);
    return 0.26 + 0.1 * noise(x * 5, z * 5, this.seed + 61) + 1.05 * smooth(0, REACH, d) + 0.75 * spike * spike * smooth(0.1, 0.6, d);
  }
}
