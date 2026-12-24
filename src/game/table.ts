/** Where a player sits. Solo, hosting and visiting all look the same from here: views come in, answers go out. */
import type { View } from "../rules/game";
import type { Save } from "../rules/game";
import type { Answer, Setup } from "../rules/types";

export interface Table {
  readonly seat: number;
  readonly mode: "solo" | "host" | "guest";
  /** Joined partway: show where the game stands instead of playing it from the start. */
  resumed: boolean;
  /** The lesson or prepared situation being played. */
  scene?: string;
  onView: (v: View) => void;
  answer(decision: number, answer: Answer): Promise<string | null>;
  close(): void;
}

export type ToRules =
  | { kind: "start"; setup: Setup; seats: number[] }
  | { kind: "load"; save: Save; seats: number[] }
  | { kind: "answer"; ask: number; player: number; decision: number; answer: Answer }
  | { kind: "ai"; player: number }
  /** Send this seat everything from the start again. */
  | { kind: "again"; seat: number }
  /** Nobody sits here for now. */
  | { kind: "drop"; seat: number };
export type FromRules =
  | { kind: "views"; views: View[]; save: Save; over: boolean }
  | { kind: "answered"; ask: number; error: string | null }
  | { kind: "failed"; message: string };

/** The rules, running in their own thread. */
export class Rules {
  private worker = new Worker(new URL("./rules.worker.ts", import.meta.url), { type: "module" });
  private asks = new Map<number, (e: string | null) => void>();
  private next = 1;
  onViews: (views: View[], save: Save, over: boolean) => void = () => {};
  onFail: (message: string) => void = () => {};
  constructor() {
    this.worker.onmessage = (e: MessageEvent<FromRules>) => {
      const m = e.data;
      if (m.kind === "views") this.onViews(m.views, m.save, m.over);
      else if (m.kind === "answered") { this.asks.get(m.ask)?.(m.error); this.asks.delete(m.ask); }
      else this.onFail(m.message);
    };
    this.worker.onerror = (e) => this.onFail(e.message);
  }
  send(m: ToRules) { this.worker.postMessage(m); }
  answer(player: number, decision: number, answer: Answer) {
    const ask = this.next++;
    return new Promise<string | null>((r) => { this.asks.set(ask, r); this.send({ kind: "answer", ask, player, decision, answer }); });
  }
  stop() { this.worker.terminate(); }
}

/** One person and the AI, on this computer. */
export function solo(rules: Rules, how: { setup: Setup } | { save: Save }, keep: (s: Save, over: boolean) => void): Table {
  const table: Table = { seat: 0, mode: "solo", resumed: "save" in how, scene: "setup" in how ? how.setup.scene : undefined, onView: () => {}, answer: (d, a) => rules.answer(0, d, a), close: () => { rules.onViews = () => {}; rules.stop(); } };
  rules.onViews = (views, save, over) => { keep(save, over); for (const v of views) table.onView(v); };
  rules.send("setup" in how ? { kind: "start", setup: how.setup, seats: [0] } : { kind: "load", save: how.save, seats: [0] });
  return table;
}
