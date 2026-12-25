/** The game's own rules, bundled from source for Node. A variant patches them in memory. */
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { rolldown } from "rolldown";

const src = fileURLToPath(new URL("../src/", import.meta.url)).replaceAll("\\", "/");
const PARTS = ["rules/game", "rules/ai", "rules/board", "rules/cards", "rules/types", "world/biomes", "world/hex", "world/noise", "game/tell", "game/names"];

/** A variant file exports `edits: [file under src, exact old text, new text][]`. An edit must match exactly once. */
export async function load(variant) {
  let edits = [];
  if (variant) {
    const f = new URL(`./variants/${variant}.mjs`, import.meta.url);
    if (!existsSync(f)) throw new Error(`No variant called ${variant}`);
    edits = (await import(pathToFileURL(fileURLToPath(f)).href)).edits;
  }
  const used = new Set();
  const bundle = await rolldown({
    input: "lab", logLevel: "silent",
    plugins: [{
      name: "lab",
      resolveId: (id) => (id === "lab" ? "\0lab" : null),
      load: (id) => (id === "\0lab" ? PARTS.map((p) => `export * from "${src}${p}.ts";`).join("\n") : null),
      transform(code, id) {
        const file = id.replaceAll("\\", "/");
        let out = code.replaceAll("\r\n", "\n");
        edits.forEach(([f, from, to], i) => {
          if (file !== src + f) return;
          if (out.split(from).length !== 2) throw new Error(`Variant ${variant}, edit ${i + 1}: text must occur once in ${f}`);
          out = out.replace(from, () => to);
          used.add(i);
        });
        return edits.length ? out : null;
      },
    }],
  });
  const { output } = await bundle.generate({ format: "esm" });
  await bundle.close();
  if (used.size !== edits.length) throw new Error(`Variant ${variant}: some edits name files the rules do not use`);
  return import("data:text/javascript;base64," + Buffer.from(output[0].code).toString("base64"));
}

/** No real game lasts this long. */
export const ENDLESS = 150;

/** Drops the copy of the world kept after every beat; three times faster. `tape`, if set on a game, collects the events. */
export function lean(R) {
  R.Game.prototype.beat = function (kind) {
    if (!this.events.length) return;
    for (const b of R.BIOMES) { const f = this.state.factions[b]; f.queued = f.queue.length; }
    if (this.tape) {
      const s = this.state, look = kind === "turn" || kind === "score";
      this.tape.push({ turn: s.turn, era: s.era, kind, events: this.events, vp: s.players.map((p) => p.vp), ...(look ? { peoples: Object.fromEntries(R.BIOMES.map((b) => [b, { power: R.power(s, b), idols: R.idolsIn(s, b).length, guide: s.factions[b].guide, worship: s.factions[b].worship }])) } : {}) });
    }
    this.events = [];
  };
  // The same opening is replayed hundreds of times. While `memo` is set, the AI's answers in it are remembered, and the dice it used are skipped.
  // Some games never end by themselves. Give up on those, without a winner.
  const scoring = R.Game.prototype.scoring;
  R.Game.prototype.scoring = function* () { yield* scoring.call(this); if (this.state.turn >= ENDLESS) this.state.winners ??= []; };
  R.Game.prototype.memo = null;
  R.Game.prototype.run = function () {
    for (;;) {
      for (const d of this.pending) if (!this.answers.has(d.id) && (this.lapse || this.state.players[d.player].ai)) {
        const known = this.memo?.get(d.id);
        if (known) { for (let i = known.dice; i > 0; i--) this.rnd(); this.answers.set(d.id, known.answer); continue; }
        let dice = 0;
        const answer = R.decide(R.censor(this.state), d, this.lapse ? "calm" : (this.setup.seats[d.player].ai ?? "keen"), () => { dice++; return this.rnd(); });
        this.memo?.set(d.id, { answer, dice });
        this.answers.set(d.id, answer);
      }
      if (this.pending.some((d) => !this.answers.has(d.id))) return;
      const step = this.flow.next();
      if (step.done) { this.pending = []; return; }
      this.pending = step.value;
    }
  };
  return R;
}

/** VP ahead of the average of the others. */
export const lead = (s, me) => {
  const rest = s.players.filter((p) => p.id !== me);
  return s.players[me].vp - rest.reduce((n, p) => n + p.vp, 0) / rest.length;
};
export const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const se = (a) => { const m = mean(a); return Math.sqrt(a.reduce((n, x) => n + (x - m) ** 2, 0) / Math.max(1, a.length - 1) / (a.length || 1)); };
/** How closely two lists move together, -1 to 1. */
export const corr = (a, b) => { const p = mean(a), q = mean(b); let n = 0, x = 0, y = 0; a.forEach((v, i) => { n += (v - p) * (b[i] - q); x += (v - p) ** 2; y += (b[i] - q) ** 2; }); return x && y ? n / Math.sqrt(x * y) : 0; };
/** The computer players at a table: `keen` plays to win, `calm` is gentle, `mixed` seats both in turn. */
export const strength = (ai, i) => { if (!["keen", "calm", "mixed"].includes(ai)) throw new Error("--ai is keen, calm or mixed"); return ai === "mixed" ? (i % 2 ? "keen" : "calm") : ai; };
export const args = (list) => {
  const out = { _: [] };
  for (let i = 0; i < list.length; i++) if (list[i].startsWith("--")) out[list[i].slice(2)] = list[i + 1]?.startsWith("--") || list[i + 1] === undefined ? true : list[++i]; else out._.push(list[i]);
  return out;
};
