/** A table agents can sit at. Each sees only what a player in that seat sees, and keeps a ledger of bets.
 *  new <round>/<game> [--seats 4] [--eras both] [--seed 1] [--goal 100] [--ai keen|calm|mixed] [--experiments off] [--variant x]
 *  look <round>/<game> <seat>          waits for your next decision
 *  act <round>/<game> <seat> < json    answers it, then looks again
 *  debrief <round>/<game> <seat> < text */
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { args, load, strength } from "./engine.mjs";

const a = args(process.argv.slice(2)), [cmd, where, seatText] = a._, seat = Number(seatText);
if (!/^[\w-]+\/[\w-]+$/.test(where ?? "")) stop("Name a table as <round>/<game>.");
const dir = fileURLToPath(new URL(`./rounds/${where}/`, import.meta.url)), file = dir + "game.json", lock = dir + "lock";
const PEOPLE = ["Ash", "Birch", "Cedar", "Dune", "Elm"], AGENTS = 2;
const WAIT = 100_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function stop(m) { console.log(`REFUSED: ${m}`); process.exit(1); }
const read = () => JSON.parse(readFileSync(file, "utf8"));
/** Windows refuses to replace a file while the other player reads it, so try again. */
const write = (t) => {
  writeFileSync(file + "~", JSON.stringify(t, null, 1));
  for (let i = 0; ; i++) try { renameSync(file + "~", file); return; } catch (e) { if (i > 100) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); }
};
/** Two agents write to one file: one at a time. */
async function alone(fn) {
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 200) stop("The table is locked. Try again."); await sleep(50); } }
  // A refusal ends the process on the spot, so the lock is let go on exit too.
  const free = () => rmdirSync(lock);
  process.once("exit", free);
  try { return fn(); } finally { process.off("exit", free); free(); }
}

if (cmd === "new") {
  if (existsSync(file)) stop("That table exists.");
  const n = Number(a.seats ?? 4);
  const setup = { seed: Number(a.seed ?? 1), goal: Number(a.goal ?? 100), eras: a.eras ?? "both", seats: PEOPLE.slice(0, n).map((name, i) => (i < AGENTS ? { name } : { name, ai: strength(a.ai ?? "keen", i) })) };
  mkdirSync(dir, { recursive: true });
  const R = await load(a.variant), g = new R.Game(setup);
  write({ variant: a.variant ?? null, experiments: a.experiments !== "off", save: g.save(), seen: [0, 0], ledger: [], debriefs: {} });
  console.log(`${where}: ${n} seats, ${setup.eras}`);
  process.exit();
}
if (!existsSync(file)) stop("No such table.");
if (!(seat >= 0 && seat < AGENTS)) stop(`Seat 0 or ${AGENTS - 1}.`);
const R = await load(read().variant);
const { AGENDAS, BIOMES, NAMES } = R;

// --- words ---------------------------------------------------------------------
const at = (h) => h.join(",");
const label = (o) => o.swell ? "swell" : o.agenda ? (o.hex ? `${o.agenda} ${at(o.hex)}` : o.agenda) : o.hex ? at(o.hex) : o.ground ? `${at(o.ground.a)}/${at(o.ground.b)}` : o.faction ?? o.idol ?? o.card ?? o.mod;
/** Decisions that must come with a hypothesis. */
const weighty = (s, d) => d.parts.some((p) => p.options.length > 1) && (["vagrant", "winner", "support", "spoils", "restrain", "shape", "adapt", "eject", "respawn"].includes(d.kind) || (d.kind === "agenda" && s.players[d.player].influence === 3));
/** About one reasoned decision in five is an experiment: the player must choose what they think is worse. Dice, not players, pick which. */
const probe = (t, s, d) => { if (t.experiments === false || !weighty(s, d)) return false; const r = R.rng(t.save.setup.seed * 7919 + d.id * 104729 + d.player * 31); r(); return r() < 0.2; };

function board(s) {
  const rows = [];
  for (let r = -4; r <= 4; r++) {
    const cells = [];
    for (let q = Math.max(-4, -r - 4); q <= Math.min(4, -r + 4); q++) {
      const o = s.owner[R.key(q, r)], n = R.idolsOn(s, [q, r]).length;
      cells.push((o ? NAMES[o].slice(0, 2) : "..") + (n ? (n > 1 ? n : "*") : " "));
    }
    rows.push(`r=${String(r).padStart(2)} q=${String(Math.max(-4, -r - 4)).padStart(2)}.. ${"  ".repeat(Math.abs(r))}${cells.join(" ")}`);
  }
  return rows.join("\n");
}
const beside = (s, h) => [...new Set(R.near(h).map((n) => s.owner[R.key(...n)]).filter(Boolean))];
const idolWords = (s, list) => list.map((i) => `${s.players[i.owner].name}'s ${i.kind}`).join(", ");

