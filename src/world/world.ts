/** The living board. Lands are moved by shifts; everything else follows the rules state it is shown. */
import * as THREE from "three";
import { BIOMES, CLOTH, GILT, PLAYERS, type Biome, type IdolKind } from "./biomes";
import { landsOf } from "../rules/board";
import type { State, War as RulesWar } from "../rules/types";
import { Effects, GOLD } from "./effects";
import { PADS } from "./field";
import { Glyphs, type Glyph } from "./glyphs";
import { centre, hexAt, key, neighbours, type Hex } from "./hex";
import { Island } from "./island";
import { landMaterial, shared, toGeometry, totemMaterial } from "./materials";
import { bridgeModel, garlandModel, idolModel, skyshipModel } from "./models";
import { hash, mix, smooth } from "./noise";
import { Banners, Crowd, PEOPLES, STILL, type Pose } from "./people";
import { planShift, Shift, type Lands, type Plan } from "./shift";
import { Sparks } from "./sparks";
import { Spirit, Wisps } from "./spirits";
import { War } from "./war";

const white = new THREE.Color(1, 1, 1);
const gilt = new THREE.Color(GILT);
const kinds: IdolKind[] = ["battle", "affluence", "sprawl"];
const BRIDGES = 90, TOTEMS = 80;

/** Something the player can point at: a whole land, a place, or a stretch of border. */
export interface Choice { id: number; hexes: Hex[]; at: [number, number]; edge?: boolean }
interface Tie { a: Biome; b: Biome; ha: Hex; hb: Hex }

export const landsIn = (s: State): Lands => Object.fromEntries(BIOMES.map((b) => [b, landsOf(s, b)])) as Lands;
const NOWHERE = Object.fromEntries(BIOMES.map((b) => [b, [] as Hex[]])) as Lands;

export class World extends THREE.Group {
  readonly glyphs = new Glyphs();
  readonly sparks = new Sparks();
  readonly fx = new Effects();
  readonly crowds = Object.fromEntries(Object.entries(PEOPLES).map(([k, p]) => [k, new Crowd(p)])) as Record<string, Crowd>;
  readonly banners = new Banners();
  readonly islands = {} as Record<Biome, Island>;
  readonly wisps = new Wisps();
  readonly spirits = PLAYERS.map((p, i) => new Spirit(p, i));
  readonly lightOf = PLAYERS.map((p) => new THREE.Color(p.light));
  readonly cloth = Object.fromEntries(BIOMES.map((b) => [b, new THREE.Color(CLOTH[b])])) as Record<Biome, THREE.Color>;
  state!: State;
  seed = 1;
  lands: Lands = { ...NOWHERE };
  wars: War[] = [];
  /** White light: what the player may pick now, and what they have picked. */
  choices: Choice[] = [];
  picked: number | null = null;
  hover: number | null = null;
  /** Gilt outlines: what the interface is talking about. */
  marks: Hex[] = [];
  /** The idol you are about to place, and the people you are about to guide. */
  ghost: { kind: IdolKind; owner: number; hex: Hex } | null = null;
  lean: { player: number; biome: Biome } | null = null;
  /** Peoples the player cannot guide now. */
  shut: Biome[] = [];
  influenceView = false;
  /** Speed of events. Ambient life ignores it. */
  rate = 1;
  shadowsDirty = true;

  private owner = new Map<string, Biome>();
  private mesh: Record<IdolKind | "bridge" | "garland" | "ship", THREE.InstancedMesh>;
  private settledAt = new Map<string, number>();
  private idolAt = new Map<string, number>();
  /** Whom each people worships, and since when: new wisps gather one by one. */
  private faith = new Map<Biome, { player: number | null; at: number }>();
  private clash: { players: number[]; biome: Biome; t: number } | null = null;
  private ties: Tie[] = [];
  private shift: Shift | null = null;
  private placed = false;
  private time = 0;
  private event = 0;
  private o = new THREE.Object3D();
  private c = new THREE.Color();

