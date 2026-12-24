/** Small hand-shaped models, written as code: idols, shrine, bridge, banner and the dwarves. */
import { rgb } from "./biomes";
import { Mesher, shade, type MeshData, type V3 } from "./mesher";

const stone = rgb(0xb9b4c4), stoneDark = rgb(0x8b86a0);
const steel = rgb(0xdfe7f2), gold = rgb(0xffc93d), goldDark = rgb(0xd99a1e), wood = rgb(0x8a5f3c);

function plinth(m: Mesher) {
  m.prism(0, 0, -0.06, 0.02, 0.15, 0.145, 10, stoneDark, stone);
  m.prism(0, 0, 0.02, 0.055, 0.115, 0.105, 10, stone, stone);
}

export function idolModel(kind: "battle" | "affluence" | "sprawl"): MeshData {
  const m = new Mesher();
  plinth(m);
  if (kind === "battle") {
    for (const s of [-1, 1]) {
      const z = s * 0.018;
      m.prism(-s * 0.125, z, 0.05, 0.13, 0.016, 0.016, 4, rgb(0x6b3b2b), undefined, { lean: [s * 0.05, 0] });
      m.prism(-s * 0.075, z, 0.13, 0.4, 0.034, 0.024, 4, steel, undefined, { lean: [s * 0.175, 0], dark: 0.8 });
      m.prism(s * 0.1, z, 0.4, 0.47, 0.024, 0, 4, steel, undefined, { lean: [s * 0.045, 0] });
      m.box([-s * 0.075, 0.135, z], [0.11, 0.026, 0.04], gold);
    }
  } else if (kind === "affluence") {
    const at: [number, number, number][] = [[-0.045, 0.02, 6], [0.06, 0.035, 4], [0.015, -0.055, 8]];
    for (const [x, z, n] of at)
      for (let i = 0; i < n; i++) {
        const y = 0.055 + i * 0.036, o = Math.sin(i * 2.3 + x * 40) * 0.008;
        m.prism(x + o, z - o, y, y + 0.03, 0.062, 0.062, 10, i % 2 ? goldDark : gold, gold, { turn: i });
      }
  } else {
    const leaf = rgb(0x4fe08a), leafDark = rgb(0x27a868);
    m.prism(0, 0, 0.05, 0.22, 0.03, 0.02, 6, wood);
    const arms: [number, number, number][] = [[-0.12, 0.32, 0.02], [0.13, 0.35, -0.02], [0, 0.44, 0], [0.04, 0.27, 0.1]];
    arms.forEach(([x, y, z], i) => {
      m.prism(0, 0, 0.18, y, 0.017, 0.01, 5, wood, undefined, { lean: [x, z] });
      m.blob([x, y + 0.02, z], [0.068, 0.042, 0.058], i % 2 ? leafDark : leaf, { seed: i + 3 });
    });
  }
  return m.data();
}

export function shrineModel(): MeshData {
  const m = new Mesher();
  m.prism(0, 0, -0.06, 0.03, 0.17, 0.16, 8, stoneDark, stone, { turn: 0.39 });
  for (const s of [-1, 1]) {
    m.prism(s * 0.095, 0, 0.03, 0.3, 0.03, 0.024, 5, stone, undefined, { lean: [-s * 0.012, 0] });
    m.box([s * 0.115, 0.335, 0], [0.09, 0.03, 0.07], stone, s * 0.12);
  }
  m.box([0, 0.315, 0], [0.24, 0.035, 0.06], stone);
  m.box([0, 0.045, 0.05], [0.1, 0.03, 0.05], stoneDark);
  return m.data();
}

/** Plank bridge along Z, unit length, so it can be stretched across a gap. */
export function bridgeModel(): MeshData {
  const m = new Mesher();
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5;
    m.box([0, 0.02 - 0.25 * (0.25 - t * t) * 0.2, t], [0.15, 0.016, 0.09], i % 2 ? wood : shade(wood, 1.25), 0.05 * Math.sin(i * 9));
  }
  for (const s of [-1, 1]) m.box([s * 0.075, 0.045, 0], [0.012, 0.012, 1], shade(wood, 0.7));
  return m.data();
}

