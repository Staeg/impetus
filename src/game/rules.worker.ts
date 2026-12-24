/** Runs the rules and the computer players, so they can never drop a frame. */
import { Game, view } from "../rules/game";
import type { FromRules, ToRules } from "./table";

let game: Game | null = null;
const sent = new Map<number, number>();
const post = (m: FromRules) => self.postMessage(m);

function publish(only?: number) {
  if (!game) return;
  const g = game;
  const views = [...sent.keys()].filter((s) => only === undefined || s === only).map((seat) => {
    const v = view(g, seat, sent.get(seat));
    sent.set(seat, g.beats.length);
    return v;
  });
  post({ kind: "views", views, save: g.save(), over: !!g.state.winners });
}

self.onmessage = (e: MessageEvent<ToRules>) => {
  const m = e.data;
  try {
    if (m.kind === "start" || m.kind === "load") {
      game = m.kind === "start" ? new Game(m.setup) : Game.load(m.save);
      sent.clear();
      for (const s of m.seats) sent.set(s, 0);
      publish();
    } else if (m.kind === "answer") {
      const error = game!.answer(m.player, m.decision, m.answer);
      post({ kind: "answered", ask: m.ask, error });
      if (!error) publish();
    } else if (m.kind === "ai") { game!.handToAi(m.player); publish(); }
    else if (m.kind === "drop") sent.delete(m.seat);
    else if (m.kind === "again") { sent.set(m.seat, 0); publish(m.seat); }
  } catch (err) { post({ kind: "failed", message: err instanceof Error ? err.message : String(err) }); }
};
