/** Names for things, the same everywhere. */
import { NAMES, type Biome, type IdolKind } from "../world/biomes";
import type { Agenda, State } from "../rules/types";

export const AGENDA: Record<Agenda, { name: string; short: string }> = {
  trade: { name: "Trade", short: "Gold and Regard with everyone else who trades" },
  steal: { name: "Steal", short: "Gold from neighbours. Sours Regard, and may start a war" },
  expand: { name: "Expand", short: "Pay gold to raise new land" },
  change: { name: "Change", short: "A permanent modifier" },
};
export const IDOL: Record<IdolKind, { name: string; pays: string }> = {
  battle: { name: "Battle", pays: "5 VP per war won" },
  affluence: { name: "Affluence", pays: "2 VP per gold gained" },
  sprawl: { name: "Sprawl", pays: "5 VP per land gained" },
};
export const ERA = { 1: "Dawn", 2: "Dusk" } as const;
export const STEP = { restrain: "Restrain", shape: "Shape", adapt: "Adapt", eject: "Eject" } as const;
export const people = (s: State, b: Biome) => `${NAMES[b]} ${s.factions[b].race}`;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");
export const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
