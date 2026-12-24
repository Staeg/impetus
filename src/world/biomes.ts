/** Faction lands and players: names, colours and starting places. */
import type { Hex } from "./hex";

export const BIOMES = ["mountain", "mesa", "sand", "plains", "river", "jungle"] as const;
export type Biome = (typeof BIOMES)[number];

/** Linear-light RGB, ready for the GPU. */
export type Rgb = readonly [number, number, number];
export const rgb = (hex: number): Rgb => {
  const f = (v: number) => {
    const c = (v & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [f(hex >> 16), f(hex >> 8), f(hex)];
};

export const START: Record<Biome, Hex> = {
  mountain: [1, -1], mesa: [1, 0], sand: [0, 1], plains: [-1, 1], river: [-1, 0], jungle: [0, -1],
};

/** Cloth and banners. Matches the land, a little richer so small figures stand out. */
export const CLOTH: Record<Biome, number> = {
  mountain: 0xeaf4ff, mesa: 0xd2502a, sand: 0xf5c33b, plains: 0x5cbf3c, river: 0x2f8de0, jungle: 0x9a45c9,
};

export const NAMES: Record<Biome, string> = {
  mountain: "Mountain", mesa: "Mesa", sand: "Sand", plains: "Plains", river: "River", jungle: "Jungle",
};

export const SIGILS = ["circle", "star", "square", "diamond", "triangle"] as const;
export type Sigil = (typeof SIGILS)[number];
export interface Player { sigil: Sigil; light: number }

/** Player lights: no white (your choices) and no red (war). */
export const PLAYERS: readonly Player[] = [
  { sigil: "circle", light: 0x4dffd2 },
  { sigil: "star", light: 0xffa62b },
  { sigil: "square", light: 0xff5fd0 },
  { sigil: "diamond", light: 0xc4ff3d },
  { sigil: "triangle", light: 0x8a7dff },
];
export const WAR_LIGHT = 0xff2a12;
/** Signs of the interface and of the peoples themselves: neither a player, nor a choice, nor war. */
export const GILT = 0xf2d49a;

export type IdolKind = "battle" | "affluence" | "sprawl";
