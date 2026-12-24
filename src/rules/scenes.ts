/** Prepared situations: one rule each, played with the real rules. The codex opens them. */
import type { Biome, IdolKind } from "../world/biomes";
import { BIOMES } from "../world/biomes";
import type { Hex } from "../world/hex";
import { key } from "../world/hex";
import { border, landsOf, near, touching } from "./board";
import type { Agenda, State } from "./types";

export interface Scene { title: string; task: string; lesson: string; seed: number; patch: (s: State) => void }
const all = (a: Agenda): Agenda[] => [a, a, a, a];
const lead = (s: State, player: number, f: Biome, influence = 3) => { s.players[player].guiding = f; s.players[player].influence = influence; s.factions[f].guide = player; s.factions[f].worship = player; };
const idol = (s: State, owner: number, kind: IdolKind, hex: Hex) => { s.idols.push({ owner, kind, hex }); };
const quiet = (s: State, a: Agenda = "change") => { for (const b of BIOMES) s.factions[b].pool = all(a); };
const open = (s: State, f: Biome) => near(landsOf(s, f)[0]).filter((h) => !s.owner[key(...h)] && (h[0] || h[1]))[0];
const regard = (s: State, a: Biome, b: Biome, n: number) => { s.factions[a].regard[b] = s.factions[b].regard[a] = n; };

export const SCENES: Record<string, Scene> = {
  contested: {
    title: "Contested", seed: 3, task: "Catherine is about to reach for the Jungle. You both have a bond with it: yours is with its land, hers with its people. Reach for the Jungle too.",
    lesson: "Affinity with the land beats affinity with the people. Had you both shared the same bond, neither would have won, and both would be barred from it for a turn.",
    patch: (s) => {
      quiet(s, "trade");
      s.players[0].biome = "jungle"; s.players[1].biome = "sand"; s.players[1].race = s.factions.jungle.race; s.players[0].race = s.factions.river.race;
      s.players[1].barred = BIOMES.filter((b) => b !== "jungle");
    },
  },
  worship: {
    title: "Winning Worship", seed: 5, task: "The Sand worship Catherine, who has one idol on their land. You have two there. Guide the Sand.",
    lesson: "With at least as many idols on their land, you took over their Worship as you arrived. You keep it after you leave, and every idol there now pays you, Catherine's too.",
    patch: (s) => { quiet(s, "trade"); s.factions.sand.worship = 1; const h = landsOf(s, "sand")[0]; idol(s, 1, "affluence", h); idol(s, 0, "affluence", h); idol(s, 0, "sprawl", h); s.players[1].barred = ["sand"]; },
  },
  trade: {
    title: "Trade", seed: 8, task: "You guide the River, and an idol of Affluence stands on their land. Everyone else will trade this turn. Trade with them.",
    lesson: "You earned 1 gold, 2 more for each other trader because of the River's Trade modifier, and as much Regard with each. Affluence paid 2 VP for every gold.",
    patch: (s) => { quiet(s, "trade"); s.factions.river.pool = ["trade", "steal", "expand", "change"]; lead(s, 0, "river"); idol(s, 0, "affluence", landsOf(s, "river")[0]); lead(s, 1, "sand", 0); s.factions.sand.pool = all("trade"); },
  },
  expand: {
    title: "Expand", seed: 11, task: "You guide the Plains, who have 3 gold. Your idol of Sprawl waits in the void beside them. Expand, and raise land beneath it.",
    lesson: "Land rose for gold equal to the Plains' Power, less their Expand modifiers. The idol woke on it at once and paid 5 VP for the land gained.",
    patch: (s) => { quiet(s); s.factions.plains.pool = ["trade", "steal", "expand", "change"]; s.factions.plains.gold = 3; lead(s, 0, "plains"); idol(s, 0, "sprawl", open(s, "plains")); },
  },
  war: {
    title: "War", seed: 14, task: "You guide the Mesa. A neighbour already dislikes them, and your idol of Battle stands on their land. Steal, and war will follow. Then name the winner and take the spoils.",
    lesson: "Stealing pushed Regard to −2 or lower, so war broke out. As the only guide involved you chose who won, and Battle paid 5 VP for the victory.",
    patch: (s) => { quiet(s); s.factions.mesa.pool = ["trade", "steal", "expand", "change"]; lead(s, 0, "mesa"); idol(s, 0, "battle", landsOf(s, "mesa")[0]); regard(s, "mesa", touching(s, "mesa")[0], -1); s.factions[touching(s, "mesa")[0]].gold = 4; s.factions.mesa.gold = 2; },
  },
  battle: {
    title: "Battle in Dusk", seed: 17, task: "In Dusk, wars are fought a turn after they break out. The Mountain, whom you guide, already face a neighbour across the chasm. Choose your card, then lend your die to a side.",
    lesson: "Each side rolled a die and added its Power, and yours added one more. You may support either side, even against your own people.",
    patch: (s) => {
      quiet(s, "trade"); s.era = 2; s.goal = 200; lead(s, 0, "mountain", 2);
      const f = s.factions.mountain, foe = touching(s, "mountain")[0];
      f.step = "shape"; f.restrained = "steal"; f.queue = ["trade", "change", "expand"]; f.queued = 3;
      idol(s, 0, "battle", landsOf(s, "mountain")[0]); regard(s, "mountain", foe, -3);
      s.wars.push({ id: 1, a: "mountain", b: foe, declared: 1, ground: border(s, "mountain", foe)[0] });
    },
  },
};
