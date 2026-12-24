/** Builds the mesh of a faction's island: ground, cliffs, hanging rock and everything growing on it. */
import { CORNERS, NORMALS, centre, key, type Hex } from "./hex";
import { fbm, hash, mix, noise, rng, smooth, type Rng } from "./noise";
import { rgb, type Biome, type Rgb } from "./biomes";
import { Mesher, blend, pick, shade, type MeshData, type V3 } from "./mesher";
import { Field, PADS } from "./field";

export interface LandInput {
  biome: Biome;
  seed: number;
  hexes: Hex[];
  /** Build only these hexes (still shaped as part of the whole island). */
  only?: Hex[];
}
export interface LandOutput {
  land: MeshData;
  water: MeshData | null;
  /** Rim line segments, xyz pairs, for the guiding spirit's light. */
  rim: Float32Array;
}

const N = 10; // grid cells along a hex side

interface Ground { low: Rgb; high: Rgb; steep: Rgb; rock: Rgb; rockAlt: Rgb; deep: Rgb }
const GROUND: Record<Biome, Ground> = {
  mountain: { low: rgb(0xc3d6e6), high: rgb(0xffffff), steep: rgb(0x7d92a8), rock: rgb(0x6f8197), rockAlt: rgb(0x8fa3b8), deep: rgb(0x46546c) },
  mesa: { low: rgb(0xc95a30), high: rgb(0xdd7440), steep: rgb(0xa83f22), rock: rgb(0xb24a28), rockAlt: rgb(0xe39a63), deep: rgb(0x6d2a24) },
  sand: { low: rgb(0xeebd4a), high: rgb(0xffe08a), steep: rgb(0xd59a35), rock: rgb(0xc99548), rockAlt: rgb(0xe0b469), deep: rgb(0x7d5638) },
  plains: { low: rgb(0x58ad3c), high: rgb(0x8fd354), steep: rgb(0x5d9a3e), rock: rgb(0x86684a), rockAlt: rgb(0x9c7c58), deep: rgb(0x4e3d3c) },
  river: { low: rgb(0x2b7fa6), high: rgb(0x4fb0c4), steep: rgb(0x2a6d96), rock: rgb(0x4a7391), rockAlt: rgb(0x5f8ca6), deep: rgb(0x2b4668) },
  jungle: { low: rgb(0x4c2a78), high: rgb(0x6d3a9c), steep: rgb(0x432466), rock: rgb(0x4b3a62), rockAlt: rgb(0x5d4878), deep: rgb(0x2c2246) },
};

const WATER = { shallow: rgb(0x55d0f0), deep: rgb(0x1f7fe0) };

export function buildLand(input: LandInput): LandOutput {
  const f = new Field(input.biome, input.seed, input.hexes);
  const m = new Mesher();
  const w = new Mesher();
  const rim: number[] = [];
  for (const h of input.only ?? input.hexes) {
    surface(f, h, m, w, rim);
    m.sway = 0;
    dress(f, h, m, w);
  }
  return { land: m.data(), water: w.triangles ? w.data() : null, rim: new Float32Array(rim) };
}

