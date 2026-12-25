import { describe, expect, it } from "vitest";
import { BIOMES } from "../src/world/biomes";
import { key } from "../src/world/hex";
import { rng } from "../src/world/noise";
import { PLACE_KEYS, power } from "../src/rules/board";
import { Game, view } from "../src/rules/game";
import type { Setup, State } from "../src/rules/types";

const NAMES = ["Ada", "Bo", "Cy", "Di", "Eli"];
const setup = (seed: number, n: number, eras: Setup["eras"] = "both", human = 0): Setup => ({
  seed, goal: 100, eras, seats: NAMES.slice(0, n).map((name, i) => (i < human ? { name } : { name, ai: i % 2 ? "keen" as const : "calm" as const })),
});
/** Humans who choose any legal option at random. */
function finish(g: Game, seed: number, turns = 200) {
  const r = rng(seed);
  while (!g.state.winners && g.state.turn < turns) {
    const open = g.pending.filter((d) => g.owed(d.player).includes(d));
    if (!open.length) throw new Error(`stalled on turn ${g.state.turn}`);
    const d = open[Math.floor(r() * open.length)];
    const err = g.answer(d.player, d.id, d.parts.map((p) => Math.floor(r() * p.options.length)));
    if (err) throw new Error(err);
  }
  return g;
}
function sane(s: State) {
  for (const k in s.owner) if (!PLACE_KEYS.has(k)) return `land outside the world: ${k}`;
  for (const b of BIOMES) {
    const f = s.factions[b];
    if (f.gold < 0) return `${b} has ${f.gold} gold`;
    if (f.pool.length !== 4) return `${b} has ${f.pool.length} cards`;
    if (f.guide !== null && s.players[f.guide].guiding !== b) return `${b} and its guide disagree`;
    for (const o of BIOMES) if (f.regard[o] !== s.factions[o].regard[b]) return `Regard between ${b} and ${o} differs`;
  }
  for (const p of s.players) {
    if (p.guiding && s.factions[p.guiding].guide !== p.id) return `${p.name} thinks they guide ${p.guiding}`;
    if (!Number.isInteger(p.vp) || p.vp < 0) return `${p.name} has ${p.vp} VP`;
    if (p.guiding && (p.influence < 0 || p.influence > 3)) return `${p.name} has ${p.influence} influence`;
  }
  const idols = s.idols.map((i) => `${i.owner}@${key(...i.hex)}`);
  if (new Set(idols).size !== idols.length) return "two idols of one spirit share a place";
  return null;
}

describe("500 full games", () => {
  const games = Array.from({ length: 500 }, (_, i) => finish(new Game(setup(i + 1, 2 + (i % 4), i % 5 === 0 ? "dusk" : i % 5 === 1 ? "dawn" : "both", i % 7 === 0 ? 2 : 0)), i));
  it("all finish", () => expect(games.filter((g) => !g.state.winners)).toHaveLength(0));
  it("never reach an impossible state", () => {
    for (const g of games) for (const b of g.beats) { const w = sane(b.after); if (w && !(b.kind === "spoils" || b.kind === "war" || b.kind === "expand")) throw new Error(`seed ${g.setup.seed}, turn ${b.turn}, ${b.kind}: ${w}`); }
  });
  it("only leave a faction without land when the void is gone", () => {
    for (const g of games) for (const b of g.beats) if (b.kind === "score") for (const f of BIOMES) if (!power(b.after, f)) expect(Object.keys(b.after.owner)).toHaveLength(61);
  });
  it("never see a people play what it is restrained from", () => {
    let kept = 0;
    for (const g of games) for (const b of g.beats) for (const e of b.events) {
      if (e.t !== "agenda" && e.t !== "spoils") continue;
      const no = b.after.factions[e.faction].restrained;
      if (no) { kept++; if (e.agenda === no) throw new Error(`seed ${g.setup.seed}, turn ${b.turn}: ${e.faction} played ${no}`); }
    }
    expect(kept).toBeGreaterThan(1000);
  });
  it("always keep an Expand somewhere, so land can rise", () => {
    for (const g of games) expect(BIOMES.some((b) => g.state.factions[b].pool.includes("expand"))).toBe(true);
  });
  it("are about as long as in the old game", () => {
    const len = (eras: string) => { const l = games.filter((g) => g.setup.eras === eras && g.setup.seed % 7 !== 1).map((g) => g.state.turn).sort((a, b) => a - b); return { short: l[0], median: l[l.length >> 1], long: l.at(-1)! }; };
    console.log("turns", { dawn: len("dawn"), both: len("both"), dusk: len("dusk") });
    expect(len("dawn").median).toBeGreaterThanOrEqual(8);
    expect(len("both").median).toBeLessThanOrEqual(40);
  });
  it("let a keen AI beat a calm one", () => {
    let keen = 0, calm = 0;
    for (const g of games) if (g.state.players.length % 2 === 0 && g.setup.seed % 7 !== 1) for (const w of g.state.winners!) if (w % 2) keen++; else calm++;
    console.log("wins", { keen, calm });
    expect(keen).toBeGreaterThan(calm * 1.2);
  });
});

