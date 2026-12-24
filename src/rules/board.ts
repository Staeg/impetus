/** Questions about a state. No changes, no randomness. */
import { BIOMES, type Biome } from "../world/biomes";
import { allPlaces, key, neighbours, type Hex } from "../world/hex";
import type { State } from "./types";

export const PLACES = allPlaces();
export const PLACE_KEYS = new Set(PLACES.map((h) => key(...h)));
export const unkey = (k: string): Hex => k.split(",").map(Number) as unknown as Hex;
export const same = (a: Hex, b: Hex) => a[0] === b[0] && a[1] === b[1];

export const landsOf = (s: State, f: Biome): Hex[] => Object.entries(s.owner).filter(([, o]) => o === f).map(([k]) => unkey(k));
export const power = (s: State, f: Biome) => { let n = 0; for (const k in s.owner) if (s.owner[k] === f) n++; return n; };
export const voids = (s: State): Hex[] => PLACES.filter((h) => !s.owner[key(...h)]);
export const near = (h: Hex) => neighbours(h).filter((n) => PLACE_KEYS.has(key(...n)));
/** Pairs of touching lands, one of each faction. */
export const border = (s: State, a: Biome, b: Biome): { a: Hex; b: Hex }[] =>
  landsOf(s, a).flatMap((h) => near(h).filter((n) => s.owner[key(...n)] === b).map((n) => ({ a: h, b: n })));
export const touching = (s: State, f: Biome): Biome[] => {
  const seen = new Set<Biome>();
  for (const h of landsOf(s, f)) for (const n of near(h)) { const o = s.owner[key(...n)]; if (o && o !== f) seen.add(o); }
  return BIOMES.filter((b) => seen.has(b));
};
/** Where Expand could go. */
export const reach = (s: State, f: Biome): Hex[] => {
  const raid = s.factions[f].shapes.includes("Special Military Operations");
  const out = new Map<string, Hex>();
  for (const h of landsOf(s, f)) for (const n of near(h)) { const k = key(...n), o = s.owner[k]; if (!o || (raid && o !== f)) out.set(k, n); }
  return [...out.values()];
};
export const idolsOn = (s: State, h: Hex) => s.idols.filter((i) => same(i.hex, h));
export const idolsIn = (s: State, f: Biome) => s.idols.filter((i) => s.owner[key(...i.hex)] === f);
export const cost = (s: State, f: Biome) => Math.max(0, power(s, f) - s.factions[f].mods.expand);
export const holds = (s: State, player: number, f: Biome) => idolsIn(s, f).filter((i) => i.owner === player).length;
/** Would guiding this faction make it worship this player? */
export const wouldWorship = (s: State, player: number, f: Biome) => {
  const w = s.factions[f].worship;
  return w === null || w === player || holds(s, player, f) >= holds(s, w, f);
};
