/** Land changing: shards rise from the void or sink back into it, then fuse with their islands. */
import * as THREE from "three";
import { BIOMES, type Biome } from "./biomes";
import { Field } from "./field";
import { forgeLand } from "./forge";
import { key, type Hex } from "./hex";
import type { Island } from "./island";
import type { LandOutput } from "./landgen";
import { landMaterial, landShadow, toGeometry, waterMaterial } from "./materials";
import { mix, smooth } from "./noise";

export type Lands = Record<Biome, Hex[]>;
const same = (a: Hex[], b: Hex[]) => a.length === b.length && a.every((h) => b.some((o) => o[0] === h[0] && o[1] === h[1]));
const minus = (a: Hex[], b: Hex[]) => a.filter((h) => !b.some((o) => o[0] === h[0] && o[1] === h[1]));

interface Part { biome: Biome; hexes: Hex[]; field: Field | null; whole: LandOutput | null; rest: LandOutput | null; up: { hex: Hex; out: LandOutput }[]; down: { hex: Hex; out: LandOutput }[] }
export interface Plan { parts: Part[]; raised: number }

/** Generates everything a change of land needs, off the main thread. Safe to call long before it plays. */
export async function planShift(seed: number, from: Lands, to: Lands): Promise<Plan> {
  const parts = await Promise.all(BIOMES.filter((b) => !same(from[b], to[b])).map(async (biome): Promise<Part> => {
    const old = from[biome], hexes = to[biome], gained = minus(hexes, old), lost = minus(old, hexes), kept = minus(hexes, gained);
    const [whole, rest, up, down] = await Promise.all([
      hexes.length ? forgeLand({ biome, seed, hexes }) : null,
      kept.length ? forgeLand({ biome, seed, hexes, only: kept }) : null,
      Promise.all(gained.map(async (hex) => ({ hex, out: await forgeLand({ biome, seed, hexes, only: [hex] }) }))),
      Promise.all(lost.map(async (hex) => ({ hex, out: await forgeLand({ biome, seed, hexes: old, only: [hex] }) }))),
    ]);
    return { biome, hexes, field: hexes.length ? new Field(biome, seed, hexes) : null, whole, rest, up, down };
  }));
  return { parts, raised: parts.reduce((n, p) => n + p.up.length, 0) };
}

const LOCK = 1.9;
interface Shard { hex: Hex; biome: Biome; mesh: THREE.Group; grow: { value: number }; up: boolean; delay: number; landed: boolean }

export class Shift extends THREE.Group {
  t = 0;
  readonly shards: Shard[] = [];
  private locked = false;
  private queue: Part[] = [];
  readonly done: Promise<void>;
  private end!: () => void;
  constructor(readonly plan: Plan, private islands: Record<Biome, Island>) {
    super();
    this.done = new Promise((r) => { this.end = r; });
    const taken = new Set(plan.parts.flatMap((p) => p.down.map((d) => key(...d.hex))));
    for (const p of plan.parts) {
      for (const d of p.down) this.shard(d.hex, p.biome, d.out, false, 0);
      for (const u of p.up) this.shard(u.hex, p.biome, u.out, true, taken.has(key(...u.hex)) ? 0.55 : 0);
      // An island that loses land closes up at once; one that only gains keeps its shape until the new land locks.
      if (p.down.length) this.put(p, p.rest);
    }
  }
  private put(p: Part, out: LandOutput | null) { this.islands[p.biome].set(p.hexes, p.field, out); }
  private shard(hex: Hex, biome: Biome, out: LandOutput, up: boolean, delay: number) {
    const grow = { value: up ? 0 : 1 }, mesh = new THREE.Group();
    const solid = new THREE.Mesh(toGeometry(out.land), landMaterial(grow));
    solid.castShadow = solid.receiveShadow = true;
    solid.customDepthMaterial = landShadow(grow);
    mesh.add(solid);
    if (out.water) { const w = new THREE.Mesh(toGeometry(out.water), waterMaterial(grow)); w.renderOrder = 3; mesh.add(w); }
    if (up) { mesh.position.y = -6; mesh.visible = false; }
    this.add(mesh);
    this.shards.push({ hex, biome, mesh, grow, up, delay, landed: false });
  }
  /** Runs the shift. `swirl` and `landed` let the world add its light and dust. Returns true when over. */
  update(dt: number, swirl: (s: Shard, k: number) => void, landed: (s: Shard) => void): boolean {
    this.t += dt;
    let last = 0;
    for (const s of this.shards) {
      const t = this.t - s.delay;
      if (!s.up) {
        const k = smooth(0.05, 1.5, this.t);
        s.mesh.position.y = -6.5 * k * k;
        s.mesh.rotation.set(0.12 * k, 0, 0.16 * k);
        s.grow.value = 1 - smooth(0, 0.5, this.t);
        s.mesh.visible = k < 1;
        continue;
      }
      const k = Math.min(1, Math.max(0, (t - 0.25) / (LOCK - 0.25)));
      // Heaves up fast, slows, then drops into place with weight.
      const settle = smooth(LOCK, LOCK + 0.25, t);
      s.mesh.position.y = mix(mix(-5.2, 0.16, 1 - (1 - k) ** 2.6), 0, settle);
      s.mesh.rotation.set(0.05 * Math.sin(t * 7) * (1 - k), 0, 0.06 * Math.cos(t * 5.3) * (1 - k));
      s.mesh.visible = t > 0.2;
      s.grow.value = smooth(LOCK + 0.1, LOCK + 1, t);
      if (t > 0) swirl(s, smooth(0, 0.4, t) * (1 - smooth(LOCK - 0.4, LOCK + 0.3, t)));
      if (!s.landed && t > LOCK + 0.17) { s.landed = true; landed(s); }
      last = Math.max(last, s.delay);
    }
    const ups = this.shards.some((s) => s.up);
    if (!this.locked && ups && this.t > LOCK + 0.17) {
      this.locked = true;
      for (const p of this.plan.parts) if (!p.down.length) this.put(p, p.rest);
    }
    const over = this.t > (ups ? LOCK + 1.1 + last : 1.55);
    // Finished islands go in one a frame.
    if (over && !this.queue.length && this.parent) this.queue = [...this.plan.parts];
    if (over) {
      const p = this.queue.shift();
      if (p) this.put(p, p.whole);
      if (!this.queue.length) { this.finish(); return true; }
    }
    return false;
  }
  /** Drops the shards. With `all`, first puts every island into its final shape. */
  finish(all = false) {
    if (all) for (const p of this.plan.parts) this.put(p, p.whole);
    this.removeFromParent();
    for (const s of this.shards) for (const c of s.mesh.children as THREE.Mesh[]) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); }
    this.end();
  }
}
