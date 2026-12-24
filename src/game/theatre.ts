/** Plays beats: each kind of event as one short scene, all of a kind together. */
import * as THREE from "three";
import { NAMES, type Biome } from "../world/biomes";
import type { World } from "../world/world";
import { GOLD, gilt, landsIn } from "../world/world";
import { planShift, type Plan } from "../world/shift";
import { key } from "../world/hex";
import type { Beat, BeatKind, Dice, GameEvent, State } from "../rules/types";
import { AGENDA, IDOL, signed } from "./names";

export type Float = (text: string, at: () => THREE.Vector3, tone?: "gold" | "vp" | "bad" | "war" | "plain", colour?: string) => void;
/** Seconds each scene takes at normal speed. */
const LENGTH: Record<BeatKind, number> = { start: 0.2, turn: 0.15, guidance: 1.5, cards: 1, agendas: 1.2, trade: 1.3, steal: 1.4, expand: 3, change: 0.9, ground: 0.8, war: 3.3, spoils: 1.6, return: 2.6, score: 1.6, eject: 0.9, era: 2.4, over: 1.2 };
const TURN = 7.6;
type Of<T extends GameEvent["t"]> = Extract<GameEvent, { t: T }>;

export class Theatre {
  speed = 1;
  /** Leaves out all animation. */
  instant = false;
  playing = false;
  float: Float = () => {};
  /** Called as each beat begins, with the state it leads to. */
  onBeat: (b: Beat) => void = () => {};
  onGrow: () => void = () => {};
  /** Something worth a closer look: where it happens, and how long it lasts. */
  onShot: (points: THREE.Vector3[], secs: number) => void = () => {};
  /** The turn that has had its shot. One is enough. */
  private shown = -1;
  private waits: { left: number; done: () => void }[] = [];
  private skipping = false;
  private plans = new Map<Beat, Promise<Plan>>();

  constructor(readonly world: World) {}

  tick(dt: number) {
    for (const w of this.waits) w.left -= dt * this.world.rate;
    for (const w of this.waits.filter((x) => x.left <= 0)) { this.waits.splice(this.waits.indexOf(w), 1); w.done(); }
  }
  private wait(s: number) { return this.skipping ? Promise.resolve() : new Promise<void>((done) => { this.waits.push({ left: s, done }); }); }
  skip() {
    if (!this.playing) return;
    this.skipping = true;
    for (const w of this.waits.splice(0)) w.done();
  }

  /** Lets go of whatever is playing, so another state can be shown. */
  private run = 0;
  async stop() { this.run++; this.skip(); while (this.playing) await new Promise((r) => setTimeout(r, 0)); }

  async play(beats: Beat[], from: State): Promise<void> {
    if (!beats.length) return;
    const run = this.run;
    this.playing = true;
    this.skipping = this.instant;
    // Everything the scenes need is generated while the earlier ones play.
    let before = from;
    this.shown = -1;
    if (!this.skipping) for (const b of beats) { const was = before; before = b.after; if (this.moves(was, b.after)) this.plans.set(b, planShift(this.world.seed, landsIn(was), landsIn(b.after))); }
    const lapse = beats.length > 40;
    const total = lapse ? 0 : beats.reduce((n, b) => n + this.length(b), 0);
    this.world.rate = this.speed * (lapse ? 3 : Math.max(1, total / TURN));
    let last = from;
    for (const [i, b] of beats.entries()) {
      if (this.run !== run) break;
      this.onBeat(b);
      if (!this.skipping) {
        // A whole era at once shows only the land rising, turn by turn.
        if (lapse) await this.lapse(b, beats[i + 1]);
        else await this.scene(b, last);
      }
      last = b.after;
    }
    if (this.skipping && this.run === run) await this.world.show(last);
    this.plans.clear();
    this.world.rate = 1;
    this.playing = this.skipping = false;
  }
  private moves(a: State, b: State) { const k = Object.keys(b.owner); return k.length !== Object.keys(a.owner).length || k.some((h) => a.owner[h] !== b.owner[h]); }
  private length(b: Beat) {
    const moved = b.events.some((e) => e.t === "expand" || e.t === "return");
    if (b.kind === "expand") return moved ? 3 : 0.9;
    if (b.kind === "spoils") return moved ? 3.6 : 1.6;
    if (b.kind === "score" || b.kind === "steal" || b.kind === "trade") return LENGTH[b.kind];
    return LENGTH[b.kind];
  }
  private async lapse(b: Beat, next?: Beat) {
    const w = this.world, plan = await this.plans.get(b);
    w.follow(b.after);
    if (plan) { this.onGrow(); const p = w.play(plan, b.after); await Promise.race([p, this.wait(9)]); }
    if (b.kind === "era" || !next) await this.wait(3);
  }

