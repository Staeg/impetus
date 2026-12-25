/** Rewinds a game to one decision and plays it on from there, as often as wanted. */
import { lead } from "./engine.mjs";

export const AHEAD = 6;

/** Finds a decision in a finished save: the answers given before that step, and what was on offer. */
export function rewind(R, save, id) {
  const g = new R.Game(save.setup);
  for (let k = 0; ; k++) {
    const d = g.pending.find((p) => p.id === id);
    if (d) return { setup: save.setup, before: save.log.slice(0, k), d, state: R.censor(g.state) };
    const e = save.log[k];
    if (!e) throw new Error(`Decision ${id} is not in this game`);
    g.answer(e.player, e.decision, e.answer);
  }
}

/** Plays on after `answer`. The AI takes every seat, the dice are new, and what was secret is dealt again.
 *  The same `seed` gives every option the same luck to begin with, which makes differences sharper. */
export function branch(R, at, answer, seed, toEnd = false) {
  R.Game.prototype.memo = at.memo ??= new Map();
  const g = new R.Game(at.setup), me = at.d.player;
  for (const e of at.before) g.answer(e.player, e.decision, e.answer);
  R.Game.prototype.memo = null;
  const turn = g.state.turn, was = lead(g.state, me);
  g.rnd = R.rng(seed);
  for (const b of R.BIOMES) { const f = g.state.factions[b]; f.queue = g.shuffle(f.queue); }
  for (const p of g.state.players) p.ai = true;
  let then = null;
  const scoring = g.scoring;
  if (!toEnd) {
    // Stop the clock once the horizon is reached.
    g.scoring = function* () { yield* scoring.call(this); if (this.state.turn >= turn + AHEAD - 1) { then ??= lead(this.state, me); this.state.winners ??= []; } };
  } else g.scoring = function* () { yield* scoring.call(this); if (this.state.turn >= turn + AHEAD - 1) then ??= lead(this.state, me); };
  const err = g.answer(me, at.d.id, answer);
  if (err) throw new Error(err);
  const w = g.state.winners;
  return { gain: (then ?? lead(g.state, me)) - was, ...(toEnd ? { end: lead(g.state, me), win: w.includes(me) ? 1 / w.length : 0 } : {}) };
}