describe("one game", () => {
  it("does not let two spirits leaving together take the last two Expands", () => {
    const g = new Game(setup(4, 2, "dawn", 2));
    for (const b of BIOMES) g.state.factions[b].pool = ["trade", "trade", "trade", "trade"];
    const last = [BIOMES[0], BIOMES[1]];
    for (const b of last) g.state.factions[b].pool[0] = "expand";
    // Both guide one of the two, then swap Expand for Trade as they leave.
    while (g.state.turn < 6) {
      const d = g.pending.find((p) => g.owed(p.player).includes(p))!;
      const pick = d.parts.map((p) => Math.max(0, p.options.findIndex((o) => (p.id === "guide" ? o.faction === last[d.player] : p.id === "remove" ? o.agenda === "expand" : o.agenda === "trade"))));
      expect(g.answer(d.player, d.id, pick)).toBeNull();
    }
    expect(BIOMES.flatMap((b) => g.state.factions[b].pool).filter((a) => a === "expand")).toHaveLength(1);
  });
  it("is the same for the same seed and answers, in any order of answering", () => {
    const a = finish(new Game(setup(77, 4, "both", 4)), 3);
    const b = new Game(a.setup), log = a.save().log.slice();
    while (log.length) { // answer each step backwards
      const now = log.filter((e) => "decision" in e && b.pending.some((d) => d.id === e.decision)).reverse();
      for (const e of now) { if ("decision" in e) expect(b.answer(e.player, e.decision, e.answer)).toBeNull(); log.splice(log.indexOf(e), 1); }
    }
    expect(b.state).toEqual(a.state);
  });
  it("continues from a save made at any point", () => {
    const g = finish(new Game(setup(5, 3, "both", 1)), 9, 9);
    const copy = Game.load(JSON.parse(JSON.stringify(g.save())));
    expect(copy.state).toEqual(g.state);
    expect(finish(copy, 4).state).toEqual(finish(g, 4).state);
  });
  it("lets the AI take over a seat, and saves that", () => {
    const g = finish(new Game(setup(6, 3, "both", 2)), 9, 5);
    g.handToAi(0); g.handToAi(1);
    expect(g.state.winners).not.toBeNull();
    expect(Game.load(g.save()).state).toEqual(g.state);
  });
  it("refuses choices that are not yours, not open or not options", () => {
    const g = new Game(setup(8, 2, "both", 2)), [mine, theirs] = g.pending;
    expect(g.answer(0, theirs.id, theirs.parts.map(() => 0))).toBeTruthy();
    expect(g.answer(0, mine.id, [999])).toBeTruthy();
    expect(g.answer(0, mine.id, mine.parts.map(() => 0))).toBeNull();
    expect(g.answer(0, mine.id, mine.parts.map(() => 0))).toBeTruthy();
  });
  it("shows a player no secrets", () => {
    const g = new Game(setup(12345, 3, "dusk", 3)), r = rng(1);
    let queues = 0;
    for (let i = 0; i < 120 && !g.state.winners; i++) {
      const v = view(g, 0), text = JSON.stringify(v);
      expect(text).not.toContain("12345");
      expect(v.decisions.every((d) => d.player === 0)).toBe(true);
      for (const s of [v.state, ...v.beats.map((b) => b.after)]) for (const b of BIOMES) expect(s.factions[b].queue).toEqual([]);
      if (BIOMES.some((b) => g.state.factions[b].queue.length)) queues++;
      const d = g.pending.find((p) => g.owed(p.player).includes(p))!;
      g.answer(d.player, d.id, d.parts.map((p) => Math.floor(r() * p.options.length)));
    }
    expect(queues).toBeGreaterThan(5);
  });
});