  private async scene(b: Beat, before: State) {
    const w = this.world, s = b.after, ev = b.events;
    const of = <T extends GameEvent["t"]>(t: T) => ev.filter((e): e is Of<T> => e.t === t);
    const top = (f: Biome, up = 1.25) => () => w.above(f, up);
    const tint = (p: number) => `#${w.lightOf[p].getHexString()}`;
    const plan = await this.plans.get(b);
    if (this.skipping) return;
    const land = async () => { if (!plan) return; this.onGrow(); await Promise.race([w.play(plan, s), this.wait(4)]); };

    switch (b.kind) {
      case "guidance": {
        for (const e of of("contest")) {
          const losers = e.players.filter((p) => p !== e.winner);
          w.contest(losers, e.faction);
          this.float(e.winner === null ? "Contested" : `Contested, won by ${e.by === "land" ? "land" : "people"}`, top(e.faction), "plain");
        }
        w.follow(s);
        for (const e of of("swell")) this.float(`+${e.vp} VP`, () => w.spiritAt(e.player).clone().add(new THREE.Vector3(0, 0.5, 0)), "vp", tint(e.player));
        await this.wait(LENGTH.guidance);
        break;
      }
      case "cards":
        w.follow(s);
        for (const e of of("restrain")) this.float(`Will not ${AGENDA[e.agenda].name}`, top(e.faction), "plain");
        for (const e of of("shape")) { this.float(e.card, top(e.faction), "plain"); w.burst(w.above(e.faction, 0.8), gilt); }
        for (const e of of("adapt")) this.float(e.card, () => w.spiritAt(e.player).clone().add(new THREE.Vector3(0, 0.5, 0)), "plain", tint(e.player));
        for (const e of of("short")) this.float(`+${e.vp} VP`, () => w.spiritAt(e.player).clone().add(new THREE.Vector3(0, 0.5, 0)), "vp", tint(e.player));
        await this.wait(LENGTH.cards);
        break;
      case "agendas":
        w.follow(s);
        for (const e of of("agenda")) w.sign(e.agenda, e.faction, 1.2, 0.62);
        await this.wait(LENGTH.agendas);
        break;
      case "trade":
        w.follow(s);
        this.trade(of("trade"));
        await this.wait(LENGTH.trade);
        break;
      case "steal":
        w.follow(s);
        this.steal(of("steal"));
        await this.wait(1.1);
        for (const e of of("declare")) if (!this.skipping) { w.startWar(e.war); this.float("War", top(e.war.a, 1.4), "war"); }
        await this.wait(of("declare").length ? 0.7 : 0.2);
        break;
      case "expand": case "return":
        w.follow({ ...s, owner: before.owner }); w.state = s;
        this.failed(of("failed"));
        for (const e of of("fall")) this.float(`${NAMES[e.faction]}: no land left`, () => new THREE.Vector3(0, 1.5, 0), "bad");
        for (const e of of("expand")) if (e.cost) this.float(`${signed(-e.cost)} gold`, top(e.faction), "gold");
        this.worship(of("worship"));
        if (plan) await land(); else await this.wait(0.8);
        break;
      case "change":
        w.follow(s);
        this.change(of("change"), of("havoc"));
        await this.wait(LENGTH.change);
        break;
      case "ground":
        w.follow(s);
        for (const e of of("ground")) w.startWar(e.war);
        await this.wait(LENGTH.ground);
        break;
      case "war": {
        const at: THREE.Vector3[] = [];
        for (const e of of("war")) {
          w.fight(e.war.id, e.winner);
          for (const x of w.wars) if (x.spec.id === e.war.id) at.push(w.over(x.spec.ha, 0.6), w.over(x.spec.hb, 0.6));
          if (e.dice) for (const [f, d] of [[e.war.a, e.dice.a], [e.war.b, e.dice.b]] as const) {
            const h = w.wars.find((x) => x.spec.id === e.war.id)?.spec, at = h ? w.over(f === e.war.a ? h.ha : h.hb, 0.75) : w.above(f);
            this.float(sum(d), () => at, "plain");
          }
        }
        this.shot(b, at);
        await this.wait(2);
        w.follow(s);
        for (const e of of("war")) if (!this.skipping) { if (e.winner) this.float("Victory", top(e.winner, 1.35), "gold"); else this.float("Draw", top(e.war.a, 1.35), "plain"); }
        await this.wait(1.2);
        break;
      }
      case "spoils":
        for (const e of of("spoils")) w.sign(e.agenda, e.faction, 1.1, 0.62);
        await this.wait(0.7);
        if (this.skipping) return;
        w.follow(s);
        this.trade(of("trade")); this.steal(of("steal")); this.change(of("change"), of("havoc")); this.failed(of("failed")); this.worship(of("worship"));
        if (plan) await land(); else await this.wait(0.9);
        break;
      case "score": {
        const sum = new Map<number, number>();
        for (const e of of("score")) {
          sum.set(e.player, (sum.get(e.player) ?? 0) + e.vp);
          for (const i of s.idols) {
            if (s.owner[key(...i.hex)] !== e.faction || !e.lines.some((l) => l.kind === i.kind)) continue;
            const from = w.over(i.hex, 0.5);
            w.fx.stream(() => from, () => w.spiritAt(e.player), w.lightOf[e.player], { n: 5, dur: 1.4 });
          }
        }
        w.follow(s);
        await this.wait(0.75);
        for (const [p, vp] of sum) if (!this.skipping) this.float(`+${vp} VP`, () => w.spiritAt(p).clone().add(new THREE.Vector3(0, 0.5, 0)), "vp", tint(p));
        await this.wait(0.85);
        break;
      }
      case "eject":
        w.follow(s);
        for (const e of of("swap")) if (e.out !== e.in) this.float(`${AGENDA[e.out].name} becomes ${AGENDA[e.in].name}`, top(e.faction), "plain");
        await this.wait(LENGTH.eject);
        break;
      default:
        w.follow(s);
        if (b.kind === "era") this.shot(b, w.outline());
        await this.wait(LENGTH[b.kind]);
    }
  }