function surface(f: Field, h: Hex, m: Mesher, w: Mesher, rim: number[]) {
  const [cx, cz] = centre(...h);
  const g = GROUND[f.biome];
  const open = f.exposed(h);
  const hasRim = open.some(Boolean);
  m.base = 0;
  m.sway = 0;

  for (let s = 0; s < 6; s++) {
    const a = CORNERS[s], b = CORNERS[(s + 1) % 6];
    type P = { x: number; z: number; top: V3; low: V3; d: number; stream: number };
    const rows: P[][] = [];
    for (let i = 0; i <= N; i++) {
      const row: P[] = [];
      for (let j = 0; j <= N - i; j++) {
        const x = cx + (a[0] * i + b[0] * j) / N;
        const z = cz + (a[1] * i + b[1] * j) / N;
        const d = f.inset(x, z, h);
        const y = f.height(x, z, h);
        const [px, pz] = f.warp(x, z, h);
        row.push({ x, z, d, top: [px, y, pz], low: [px, Math.min(y, 0) - f.depth(x, z, d), pz], stream: f.biome === "river" ? f.stream(x, z, h) : 9 });
      }
      rows.push(row);
    }
    const face = (p: P, q: P, r: P) => {
      m.tri(p.top, q.top, r.top, [0, 1, 0], groundColour(f, g, p, q, r));
      if (hasRim) {
        const y = (p.low[1] + q.low[1] + r.low[1]) / 3;
        const n = noise((p.x + q.x) * 4, (p.z + r.z) * 4, f.seed + 70);
        m.tri(p.low, q.low, r.low, [0, -1, 0], blend(blend(g.rock, g.rockAlt, n), g.deep, smooth(-0.3, -1.5, y)));
      }
      if (Math.min(p.stream, q.stream, r.stream) < 1) {
        const y = -0.045;
        const e = (p.stream + q.stream + r.stream) / 3;
        w.tri([p.top[0], y, p.top[2]], [q.top[0], y, q.top[2]], [r.top[0], y, r.top[2]], [0, 1, 0], blend(WATER.deep, WATER.shallow, smooth(0.2, 1, e)));
      }
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N - i; j++) {
        face(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
        if (i + j < N - 1) face(rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
      }

    if (!open[s]) continue;
    // Cliff: the outer grid line, dropped to the hanging rock in two ledges.
    const n = NORMALS[s];
    const out: V3 = [n[0], 0, n[1]];
    const line = Array.from({ length: N + 1 }, (_, k) => rows[N - k][k]);
    const ledge = line.map((p, k): V3 => {
      const bulge = k === 0 || k === N ? 0 : 0.045 * noise(p.x * 6, p.z * 6, f.seed + 77);
      return [p.top[0] + n[0] * bulge, mix(p.top[1], p.low[1], 0.42), p.top[2] + n[1] * bulge];
    });
    const turf = f.biome === "plains" || f.biome === "jungle" || f.biome === "river";
    for (let k = 0; k < N; k++) {
      const p = line[k], q = line[k + 1];
      const v = noise(p.x * 7, p.z * 7, f.seed + 78);
      m.quad(p.top, q.top, ledge[k + 1], ledge[k], out, turf ? blend(g.steep, g.rock, 0.35 + v * 0.3) : blend(g.rockAlt, g.rock, v), [1, 1, 0.85, 0.85]);
      m.quad(ledge[k], ledge[k + 1], q.low, p.low, out, blend(g.rock, g.deep, 0.25 + v * 0.35), [0.9, 0.9, 0.7, 0.7]);
      rim.push(p.top[0], p.top[1], p.top[2], q.top[0], q.top[1], q.top[2]);
    }
  }
}

function groundColour(f: Field, g: Ground, p: { top: V3; x: number; z: number; d: number; stream: number }, q: { top: V3; stream: number }, r: { top: V3; stream: number }): Rgb {
  const y = (p.top[1] + q.top[1] + r.top[1]) / 3;
  const ux = q.top[0] - p.top[0], uy = q.top[1] - p.top[1], uz = q.top[2] - p.top[2];
  const vx = r.top[0] - p.top[0], vy = r.top[1] - p.top[1], vz = r.top[2] - p.top[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
  const v = noise(p.x * 3.7, p.z * 3.7, f.seed + 80);
  const speck = 0.94 + 0.12 * hash(Math.round(p.x * 97 + q.top[0] * 31), Math.round(p.z * 97 + r.top[2] * 31), f.seed);
  let c: Rgb;
  switch (f.biome) {
    case "mountain":
      c = blend(g.low, g.high, smooth(0.12, 0.5, y + v * 0.2));
      c = blend(c, g.steep, (1 - smooth(0.42, 0.72, up)) * (1 - smooth(0.75, 1.05, y)));
      break;
    case "sand": c = blend(blend(g.low, g.high, smooth(0.05, 0.28, y)), g.steep, 1 - smooth(0.82, 0.97, up)); break;
    case "river": {
      const e = Math.min(p.stream, q.stream, r.stream);
      c = blend(g.low, g.high, v);
      if (e < 1.05) c = blend(rgb(0x9fd9dc), g.steep, 1 - smooth(0.6, 1, e));
      break;
    }
    default: c = blend(blend(g.low, g.high, v), g.steep, 1 - smooth(0.75, 0.95, up));
  }
  return shade(c, speck * mix(0.82, 1, smooth(0, 0.12, p.d)));
}

// --- things on the ground ----------------------------------------------------

/** Scatters points over one hex, away from rims, clear spots and each other. */
function scatter(f: Field, h: Hex, r: Rng, count: number, spacing: number, opts: { rim?: number; pad?: number; ok?: (x: number, z: number) => boolean } = {}) {
  const [cx, cz] = centre(...h);
  const out: [number, number][] = [];
  for (let tries = 0; tries < count * 14 && out.length < count; tries++) {
    const a = r() * Math.PI * 2, l = Math.sqrt(r()) * 0.98;
    const x = cx + Math.cos(a) * l, z = cz + Math.sin(a) * l;
    if (Math.abs(x - cx) > 0.84 || Math.abs(z - cz) + Math.abs(x - cx) / Math.sqrt(3) > 0.97) continue;
    if (f.inset(x, z, h) < (opts.rim ?? 0.2) || f.pad(x, z, h) > (opts.pad ?? 0.25)) continue;
    if (opts.ok && !opts.ok(x, z)) continue;
    if (out.some(([u, v]) => Math.hypot(u - x, v - z) < spacing)) continue;
    out.push([x, z]);
  }
  return out;
}

function dress(f: Field, h: Hex, m: Mesher, w: Mesher) {
  const r = rng(Math.floor(hash(h[0], h[1], f.seed + 500) * 1e9));
  const [cx, cz] = centre(...h);
  const on = (x: number, z: number) => { m.base = f.height(x, z, h); return m.base; };

  switch (f.biome) {
    case "mountain": {
      const pine = [rgb(0x3f6f78), rgb(0x4d8088), rgb(0x35616c)];
      for (const [x, z] of scatter(f, h, r, 9, 0.13, { rim: 0.14, ok: (x, z) => f.height(x, z, h) < 0.32 })) {
        const y = on(x, z), s = 0.7 + r() * 0.5, c = pick(r, pine);
        m.sway = 0.004;
        m.prism(x, z, y - 0.02, y + 0.13 * s, 0.075 * s, 0, 6, c, c, { turn: r() * 6 });
        m.prism(x, z, y + 0.07 * s, y + 0.21 * s, 0.055 * s, 0, 6, blend(c, rgb(0xffffff), 0.55), undefined, { turn: r() * 6 });
      }
      break;
    }
    case "mesa": {
      const bands = [rgb(0xb5451f), rgb(0xe08a4e), rgb(0xc9562b), rgb(0xf0b880), rgb(0xa33a1d)];
      const butte = (x: number, z: number, rad: number, layers: number) => {
        let y = on(x, z) - 0.04, k = rad;
        const seed = Math.floor(r() * 1e6), sides = 9, turn = r() * 6;
        for (let i = 0; i < layers; i++) {
          const t = 0.11 + r() * 0.09;
          m.prism(x, z, y, y + t, k * 1.03, k * 0.97, sides, bands[i % bands.length], i === layers - 1 ? rgb(0xea8a50) : rgb(0xcf6a3a), { turn, wobble: 0.16, seed });
          y += t;
          if (i % 2 === 1) k *= 0.74 + r() * 0.08;
        }
      };
      butte(cx + (r() - 0.5) * 0.2, cz - 0.3, 0.36 + r() * 0.06, 6);
      butte(cx - 0.5, cz - 0.32, 0.17, 3 + Math.floor(r() * 2));
      if (r() < 0.7) butte(cx + 0.48, cz - 0.38, 0.16, 2 + Math.floor(r() * 2));
      // Low terraces across shared edges tie the buttes together.
      for (let i = 3; i < 6; i++) if (!f.exposed(h)[i]) {
        const n = NORMALS[i];
        butte(cx + n[0] * 0.8, cz + n[1] * 0.8, 0.24, 3);
      }
      const green = rgb(0x6f8f4a);
      for (const [x, z] of scatter(f, h, r, 4, 0.2, { rim: 0.12, ok: (_x, z) => z > cz })) {
        const y = on(x, z), t = 0.1 + r() * 0.07;
        m.prism(x, z, y, y + t, 0.017, 0.015, 5, green);
        m.box([x + 0.028, y + t * 0.6, z], [0.04, 0.016, 0.016], green);
        m.box([x + 0.045, y + t * 0.75, z], [0.015, 0.05, 0.015], green);
      }
      break;
    }
    case "sand": {
      const stone = rgb(0xe9d3a4), dark = rgb(0xc4a672);
      if (f.hexes.length > 2 && r() < 0.6) break; // open dunes between the ruins
      const a = r() * 0.8 - 0.4;
      const ox = cx + (r() - 0.5) * 0.3, oz = cz - 0.34;
      // A half-buried ring of columns, or a leaning obelisk.
      if (r() < 0.55) {
        for (let i = 0; i < 5; i++) {
          const t = a + (i - 2) * 0.62 - Math.PI / 2;
          const x = ox + Math.cos(t) * 0.32, z = oz + 0.12 + Math.sin(t) * 0.24;
          const y = on(x, z), hgt = 0.12 + r() * 0.3;
          m.prism(x, z, y - 0.05, y + hgt, 0.042, 0.036, 7, stone, dark, { lean: [(r() - 0.5) * 0.05, (r() - 0.5) * 0.05] });
          if (hgt > 0.24) m.box([x, y + hgt + 0.015, z], [0.12, 0.035, 0.1], dark, t);
        }
      } else {
        const y = on(ox, oz);
        m.prism(ox, oz, y - 0.05, y + 0.62, 0.1, 0.06, 4, stone, dark, { turn: a, lean: [0.08, 0.03] });
        m.prism(ox + 0.08, oz + 0.03, y + 0.62, y + 0.72, 0.06, 0, 4, rgb(0xffd873), undefined, { turn: a });
        m.box([ox - 0.3, on(ox - 0.3, oz + 0.12) + 0.03, oz + 0.12], [0.2, 0.09, 0.1], dark, a + 0.4);
      }
      for (const [x, z] of scatter(f, h, r, 3, 0.3, { rim: 0.12 }))
        m.blob([x, on(x, z) + 0.01, z], [0.05, 0.035, 0.045], dark, { detail: 0, seed: x * 100 });
      break;
    }
    case "plains": {
      const leaf = [rgb(0x3f9a3a), rgb(0x58ad3a), rgb(0x86c043)], bark = rgb(0x6b4a34);
      for (const [x, z] of scatter(f, h, r, 3 + Math.floor(r() * 3), 0.27, { rim: 0.24 })) {
        const y = on(x, z), s = 0.75 + r() * 0.6, c = pick(r, leaf);
        m.prism(x, z, y - 0.02, y + 0.17 * s, 0.024 * s, 0.016 * s, 5, bark);
        m.sway = 0.012;
        m.blob([x, y + 0.25 * s, z], [0.135 * s, 0.125 * s, 0.135 * s], c, { seed: x * 90, detail: 1 });
        m.blob([x + 0.08 * s, y + 0.2 * s, z + 0.03], [0.075 * s, 0.07 * s, 0.075 * s], shade(c, 0.9), { seed: z * 90, detail: 0 });
        m.sway = 0;
      }
      m.sway = 0.03;
      const blade = [rgb(0x7fc743), rgb(0x5fae35), rgb(0x9bd650)];
      for (const [x, z] of scatter(f, h, r, 60, 0.05, { rim: 0.08, pad: 0.7 })) {
        const y = on(x, z), t = 0.05 + r() * 0.05, a = r() * 3.14, k = 0.018;
        const c = pick(r, blade);
        for (const b of [a, a + 1.57])
          m.tri([x - Math.cos(b) * k, y - 0.01, z - Math.sin(b) * k], [x + Math.cos(b) * k, y - 0.01, z + Math.sin(b) * k], [x, y + t, z], [0, 0.4, 1], c, [0.6, 0.6, 1]);
      }
      const petal = [rgb(0xfff3c4), rgb(0xffffff), rgb(0xffd95a), rgb(0xf7b7d8)];
      for (const [x, z] of scatter(f, h, r, 12, 0.07, { rim: 0.08, pad: 0.7 })) {
        const y = on(x, z);
        m.blob([x, y + 0.045, z], [0.017, 0.012, 0.017], pick(r, petal), { detail: 0, dark: 0.8 });
      }
      m.sway = 0;
      break;
    }
    case "river": {
      const reed = [rgb(0x2f9c98), rgb(0x57c3ae), rgb(0x2a7f96)];
      m.sway = 0.03;
      for (const [x, z] of scatter(f, h, r, 34, 0.045, { rim: 0.06, pad: 0.5, ok: (x, z) => { const s = f.stream(x, z, h); return s > 0.85 && s < 1.7; } })) {
        const y = on(x, z);
        for (let i = 0; i < 2; i++) m.prism(x + (r() - 0.5) * 0.04, z + (r() - 0.5) * 0.04, y - 0.01, y + 0.09 + r() * 0.09, 0.008, 0, 3, pick(r, reed), undefined, { lean: [(r() - 0.5) * 0.05, 0] });
      }
      // Willows.
      for (const [x, z] of scatter(f, h, r, 3, 0.4, { rim: 0.2, ok: (x, z) => f.stream(x, z, h) > 1.35 })) {
        const y = on(x, z), s = 0.9 + r() * 0.4, c = pick(r, [rgb(0x3aa7b0), rgb(0x55c0bb)]);
        m.sway = 0; m.prism(x, z, y - 0.02, y + 0.2 * s, 0.026, 0.018, 5, rgb(0x4d5870));
        m.sway = 0.014;
        m.blob([x, y + 0.27 * s, z], [0.14 * s, 0.09 * s, 0.14 * s], c, { seed: x * 77 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * 6.283;
          m.prism(x + Math.cos(a) * 0.115 * s, z + Math.sin(a) * 0.115 * s, y + 0.27 * s, y + 0.1 * s, 0.03, 0, 4, shade(c, 0.85));
        }
      }
      m.sway = 0;
      for (const [x, z] of scatter(f, h, r, 6, 0.12, { rim: 0.05, pad: 0.4, ok: (x, z) => f.stream(x, z, h) < 1.1 }))
        m.blob([x, -0.05, z], [0.055, 0.04, 0.05], rgb(0x9fb8c6), { detail: 0, seed: x * 50 });
      waterfalls(f, h, w);
      break;
    }
    case "jungle": {
      const canopy = [rgb(0x5a2f9a), rgb(0x6f38b4), rgb(0x47277f), rgb(0x7d49c2)];
      const bloom = [rgb(0xe84fc0), rgb(0xff7fd4)];
      const trunk = rgb(0x3d2a46);
      const pts = scatter(f, h, r, 19, 0.17, { rim: 0.13, pad: 0.2 });
      // One giant per hex breaks the skyline.
      const giants = pts.length ? [pts.reduce((a, b) => (Math.hypot(b[0] - cx, b[1] - cz + 0.25) < Math.hypot(a[0] - cx, a[1] - cz + 0.25) ? b : a))] : [];
      for (const p of pts) {
        const [x, z] = p, y = on(x, z), big = giants.includes(p);
        const t = big ? 0.62 : 0.2 + r() * 0.2, k = big ? 0.27 : 0.14 + r() * 0.06;
        m.sway = 0; m.prism(x, z, y - 0.03, y + t, big ? 0.05 : 0.024, 0.02, 5, trunk);
        m.sway = 0.01;
        const c = pick(r, canopy);
        m.blob([x, y + t + 0.03, z], [k, k * 0.62, k], c, { seed: x * 91, detail: 1, dark: 0.35 });
        if (big) m.blob([x + 0.12, y + t - 0.12, z + 0.08], [k * 0.6, k * 0.4, k * 0.6], shade(c, 0.85), { seed: z * 91, detail: 1, dark: 0.35 });
        const n = big ? 7 : r() < 0.55 ? 3 : 0;
        for (let i = 0; i < n; i++) {
          const a = r() * 6.283, l = Math.sqrt(r()) * 0.75;
          m.blob([x + Math.cos(a) * k * l, y + t + 0.03 + k * 0.62 * Math.sqrt(1 - l * l) * 0.95, z + Math.sin(a) * k * l], [0.034, 0.026, 0.034], pick(r, bloom), { detail: 0, dark: 0.75 });
        }
      }
      // Roots and vines over the edge.
      m.base = 0; m.sway = 0.02;
      f.exposed(h).forEach((o, i) => {
        if (!o) return;
        const a = CORNERS[i], b = CORNERS[(i + 1) % 6], n = NORMALS[i];
        for (let k = 0; k < 5; k++) {
          const t = 0.1 + r() * 0.8, gx = cx + mix(a[0], b[0], t), gz = cz + mix(a[1], b[1], t);
          const [x, z] = f.warp(gx, gz, h), len = 0.35 + r() * 0.6, y = f.height(gx, gz, h);
          m.quad([x - n[1] * 0.014, y, z + n[0] * 0.014], [x + n[1] * 0.014, y, z - n[0] * 0.014], [x + n[1] * 0.004 + n[0] * 0.04, y - len, z - n[0] * 0.004 + n[1] * 0.04], [x - n[1] * 0.004 + n[0] * 0.04, y - len, z + n[0] * 0.004 + n[1] * 0.04], [n[0], 0.1, n[1]], pick(r, [rgb(0x7d49c2), rgb(0x5a2f9a), rgb(0xe84fc0)]), [1, 1, 0.6, 0.6]);
        }
      });
      m.sway = 0;
      break;
    }
  }
  m.base = 0;
}

/** Water leaving the island: a curved sheet falling into the void. aux.y marks how far it has fallen. */
function waterfalls(f: Field, h: Hex, w: Mesher) {
  const [cx, cz] = centre(...h);
  for (const i of f.falls(h)) {
    if (i === undefined) continue;
    const n = NORMALS[i];
    const gx = cx + n[0] * 0.866, gz = cz + n[1] * 0.866;
    const [x, z] = f.warp(gx, gz, h);
    const steps = 9, half = 0.15;
    const at = (k: number, side: number): V3 => {
      const t = k / steps, o = 0.02 + 0.13 * Math.sqrt(t), s = half * mix(1, 0.72, t) * side;
      return [x + n[0] * o - n[1] * s, -0.045 - 1.7 * t * t, z + n[1] * o + n[0] * s];
    };
    for (let k = 0; k < steps; k++) {
      w.sway = (k + 0.5) / steps;
      w.quad(at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1), [n[0], 0.3, n[1]], blend(WATER.shallow, rgb(0xd9f6ff), 0.35 + 0.3 * (k % 2)));
    }
    w.sway = 0;
  }
}

/** Four tileable noise channels in one 256x256 texture, for clouds, mist, water and fire. */
export function cloudNoise(size = 256): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (y * size + x) * 4;
      const a = fbm(u * 4, v * 4, 11, 5, 4);
      const b = fbm(u * 8, v * 8, 23, 4, 8);
      out[i] = smooth(0.2, 0.8, a) * 255;
      out[i + 1] = smooth(0.2, 0.8, b) * 255;
      out[i + 2] = (1 - Math.abs(fbm(u * 5, v * 5, 37, 4, 5) * 2 - 1)) ** 3 * 255;
      out[i + 3] = noise(u * 32, v * 32, 41, 32) * 255;
    }
  return out;
}

export { Field, PADS, key };
