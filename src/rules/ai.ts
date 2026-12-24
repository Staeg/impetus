/** Computer spirits. They see only what a player in their seat sees: the public state and their own options. */
import type { Biome, IdolKind } from "../world/biomes";
import { key, type Hex } from "../world/hex";
import type { Rng } from "../world/noise";
import { cost, holds, idolsIn, idolsOn, near, power, touching, wouldWorship } from "./board";
import type { Agenda, Answer, Decision, Option, State } from "./types";

/** `calm` plays loosely with its own interest at heart; `keen` weighs what every option is worth. */
export function decide(s: State, d: Decision, strength: "calm" | "keen", rnd: Rng): Answer {
  const noise = strength === "calm" ? 7 : 0.6;
  return d.parts.map((part, i) => {
    let best = 0, top = -Infinity;
    part.options.forEach((o, n) => {
      const v = value(s, d, part.id, o) + rnd() * noise;
      if (v > top) { top = v; best = n; }
    });
    return i >= 0 ? best : 0;
  });
}

/** VP one unit of gold, land or victory in this faction is worth to a player, minus what it hands to rivals. */
function stake(s: State, me: number, f: Biome, kind: IdolKind): number {
  const unit = kind === "affluence" ? (s.era === 1 ? 2 : 1) : 5, w = s.factions[f].worship;
  let v = 0;
  for (const i of idolsIn(s, f)) {
    if (i.kind !== kind) continue;
    const mine = s.era === 1 ? (w === me ? 1 : 0) : (w === me ? 0.5 : 0) + (i.owner === me ? 0.5 : 0);
    v += unit * (mine - 0.35 * (w === null ? 0 : 1 - mine));
  }
  return v;
}

function place(s: State, me: number, h: Hex): number {
  return idolsOn(s, h).reduce((n, i) => n + (i.owner === me ? 5 : 1), 0) + near(h).filter((x) => !s.owner[key(...x)]).length * 0.15;
}

function agenda(s: State, me: number, f: Biome, a: Agenda, hex: Hex | undefined, spoils: boolean): number {
  const F = s.factions[f];
  const gold = 0.35 + stake(s, me, f, "affluence"), land = 1.2 + stake(s, me, f, "sprawl"), win = 0.4 + stake(s, me, f, "battle");
  if (a === "trade") return (2.2 + F.mods.trade) * gold;
  if (a === "steal") {
    const by = touching(s, f), take = by.reduce((n, o) => n + Math.min(s.factions[o].gold, 1 + F.mods.steal), 0);
    const wars = spoils ? 0 : by.filter((o) => F.regard[o] - 1 - F.mods.steal <= -2);
    return take * gold + (wars ? wars.reduce((n, o) => n + win * (s.factions[o].guide === null ? 1 : 0.5) + 0.4 * land, 0) : 0);
  }
  if (a === "expand") return hex && F.gold >= cost(s, f) ? land + place(s, me, hex) : (1 + F.mods.expand) * gold * 0.9;
  return 2.2;
}

function value(s: State, d: Decision, part: string, o: Option): number {
  const me = d.player, p = s.players[me];
  switch (part) {
    case "guide": {
      if (!o.faction) return 0;
      const f = s.factions[o.faction], claims = wouldWorship(s, me, o.faction);
      const riches = idolsIn(s, o.faction).length;
      return (claims ? 4 + riches * 2 : 0) + holds(s, me, o.faction) * 1.5 + (p.biome === o.faction ? 2 : 0) + (p.race === f.race ? 1.5 : 0) + f.gold * 0.15;
    }
    case "idol": return o.idol === "affluence" ? 1.2 : 1;
    case "place": {
      const by = near(o.hex!).map((h) => s.owner[key(...h)]).filter(Boolean);
      const friends = by.filter((b) => s.factions[b].worship === me || p.biome === b).length;
      return Math.min(by.length, 3) * 2 + friends * 1.5 - idolsOn(s, o.hex!).length * 0.5;
    }
    case "agenda":
      // Restrain names the agenda to leave out.
      if (d.kind === "restrain") return -agenda(s, me, d.faction!, o.agenda!, undefined, false);
      return agenda(s, me, d.faction!, o.agenda!, o.hex, d.kind === "spoils");
    case "hex": return place(s, me, o.hex!);
    case "mod": {
      const f = d.faction!;
      return o.mod === "expand" ? 1 + stake(s, me, f, "sprawl") * 0.3 : 1 + stake(s, me, f, "affluence") * (o.mod === "trade" ? 0.5 : 0.3) + (o.mod === "steal" ? stake(s, me, f, "battle") * 0.2 : 0);
    }
    case "side": {
      const f = o.faction!;
      return stake(s, me, f, "battle") + (p.guiding === f ? 2 : 0);
    }
    case "ground": {
      const mine = d.war!.a === p.guiding ? "b" : "a";
      return place(s, me, o.ground![mine]) + power(s, d.war![mine]) * 0;
    }
    case "card": {
      const c = o.card!;
      if (c.endsWith(" Devotion")) { const f = c.split(" ")[0].toLowerCase() as Biome; return idolsIn(s, f).length * (s.factions[f].worship === me ? 1.2 : 0.4) - 1; }
      if (c.startsWith("Avatar")) return s.idols.filter((i) => i.owner === me && c.toLowerCase().endsWith(i.kind)).length * 1.2 - 1;
      if (c === "Usurper") return 3;
      return 1.5;
    }
    case "remove": return s.factions[d.faction!].worship === me ? -agenda(s, me, d.faction!, o.agenda!, undefined, false) : 0;
    case "add": return s.factions[d.faction!].worship === me ? agenda(s, me, d.faction!, o.agenda!, undefined, false) : 0;
  }
  return 0;
}
