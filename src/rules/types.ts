/** The vocabulary of the game. Everything here is plain data. */
import type { Biome, IdolKind } from "../world/biomes";
import type { Hex } from "../world/hex";

export const AGENDAS = ["trade", "steal", "expand", "change"] as const;
export type Agenda = (typeof AGENDAS)[number];
export const MODS = ["trade", "steal", "expand"] as const;
export type Mod = (typeof MODS)[number];
export const RACES = ["Elves", "Orcs", "Fae", "Dwarves", "Goblins", "Elementals"] as const;
export type Race = (typeof RACES)[number];
export const IDOLS: readonly IdolKind[] = ["battle", "affluence", "sprawl"];
export const STEPS = ["restrain", "shape", "adapt", "eject"] as const;
export type Step = (typeof STEPS)[number];

export interface Seat { name: string; ai?: "calm" | "keen" }
export interface Setup { seed: number; seats: Seat[]; goal: number; eras: "both" | "dawn" | "dusk"; /** Shape of the land. Public, so never derived from the seed. */ look?: number; /** A prepared situation, for the codex. */ scene?: string }

export interface FactionState {
  id: Biome; race: Race; gold: number;
  pool: Agenda[];
  mods: Record<Mod, number>;
  regard: Record<Biome, number>;
  guide: number | null;
  worship: number | null;
  /** Era 2 guidance. */
  step: Step | null;
  restrained: Agenda | null;
  /** Secret order of the agendas still to come. Stripped from every view; `queued` is what players see. */
  queue: Agenda[];
  queued: number;
  shapes: string[];
  /** The agenda played this turn, once revealed. */
  played: Agenda | null;
  gained: { gold: number; lands: number; wars: number };
}
export interface PlayerState {
  id: number; name: string; ai: boolean;
  vp: number; influence: number;
  guiding: Biome | null;
  /** Has placed an idol in this vagrant spell. */
  placed: boolean;
  barred: Biome[];
  biome: Biome; race: Race;
  adapts: string[];
}
export interface Idol { kind: IdolKind; owner: number; hex: Hex }
export interface War { id: number; a: Biome; b: Biome; declared: number; ground: { a: Hex; b: Hex } | null }
export interface State {
  turn: number; era: 1 | 2; goal: number;
  /** Highest score when this era began, so progress can be told. */
  from: number;
  look: number;
  /** Place key to owner, in the order lands were raised. Absent means void. */
  owner: Record<string, Biome>;
  idols: Idol[];
  factions: Record<Biome, FactionState>;
  players: PlayerState[];
  wars: War[];
  winners: number[] | null;
}

/** One thing that may be chosen. */
export interface Option { agenda?: Agenda; hex?: Hex; faction?: Biome; idol?: IdolKind; card?: string; mod?: Mod; swell?: true; ground?: { a: Hex; b: Hex } }
export interface Part { id: "guide" | "idol" | "place" | "agenda" | "mod" | "side" | "ground" | "card" | "remove" | "add" | "hex"; options: Option[] }
export type DecisionKind = "vagrant" | "agenda" | "change" | "expand" | "restrain" | "shape" | "adapt" | "ground" | "winner" | "support" | "spoils" | "respawn" | "eject";
/** "This player must choose from these legal options": one option from each part. */
export interface Decision { id: number; player: number; kind: DecisionKind; faction?: Biome; war?: War; parts: Part[] }
export type Answer = number[];

export interface Dice { base: number; support: number[]; power: number; total: number }
export interface ScoreLine { kind: IdolKind; count: number; amount: number; share: number; vp: number }
export type GameEvent =
  | { t: "turn"; turn: number }
  | { t: "idol"; player: number; kind: IdolKind; hex: Hex }
  | { t: "guide"; player: number; faction: Biome }
  | { t: "contest"; faction: Biome; players: number[]; winner: number | null; by: "land" | "people" | null }
  | { t: "swell"; player: number; vp: number }
  | { t: "worship"; faction: Biome; player: number; from: number | null }
  | { t: "restrain"; faction: Biome; agenda: Agenda }
  | { t: "shape"; faction: Biome; player: number; card: string }
  | { t: "adapt"; player: number; card: string }
  | { t: "short"; player: number; what: "shape" | "adapt"; vp: number }
  | { t: "agenda"; faction: Biome; agenda: Agenda; by: number | null }
  | { t: "trade"; faction: Biome; gold: number; partners: Biome[]; regard: number; spoils: boolean }
  | { t: "steal"; faction: Biome; gold: number; victims: { faction: Biome; gold: number; regard: number }[]; spoils: boolean }
  | { t: "expand"; faction: Biome; hex: Hex; cost: number; from: Biome | null; spoils: boolean }
  | { t: "failed"; faction: Biome; hex: Hex | null; gold: number; why: "gold" | "contested" | "nowhere" | "lost"; spoils: boolean }
  | { t: "change"; faction: Biome; mod: Mod; spoils: boolean }
  | { t: "havoc"; faction: Biome; hex: Hex; from: IdolKind; to: IdolKind }
  | { t: "declare"; war: War }
  | { t: "ground"; war: War; by: number | null }
  | { t: "war"; war: War; winner: Biome | null; loser: Biome | null; by: number | null; dice: { a: Dice; b: Dice } | null }
  | { t: "spoils"; faction: Biome; from: Biome; agenda: Agenda; by: number | null }
  | { t: "mend"; faction: Biome; other: Biome; regard: number }
  | { t: "fall"; faction: Biome; gold: number }
  | { t: "return"; faction: Biome; hex: Hex }
  | { t: "score"; player: number; faction: Biome; vp: number; lines: ScoreLine[] }
  | { t: "swap"; faction: Biome; player: number; out: Agenda; in: Agenda }
  | { t: "eject"; player: number; faction: Biome }
  | { t: "era"; era: 2; goal: number; reset: boolean }
  | { t: "over"; winners: number[] };

export type BeatKind = "start" | "turn" | "guidance" | "cards" | "agendas" | "trade" | "steal" | "expand" | "change" | "ground" | "war" | "spoils" | "return" | "score" | "eject" | "era" | "over";
/** Things that happen together, and the world as they leave it. Animation, chronicle and camera all read this. */
export interface Beat { n: number; turn: number; kind: BeatKind; events: GameEvent[]; after: State }
