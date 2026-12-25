/** Were the decisions good, now and for the whole game? node lab/judge.mjs <round> [--runs 240]
 *  Replays every reasoned decision with the pick, the alternative, the AI's choice and three others. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { args, corr, lean, load, mean, se } from "./engine.mjs";
import { branch, rewind } from "./fork.mjs";
import { isMainThread, spread, work, workerData } from "./pool.mjs";

if (!isMainThread) {
  const R = lean(await load(workerData.variant));
  work(({ save, e, runs }) => {
    const at = rewind(R, save, e.d), r = R.rng(e.d * 97 + e.player), seen = new Map();
    const add = (name, answer, n) => { const k = String(answer); if (seen.has(k)) seen.get(k).names.push(name); else seen.set(k, { names: [name], answer, n }); };
    add("pick", e.answer, runs); add("alt", e.altAnswer, runs);
    add("keen", R.decide(at.state, at.d, "keen", r), runs >> 1);
    for (let i = 0; i < 12 && seen.size < 6; i++) add("other", at.d.parts.map((p) => Math.floor(r() * p.options.length)), runs >> 2);
    const label = (o) => o.swell ? "swell" : o.agenda ? o.agenda + (o.hex ? ` ${o.hex}` : "") : o.hex ? String(o.hex) : o.faction ?? o.idol ?? o.card ?? o.mod;
    const arms = [...seen.values()].map((x) => ({ names: x.names, what: x.answer.map((n, i) => label(at.d.parts[i].options[n])), runs: Array.from({ length: x.n }, (_, i) => branch(R, at, x.answer, 1000 + i * 13, !x.names.every((n) => n === "other"))) }));
    const [pick, alt] = arms, less = (f) => pick.runs.map((v, i) => (v[f] - alt.runs[i][f]) * (f === "win" ? 100 : 1)), diff = less("gain"), win = less("win"), both = [...pick.runs, ...alt.runs];
    // `tie`: over the replays of this one decision, how closely the lead six turns on foretells the winner.
    return { gap: mean(diff), err: se(diff), win: mean(win), winErr: se(win), tie: corr(both.map((r) => r.gain), both.map((r) => r.win)), arms: arms.map((x) => ({ names: x.names, what: x.what, gain: mean(x.runs.map((r) => r.gain)), err: se(x.runs.map((r) => r.gain)), ...(x.runs[0].win === undefined ? {} : { win: 100 * mean(x.runs.map((r) => r.win)) }) })) };
  });
} else {
  const a = args(process.argv.slice(2)), dir = fileURLToPath(new URL(`./rounds/${a._[0]}/`, import.meta.url)), runs = Number(a.runs ?? 240);
  const games = readdirSync(dir).filter((g) => existsSync(`${dir}${g}/game.json`)).map((g) => ({ g, t: JSON.parse(readFileSync(`${dir}${g}/game.json`, "utf8")) }));
  const variants = new Set(games.map((x) => x.t.variant));
  if (variants.size > 1) throw new Error("One round, one set of rules.");
  const jobs = games.flatMap(({ g, t }) => t.ledger.filter((e) => e.bets).map((e) => ({ g, save: t.save, e, runs })));
  const got = await spread(import.meta.url, { variant: [...variants][0] }, jobs);
  const all = jobs.map((j, i) => { const { answer, altAnswer, beat, ...e } = j.e; return { game: j.g, ...e, measured: got[i] }; });
  writeFileSync(`${dir}judged.json`, JSON.stringify(all, null, 1));

  const sure = (e) => Math.abs(e.measured.gap) > 2 * e.measured.err;
  /** Which way the pick clearly went, by lead now and by victory: 1, -1, or 0 when it cannot be told. */
  const now = (e) => (sure(e) ? Math.sign(e.measured.gap) : 0), end = (e) => (Math.abs(e.measured.win) > 2 * e.measured.winErr ? Math.sign(e.measured.win) : 0);
  /** Both count. They only cancel when they clearly disagree. */
  const verdict = (e) => (now(e) * end(e) < 0 ? "split" : now(e) + end(e) > 0 ? "better" : now(e) + end(e) < 0 ? "worse" : "unclear"), is = (l, v) => l.filter((e) => verdict(e) === v).length;
  const n1 = (x) => (x > 0 ? "+" : "") + x.toFixed(1), pc = (n, d) => `${n}/${d}${d ? ` (${Math.round((100 * n) / d)}%)` : ""}`;
  const line = (e) => `  ${e.game}.${e.player} t${e.turn} #${e.d} ${e.kind}${e.probe ? " EXPERIMENT" : ""}: ${e.pick.join("+")} over ${e.alt.join("+")}. Expected ${n1(e.gap)}, measured ${n1(e.measured.gap)} ±${e.measured.err.toFixed(1)} VP and ${n1(e.measured.win)} ±${e.measured.winErr.toFixed(1)} points of win chance${e.win === undefined ? "" : ` (expected ${n1(e.win)})`}. ${e.why}`;
  const honest = all.filter((e) => !e.probe), probes = all.filter((e) => e.probe), out = (s) => console.log(s);
  out(`${all.length} reasoned decisions, ${probes.length} of them experiments\n`);
  for (const [name, l] of [["FIRST CHOICES", honest], ["EXPERIMENTS", probes]]) {
    out(`${name} against the alternative, by lead and victory together: better ${pc(is(l, "better"), l.length)}, worse ${pc(is(l, "worse"), l.length)}, now against later ${pc(is(l, "split"), l.length)}, the rest cannot be told`);
    for (const [what, f] of [["by lead after six turns", now], ["by victory", end]]) out(`  ${what}: better ${pc(l.filter((e) => f(e) > 0).length, l.length)}, worse ${pc(l.filter((e) => f(e) < 0).length, l.length)}`);
  }
  out(`LEAD AGAINST VICTORY: within one decision's replays, the lead six turns on goes with winning at r = ${mean(all.filter((e) => e.measured.tie).map((e) => e.measured.tie)).toFixed(2)}; between decisions, the gap in lead goes with the gap in win chance at r = ${corr(all.map((e) => e.measured.gap), all.map((e) => e.measured.win)).toFixed(2)}`);
  for (const era of [1, 2]) { const x = all.filter((e) => e.era === era); if (x.length) out(`  ${era === 1 ? "Dawn" : "Dusk"}: ${mean(x.filter((e) => e.measured.tie).map((e) => e.measured.tie)).toFixed(2)} and ${corr(x.map((e) => e.measured.gap), x.map((e) => e.measured.win)).toFixed(2)} (${x.length})`); }
  out(`GAP size: expected ${mean(all.map((e) => Math.abs(e.gap))).toFixed(1)}, measured ${mean(all.map((e) => Math.abs(e.measured.gap))).toFixed(1)}`);
  const bets = all.flatMap((e) => e.bets).filter((b) => b.held !== null);
  out(`BETS held ${pc(bets.filter((b) => b.held).length, bets.length)}, expected ${Math.round(100 * mean(bets.map((b) => b.p)))}%; Brier ${mean(bets.map((b) => (b.p - (b.held ? 1 : 0)) ** 2)).toFixed(3)} (0.25 is a coin)`);
  for (const on of [...new Set(bets.map((b) => b.on))]) { const x = bets.filter((b) => b.on === on); out(`  ${on}: held ${pc(x.filter((b) => b.held).length, x.length)}, expected ${Math.round(100 * mean(x.map((b) => b.p)))}%`); }
  out("\nBY KIND: expected gap, measured gap, spread between the best and worst option tried, and measured difference in win chance");
  for (const k of [...new Set(all.map((e) => e.kind))]) { const x = all.filter((e) => e.kind === k); out(`  ${k} (${x.length}): ${mean(x.map((e) => Math.abs(e.gap))).toFixed(1)}, ${mean(x.map((e) => Math.abs(e.measured.gap))).toFixed(1)}, ${mean(x.map((e) => { const g = e.measured.arms.map((m) => m.gain); return Math.max(...g) - Math.min(...g); })).toFixed(1)}, ${mean(x.map((e) => Math.abs(e.measured.win))).toFixed(1)} pts`); }
  out("\nFICTION against worth (pick's lead over the other options tried)");
  const worth = (e) => { const [p, ...rest] = e.measured.arms; return p.gain - mean(rest.map((r) => r.gain)); };
  for (let f = -2; f <= 2; f++) { const x = all.filter((e) => e.fiction === f); if (x.length) out(`  ${f}: worth ${n1(mean(x.map(worth)))} ±${se(x.map(worth)).toFixed(1)} (${x.length})`); }
  out("\nFURTHEST FROM EXPECTED");
  for (const e of [...all].filter(sure).sort((x, y) => Math.abs(y.gap - y.measured.gap) - Math.abs(x.gap - x.measured.gap)).slice(0, 14)) out(line(e));
  out("\nPAID NOW, COST THE GAME, or the other way round");
  const odd = all.filter((e) => verdict(e) === "split");
  for (const e of odd.sort((x, y) => Math.abs(y.measured.win) - Math.abs(x.measured.win)).slice(0, 10)) out(line(e));
  if (!odd.length) out("  none that is clear on both counts");
  out("\nMATTERED MOST TO WHO WON");
  for (const e of all.filter(end).sort((x, y) => Math.abs(y.measured.win) - Math.abs(x.measured.win)).slice(0, 10)) out(line(e));
  out("\nWHERE THE AI'S OWN CHOICE BEAT THE AGENT'S BY MOST");
  const ai = (e) => (e.measured.arms.find((m) => m.names.includes("keen"))?.gain ?? 0) - e.measured.arms[0].gain;
  for (const e of [...honest].sort((x, y) => ai(y) - ai(x)).slice(0, 5)) out(`  ${n1(ai(e))} ${e.game}.${e.player} #${e.d} ${e.kind}: ${e.pick.join("+")}; the AI would play ${e.measured.arms.find((m) => m.names.includes("keen")).what.join("+")}`);
}