  constructor() {
    super();
    for (const b of BIOMES) this.add((this.islands[b] = new Island(b)));
    const solid = landMaterial(), carved = totemMaterial();
    const make = (g: THREE.BufferGeometry, n: number, material = solid) => {
      const m = new THREE.InstancedMesh(g, material, n);
      m.count = 0; m.frustumCulled = false; this.add(m);
      return m;
    };
    const totem = (kind: IdolKind) => {
      const g = toGeometry(idolModel(kind));
      g.setAttribute("spirit", new THREE.InstancedBufferAttribute(new Float32Array(TOTEMS * 4), 4).setUsage(THREE.DynamicDrawUsage));
      return make(g, TOTEMS, carved);
    };
    this.mesh = {
      battle: totem("battle"), affluence: totem("affluence"), sprawl: totem("sprawl"),
      bridge: make(toGeometry(bridgeModel()), BRIDGES), garland: make(toGeometry(garlandModel()), BRIDGES), ship: make(toGeometry(skyshipModel()), 30),
    };
    this.add(...Object.values(this.crowds), this.banners, this.wisps, ...this.spirits, this.glyphs, this.sparks);
  }

  get busy() { return this.shift !== null || this.fx.busy || this.wars.some((w) => w.r >= 0); }
  biomeAt(h: Hex) { return this.owner.get(key(...h)); }
  fieldOf = (b: Biome) => (x: number, z: number) => this.islands[b].footing(x, z);
  crowdOf = (b: Biome) => this.crowds[this.state.factions[b].race];

  // --- moving from state to state ---------------------------------------------------

  /** Shows a state at once: a new game, a loaded one, or the end of a skipped turn. */
  async show(s: State, seed = this.seed) {
    const plan = await planShift(seed, seed === this.seed ? this.lands : NOWHERE, landsIn(s));
    if (this.shift) { this.shift.finish(true); this.shift = null; }
    if (seed !== this.seed) this.placed = false;
    this.seed = seed;
    for (const p of plan.parts) {
      if (this.placed) await new Promise((r) => setTimeout(r, 0));
      this.islands[p.biome].set(p.hexes, p.field, p.whole);
    }
    for (const b of BIOMES) if (!landsOf(s, b).length) this.islands[b].set([], null, null);
    this.lands = landsIn(s);
    for (const w of this.wars) { w.removeFromParent(); w.dispose(); }
    this.wars = [];
    this.fx.clear(); this.sparks.hush();
    this.clash = null;
    this.settledAt.clear(); this.idolAt.clear(); this.faith.clear();
    this.follow(s, false);
    this.regrow();
    for (const w of s.wars) this.startWar(w);
    this.shadowsDirty = true;
  }

  /** Takes on everything but the land itself. New idols descend if `lively`. */
  follow(s: State, lively = true) {
    if (lively && this.state) {
      const had = new Set(this.state.idols.map((i) => `${i.owner}@${key(...i.hex)}`));
      for (const i of s.idols) if (!had.has(`${i.owner}@${key(...i.hex)}`)) this.idolAt.set(`${i.owner}@${key(...i.hex)}`, this.event);
    }
    this.state = s;
    this.tie();
  }

  /** Raises and sinks land. Resolves when it has settled. */
  play(plan: Plan, to: State): Promise<void> {
    if (!plan.parts.length) return Promise.resolve();
    this.shift?.finish(true);
    const lands = landsIn(to), shift = new Shift(plan, this.islands);
    this.shift = shift;
    this.add(shift);
    // Lost land goes at once; new land counts when it lands.
    for (const p of plan.parts) this.lands[p.biome] = this.lands[p.biome].filter((h) => !p.down.some((d) => key(...d.hex) === key(...h)));
    this.regrow();
    return shift.done.then(() => { this.lands = lands; this.regrow(); this.shadowsDirty = true; });
  }
  private regrow() {
    this.owner.clear();
    for (const b of BIOMES) for (const h of this.lands[b]) this.owner.set(key(...h), b);
    this.tie();
  }