function situation(s, me) {
  const who = (n) => (n === null ? "nobody" : n === me ? "YOU" : s.players[n].name), out = [];
  out.push(`TURN ${s.turn} · ${s.era === 1 ? "DAWN (era 1)" : "DUSK (era 2)"} · goal ${s.goal} VP`);
  for (const p of s.players) out.push(`  ${p.id === me ? `YOU (${p.name})` : p.name}: ${p.vp} VP, ${p.guiding ? `guiding ${p.guiding}, influence ${p.influence}` : "vagrant"}; affinity ${p.biome} land, ${p.race} people${p.barred.length ? `; barred from ${p.barred}` : ""}${p.adapts.length ? `; adapts: ${p.adapts.join(", ")}` : ""}${p.ai ? " [game AI]" : ""}`);
  out.push("PEOPLES (mods: trade/steal/expand)");
  for (const b of BIOMES) {
    const f = s.factions[b], near = R.touching(s, b);
    out.push(`  ${b} (${f.race}): gold ${f.gold}, power ${R.power(s, b)}, expand costs ${R.cost(s, b)}, mods ${f.mods.trade}/${f.mods.steal}/${f.mods.expand}, pool ${f.pool.join("+")}, guide ${who(f.guide)}, worships ${who(f.worship)}; idols on land: ${idolWords(s, R.idolsIn(s, b)) || "none"}; touches ${near.map((o) => `${o}(${R.signed(f.regard[o])})`).join(" ") || "nobody"}${f.shapes.length ? `; shapes: ${f.shapes.join(", ")}` : ""}${f.step ? `; step ${f.step}, will not ${f.restrained}, ${f.queued} agendas to come` : ""}`);
  }
  const waiting = s.idols.filter((i) => !s.owner[R.key(...i.hex)]);
  out.push(`IDOLS STILL IN THE VOID: ${waiting.map((i) => `${who(i.owner)} ${i.kind} at ${at(i.hex)} (beside ${beside(s, i.hex).join(", ") || "no land"})`).join("; ") || "none"}`);
  for (const w of s.wars) out.push(`WAR ${w.a} against ${w.b}, declared turn ${w.declared}${w.ground ? `, fought at ${at(w.ground.a)}/${at(w.ground.b)}` : ""}`);
  return out.join("\n") + "\nMAP (first two letters of the owner, * = an idol, neighbours of q,r: q±1,r  q,r±1  q+1,r-1  q-1,r+1)\n" + board(s);
}
function choice(s, d) {
  const out = [`DECISION ${d.id}: ${d.kind.toUpperCase()}${d.faction ? ` for ${d.faction}` : ""}${d.war ? ` (war ${d.war.a} against ${d.war.b})` : ""}`];
  if (d.kind === "restrain") out.push("  Name the agenda this people will NOT play. The others follow in a secret order.");
  if (d.kind === "winner") out.push("  You alone decide who wins.");
  d.parts.forEach((p, i) => {
    const words = p.options.map((o) => {
      if (o.card) return `${o.card}: ${(R.SHAPES[o.card] ?? R.ADAPTS[o.card])[1]}`;
      if (o.hex) { const own = s.owner[R.key(...o.hex)], b = beside(s, o.hex), n = R.idolsOn(s, o.hex); return b.length || n.length ? `${label(o)}${own ? ` (${own}'s land)` : ""} beside ${b.join(", ") || "no land"}${n.length ? `, holds ${idolWords(s, n)}` : ""}` : null; }
      return label(o);
    });
    const plain = words.filter((w) => w === null).length;
    out.push(`  part ${i + 1}, ${p.id}: ${words.filter(Boolean).join(" | ")}${plain ? ` | or any of ${plain} empty places touching no land` : ""}`);
  });
  return out.join("\n");
}

// --- bets ------------------------------------------------------------------------
const PLAYER = ["vp", "lead"], PEOPLES = ["gold", "lands", "wars", "worship"];
/** What a bet's quantity came to, by the end of turn `until`. */
function measure(g, bet, from, until) {
  const past = g.beats.slice(from).filter((b) => b.turn <= until), last = (past.at(-1) ?? g.beats[from - 1]).after, was = g.beats[from - 1].after;
  if (PLAYER.includes(bet.on)) {
    const n = (s) => { const v = s.players[bet.who].vp; return bet.on === "vp" ? v : v - Math.max(...s.players.filter((p) => p.id !== bet.who).map((p) => p.vp)); };
    return n(last) - n(was);
  }
  if (bet.on === "worship") return last.factions[bet.who].worship === bet.of ? 1 : 0;
  const ev = past.flatMap((b) => b.events).filter((e) => (bet.on === "wars" ? e.t === "war" && e.winner === bet.who : bet.on === "lands" ? e.t === "expand" && e.faction === bet.who : ["trade", "steal", "failed"].includes(e.t) && e.faction === bet.who));
  return bet.on === "gold" ? ev.reduce((n, e) => n + e.gold, 0) : ev.length;
}
function readBet(s, b, turn, me) {
  if (!b || ![...PLAYER, ...PEOPLES].includes(b.on)) stop(`A bet's "on" is one of ${[...PLAYER, ...PEOPLES].join(", ")}.`);
  const people = PEOPLES.includes(b.on), named = s.players.findIndex((p) => p.name === b.who);
  const who = people ? b.who ?? s.players[me].guiding : b.who === undefined || b.who === "me" ? me : named;
  if (people ? !BIOMES.includes(who) : who < 0) stop(`Bet on "${b.on}" needs "who": ${people ? BIOMES.join(", ") : `me, ${s.players.map((p) => p.name).join(", ")}`}.`);
  if (!Number.isInteger(b.turns) || b.turns < 1 || b.turns > 8) stop('A bet needs "turns": 1 to 8 (1 = by the end of this turn).');
  if (typeof b.min !== "number" && typeof b.max !== "number") stop('A bet needs "min", "max" or both.');
  if (!(b.p > 0 && b.p < 1)) stop('A bet needs "p", your chance of being right, between 0 and 1.');
  return { on: b.on, who, ...(b.on === "worship" ? { of: b.of === undefined || b.of === "me" ? me : s.players.findIndex((p) => p.name === b.of) } : {}), min: b.min ?? null, max: b.max ?? null, p: b.p, due: turn + b.turns - 1, got: null, held: null };
}
function settle(t, g) {
  for (const e of t.ledger) for (const b of e.bets ?? []) if (b.held === null && (g.state.turn > b.due || g.state.winners)) {
    b.got = measure(g, b, e.beat, b.due);
    b.held = (b.min === null || b.got >= b.min) && (b.max === null || b.got <= b.max);
  }
}
const unjudged = (t) => t.ledger.filter((e) => e.player === seat && e.bets && !e.verdict && e.bets.every((b) => b.held !== null));

async function look() {
  const end = Date.now() + WAIT;
  for (let was = null; ; await sleep(400)) {
    const text = readFileSync(file, "utf8");
    if (text === was) { if (Date.now() > end) { console.log("STILL WAITING for the other players. Run look again."); return; } continue; }
    was = text;
    const t = JSON.parse(text), g = R.Game.load(t.save), over = !!g.state.winners;
    const d = g.owed(seat)[0];
    if (!d && !over) continue;
    const v = R.view(g, seat, t.seen[seat]), news = [];
    for (const b of v.beats) { const l = R.tellBeat(b, seat).map((x) => x.text); if (l.length) news.push(`  t${b.turn} ${b.kind}: ${l.join(" ")}`); }
    if (news.length) console.log(`SINCE YOU LAST LOOKED\n${news.join("\n")}\n`);
    await alone(() => { const x = read(); settle(x, g); x.seen[seat] = g.beats.length; write(x); });
    const due = unjudged(read());
    if (due.length) console.log(`BETS THAT FELL DUE: judge each in your next act, under "verdicts"\n${due.map((e) => `  ${e.d}${e.probe ? " (EXPERIMENT)" : ""}: you chose ${e.pick.join(" + ")} over ${e.alt.join(" + ")}. ${e.bets.map((b) => `${b.on} of ${s0(g.state, b.who)} ${b.min ?? ""}..${b.max ?? ""} at ${b.p}: came to ${b.got}, ${b.held ? "HELD" : "FAILED"}`).join("; ")}`).join("\n")}\n`);
    console.log(situation(v.state, seat));
    if (over) { console.log(`\nTHE GAME IS OVER. Won by ${g.state.winners.map((w) => g.state.players[w].name).join(" and ")}. Now run debrief (see your brief), with verdicts on any bets above.`); return; }
    console.log(`\n${choice(v.state, d)}`);
    console.log(probe(t, g.state, d) ? "\n>>> THIS IS AN EXPERIMENT. Choose something you believe is clearly WORSE but not absurd. Give your real first choice as alt, and a negative gap." : weighty(g.state, d) ? "\nThis decision needs a hypothesis." : "\nHypothesis optional: pick alone is enough.");
    return;
  }
}
const s0 = (s, who) => (typeof who === "number" ? s.players[who].name : who);
function find(d, pick, what) {
  if (!Array.isArray(pick) || pick.length !== d.parts.length) stop(`${what} needs ${d.parts.length} part(s): ${d.parts.map((p) => p.id).join(", ")}.`);
  return pick.map((x, i) => { const n = d.parts[i].options.findIndex((o) => label(o).toLowerCase() === String(x).trim().toLowerCase()); if (n < 0) stop(`${what}, part ${i + 1}: "${x}" is not on offer.`); return n; });
}
function verdicts(t, list) {
  for (const v of list ?? []) {
    const e = t.ledger.find((x) => x.player === seat && x.d === v.d && x.bets);
    if (!e) stop(`No bets under decision ${v.d}.`);
    if (typeof v.lesson !== "string" || !(v.surprise >= 0 && v.surprise <= 3)) stop('A verdict is {"d", "right": true/false (was the decision good, whatever the luck?), "surprise": 0-3, "lesson"}.');
    e.verdict = { right: !!v.right, surprise: v.surprise, lesson: v.lesson };
  }
  const left = unjudged(t);
  if (left.length) stop(`Judge these first: ${left.map((e) => e.d).join(", ")}.`);
}

const input = () => readFileSync(0, "utf8");
if (cmd === "act") {
  let j;
  try { j = JSON.parse(input()); } catch (e) { stop(`That is not JSON: ${e.message}`); }
  await alone(() => {
    const t = read(), g = R.Game.load(t.save), d = g.owed(seat)[0];
    if (!d) stop("You have nothing to decide.");
    if (j.d !== d.id) stop(`The open decision is ${d.id}.`);
    verdicts(t, j.verdicts);
    const s = g.state, pick = find(d, j.pick, "pick"), test = probe(t, s, d), need = weighty(s, d);
    const entry = { d: d.id, player: seat, turn: s.turn, era: s.era, kind: d.kind, faction: d.faction ?? null, beat: g.beats.length, probe: test, pick: d.parts.map((p, i) => label(p.options[pick[i]])), answer: pick };
    if (need || j.bets) {
      if (!j.alt) stop('A hypothesis needs "alt": the option you compare with.');
      const alt = find(d, j.alt, "alt");
      if (String(alt) === String(pick)) stop("alt must differ from pick.");
      if (typeof j.gap !== "number") stop('"gap": how much more VP lead your pick gives than alt, six turns from now.');
      if (typeof j.win !== "number" || Math.abs(j.win) > 100) stop('"win": how many points of win chance your pick gains you over alt (0 if none, negative if it costs some).');
      if (test && j.gap >= 0) stop("This is an experiment: pick what you think is worse, with a negative gap.");
      if (!test && j.gap < 0 && j.win <= 0) stop("This is no experiment: pick what you think is best, now or for the whole game.");
      if (!Number.isInteger(j.fiction) || Math.abs(j.fiction) > 2) stop('"fiction": -2 to 2, how strong the pick looks from story and pictures alone.');
      if (typeof j.why !== "string" || j.why.length < 20) stop('"why": your reasoning.');
      if (!Array.isArray(j.bets) || !j.bets.length) stop('At least one bet in "bets".');
      Object.assign(entry, { alt: d.parts.map((p, i) => label(p.options[alt[i]])), altAnswer: alt, gap: j.gap, win: j.win, fiction: j.fiction, why: j.why, bets: j.bets.map((b) => readBet(s, b, s.turn, seat)) });
    }
    const err = g.answer(seat, d.id, pick);
    if (err) stop(err);
    t.save = g.save();
    t.ledger.push(entry);
    write(t);
  });
  await look();
} else if (cmd === "debrief") {
  let j;
  try { j = JSON.parse(input()); } catch (e) { stop(`That is not JSON: ${e.message}`); }
  await alone(() => { const t = read(); if (!R.Game.load(t.save).state.winners) stop("The game is not over."); verdicts(t, j.verdicts); delete j.verdicts; t.debriefs[seat] = j; write(t); });
  console.log("Thank you. You are done.");
} else if (cmd === "look") await look();
else stop("new, look, act or debrief.");
