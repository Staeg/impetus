/** Bulk evidence from the game's AI.
 *  survey [--n 1000]                 what happens in ordinary games
 *  trial <name> [--n 500] [--runs 4] stops at a random decision of one kind and plays every option from there
 *  Both take --seats 4 --eras both --goal 100 --ai keen|calm|mixed --variant <name>. */
import { AHEAD, branch } from "./fork.mjs";
import { args, corr, lean, load, mean, se, strength } from "./engine.mjs";
import { isMainThread, spread, work, workerData } from "./pool.mjs";

/** For each trial: which decisions, which part is varied, and what is noted about each option. The other parts are left to the AI. */
const band = (n) => (n <= 1 ? "1" : n <= 3 ? "2-3" : n <= 6 ? "4-6" : "7+");
/** How a people stands with those it touches. */
const mood = (R, s, f) => { const by = R.touching(s, f); if (!by.length) return "absent"; const n = mean(by.map((o) => s.factions[f].regard[o])); return n <= -2 ? "hostile" : n < 0 ? "cool" : n < 2 ? "neutral" : "friendly"; };
const TRIALS = {
  guide: { kind: "vagrant", part: "guide", by: (R, s, d, o) => {
    if (!o.faction) return null;
    const p = s.players[d.player], f = s.factions[o.faction], w = f.worship;
    return { people: o.faction, bond: p.biome === o.faction ? "own land" : p.race === f.race ? "own people" : "none", worship: w === null ? "worships nobody" : R.wouldWorship(s, d.player, o.faction) ? "I take over" : "stays with rival", power: band(R.power(s, o.faction)), idols: String(Math.min(4, R.idolsIn(s, o.faction).length)) };
  } },
  idol: { kind: "vagrant", part: "idol", by: (R, s, d, o) => ({ idol: o.idol }) },
  place: { kind: "vagrant", part: "place", by: (R, s, d, o) => ({ beside: String(new Set(R.near(o.hex).map((h) => s.owner[R.key(...h)]).filter(Boolean)).size), shared: R.idolsOn(s, o.hex).length ? "with others" : "alone" }) },
  agenda: { kind: "agenda", part: "agenda", by: (R, s, d, o) => ({ agenda: o.agenda === "expand" && R.cost(s, d.faction) > s.factions[d.faction].gold ? "expand, cannot pay" : o.agenda, [d.faction]: o.agenda, [`neighbours ${mood(R, s, d.faction)}`]: o.agenda }) },
  mod: { kind: "change", part: "mod", by: (R, s, d, o) => ({ mod: o.mod }) },
  winner: { kind: "winner", part: "side", by: (R, s, d, o) => ({ side: o.faction === s.players[d.player].guiding ? "my people" : "the enemy" }) },
  support: { kind: "support", part: "side", by: (R, s, d, o) => ({ side: o.faction === d.faction ? "my people" : "the enemy" }) },
  spoils: { kind: "spoils", part: "agenda", by: (R, s, d, o) => ({ agenda: o.agenda }) },
  restrain: { kind: "restrain", part: "agenda", by: (R, s, d, o) => ({ without: o.agenda }) },
  shape: { kind: "shape", part: "card", by: (R, s, d, o) => ({ card: o.card, [s.factions[d.faction].worship === d.player ? "if they worship me" : "if they do not"]: o.card }) },
  adapt: { kind: "adapt", part: "card", by: (R, s, d, o) => ({ card: o.card.endsWith("Devotion") ? "Devotion" : o.card }) },
  remove: { kind: "eject", part: "remove", by: (R, s, d, o) => ({ out: o.agenda }) },
  add: { kind: "eject", part: "add", by: (R, s, d, o) => ({ in: o.agenda }) },
};
const PEOPLE = ["Ash", "Birch", "Cedar", "Dune", "Elm"];

