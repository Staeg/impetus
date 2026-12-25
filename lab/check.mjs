/** Is the lab itself sound? node lab/check.mjs */
import assert from "node:assert/strict";
import { lean, load } from "./engine.mjs";
import { branch, rewind } from "./fork.mjs";

const seats = ["Ash", "Birch", "Cedar", "Dune"].map((name, i) => (i < 2 ? { name } : { name, ai: "keen" }));
const plain = await load(), R = lean(await load());
let decisions = 0;
for (let seed = 1; seed <= 12; seed++) {
  const setup = { seed, goal: 100, eras: ["both", "dawn", "dusk"][seed % 3], seats }, r = plain.rng(seed), g = new plain.Game(setup), asked = [];
  while (!g.state.winners) {
    const d = g.pending.find((p) => g.owed(p.player).includes(p));
    asked.push({ id: d.id, turn: g.state.turn, vp: g.state.players.map((p) => p.vp) });
    assert.equal(g.answer(d.player, d.id, plain.decide(plain.censor(g.state), d, "keen", r)), null);
  }
  const save = g.save(), fast = R.Game.load(save);
  assert.deepEqual(fast.state, g.state, "the fast rules play the same game");
  for (const a of asked.filter((_, i) => i % 9 === 0)) {
    decisions++;
    const at = rewind(R, save, a.id), first = at.d.parts.map(() => 0);
    assert.equal(at.state.turn, a.turn);
    assert.deepEqual(at.state.players.map((p) => p.vp), a.vp, "rewinding lands on the same moment");
    assert.ok(plain.BIOMES.every((b) => !at.state.factions[b].queue.length), "secret orders stay secret");
    const once = branch(R, at, first, 5);
    assert.deepEqual(branch(R, at, first, 5), once, "same option, same luck, same result, remembered or not");
    if (a.turn > g.state.turn - 3) continue; // too near the end for luck to matter
    assert.notDeepEqual([1, 2, 3, 4, 5].map((s) => branch(R, at, first, s).gain), Array(5).fill(branch(R, at, first, 1).gain), "luck differs between seeds");
  }
}
await assert.rejects(async () => load("no-such-variant"));
console.log(`Sound: 12 games, ${decisions} rewinds`);