  startWar(w: RulesWar): War | null {
    let ground = w.ground;
    if (!ground) {
      const line = this.border(w.a, w.b).filter((t) => !this.wars.some((o) => key(...o.spec.ha) === key(...t.ha) || key(...o.spec.hb) === key(...t.hb)));
      const t = line[line.length >> 1] ?? this.border(w.a, w.b)[0];
      if (!t) return null;
      ground = { a: t.ha, b: t.hb };
    }
    const old = this.wars.find((x) => x.spec.id === w.id);
    if (old) {
      if (key(...old.spec.ha) === key(...ground.a) && key(...old.spec.hb) === key(...ground.b)) return old;
      this.dropWar(old);
    }
    const many = this.wars.length;
    const war = new War({ id: w.id, a: w.a, b: w.b, ha: ground.a, hb: ground.b, size: many > 5 ? 6 : 10 }, this.fieldOf);
    this.wars.push(war);
    this.add(war);
    return war;
  }
  dropWar(w: War) { this.wars.splice(this.wars.indexOf(w), 1); w.removeFromParent(); w.dispose(); }
  fight(id: number, winner: Biome | null) { this.wars.find((w) => w.spec.id === id)?.resolve(winner); }

  /** Kept forever: disposing its material would throw the compiled shader away. */
  private rehearsal: War | null = null;
  /** Shows what only appears later, so its shader is ready. Returns the clean-up. */
  rehearse(): () => void {
    this.rehearsal = this.startWar({ id: -1, a: "mountain", b: "mesa", declared: 0, ground: { a: [0, 0], b: [1, 0] } });
    this.wars = [];
    return () => { this.rehearsal?.removeFromParent(); };
  }

  // --- places --------------------------------------------------------------------------