if (!isMainThread) {
  const R = lean(await load(workerData.variant)), { a, trial } = workerData;
  const setup = (seed, open) => ({ seed, goal: Number(a.goal ?? 100), eras: a.eras ?? "both", seats: PEOPLE.slice(0, Number(a.seats ?? 4)).map((name, i) => (open && !i ? { name } : { name, ai: strength(a.ai ?? "keen", i) })) });
  if (trial) {
    const T = TRIALS[trial];
    work((seed) => {
      const g = new R.Game(setup(seed, true)), r = R.rng(seed * 7 + 1);
      let last = -1;
      while (!g.state.winners) {
        const d = g.owed(0)[0], step = g.pending[0].id;
        const n = d.parts.findIndex((p) => p.id === T.part), s = R.censor(g.state);
        if (d.kind === T.kind && n >= 0 && d.parts[n].options.length > 1 && step !== last && r() < 0.25) {
          const log = g.save().log, before = log.filter((e) => e.decision < step), at = { setup: g.setup, before, d };
          const base = R.decide(s, d, "keen", r), arms = new Map();
          // Options that look alike count as one; the AI picks the best of them.
          d.parts[n].options.forEach((o, i) => { const by = T.by(R, s, d, o); if (by) { const k = JSON.stringify(by); arms.set(k, [...(arms.get(k) ?? []), i]); } });
          if (arms.size > 1) {
            const got = [...arms].map(([k, list]) => {
              const only = { ...d, parts: [{ ...d.parts[n], options: list.map((i) => d.parts[n].options[i]) }] };
              const answer = [...base]; answer[n] = list[R.decide(s, only, "keen", r)[0]];
              const x = Array.from({ length: Number(a.runs ?? 4) }, (_, i) => branch(R, at, answer, seed * 1009 + i, true));
              const half = (f, n) => mean(x.filter((_, i) => i % 2 === n).map((v) => v[f]));
              return { by: JSON.parse(k), gain: mean(x.map((v) => v.gain)), win: mean(x.map((v) => v.win)), halves: [half("gain", 0), half("gain", 1), half("win", 0), half("win", 1)] };
            });
            const m = mean(got.map((x) => x.gain)), w = mean(got.map((x) => x.win));
            // How far apart the options truly are: two halves of the replays share the options but not the luck, so luck cancels in their product.
            const apart = [0, 2].map((h) => { const [p, q] = [h, h + 1].map((i) => { const v = got.map((o) => o.halves[i]), c = mean(v); return v.map((n) => n - c); }); return p.reduce((n, v, i) => n + v * q[i], 0) / (p.length - 1); });
            return { era: g.state.era, apart, got: got.map((x) => ({ by: x.by, gain: x.gain - m, win: x.win - w })), tie: corr(got.map((x) => x.gain), got.map((x) => x.win)) };
          }
        }
        last = step;
        g.answer(0, d.id, R.decide(s, d, "keen", r));
      }
      return null;
    });
  } else work((seed) => {
    // The first beats are played while the game is being made, so the tape has to be waiting for them.
    const tape = R.Game.prototype.tape = [], g = new R.Game(setup(seed, false)), S = g.state.players.length;
    const sum = {}, add = (k, n = 1) => { sum[k] = (sum[k] ?? 0) + n; }, swing = {};
    const leadAt = (vp, p) => vp[p] - (vp.reduce((x, y) => x + y, 0) - vp[p]) / (S - 1);
    const after = (name, i, p) => { if (p === null || p === undefined) return; const t = tape[i].turn, then = tape.findLast((b) => b.turn <= t + AHEAD - 1), b = tape[i - 1] ?? tape[i]; (swing[name] ??= []).push(leadAt(then.vp, p) - leadAt(b.vp, p)); };
    let peoples = null, dawn = null, dawnTurn = 0;
    const banned = {};
    // What each player did, to be set against who won.
    const deeds = g.state.players.map(() => ({})), did = (p, k, n = 1) => { if (p !== null && p !== undefined) deeds[p][k] = (deeds[p][k] ?? 0) + n; };
    tape.forEach((b, i) => {
      if (b.peoples) peoples = b.peoples;
      const e1 = `era${b.era}`;
      if (b.kind === "turn") { add(`${e1} turns`); for (const f of R.BIOMES) { did(b.peoples[f].guide, "turns guiding"); did(b.peoples[f].worship, "peoples worshipping, by turn"); if (b.peoples[f].worship !== null) did(b.peoples[f].worship, "idols on their land, by turn", b.peoples[f].idols); } for (const f of R.BIOMES) { const x = b.peoples[f]; if (x.worship !== null) add(`idolturns power ${band(x.power)}`, x.idols); add(`peopleturns power ${band(x.power)}`); } }
      for (const e of b.events) {
        if (e.t === "score") { for (const l of e.lines) did(e.player, `VP from ${l.kind}`, l.vp); did(e.player, b.peoples[e.faction].guide === e.player ? "VP while guiding" : "VP from afar", e.vp); add(`${e1} vp`, e.vp); add(`vp by ${e.faction}`, e.vp); add(`vp power ${band(b.peoples[e.faction].power)}`, e.vp); add(b.peoples[e.faction].guide === e.player ? `${e1} vp while guiding` : `${e1} vp from afar`, e.vp); for (const l of e.lines) add(`${e1} vp ${l.kind}`, l.vp); }
        else if (e.t === "idol") { add(`placed ${e.kind}`); did(e.player, `${e.kind} idols placed`); }
        else if (e.t === "swell") { add(`${e1} swells`); did(e.player, "swells"); after("swell", i, e.player); }
        else if (e.t === "contest") { add(`contests ${e.winner === null ? "tied" : e.by}`); if (e.winner === null) for (const p of e.players) { did(p, "ties"); after("tied contest", i, p); } }
        else if (e.t === "worship" && e.from !== null) { add(`${e1} takeovers`); did(e.player, "worship taken from others"); did(e.from, "worship lost to others"); after("takeover, taker", i, e.player); after("takeover, loser", i, e.from); }
        else if (e.t === "war") { add(`${e1} wars`); if (e.winner === null) add(`${e1} wars drawn`); if (e.by !== null) { add("wars decided by a guide"); if (e.winner && peoples) did(e.by, peoples[e.winner].guide === e.by ? "wars given to own people" : "wars given to the enemy"); } if (e.winner && peoples) { after("war won, worshipped", i, peoples[e.winner].worship); after("war lost, worshipped", i, peoples[e.loser].worship); } }
        else if (e.t === "fall") { add(`${e1} falls`); after("fall, worshipped", i, peoples?.[e.faction].worship); after("fall, guide", i, peoples?.[e.faction].guide); }
        else if (e.t === "guide") after("guidance begun", i, e.player);
        else if (e.t === "adapt") did(e.player, `card ${e.card}`);
        else if (e.t === "restrain") { banned[e.faction] = { agenda: e.agenda, broken: false }; add("restrains"); }
        else if (e.t === "eject") delete banned[e.faction];
        else if (e.t === "agenda") { add(`${e1} played ${e.agenda}`); if (b.era === 1) did(e.by, `${e.agenda} chosen in Dawn`); const x = banned[e.faction]; if (x?.agenda === e.agenda && !x.broken) { x.broken = true; add("restrains broken"); } }
        else if (e.t === "trade" || e.t === "steal") add(`${e1} gold by ${e.t}`, e.gold);
        else if (e.t === "failed") { add(`${e1} expand failed: ${e.why}`); add(`${e1} gold by failing`, e.gold); }
        else if (e.t === "expand") add(`${e1} lands ${e.from ? "taken" : "raised"}`);
        else if (e.t === "spoils") add(`${e1} spoils ${e.agenda}`);
        else if (e.t === "era") { dawn = b.vp; dawnTurn = b.turn; }
      }
    });
    const w = g.state.winners, best = dawn && dawn.indexOf(Math.max(...dawn)), worst = dawn && dawn.indexOf(Math.min(...dawn));
    return { seed, deeds, won: g.state.players.map((p) => (w.includes(p.id) ? 1 / w.length : 0)), endless: !w.length, sum, swing, turns: g.state.turn, dawnTurn, first: dawn ? (w.includes(best) ? 1 / w.length : 0) : null, last: dawn ? (w.includes(worst) ? 1 / w.length : 0) : null };
  });
} else {
  const a = args(process.argv.slice(2)), [cmd, trial] = a._;
  if (cmd !== "survey" && !(cmd === "trial" && TRIALS[trial])) { console.log(`survey, or trial ${Object.keys(TRIALS).join("|")}`); process.exit(1); }
  const n = Number(a.n ?? (trial ? 500 : 1000)), jobs = Array.from({ length: n }, (_, i) => i + 1 + Number(a.from ?? 0));
  const got = (await spread(import.meta.url, { a, trial, variant: a.variant }, jobs)).filter(Boolean);
  const f1 = (x, w = 7) => ((x > 0 ? "+" : "") + x.toFixed(1)).padStart(w);
  console.log(`${cmd} ${trial ?? ""}, ${a.seats ?? 4} seats, ${a.eras ?? "both"}${a.variant ? `, variant ${a.variant}` : ""}, ${got.length} games`);
  if (trial) for (const era of [1, 2]) {
    const games = got.filter((x) => x.era === era);
    if (!games.length) continue;
    console.log(`\n${era === 1 ? "DAWN" : "DUSK"}, ${games.length} decisions. Lead after ${AHEAD} turns and win chance, against the average of what was on offer`);
    const root = (l) => Math.sqrt(Math.max(0, mean(l))), stake = games.map((x) => x.apart[0]), odds = games.map((x) => x.apart[1] * 1e4);
    console.log(`  STAKES: options typically differ by ${root(stake).toFixed(1)} VP of lead (${Math.sqrt(Math.max(0, mean(stake) - 2 * se(stake))).toFixed(1)} to ${Math.sqrt(Math.max(0, mean(stake) + 2 * se(stake))).toFixed(1)}) and ${root(odds).toFixed(1)} points of win chance`);
    console.log(`  LEAD AGAINST VICTORY between options: r = ${mean(games.map((x) => x.tie)).toFixed(2)} (few replays pull this towards 0)`);
    const cells = new Map();
    for (const x of games) { const mine = new Map(); for (const o of x.got) for (const [k, v] of Object.entries(o.by)) { const c = `${k}\t${v}`; mine.set(c, [...(mine.get(c) ?? []), o]); } for (const [c, l] of mine) cells.set(c, [...(cells.get(c) ?? []), { gain: mean(l.map((o) => o.gain)), win: mean(l.map((o) => o.win)) }]); }
    for (const [c, l] of [...cells].sort(([x, p], [y, q]) => x.split("\t")[0].localeCompare(y.split("\t")[0]) || mean(q.map((o) => o.gain)) - mean(p.map((o) => o.gain)))) {
      const [k, v] = c.split("\t"), g = l.map((o) => o.gain), w = l.map((o) => o.win * 100);
      console.log(`  ${k.padEnd(20)} ${v.padEnd(28)} ${f1(mean(g))} ±${se(g).toFixed(1)}  win ${f1(mean(w))} ±${se(w).toFixed(1)} pts  (${l.length})`);
    }
  } else {
    const total = {}, swing = {};
    for (const x of got) { for (const k in x.sum) total[k] = (total[k] ?? 0) + x.sum[k]; for (const k in x.swing) (swing[k] ??= []).push(...x.swing[k]); }
    console.log(`turns ${mean(got.map((x) => x.turns)).toFixed(1)}, of them Dawn ${mean(got.map((x) => x.dawnTurn)).toFixed(1)}`);
    const stuck = got.filter((x) => x.endless);
    if (stuck.length) console.log(`NEVER END: ${stuck.length} games, seeds ${stuck.slice(0, 8).map((x) => x.seed).join(", ")}`);
    const d = got.filter((x) => x.first !== null);
    if (d.length) console.log(`Dawn's leader wins ${(100 * mean(d.map((x) => x.first))).toFixed(0)}%, Dawn's last ${(100 * mean(d.map((x) => x.last))).toFixed(0)}%`);
    console.log("\nPER GAME");
    for (const k of Object.keys(total).sort()) console.log(`  ${k.padEnd(34)} ${(total[k] / got.length).toFixed(2)}`);
    // Each player against the others at the same table, so long games do not count for more.
    console.log("\nWHAT GOES WITH WINNING: winners' average, the others', and the correlation within a table");
    const seats = got.filter((x) => !x.endless), rows = [...new Set(seats.flatMap((x) => x.deeds.flatMap(Object.keys)))].map((k) => {
      const v = [], w = [], win = [], lose = [];
      for (const x of seats) { const n = x.deeds.map((d) => d[k] ?? 0), m = mean(n), c = mean(x.won); n.forEach((y, i) => { v.push(y - m); w.push(x.won[i] - c); (x.won[i] ? win : lose).push(y); }); }
      return { k, r: corr(v, w), win: mean(win), lose: mean(lose) };
    });
    for (const x of rows.sort((p, q) => q.r - p.r)) console.log(`  ${x.k.padEnd(34)} ${x.win.toFixed(2).padStart(7)} ${x.lose.toFixed(2).padStart(7)}   r ${x.r.toFixed(2)}`);
    if ((a.ai ?? "keen") === "mixed") for (const s of ["calm", "keen"]) console.log(`  ${s} AI wins ${(100 * mean(seats.flatMap((x) => x.won.filter((_, i) => strength("mixed", i) === s)))).toFixed(0)}% of its games`);
    console.log("\nVP PER IDOL AND TURN, by the Power of the people it stands with");
    for (const b of ["1", "2-3", "4-6", "7+"]) console.log(`  ${b.padEnd(5)} ${((total[`vp power ${b}`] ?? 0) / (total[`idolturns power ${b}`] || 1)).toFixed(2)}`);
    console.log(`\nLEAD OVER THE ${AHEAD} TURNS FROM AN EVENT (what followed, not what it caused)`);
    for (const k of Object.keys(swing).sort()) console.log(`  ${k.padEnd(28)} ${f1(mean(swing[k]))} ±${se(swing[k]).toFixed(1)} (${swing[k].length})`);
  }
}