  private shot(b: Beat, at: THREE.Vector3[]) {
    if (this.shown === b.turn || this.skipping) return;
    this.shown = b.turn;
    this.onShot(at, 2.5 / this.world.rate);
  }
  private trade(list: Of<"trade">[]) {
    const w = this.world, sailed = new Set<string>();
    for (const e of list) {
      this.float(`${signed(e.gold)} gold`, () => w.above(e.faction, 1.25), "gold");
      for (const o of e.partners) {
        const k = [e.faction, o].sort().join();
        if (sailed.has(k)) continue;
        sailed.add(k);
        w.fx.ship(() => w.above(e.faction, 0.5), () => w.above(o, 0.5), 1.4);
        w.fx.ship(() => w.above(o, 0.65), () => w.above(e.faction, 0.65), 1.4);
      }
    }
  }
  private steal(list: Of<"steal">[]) {
    const w = this.world;
    for (const e of list) {
      this.float(`${signed(e.gold)} gold`, () => w.above(e.faction, 1.25), "gold");
      for (const v of e.victims) {
        w.fx.raid(() => w.above(e.faction, 0), () => w.above(v.faction, 0), (x, z) => w.groundAt(x, z), w.crowdOf(e.faction), w.cloth[e.faction]);
        if (v.gold) this.float(`${signed(-v.gold)} gold`, () => w.above(v.faction, 0.95), "bad");
      }
    }
  }
  private failed(list: Of<"failed">[]) {
    for (const e of list) this.float(`${{ gold: "Too costly", contested: "Contested", nowhere: "No room", lost: "Land lost" }[e.why]}, +${e.gold} gold`, () => (e.hex ? this.world.over(e.hex, 0.8) : this.world.above(e.faction)), "plain");
  }
  private change(list: Of<"change">[], havoc: Of<"havoc">[]) {
    for (const e of list) { this.float(`+1 ${AGENDA[e.mod].name}`, () => this.world.above(e.faction, 1.2), "plain"); this.world.burst(this.world.above(e.faction, 0.7), gilt); }
    for (const e of havoc) { this.float(`Now ${IDOL[e.to].name}`, () => this.world.over(e.hex, 0.9), "plain"); this.world.burst(this.world.over(e.hex, 0.4), GOLD, 16); }
  }
  private worship(list: Of<"worship">[]) {
    for (const e of list) this.float("New worship", () => this.world.above(e.faction, 1.45), "plain", `#${this.world.lightOf[e.player].getHexString()}`);
  }
}
const sum = (d: Dice) => `${[d.base, ...d.support].map((n) => String.fromCodePoint(0x2680 + n - 1)).join("")} + ${d.power} = ${d.total}`;
