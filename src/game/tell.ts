/** Turns events into sentences. The chronicle, the replay and the results all use these. */
import { NAMES, type Biome } from "../world/biomes";
import type { Hex } from "../world/hex";
import type { Beat, GameEvent, State } from "../rules/types";
import { AGENDA, ERA, IDOL, list, people, signed } from "./names";

export interface Line { text: string; hexes: Hex[]; factions: Biome[]; players: number[]; kind: string; big?: boolean }

export function tell(e: GameEvent, s: State, me: number): Line | null {
  const P = (n: number) => (n === me ? "You" : s.players[n].name);
  const your = (n: number) => (n === me ? "your" : `${s.players[n].name}'s`);
  const v = (n: number, one: string, many: string) => (n === me ? many : one);
  const F = (b: Biome) => people(s, b);
  const line = (text: string, o: Partial<Line> = {}): Line => ({ text, hexes: [], factions: [], players: [], kind: e.t, ...o });
  switch (e.t) {
    case "turn": return null;
    case "idol": return line(`${P(e.player)} ${v(e.player, "places", "place")} an idol of ${IDOL[e.kind].name}.`, { hexes: [e.hex], players: [e.player] });
    case "guide": return line(`${P(e.player)} ${v(e.player, "guides", "guide")} the ${F(e.faction)}.`, { factions: [e.faction], players: [e.player] });
    case "contest": return line(e.winner === null
      ? `${list(e.players.map(P))} all reached for the ${F(e.faction)}. Nobody wins them, and none of them may try again next turn.`
      : `${list(e.players.map(P))} all reached for the ${F(e.faction)}. ${P(e.winner)} ${v(e.winner, "wins", "win")} by affinity for ${e.by === "land" ? `the ${NAMES[e.faction]}` : s.factions[e.faction].race}.`, { factions: [e.faction], players: e.players });
    case "swell": return line(`${P(e.player)} ${v(e.player, "swells", "swell")} for ${e.vp} VP.`, { players: [e.player] });
    case "worship": return line(`The ${F(e.faction)} now worship ${e.player === me ? "you" : s.players[e.player].name}${e.from === null ? "" : `, no longer ${e.from === me ? "you" : s.players[e.from].name}`}.`, { factions: [e.faction], players: [e.player] });
    case "restrain": return line(`The ${F(e.faction)} will not ${AGENDA[e.agenda].name} for now.`, { factions: [e.faction] });
    case "shape": return line(`The ${F(e.faction)} are shaped by ${e.card}.`, { factions: [e.faction], players: [e.player] });
    case "adapt": return line(`${P(e.player)} ${v(e.player, "adapts", "adapt")}: ${e.card}.`, { players: [e.player] });
    case "short": return line(`Too few cards are left. ${P(e.player)} ${v(e.player, "gains", "gain")} ${e.vp} VP instead.`, { players: [e.player] });
    case "agenda": return line(`The ${F(e.faction)} choose ${AGENDA[e.agenda].name}.`, { factions: [e.faction] });
    case "trade": return line(`The ${F(e.faction)} trade${e.partners.length ? ` with the ${list(e.partners.map((b) => NAMES[b]))}` : " alone"}: ${signed(e.gold)} gold${e.regard ? `, ${signed(e.regard)} Regard` : ""}.`, { factions: [e.faction, ...e.partners] });
    case "steal": return line(e.victims.length ? `The ${F(e.faction)} steal ${e.gold} gold from the ${list(e.victims.map((x) => NAMES[x.faction]))}. Regard falls by ${Math.max(...e.victims.map((x) => -x.regard))}.` : `The ${F(e.faction)} find nobody to steal from.`, { factions: [e.faction, ...e.victims.map((x) => x.faction)] });
    case "expand": return line(e.from ? `The ${F(e.faction)} take land from the ${F(e.from)}.` : `The ${F(e.faction)} raise new land for ${e.cost} gold.`, { hexes: [e.hex], factions: [e.faction], big: !!e.from });
    case "failed": return line(`The ${F(e.faction)} fail to expand (${{ gold: "not enough gold", contested: "another people chose the same place", nowhere: "nowhere to go", lost: "that land is gone" }[e.why]}) and gain ${e.gold} gold.`, { hexes: e.hex ? [e.hex] : [], factions: [e.faction] });
    case "change": return line(`The ${F(e.faction)} change: +1 ${AGENDA[e.mod].name}.`, { factions: [e.faction] });
    case "havoc": return line(`Havoc turns an idol of ${IDOL[e.from].name} into ${IDOL[e.to].name}.`, { hexes: [e.hex], factions: [e.faction] });
    case "declare": return line(`War breaks out between the ${F(e.war.a)} and the ${F(e.war.b)}.`, { factions: [e.war.a, e.war.b], big: true });
    case "ground": return line(`The ${NAMES[e.war.a]} and the ${NAMES[e.war.b]} gather for battle${e.by === null ? "" : `, where ${P(e.by)} chose`}.`, { hexes: e.war.ground ? [e.war.ground.a, e.war.ground.b] : [], factions: [e.war.a, e.war.b] });
    case "war": {
      const d = e.dice, odds = d ? ` (${d.a.total} to ${d.b.total})` : "";
      const o = { factions: [e.war.a, e.war.b], hexes: e.war.ground ? [e.war.ground.a, e.war.ground.b] : [], big: true };
      return e.winner && e.loser ? line(`The ${F(e.winner)} defeat the ${F(e.loser)}${e.by === null ? odds : `, by ${your(e.by)} will`}.`, o) : line(`The ${F(e.war.a)} and the ${F(e.war.b)} fight to a draw${odds}.`, o);
    }
    case "spoils": return line(`Spoils for the ${F(e.faction)}: ${AGENDA[e.agenda].name}.`, { factions: [e.faction] });
    case "mend": return line(`The ${NAMES[e.faction]} turn the other cheek. Regard with the ${NAMES[e.other]} returns to 0.`, { factions: [e.faction, e.other] });
    case "fall": return line(`The ${F(e.faction)} have lost their last land${e.gold ? ` and ${e.gold} gold` : ""}.`, { factions: [e.faction], big: true });
    case "return": return line(`The ${F(e.faction)} return on new land.`, { hexes: [e.hex], factions: [e.faction] });
    case "score": return line(`${P(e.player)} ${v(e.player, "scores", "score")} ${e.vp} VP from the ${F(e.faction)}: ${list(e.lines.map((l) => `${l.count > 1 ? `${l.count} ` : ""}${IDOL[l.kind].name}`))}.`, { factions: [e.faction], players: [e.player], big: true });
    case "swap": return line(e.out === e.in ? `${P(e.player)} ${v(e.player, "leaves", "leave")} the ${F(e.faction)} as they were.` : `${P(e.player)} ${v(e.player, "swaps", "swap")} the ${F(e.faction)}' ${AGENDA[e.out].name} for ${AGENDA[e.in].name}.`, { factions: [e.faction], players: [e.player] });
    case "eject": return line(`${P(e.player)} ${v(e.player, "leaves", "leave")} the ${F(e.faction)}.`, { factions: [e.faction], players: [e.player] });
    case "era": return line(`${ERA[2]} falls. The new goal is ${e.goal} VP.`, { big: true });
    case "over": return line(`${list(e.winners.map(P))} ${e.winners.length === 1 && e.winners[0] !== me ? "wins" : "win"} the game.`, { players: e.winners, big: true });
  }
}
export const tellBeat = (b: Beat, me: number) => b.events.flatMap((e) => { const l = tell(e, b.after, me); return l ? [l] : []; });