/** aux = (part, cloth). Parts: 0 pole, 1 flag. */
export function bannerModel(): MeshData {
  const m = new Mesher();
  m.prism(0, 0, -0.05, 0.78, 0.013, 0.01, 5, wood);
  m.base = 0; m.prism(0, 0, 0.78, 0.83, 0.024, 0, 4, gold);
  m.base = 1; m.sway = 1;
  const n = 6, w = 0.34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * w, b = ((i + 1) / n) * w;
    const lo = (v: number) => 0.46 + (v > w * 0.99 ? 0.07 : 0);
    for (const o of [1, -1])
      m.quad([a + 0.012, lo(a), o * 0.003], [b + 0.012, lo(b), o * 0.003], [b + 0.012, 0.76 - (b / w) * 0.03, o * 0.003], [a + 0.012, 0.76 - (a / w) * 0.03, o * 0.003], [0, 0, o], [1, 1, 1]);
  }
  return m.data();
}

/** Flowers and ribbons strung along a bridge between friends. Laid over bridgeModel. */
export function garlandModel(): MeshData {
  const m = new Mesher();
  const c = [rgb(0xfff0c2), rgb(0xffb3c8), rgb(0xffd45e), rgb(0xffffff)];
  for (const s of [-1, 1]) for (let i = 0; i <= 10; i++) {
    const t = i / 10 - 0.5;
    m.blob([s * 0.08, 0.075 - Math.abs(Math.sin(i * Math.PI / 2.5)) * 0.03, t], [0.022, 0.02, 0.032], c[i % 4], { detail: 0, dark: 0.85 });
  }
  return m.data();
}

/** A small airship that carries trade. */
export function skyshipModel(): MeshData {
  const m = new Mesher();
  m.blob([0, 0.2, 0], [0.1, 0.075, 0.17], rgb(0xf4e6c8), { detail: 1, lump: 0.02, dark: 0.7 });
  for (const x of [-0.045, 0.045]) for (const z of [-0.07, 0.07]) m.box([x, 0.1, z], [0.006, 0.1, 0.006], wood);
  m.box([0, 0.04, 0], [0.1, 0.045, 0.2], wood); m.box([0, 0.066, 0], [0.115, 0.012, 0.215], gold);
  m.box([0, 0.2, -0.17], [0.012, 0.09, 0.07], gold);
  return m.data();
}

const part = (m: Mesher) => (limb: number, cloth: number, f: () => void) => { m.base = limb; m.sway = cloth; f(); m.base = m.sway = 0; };
const white: [number, number, number] = [1, 1, 1];
/** Legs in trousers and boots, hips at `h`. */
function legs(m: Mesher, h: number, apart: number, thick: number, cloth: readonly [number, number, number], boot: readonly [number, number, number]) {
  for (const [limb, s] of [[1, -1], [2, 1]] as const) part(m)(limb, 0, () => {
    m.box([s * apart, h / 2 + 0.01, 0], [thick, h - 0.01, thick * 1.05], cloth);
    m.box([s * apart, 0.013, 0.014], [thick * 1.15, 0.026, thick * 1.7], boot);
  });
}

/** Tall and slim, leaf hood, long bow. */
export function elfModel(): MeshData {
  const m = new Mesher(), p = part(m), skin = rgb(0xf0cfae), bow = rgb(0x9a6b3c);
  legs(m, 0.15, 0.024, 0.03, rgb(0x5c5344), rgb(0x3e3328));
  p(0, 1, () => {
    m.prism(0, 0, 0.1, 0.21, 0.058, 0.036, 7, white);
    m.prism(0, 0, 0.21, 0.255, 0.05, 0.03, 7, white);
    m.prism(0, -0.045, 0.08, 0.25, 0.05, 0.036, 5, [0.75, 0.75, 0.75], undefined, { lean: [0, 0.02] });
    m.prism(0, -0.008, 0.29, 0.4, 0.047, 0, 7, white, undefined, { lean: [0, -0.05] });
    for (const s of [-1, 1]) m.tri([s * 0.03, 0.3, 0.02], [s * 0.03, 0.27, 0], [s * 0.1, 0.32, -0.02], [s, 0.3, 0.4], [0.9, 0.9, 0.9]);
  });
  p(0, 0, () => { m.blob([0, 0.285, 0.008], [0.036, 0.042, 0.036], skin, { detail: 1, lump: 0.01, dark: 0.8 }); m.prism(0, 0, 0.196, 0.207, 0.043, 0.042, 7, gold); });
  p(3, 0, () => {
    m.box([-0.055, 0.215, 0.04], [0.02, 0.02, 0.09], skin);
    for (let i = 0; i < 6; i++) { const a = -1.1 + i * 0.44, y = Math.sin(a) * 0.13, z = 0.045 + Math.cos(a) * 0.055; m.box([-0.055, 0.215 + y, z], [0.012, 0.06, 0.014], bow); }
    m.box([-0.055, 0.215, 0.067], [0.003, 0.23, 0.003], white);
  });
  p(4, 1, () => m.box([0.052, 0.21, 0.012], [0.024, 0.066, 0.03], [0.9, 0.9, 0.9]));
  p(4, 0, () => m.box([0.05, 0.185, 0.045], [0.02, 0.02, 0.06], skin));
  return m.data();
}