  /** Just above the middle of a people's territory. */
  above(b: Biome, up = 0.9): THREE.Vector3 {
    const h = this.heart(b);
    if (!h) return new THREE.Vector3(0, up, 0);
    const [x, z] = centre(...h);
    return new THREE.Vector3(x, up, z + 0.1);
  }
  over(h: Hex, up = 0.6) { const [x, z] = centre(...h); return new THREE.Vector3(x, up, z + 0.3); }
  /** Ground under anyone crossing the world; the height of the rim over a chasm. */
  groundAt(x: number, z: number) { const b = this.owner.get(key(...hexAt(x, z))); return b ? this.fieldOf(b)(x, z) : 0.05; }
  spiritAt(p: number) { return this.spirits[p].position; }
  private border(a: Biome, b: Biome): Tie[] {
    return this.lands[a].flatMap((ha) => neighbours(ha).filter((n) => this.owner.get(key(...n)) === b).map((hb) => ({ a, b, ha, hb })));
  }
  /** Where good or bad Regard shows: up to three places along each shared border. */
  private tie() {
    this.ties = [];
    if (!this.state) return;
    BIOMES.forEach((a, i) => {
      for (const b of BIOMES.slice(i + 1)) {
        const r = this.state.factions[a].regard[b], n = Math.abs(r) >= 6 ? 3 : Math.abs(r) >= 3 ? 2 : r ? 1 : 0;
        const line = n ? this.border(a, b) : [];
        for (let k = 0; k < Math.min(n, line.length); k++) this.ties.push(line[Math.floor(((k + 0.5) / Math.min(n, line.length)) * line.length)]);
      }
    });
  }
  /** The land closest to the middle of a people's territory. */
  heart(b: Biome): Hex | null {
    const l = this.lands[b].length ? this.lands[b] : this.state ? landsOf(this.state, b) : [];
    if (!l.length) return null;
    const c = l.map((h) => centre(...h));
    const mx = c.reduce((a, p) => a + p[0], 0) / c.length, mz = c.reduce((a, p) => a + p[1], 0) / c.length;
    let best = 0;
    c.forEach((p, i) => { if (Math.hypot(p[0] - mx, p[1] - mz) < Math.hypot(c[best][0] - mx, c[best][1] - mz) - 1e-6) best = i; });
    return l[best];
  }
  /** Radius of the raised world. */
  get span() {
    let r = 2;
    for (const k of this.owner.keys()) { const [q, s] = k.split(",").map(Number), [x, z] = centre(q, s); r = Math.max(r, Math.hypot(x, z) + 1); }
    return r;
  }
  /** Where an unattached spirit waits, left and right of the world. */
  private vagrant(i: number): [number, number] {
    let left = -1.5, right = 1.5, top = -1.5, bottom = 1.5;
    for (const k of this.owner.keys()) { const [q, r] = k.split(",").map(Number), [x, z] = centre(q, r); left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, z); bottom = Math.max(bottom, z); }
    const out = 1.5 + (i === 4 ? 0.5 : 0), z = (top + bottom) / 2 + [-1.5, -1.7, 1.5, 0.3, 0][i];
    return [i % 2 ? right + out : left - out, z];
  }
  /** Points that must stay in view when the whole world is framed. */
  outline(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    const all = new Set([...this.owner.keys(), ...this.choices.flatMap((c) => c.hexes.map((h) => key(...h))), ...(this.state?.idols ?? []).map((i) => key(...i.hex)), ...(this.state ? Object.keys(this.state.owner) : [])]);
    for (const k of all) {
      const [q, r] = k.split(",").map(Number), [x, z] = centre(q, r);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; out.push(new THREE.Vector3(x + Math.cos(a) * 0.95, -0.55, z + Math.sin(a) * 0.95)); }
      if (this.owner.has(k) || this.state?.idols.some((i) => key(...i.hex) === k)) out.push(new THREE.Vector3(x, 1.2, z - 0.2));
    }
    this.state?.players.forEach((p, i) => {
      if (p.guiding) { const a = this.above(p.guiding, 1.85); out.push(a); return; }
      const [x, z] = this.vagrant(i);
      out.push(new THREE.Vector3(x - 0.3, 0.9, z), new THREE.Vector3(x + 0.3, 0, z));
    });
    return out;
  }
  /** The choice nearest a point on the sea, if it is close enough to mean it. */
  choiceAt(x: number, z: number, h: Hex): Choice | null {
    const edges = this.choices.filter((c) => c.edge);
    if (edges.length) {
      const d = (c: Choice) => Math.hypot(c.at[0] - x, c.at[1] - z);
      const best = edges.reduce((a, c) => (d(c) < d(a) ? c : a));
      return d(best) < 0.8 ? best : null;
    }
    return this.choices.find((c) => c.hexes.some((o) => key(...o) === key(...h))) ?? null;
  }

  // --- events ---------------------------------------------------------------------------

  sign(g: Glyph, b: Biome, dur?: number, size?: number, colour = gilt) { this.fx.sign(g, () => this.above(b, 1.05), colour, dur, size); }
  contest(players: number[], biome: Biome) { this.clash = { players, biome, t: 0 }; }
  burst(at: THREE.Vector3, colour: THREE.Color, n = 26, glow = 1) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 0.5 + Math.random(); this.sparks.emit([at.x, at.y, at.z], [Math.cos(a) * v, Math.random() * 0.8, Math.sin(a) * v], colour, 0.05 + Math.random() * 0.05, 0.9, { glow, drag: 2.2 }); }
  }

  // --- every frame ------------------------------------------------------------------------

  update(dt: number) {
    if (!this.state) return;
    const quick = dt * this.rate;
    this.time += dt; this.event += quick;
    const t = this.time, g = this.glyphs;
    const mute = shared.uMute, want = this.influenceView ? 1 : 0;
    mute.value = Math.abs(mute.value - want) < 0.01 ? want : mix(mute.value, want, 1 - Math.exp(-dt * 9));
    g.begin(); this.banners.begin(); this.wisps.begin();
    for (const c of Object.values(this.crowds)) c.begin();
    if (this.shift?.update(quick, this.swirl, this.landed)) this.shift = null;
    if (this.shift) this.shadowsDirty = true;
    this.drawIdols(t);
    this.drawWorship(t);
    this.drawPeople(t);
    this.drawSpirits(t, dt, quick);
    this.fx.update(quick, g, this.mesh.ship);
    this.drawBorders(quick, t);
    this.drawChoices(t);
    for (const c of Object.values(this.crowds)) c.end();
    this.banners.end(); this.wisps.end(); g.end();
  }

  private swirl = (s: { hex: Hex; mesh: THREE.Group }, k: number) => {
    const [cx, cz] = centre(...s.hex);
    this.glyphs.put("halo", cx, -0.9, cz, 3.4, gilt, 0.28 * k, { flat: true });
    if (k > 0.2 && Math.random() < 0.7) {
      const a = Math.random() * 6.283, l = 0.5 + Math.random() * 0.6;
      this.c.setRGB(0.32, 0.28, 0.42);
      this.sparks.emit([cx + Math.cos(a) * l, s.mesh.position.y - 0.6 - Math.random() * 0.8, cz + Math.sin(a) * l], [Math.cos(a) * 0.3, -0.5, Math.sin(a) * 0.3], this.c, 0.09 + Math.random() * 0.12, 0.9, { gravity: 1.6 });
    }
  };
  private landed = (s: { hex: Hex; biome: Biome }) => {
    const [cx, cz] = centre(...s.hex), k = key(...s.hex);
    this.lands[s.biome] = [...this.lands[s.biome], s.hex];
    this.settledAt.set(k, this.event);
    this.regrow();
    this.shadowsDirty = true;
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.283, l = 0.75 + Math.random() * 0.2, v = 0.5 + Math.random() * 0.9;
      this.c.copy(this.cloth[s.biome]).multiplyScalar(0.1).addScalar(0.13);
      this.sparks.emit([cx + Math.cos(a) * l, Math.random() * 0.1, cz + Math.sin(a) * l], [Math.cos(a) * v, 0.25 + Math.random() * 0.4, Math.sin(a) * v], this.c, 0.16 + Math.random() * 0.22, 1.1 + Math.random() * 0.5, { drag: 2.4, gravity: 0.2 });
    }
  };

  private smoke = 0;
  private drawBorders(dt: number, t: number) {
    let b = 0, l = 0;
    for (const w of [...this.wars]) {
      w.update(dt, this.crowdOf, this.banners, this.glyphs, this.sparks);
      for (const m of w.bridgeMatrices()) if (b < BRIDGES) this.mesh.bridge.setMatrixAt(b++, m);
      if (w.over) this.dropWar(w);
    }
    shared.uBows.value.forEach((v, i) => {
      const w = this.wars[i], k = w ? w.bow : 0;
      if (Math.abs(v.z - k) > 0.002) this.shadowsDirty = true;
      if (w) v.set(w.mid[0], w.mid[1], k); else v.z = 0;
    });
    const smoke = (this.smoke -= dt) < 0;
    if (smoke) this.smoke = 0.12;
    for (const e of this.ties) {
      if (this.wars.some((w) => (w.spec.a === e.a && w.spec.b === e.b) || (w.spec.a === e.b && w.spec.b === e.a))) continue;
      const [ax, az] = centre(...e.ha), [bx, bz] = centre(...e.hb), mx = (ax + bx) / 2, mz = (az + bz) / 2, turn = Math.atan2(bx - ax, bz - az);
      const nx = Math.sin(turn), nz = Math.cos(turn);
      if (this.state.factions[e.a].regard[e.b] > 0) {
        if (b >= BRIDGES) break;
        this.o.position.set(mx, 0.02, mz); this.o.rotation.set(0, turn, 0); this.o.scale.set(1.25, 1, 0.5); this.o.updateMatrix();
        this.mesh.bridge.setMatrixAt(b++, this.o.matrix); this.mesh.garland.setMatrixAt(l++, this.o.matrix);
      } else {
        // Two stumps that no longer meet, and dark smoke from the gap.
        for (const s of [-1, 1]) {
          if (b >= BRIDGES) break;
          this.o.position.set(mx + nx * s * 0.17, -0.02, mz + nz * s * 0.17); this.o.rotation.set(0, turn, 0); this.o.rotateX(s * 0.45); this.o.scale.set(1.25, 1, 0.17); this.o.updateMatrix();
          this.mesh.bridge.setMatrixAt(b++, this.o.matrix);
        }
        if (smoke) { this.c.setRGB(0.02, 0.016, 0.03); this.sparks.emit([mx + (Math.random() - 0.5) * 0.2, 0, mz + (Math.random() - 0.5) * 0.2], [0.06 + 0.05 * Math.sin(t), 0.42, 0], this.c, 0.3 + Math.random() * 0.16, 1.7, { drag: 0.3 }); }
      }
    }
    this.mesh.bridge.count = b; this.mesh.garland.count = l;
    this.mesh.bridge.instanceMatrix.needsUpdate = this.mesh.garland.instanceMatrix.needsUpdate = true;
  }

  private drawChoices(t: number) {
    const g = this.glyphs;
    for (const h of this.marks) { const [x, z] = centre(...h); g.put("choice", x, 0.02, z, 2, gilt, 1.1, { flat: true }); }
    for (const b of this.shut) { const p = this.above(b, 0.75); g.put("bar", p.x, p.y, p.z, 0.42, gilt, 0.55, { back: 0.9, lift: 0.5 }); }
    const many = this.choices.length > 20 ? 0.5 : 1;
    for (const c of this.choices) {
      const on = this.hover === c.id, set = this.picked === c.id, rest = this.picked !== null && !on && !set;
      const p = 0.75 + 0.25 * Math.sin(t * 2.6 + c.at[0] + c.at[1]);
      if (c.edge) { g.put("mote", c.at[0], 0.12, c.at[1], on || set ? 0.8 : 0.55, white, set ? 3 : on ? 2.4 : 1.6 * p, { lift: 0.5 }); if (on || set) for (const h of c.hexes) { const [x, z] = centre(...h); g.put("choice", x, 0, z, 2, white, 1, { flat: true }); } continue; }
      for (const h of c.hexes) {
        const [x, z] = centre(...h);
        g.put("choice", x, 0, z, on || set ? 2.08 : 1.95, white, set ? 2.2 : on ? 1.8 : (rest ? 0.3 : 0.75) * many * p, { flat: true });
      }
      const [x, z] = c.at;
      g.put("mote", x, 0.12 + 0.04 * Math.sin(t * 1.8 + x * 3), z, on || set ? 0.55 : 0.34, white, set ? 2.8 : on ? 2.2 : (rest ? 0.5 : 1.4) * p, { lift: c.hexes.length > 1 ? 0.6 : 0 });
    }
  }

  private drawIdols(t: number) {
    const count: Record<IdolKind, number> = { battle: 0, affluence: 0, sprawl: 0 };
    const byHex = new Map<string, (typeof this.state.idols[number] & { ghost?: boolean })[]>();
    const list = this.ghost ? [...this.state.idols, { ...this.ghost, ghost: true }] : this.state.idols;
    for (const i of list) { const k = key(...i.hex); byHex.set(k, [...(byHex.get(k) ?? []), i]); }
    for (const [k, all] of byHex) {
      const [cx, cz] = centre(...all[0].hex);
      const biome = this.owner.get(k), settled = this.settledAt.get(k) ?? -1e9;
      const down = biome ? smooth(0.05, 0.9, this.event - settled) : 0;
      all.forEach((idol, n) => {
        const many = all.length;
        const a = (n / many) * 6.283 + 0.5, l = many > 1 ? (many > 3 ? 0.26 : 0.2) : 0;
        const lx = PADS.idol.x + Math.cos(a) * l * 1.3, lz = PADS.idol.z + Math.sin(a) * l * 0.8;
        // Hangs over the middle of its place, then settles towards its plinth.
        const x = cx + mix(Math.cos(a) * l * 1.6, lx, down), z = cz + mix(Math.sin(a) * l * 1.6, lz, down);
        const floor = biome ? this.fieldOf(biome)(x, z) : 0.07;
        const born = smooth(0, 1.1, this.event - (this.idolAt.get(`${idol.owner}@${k}`) ?? -1e9));
        const hover = 0.28 + 0.06 * Math.sin(t * 1.3 + cx * 2 + n) + (1 - born) * 2.4;
        const y = mix(hover, floor, down * down * (3 - 2 * down));
        const size = (many > 3 ? 0.72 : many > 1 ? 0.84 : 1.05) * 1.08 * (0.3 + 0.7 * born) * (idol.ghost ? 0.92 : 1);
        this.o.position.set(x, y, z);
        this.o.rotation.set(0, (1 - down) * 0.55 * Math.sin(t * 0.45 + cx + n), 0); // sways, but always shows its face
        this.o.scale.setScalar(size);
        this.o.updateMatrix();
        const c = this.lightOf[idol.owner];
        const pays = !!biome && (this.state.era === 2 || this.state.factions[biome].worship !== null);
        if (count[idol.kind] < TOTEMS) {
          const at = count[idol.kind]++, m = this.mesh[idol.kind];
          m.setMatrixAt(at, this.o.matrix);
          (m.geometry.attributes.spirit as THREE.InstancedBufferAttribute).setXYZW(at, c.r, c.g, c.b, idol.ghost ? 0.8 + 0.4 * Math.sin(t * 5) : pays || !biome ? 0.9 : 0.35);
        }
        this.glyphs.put("halo", x, y + 0.035, z, 0.62 * size, c, 0.9 * (pays || !biome ? 1 : 0.5), { flat: true });
        if (down < 1) {
          this.glyphs.put("halo", x, y + 0.18, z, 1.5, c, 0.6 * (1 - down));
          this.glyphs.put("halo", x, -0.5, z, 1.4, c, 0.25 * (1 - down), { flat: true });
        }
        const flash = this.event - settled;
        if (flash > 0.7 && flash < 1.9) this.glyphs.put("halo", x, y + 0.05, z, 0.8 + (flash - 0.7) * 2.4, c, 1.3 * (1 - (flash - 0.7) / 1.2), { flat: true });
      });
    }
    for (const k of kinds) { this.mesh[k].count = count[k]; this.mesh[k].instanceMatrix.needsUpdate = this.mesh[k].geometry.attributes.spirit.needsUpdate = true; }
  }

  /** Worship is a people's own small spirits: wisps in the light of the one they worship, all over their land. */
  private drawWorship(t: number) {
    const plain = shared.uMute.value;
    for (const b of BIOMES) {
      const f = this.state.factions[b], p = f.worship;
      if (plain > 0.05 && f.guide !== null) for (const h of this.lands[b]) { const [x, z] = centre(...h); this.glyphs.put("fill", x, 0.03, z, 2.02, this.lightOf[f.guide], 0.62 * plain, { flat: true }); }
      let faith = this.faith.get(b);
      if (faith?.player !== p) this.faith.set(b, (faith = { player: p, at: faith ? this.event : -1e9 }));
      if (p === null) continue;
      const ground = this.fieldOf(b), since = this.event - faith!.at;
      for (const h of this.lands[b]) {
        const [cx, cz] = centre(...h), settled = this.event - (this.settledAt.get(key(...h)) ?? -1e9);
        for (let i = 0; i < 4; i++) {
          const v = hash(i, h[0] * 7 + h[1], 21), w = hash(i, h[0] - h[1] * 11, 22), phase = v * 40;
          // One keeps to the clear spot, where nothing hides it, one to a near corner; the others roam the far side.
          const a = Math.PI * (1.08 + 0.42 * (i - 1) + 0.38 * v), l = 0.34 + 0.28 * w;
          const x = cx + (i % 3 ? Math.cos(a) * l : i ? (w < 0.5 ? -0.46 : 0.46) : PADS.wisp.x + (v - 0.5) * 0.16) + 0.07 * Math.sin(t * 0.37 + phase);
          const z = cz + (i % 3 ? Math.sin(a) * l : i ? 0.5 + 0.1 * v : PADS.wisp.z + (w - 0.5) * 0.16) + 0.06 * Math.cos(t * 0.31 + phase);
          const come = smooth(0, 0.9, since - v * 0.8) * smooth(0.6, 1.4, settled - v * 0.5);
          this.wisps.put(this.glyphs, x, ground(x, z) + (0.24 + 0.16 * w) * come + 0.035 * Math.sin(t * 0.9 + phase), z, (0.2 + 0.07 * v) * come * (1 + 0.6 * plain), this.lightOf[p], phase);
        }
      }
    }
  }

  private pose: Pose = { ...STILL };
  private drawPeople(t: number) {
    const per = this.owner.size > 40 ? 3 : 4;
    const fighting = new Set(this.wars.flatMap((w) => [key(...w.spec.ha), key(...w.spec.hb)]));
    for (const b of BIOMES) {
      const ground = this.fieldOf(b), crowd = this.crowdOf(b), n = Math.round(per * crowd.people.pack);
      for (const h of this.lands[b]) {
        if (fighting.has(key(...h))) continue;
        const [cx, cz] = centre(...h), grown = smooth(0.3, 1, this.event - (this.settledAt.get(key(...h)) ?? -1e9));
        for (let i = 0; i < n; i++) {
          // Each one strolls between two spots around the camp, then stands a while.
          const v = hash(i, h[0] * 13 + h[1], 5), w = hash(i, h[0] - h[1] * 17, 9);
          const spot = (n: number) => { const a = hash(n, i, h[0] * 5 + h[1]) * 6.283, l = PADS.camp.r * 1.35 * Math.sqrt(hash(n, i + 9, h[1])); return [Math.cos(a) * l, Math.sin(a) * l * 0.9]; };
          const beat = t * (0.1 + v * 0.05) + w * 10, n = Math.floor(beat), f = beat - n;
          const go = smooth(0, 0.45, f);
          const p = spot(n), q = spot(n + 1);
          const x = cx + PADS.camp.x + mix(p[0], q[0], go), z = cz + PADS.camp.z + mix(p[1], q[1], go);
          this.pose.walk = go > 0.02 && go < 0.98 ? 0.8 : 0;
          const heading = this.pose.walk ? Math.atan2(q[0] - p[0], q[1] - p[1]) : (v - 0.5) * 2;
          crowd.put(x, ground(x, z), z, heading, crowd.people.size * grown, this.cloth[b], v, this.pose);
        }
      }
    }
  }

  private home = new THREE.Vector3();
  private drawSpirits(t: number, dt: number, quick: number) {
    const lit = new Set<Biome>(), clash = this.clash;
    if (clash && (clash.t += quick) > 1.5) this.clash = null;
    this.spirits.forEach((s, i) => {
      const p = this.state.players[i];
      s.show = p ? 1 : 0;
      if (!p) return;
      if (p.guiding) {
        const at = this.above(p.guiding, 1.5);
        this.home.set(at.x - 0.05, 1.5, at.z - 0.22);
        lit.add(p.guiding);
        const near = 1 - smooth(0.3, 1.4, s.position.distanceTo(this.home));
        this.islands[p.guiding].light(s.colour, near);
        s.influence = p.influence; s.shaftLength = 1.3 * near;
        s.scale.setScalar(0.8);
      } else {
        // Vagrants drift along the edge of the world.
        const [vx, vz] = this.vagrant(i);
        this.home.set(vx + 0.1 * Math.sin(t * 0.13 + i), 0.55 + 0.1 * Math.sin(t * 0.4 + i * 2), vz + 0.12 * Math.cos(t * 0.11 + i));
        if (this.lean?.player === i) this.home.lerp(this.above(this.lean.biome, 1.5), 0.55);
        const at = clash?.players.indexOf(i) ?? -1;
        if (clash && at >= 0) {
          // Rivals rush the same people, meet, and are thrown back.
          const a = (at / clash.players.length) * 6.283, k = smooth(0, 0.7, clash.t) * (1 - smooth(0.85, 1.3, clash.t));
          this.home.lerp(this.above(clash.biome, 1.3).add(new THREE.Vector3(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35)), k);
          s.position.lerp(this.home, 1 - Math.exp(-quick * 9));
          if (clash.t > 0.72 && clash.t - quick <= 0.72) this.burst(s.position, s.colour, 20);
        }
        s.influence = 0; s.shaftLength = 0; s.scale.setScalar(1);
      }
      const far = s.position.distanceTo(this.home);
      if (this.placed) s.position.lerp(this.home, 1 - Math.exp(-quick * 3.6)); else s.position.copy(this.home);
      if (this.placed && far > 0.8 && Math.random() < 0.6) this.sparks.emit([s.position.x, s.position.y - 0.3, s.position.z], [(Math.random() - 0.5) * 0.2, -0.15, (Math.random() - 0.5) * 0.2], s.colour, 0.06, 1.1, { glow: 1 });
      s.draw(this.glyphs, t);
    });
    this.placed = true;
    for (const b of BIOMES) if (!lit.has(b)) this.islands[b].light(null, 0);
  }
}
export { GOLD, gilt };
