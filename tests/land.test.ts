import { describe, expect, it } from "vitest";
import { BIOMES } from "../src/world/biomes";
import { allPlaces, centre, hexAt, neighbours, type Hex } from "../src/world/hex";
import { Field } from "../src/world/field";
import { buildLand } from "../src/world/landgen";

const PAIR: Hex[] = [[0, 0], [1, 0]];

describe("hexes", () => {
  it("has 61 places and maps positions back to them", () => {
    expect(allPlaces()).toHaveLength(61);
    for (const h of allPlaces()) {
      const [x, z] = centre(...h);
      expect(hexAt(x + 0.3, z - 0.4)).toEqual([h[0], h[1]]);
    }
    expect(new Set(neighbours([0, 0]).map(String)).size).toBe(6);
  });
});

describe.each(BIOMES)("%s land", (biome) => {
  const one = buildLand({ biome, seed: 7, hexes: [[0, 0]] });

  it("is identical for the same seed and different for another", () => {
    expect(buildLand({ biome, seed: 7, hexes: [[0, 0]] }).land.position).toEqual(one.land.position);
    expect(buildLand({ biome, seed: 8, hexes: [[0, 0]] }).land.position).not.toEqual(one.land.position);
  });

  it("contains only finite numbers and stays within its triangle budget", () => {
    for (const d of [one.land, one.water]) if (d) expect(d.position.every(Number.isFinite)).toBe(true);
    expect(one.land.position.length / 9).toBeLessThan(5500);
  });

  it("leaves a visible chasm at open edges", () => {
    for (let i = 0; i < one.rim.length; i += 3) {
      const x = Math.abs(one.rim[i]);
      expect(x).toBeLessThan(0.866 - 0.02);
    }
  });

  it("fuses neighbouring hexes without a seam", () => {
    const f = new Field(biome, 7, PAIR);
    for (let i = 0; i <= 10; i++) {
      const x = Math.sqrt(3) / 2, z = -0.5 + i / 10;
      expect(f.height(x, z, [0, 0])).toBeCloseTo(f.height(x, z, [1, 0]), 6);
      f.warp(x, z, [0, 0]).forEach((v, k) => expect(v).toBeCloseTo(f.warp(x, z, [1, 0])[k], 6));
    }
    expect(buildLand({ biome, seed: 7, hexes: PAIR }).rim.length).toBeLessThan(one.rim.length * 2);
  });
});