/** Broad and hunched, green skin, tusks, a heavy cleaver. */
export function orcModel(): MeshData {
  const m = new Mesher(), p = part(m), skin = rgb(0x7fa04a), dark = rgb(0x4a3228), bone = rgb(0xf6ecd2);
  legs(m, 0.1, 0.05, 0.056, dark, rgb(0x2e2320));
  p(0, 0, () => {
    m.blob([0, 0.185, 0.004], [0.112, 0.088, 0.082], skin, { detail: 1, lump: 0.03, dark: 0.7 });
    m.blob([0, 0.245, 0.07], [0.056, 0.05, 0.05], skin, { detail: 1, lump: 0.02, dark: 0.75 });
    m.box([0, 0.222, 0.103], [0.07, 0.024, 0.03], shade(skin, 0.85));
    for (const s of [-1, 1]) { m.prism(s * 0.027, 0.118, 0.222, 0.262, 0.009, 0, 4, bone); m.box([s * 0.02, 0.258, 0.118], [0.012, 0.009, 0.006], rgb(0x2a1a12)); }
  });
  p(0, 1, () => {
    m.prism(0, 0, 0.075, 0.15, 0.1, 0.092, 7, white);
    m.prism(0, -0.02, 0.215, 0.27, 0.105, 0.06, 7, white);
    m.prism(0, 0.05, 0.275, 0.34, 0.024, 0.004, 4, white, undefined, { lean: [0, -0.03] });
  });
  for (const s of [-1, 1]) p(s < 0 ? 3 : 4, 0, () => { m.box([s * 0.122, 0.175, 0.02], [0.05, 0.12, 0.054], skin); m.box([s * 0.122, 0.12, 0.045], [0.054, 0.05, 0.062], shade(skin, 0.9)); });
  p(4, 0, () => { m.box([0.122, 0.17, 0.09], [0.018, 0.22, 0.018], wood); m.box([0.122, 0.27, 0.115], [0.02, 0.11, 0.09], steel); });
  p(3, 1, () => m.prism(-0.122, 0.02, 0.22, 0.26, 0.05, 0.02, 5, white));
  return m.data();
}

/** Tiny and winged. Hovers. */
export function faeModel(): MeshData {
  const m = new Mesher(), p = part(m), skin = rgb(0xf7dccb);
  p(0, 1, () => {
    m.prism(0, 0, 0.12, 0.2, 0.052, 0.024, 7, white);
    m.prism(0, 0, 0.06, 0.13, 0.012, 0.045, 7, [0.85, 0.85, 0.85]);
    m.blob([0, 0.272, -0.006], [0.044, 0.034, 0.042], white, { detail: 1, lump: 0.12, dark: 0.8 });
  });
  p(0, 0, () => {
    m.blob([0, 0.245, 0.006], [0.037, 0.037, 0.035], skin, { detail: 1, lump: 0.01, dark: 0.85 });
    for (const s of [-1, 1]) { m.box([s * 0.016, 0.31, 0.018], [0.004, 0.05, 0.004], gold); m.blob([s * 0.016, 0.336, 0.018], [0.009, 0.009, 0.009], gold, { detail: 0 }); }
  });
  for (const [limb, s] of [[5, -1], [6, 1]] as const) p(limb, 0, () => {
    const a = rgb(0xe9f7ff), b = rgb(0xbfe0ff);
    for (const o of [1, -1]) {
      m.tri([s * 0.012, 0.19, -0.02], [s * 0.15, 0.31, -0.05], [s * 0.13, 0.2, -0.05], [0, 0.3, o], a);
      m.tri([s * 0.012, 0.18, -0.02], [s * 0.13, 0.195, -0.05], [s * 0.095, 0.105, -0.045], [0, 0.3, o], b);
    }
  });
  p(3, 0, () => m.box([-0.036, 0.175, 0.03], [0.014, 0.014, 0.05], skin));
  p(4, 0, () => { m.box([0.036, 0.175, 0.03], [0.014, 0.014, 0.05], skin); m.box([0.036, 0.19, 0.075], [0.007, 0.09, 0.007], wood); m.blob([0.036, 0.243, 0.075], [0.017, 0.02, 0.017], gold, { detail: 0 }); });
  return m.data();
}

/** Small, with huge ears and a long spear. */
export function goblinModel(): MeshData {
  const m = new Mesher(), p = part(m), skin = rgb(0xa7c25a), dark = rgb(0x4d3a2e);
  legs(m, 0.06, 0.026, 0.028, dark, skin);
  p(0, 1, () => { m.prism(0, 0, 0.045, 0.125, 0.056, 0.04, 6, white); m.prism(0, -0.006, 0.195, 0.235, 0.05, 0.01, 6, white, undefined, { lean: [0.012, -0.015] }); });
  p(0, 0, () => {
    m.blob([0, 0.162, 0.012], [0.054, 0.044, 0.048], skin, { detail: 1, lump: 0.03, dark: 0.78 });
    m.prism(0, 0.052, 0.15, 0.163, 0.013, 0.002, 4, shade(skin, 0.85), undefined, { lean: [0, 0.045] });
    for (const s of [-1, 1]) {
      for (const o of [1, -1]) m.tri([s * 0.045, 0.185, 0], [s * 0.042, 0.145, 0], [s * 0.155, 0.205, -0.02], [0, 0.4, o], shade(skin, 0.95));
      m.box([s * 0.02, 0.172, 0.057], [0.014, 0.012, 0.006], rgb(0xffe27a));
    }
  });
  p(3, 0, () => m.box([-0.052, 0.1, 0.02], [0.02, 0.02, 0.055], skin));
  p(4, 0, () => { m.box([0.054, 0.1, 0.022], [0.02, 0.02, 0.055], skin); m.box([0.054, 0.135, 0.055], [0.01, 0.27, 0.01], wood); m.prism(0.054, 0.055, 0.27, 0.32, 0.016, 0, 4, steel); });
  return m.data();
}

/** Floating rocks around a core of the faction's colour. */
export function elementalModel(): MeshData {
  const m = new Mesher(), p = part(m), rock = rgb(0x8d8796), rockDark = rgb(0x6a6476);
  p(0, 1, () => m.blob([0, 0.17, 0], [0.056, 0.066, 0.056], [1.25, 1.25, 1.25] as never, { detail: 1, lump: 0.05, dark: 0.95 }));
  p(0, 0, () => {
    m.blob([0, 0.262, 0.006], [0.056, 0.042, 0.05], rock, { detail: 0, seed: 4 });
    for (const s of [-1, 1]) m.box([s * 0.02, 0.262, 0.05], [0.015, 0.011, 0.008], rgb(0xfff2c0));
    m.blob([0, 0.215, -0.04], [0.09, 0.034, 0.05], rockDark, { detail: 0, seed: 7 });
  });
  p(1, 0, () => m.blob([-0.045, 0.045, 0], [0.036, 0.045, 0.04], rockDark, { detail: 0, seed: 2 }));
  p(2, 0, () => m.blob([0.045, 0.045, 0], [0.036, 0.045, 0.04], rockDark, { detail: 0, seed: 3 }));
  p(3, 0, () => { m.blob([-0.115, 0.2, 0.01], [0.036, 0.036, 0.036], rock, { detail: 0, seed: 5 }); m.blob([-0.125, 0.115, 0.035], [0.046, 0.05, 0.048], rockDark, { detail: 0, seed: 6 }); });
  p(4, 0, () => { m.blob([0.115, 0.2, 0.01], [0.036, 0.036, 0.036], rock, { detail: 0, seed: 8 }); m.blob([0.125, 0.115, 0.035], [0.046, 0.05, 0.048], rockDark, { detail: 0, seed: 9 }); });
  return m.data();
}

/**
 * A dwarf: squat, big beard, round shield, hammer. Faces +Z, feet at 0, about 0.27 tall.
 * aux = (limb, cloth). Limbs: 0 body, 1/2 legs, 3 shield arm, 4 hammer arm.
 */
export function dwarfModel(): MeshData {
  const m = new Mesher();
  const skin = rgb(0xe8b08a), beard = rgb(0xf0f0ee), iron = rgb(0xa9b6c8), leather = rgb(0x5a3b2c), dark = rgb(0x3a2c30);
  const part = (limb: number, cloth: number, f: () => void) => { m.base = limb; m.sway = cloth; f(); };
  part(1, 0, () => { m.box([-0.036, 0.035, 0], [0.046, 0.07, 0.05], dark); m.box([-0.036, 0.012, 0.016], [0.05, 0.026, 0.078], leather); });
  part(2, 0, () => { m.box([0.036, 0.035, 0], [0.046, 0.07, 0.05], dark); m.box([0.036, 0.012, 0.016], [0.05, 0.026, 0.078], leather); });
  part(0, 1, () => {
    m.prism(0, 0, 0.055, 0.15, 0.082, 0.07, 8, [1, 1, 1]);
    m.prism(0, 0, 0.15, 0.175, 0.07, 0.04, 8, [1, 1, 1]);
    m.prism(0, -0.045, 0.045, 0.17, 0.075, 0.05, 6, [0.72, 0.72, 0.72]); // cape
  });
  part(0, 0, () => {
    m.prism(0, 0, 0.078, 0.095, 0.086, 0.084, 8, leather);
    m.box([0, 0.087, 0.083], [0.034, 0.026, 0.012], gold);
    m.blob([0, 0.2, 0.006], [0.054, 0.05, 0.052], skin, { detail: 1, lump: 0.02, dark: 0.75 });
    m.blob([0, 0.158, 0.054], [0.055, 0.062, 0.034], beard, { detail: 1, lump: 0.12, dark: 0.7 });
    m.prism(0, 0.052, 0.17, 0.115, 0.032, 0, 5, beard);
    m.blob([0, 0.196, 0.062], [0.015, 0.013, 0.014], shade(skin, 0.9), { detail: 0 });
    m.prism(0, 0, 0.208, 0.226, 0.062, 0.06, 8, gold);
    m.prism(0, 0, 0.262, 0.29, 0.02, 0.006, 6, gold);
  });
  // Helmets carry the faction's colour: from above they are most of what you see.
  part(0, 1, () => m.prism(0, 0, 0.226, 0.268, 0.058, 0.02, 8, [1, 1, 1]));
  const disc = (r: number, z: number, col: readonly [number, number, number]) => {
    const c: V3 = [-0.075, 0.115, z + 0.012];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832;
      m.tri([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z], [c[0] + Math.cos(b) * r, c[1] + Math.sin(b) * r, z], c, [0, 0, 1], col);
    }
  };
  part(3, 0, () => { disc(0.082, 0.08, iron); m.blob([-0.075, 0.115, 0.1], [0.02, 0.02, 0.014], gold, { detail: 0 }); });
  part(3, 1, () => disc(0.068, 0.086, [1, 1, 1]));
  part(4, 1, () => m.box([0.088, 0.13, 0.012], [0.036, 0.062, 0.042], [0.9, 0.9, 0.9]));
  part(4, 0, () => {
    m.box([0.09, 0.105, 0.05], [0.026, 0.026, 0.06], skin);
    m.box([0.09, 0.155, 0.075], [0.014, 0.2, 0.014], wood);
    m.box([0.09, 0.248, 0.075], [0.042, 0.042, 0.078], iron);
  });
  return m.data();
}
