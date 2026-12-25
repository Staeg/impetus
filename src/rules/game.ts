/**
 * The rules of Impetus. Pure: no browser, no clock, no Math.random.
 * The whole game is one generator that stops whenever players must choose, so the code reads in the order a turn is played.
 * A game is fully described by its setup and the answers given, which is also what a save is.
 */
import { BIOMES, START, type Biome, type IdolKind } from "../world/biomes";
import { key, type Hex } from "../world/hex";
import { rng, type Rng } from "../world/noise";
import { decide } from "./ai";
import { border, cost, holds, idolsIn, idolsOn, power, reach, touching, voids } from "./board";
import { ADAPTS, SHAPES } from "./cards";
import { SCENES } from "./scenes";
import { AGENDAS, IDOLS, MODS, RACES, type Agenda, type Answer, type Beat, type BeatKind, type Decision, type Dice, type FactionState, type GameEvent, type Mod, type Option, type Part, type PlayerState, type ScoreLine, type Setup, type State, type War } from "./types";

export const RULES_VERSION = 2;
export interface Save { version: number; setup: Setup; log: ({ player: number; decision: number; answer: Answer } | { ai: number })[] }

const START_MODS: Record<Biome, Partial<Record<Mod, number>>> = {
  mountain: { trade: 1, steal: 1 }, mesa: { trade: 2 }, sand: { steal: 1, expand: 1 },
  plains: { expand: 2 }, river: { trade: 1, expand: 1 }, jungle: { steal: 2 },
};
const VP = { battle: 5, affluence: 2, sprawl: 5 };
const SWELL = 10, SHORT_DEAL = 5, INFLUENCE = 3;

interface Claim { f: Biome; target: Hex | null; from: Biome | null; spoils: boolean; auto: boolean }
interface Spoil { f: Biome; from: Biome; agenda: Agenda; target: Hex | null; mod: Mod | null; auto: boolean }

export class Game {
  state: State;
  readonly beats: Beat[] = [];
  /** Open decisions. Everyone listed must answer before anything happens. */
  pending: Decision[] = [];
  private answers = new Map<number, Answer>();
  private log: Save["log"] = [];
  private rnd: Rng;
  private flow: Generator<Decision[], void, void>;
  private nextDecision = 1;
  private nextWar = 1;
  private events: GameEvent[] = [];
  private shapeDeck = Object.keys(SHAPES);
  private adaptDeck = Object.keys(ADAPTS);
  /** Everyone is played by the AI, for a time-lapsed first era. */
  private lapse = false;

  constructor(readonly setup: Setup) {
    this.rnd = rng(setup.seed);
    this.state = this.create();
    this.lapse = setup.eras === "dusk";
    this.flow = this.play();
    this.run();
  }

  static load(save: Save): Game {
    if (save.version !== RULES_VERSION) throw new Error("This game was saved by another version of Impetus.");
    const g = new Game(save.setup);
    for (const e of save.log) {
      if ("ai" in e) g.handToAi(e.ai);
      else { const err = g.answer(e.player, e.decision, e.answer); if (err) throw new Error(`This save does not replay: ${err}`); }
    }
    return g;
  }
  save(): Save { return structuredClone({ version: RULES_VERSION, setup: this.setup, log: this.log }); }

  /** Takes one player's choice. Returns what is wrong with it, or null. */
  answer(player: number, decision: number, answer: Answer): string | null {
    const d = this.pending.find((p) => p.id === decision);
    if (!d || d.player !== player) return "That choice is no longer open.";
    if (this.answers.has(decision)) return "You have already chosen.";
    if (!Array.isArray(answer) || answer.length !== d.parts.length || d.parts.some((p, i) => !Number.isInteger(answer[i]) || !p.options[answer[i]])) return "That is not one of the options.";
    this.answers.set(decision, [...answer]);
    this.log.push({ player, decision, answer: [...answer] });
    this.run();
    return null;
  }
  /** Decisions this player still owes. */
  owed(player: number) { return this.pending.filter((d) => d.player === player && !this.answers.has(d.id)); }
  waitingFor() { return [...new Set(this.pending.filter((d) => !this.answers.has(d.id)).map((d) => d.player))]; }
  /** Lets the AI take over a seat for good. */
  handToAi(player: number) {
    if (this.state.players[player].ai) return;
    this.state.players[player].ai = true;
    this.log.push({ ai: player });
    this.run();
  }

  private run() {
    for (;;) {
      for (const d of this.pending) if (!this.answers.has(d.id) && (this.lapse || this.state.players[d.player].ai))
        this.answers.set(d.id, decide(censor(this.state), d, this.lapse ? "calm" : (this.setup.seats[d.player].ai ?? "keen"), this.rnd));
      if (this.pending.some((d) => !this.answers.has(d.id))) return;
      const step = this.flow.next();
      if (step.done) { this.pending = []; return; }
      this.pending = step.value;
    }
  }

  // --- helpers ---------------------------------------------------------------

  private pick<T>(list: readonly T[]): T { return list[Math.floor(this.rnd() * list.length)]; }
  private shuffle<T>(list: readonly T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  private die() { return 1 + Math.floor(this.rnd() * 6); }
  private fac(b: Biome): FactionState { return this.state.factions[b]; }
  private get all() { return BIOMES.map((b) => this.state.factions[b]); }
  private emit(e: GameEvent) { this.events.push(e); }
  private beat(kind: BeatKind) {
    if (!this.events.length) return;
    for (const f of this.all) f.queued = f.queue.length;
    this.beats.push({ n: this.beats.length, turn: this.state.turn, kind, events: this.events, after: structuredClone(this.state) });
    this.events = [];
  }
  private decision(player: number, kind: Decision["kind"], parts: Part[], extra: Partial<Decision> = {}): Decision {
    return structuredClone({ id: this.nextDecision++, player, kind, parts, ...extra });
  }
  /** Stops until every one of these is answered. Order of answering never matters. */
  private *ask(list: Decision[]): Generator<Decision[], Option[][], void> {
    if (!list.length) return [];
    yield list;
    const out = list.map((d) => d.parts.map((p, i) => p.options[this.answers.get(d.id)![i]]));
    this.answers.clear();
    this.pending = [];
    return out;
  }
  /** The cards a people may draw from: its pool, without the agenda it is restrained from. */
  private willing(f: FactionState): Agenda[] {
    const may = f.pool.filter((a) => a !== f.restrained);
    return may.length ? may : AGENDAS.filter((a) => a !== f.restrained);
  }
  private gain(f: FactionState, gold: number) { f.gold += gold; f.gained.gold += gold; }
  private regard(a: Biome, b: Biome, by: number) { this.fac(a).regard[b] += by; this.fac(b).regard[a] += by; }
  private worship(f: FactionState) {
    if (f.guide === null || f.worship === f.guide) return;
    if (f.worship !== null && holds(this.state, f.guide, f.id) < holds(this.state, f.worship, f.id)) return;
    this.emit({ t: "worship", faction: f.id, player: f.guide, from: f.worship });
    f.worship = f.guide;
  }
  private claim(h: Hex, f: Biome) {
    const k = key(...h), old = this.state.owner[k] ?? null;
    delete this.state.owner[k];
    this.state.owner[k] = f;
    if (old) this.worship(this.fac(old));
    this.worship(this.fac(f));
  }
  private mostIdols(list: Hex[]): Hex | null {
    if (!list.length) return null;
    const n = list.map((h) => idolsOn(this.state, h).length), top = Math.max(...n);
    return this.pick(list.filter((_, i) => n[i] === top));
  }

  // --- setting up --------------------------------------------------------------

  private create(): State {
    const races = this.shuffle(RACES), homes = this.shuffle(Object.values(START));
    const owner: State["owner"] = {};
    const factions = {} as State["factions"];
    BIOMES.forEach((id, i) => {
      owner[key(...homes[i])] = id;
      factions[id] = {
        id, race: races[i], gold: 0, pool: [...AGENDAS], mods: { trade: 0, steal: 0, expand: 0, ...START_MODS[id] },
        regard: Object.fromEntries(BIOMES.map((b) => [b, 0])) as Record<Biome, number>,
        guide: null, worship: null, step: null, restrained: null, queue: [], queued: 0, shapes: [], played: null, gained: { gold: 0, lands: 0, wars: 0 },
      };
    });
    // Everyone's affinities: no two alike, and never both in the same faction.
    const lands = this.shuffle(BIOMES), peoples = lands.map((_, i) => factions[lands[(i + 1) % 6]].race);
    const players = this.setup.seats.map((s, id): PlayerState => ({
      id, name: s.name, ai: !!s.ai, vp: 0, influence: 0, guiding: null, placed: false, barred: [], biome: lands[id], race: peoples[id], adapts: [],
    }));
    const s: State = { turn: 1, era: 1, goal: this.setup.goal, from: 0, look: this.setup.look ?? 1, owner, idols: [], factions, players, wars: [], winners: null };
    // A prepared situation starts in its second turn, past Genesis.
    if (this.setup.scene) { s.turn = 2; SCENES[this.setup.scene]?.patch(s); }
    this.nextWar += s.wars.length;
    return s;
  }

  // --- the game ----------------------------------------------------------------

  private *play(): Generator<Decision[], void, void> {
    const s = this.state;
    this.emit({ t: "turn", turn: s.turn });
    this.beat("start");
    while (!s.winners) {
      // Turn 1 is Genesis: nobody guides, every faction acts on its own.
      if (s.turn > 1) yield* this.vagrants();
      if (s.era === 2) yield* this.guidanceCards();
      yield* this.agendas();
      yield* this.wars();
      yield* this.returns();
      yield* this.scoring();
      if (s.winners) return;
      for (const f of this.all) { f.gained = { gold: 0, lands: 0, wars: 0 }; f.played = null; }
      s.turn++;
      this.emit({ t: "turn", turn: s.turn });
      this.beat("turn");
    }
  }

  private *vagrants(): Generator<Decision[], void, void> {
    const s = this.state, asks: Decision[] = [];
    for (const p of s.players) {
      if (p.guiding) continue;
      const free = this.all.filter((f) => f.guide === null && f.worship !== p.id && !p.barred.includes(f.id));
      const parts: Part[] = [{ id: "guide", options: free.length ? free.map((f) => ({ faction: f.id })) : [{ swell: true }] }];
      const places = voids(s).filter((h) => !idolsOn(s, h).some((i) => i.owner === p.id));
      if (s.era === 1 && !p.placed && places.length) parts.push({ id: "idol", options: IDOLS.map((idol) => ({ idol })) }, { id: "place", options: places.map((hex) => ({ hex })) });
      asks.push(this.decision(p.id, "vagrant", parts));
    }
    const got = yield* this.ask(asks);
    for (const p of s.players) p.barred = [];
    asks.forEach((d, i) => {
      if (got[i].length < 3) return;
      const kind = got[i][1].idol!, hex = got[i][2].hex!;
      s.idols.push({ kind, owner: d.player, hex });
      s.players[d.player].placed = true;
      this.emit({ t: "idol", player: d.player, kind, hex });
    });
    const wants = new Map<Biome, PlayerState[]>();
    asks.forEach((d, i) => {
      const p = s.players[d.player], f = got[i][0].faction;
      if (f) wants.set(f, [...(wants.get(f) ?? []), p]);
      else { p.vp += SWELL; this.emit({ t: "swell", player: p.id, vp: SWELL }); }
    });
    for (const b of BIOMES) {
      const list = wants.get(b);
      if (!list) continue;
      const f = this.fac(b);
      let winner: PlayerState | null = list.length === 1 ? list[0] : null;
      if (!winner) {
        const land = list.filter((p) => p.biome === b), kin = list.filter((p) => p.race === f.race);
        const by = land.length === 1 ? "land" : !land.length && kin.length === 1 ? "people" : null;
        winner = by === "land" ? land[0] : by === "people" ? kin[0] : null;
        this.emit({ t: "contest", faction: b, players: list.map((p) => p.id), winner: winner?.id ?? null, by });
        if (!winner) for (const p of list) p.barred.push(b);
      }
      if (!winner) continue;
      f.guide = winner.id;
      winner.guiding = b;
      winner.influence = INFLUENCE;
      if (s.era === 2) { f.step = "restrain"; f.restrained = null; f.queue = []; }
      this.emit({ t: "guide", player: winner.id, faction: b });
      this.worship(f);
    }
    this.beat("guidance");
  }

  /** Era 2: what a guide does before the agendas, by step. */
  private *guidanceCards(): Generator<Decision[], void, void> {
    const s = this.state, asks: Decision[] = [];
    const at = (step: string) => this.all.filter((f) => f.guide !== null && f.step === step);
    for (const f of at("restrain")) {
      const kinds = AGENDAS.filter((a) => f.pool.includes(a));
      asks.push(this.decision(f.guide!, "restrain", [{ id: "agenda", options: kinds.map((agenda) => ({ agenda })) }], { faction: f.id }));
    }
    for (const what of ["shape", "adapt"] as const) {
      const who = this.shuffle(at(what)), deck = this.shuffle(what === "shape" ? this.shapeDeck : this.adaptDeck);
      const hands = who.map((): string[] => []);
      for (let round = 0; round < 3; round++) for (const h of hands) { const c = deck.pop(); if (c) h.push(c); }
      who.forEach((f, i) => {
        const p = s.players[f.guide!];
        if (hands[i].length < 2) { p.vp += SHORT_DEAL; this.emit({ t: "short", player: p.id, what, vp: SHORT_DEAL }); }
        else asks.push(this.decision(p.id, what, [{ id: "card", options: hands[i].map((card) => ({ card })) }], { faction: f.id }));
      });
    }
    const got = yield* this.ask(asks);
    asks.forEach((d, i) => {
      const f = this.fac(d.faction!), p = s.players[d.player], o = got[i][0];
      if (d.kind === "restrain") {
        f.restrained = o.agenda!;
        f.queue = this.shuffle(this.willing(f)).slice(0, 3);
        // Too few cards left: the people make up the rest with anything else.
        while (f.queue.length < 3) f.queue.push(this.pick(AGENDAS.filter((a) => a !== o.agenda)));
        f.queue = this.shuffle(f.queue);
        this.emit({ t: "restrain", faction: f.id, agenda: o.agenda! });
      } else if (d.kind === "shape") {
        f.shapes.push(o.card!);
        this.shapeDeck.splice(this.shapeDeck.indexOf(o.card!), 1);
        this.emit({ t: "shape", faction: f.id, player: p.id, card: o.card! });
      } else {
        p.adapts.push(o.card!);
        this.adaptDeck.splice(this.adaptDeck.indexOf(o.card!), 1);
        this.emit({ t: "adapt", player: p.id, card: o.card! });
      }
    });
    this.beat("cards");
  }

  private *agendas(): Generator<Decision[], void, void> {
    const s = this.state;
    const plays = new Map<Biome, { agenda: Agenda; target: Hex | null; mods: Mod[] }>();
    const asks: Decision[] = [];
    for (const f of this.all) {
      if (f.guide === null) { plays.set(f.id, { agenda: this.pick(f.pool), target: null, mods: [] }); continue; }
      if (s.era === 2) {
        if (f.step === "restrain") continue;
        const agenda = f.queue.shift()!;
        plays.set(f.id, { agenda, target: null, mods: [] });
        const places = reach(s, f.id);
        if (agenda === "expand" && places.length) asks.push(this.decision(f.guide, "expand", [{ id: "hex", options: places.map((hex) => ({ hex })) }], { faction: f.id }));
      } else {
        const hand = new Set(this.shuffle(f.pool).slice(0, 1 + s.players[f.guide].influence));
        asks.push(this.decision(f.guide, "agenda", [{ id: "agenda", options: this.cardOptions([...hand], reach(s, f.id)) }], { faction: f.id }));
      }
    }
    const got = yield* this.ask(asks);
    asks.forEach((d, i) => {
      const o = got[i][0], b = d.faction!;
      plays.set(b, { agenda: o.agenda ?? plays.get(b)!.agenda, target: o.hex ?? null, mods: [] });
    });
    if (s.era === 1) for (const p of s.players) if (p.guiding) p.influence--;

    // Change is locked in by now; only then are its modifiers shown.
    const draws: Decision[] = [];
    for (const [b, play] of plays) {
      if (play.agenda !== "change") continue;
      for (let n = this.fac(b).shapes.includes("Amplified Change") ? 2 : 1; n > 0; n--) this.drawMods(b, draws, (m) => play.mods.push(m));
    }
    const chosen = yield* this.ask(draws);
    draws.forEach((d, i) => plays.get(d.faction!)!.mods.push(chosen[i][0].mod!));

    for (const [b, p] of plays) {
      this.fac(b).played = p.agenda;
      this.emit({ t: "agenda", faction: b, agenda: p.agenda, by: this.fac(b).guide });
    }
    this.beat("agendas");
    const playing = (a: Agenda) => BIOMES.filter((b) => plays.get(b)?.agenda === a);
    const twice = (b: Biome, card: string) => (this.fac(b).shapes.includes(card) ? 2 : 1);

    const traders = playing("trade"), expanders = playing("expand");
    this.trade(new Map(traders.map((b) => [b, twice(b, "Amplified Trade")])), [], expanders, false);
    this.beat("trade");
    this.steal(new Map(playing("steal").map((b) => [b, twice(b, "Amplified Steal")])), false);
    for (const b of playing("steal")) for (const o of touching(s, b)) {
      if (this.fac(b).regard[o] > -2 || s.wars.some((w) => (w.a === b && w.b === o) || (w.a === o && w.b === b))) continue;
      const war: War = { id: this.nextWar++, a: b, b: o, declared: s.turn, ground: null };
      s.wars.push(war);
      this.emit({ t: "declare", war: { ...war } });
    }
    this.beat("steal");
    const auto = (b: Biome): Claim => ({ f: b, target: this.mostIdols(reach(s, b)), from: null, spoils: false, auto: false });
    this.expand(expanders.map((b) => { const target = plays.get(b)!.target; return target ? { f: b, target, from: null, spoils: false, auto: false } : auto(b); }));
    this.expand(expanders.filter((b) => twice(b, "Amplified Expand") > 1).map(auto));
    this.beat("expand");
    for (const b of playing("change")) for (const m of plays.get(b)!.mods) this.change(b, m, false);
    this.beat("change");
    this.played = { traders, expanders };

    if (s.era === 2) {
      for (const b of plays.keys()) {
        const f = this.fac(b);
        if (f.guide !== null) s.players[f.guide].influence--;
      }
      yield* this.battlegrounds();
    }
  }
  private played: { traders: Biome[]; expanders: Biome[] } = { traders: [], expanders: [] };

  /** Each card once; Expand once per place it could go. */
  private cardOptions(cards: Agenda[], places: Hex[]): Option[] {
    return AGENDAS.filter((a) => cards.includes(a)).flatMap((agenda): Option[] => (agenda === "expand" && places.length ? places.map((hex) => ({ agenda, hex })) : [{ agenda }]));
  }
  /** Draws modifiers: one is simply taken, several are put to the guide. */
  private drawMods(b: Biome, asks: Decision[], take: (m: Mod) => void) {
    const f = this.fac(b), n = f.guide === null ? 1 : Math.min(3, 1 + this.state.players[f.guide].influence);
    const mods = this.shuffle(MODS).slice(0, n);
    if (mods.length === 1) take(mods[0]);
    else asks.push(this.decision(f.guide!, "change", [{ id: "mod", options: MODS.filter((m) => mods.includes(m)).map((mod) => ({ mod })) }], { faction: b }));
  }

  // --- the four agendas ----------------------------------------------------------

  /** `times` per trader. With spoils, `earlier` are those who traded normally this turn; they profit too. */
  private trade(times: Map<Biome, number>, earlier: Biome[], expanders: Biome[], spoils: boolean) {
    const s = this.state, traders = [...times.keys()];
    const pow = Object.fromEntries(BIOMES.map((b) => [b, power(s, b)])) as Record<Biome, number>;
    const befriend = (b: Biome, o: Biome, n: number) => {
      const f = this.fac(b);
      if (f.shapes.includes("Hellbound") || this.fac(o).shapes.includes("Hellbound")) return 0;
      const by = (1 + f.mods.trade) * n * (f.shapes.includes("Fair Weather Friends") && pow[o] > pow[b] ? 2 : 1);
      this.regard(b, o, by);
      return by;
    };
    for (const [b, n] of times) {
      const f = this.fac(b), others = traders.filter((o) => o !== b);
      const partners = [...others, ...earlier.filter((o) => o !== b && !others.includes(o))];
      let gold = 1 + partners.length * (1 + f.mods.trade) + expanders.length;
      if (f.shapes.includes("Unilateral Agreement")) for (const o of expanders) if (o !== b) { gold++; if (!partners.includes(o)) partners.push(o); }
      this.gain(f, gold * n);
      let best = 0;
      for (const o of partners) best = Math.max(best, befriend(b, o, n));
      this.emit({ t: "trade", faction: b, gold: gold * n, partners, regard: best, spoils });
    }
    if (!spoils) return;
    for (const b of earlier) {
      const f = this.fac(b), others = traders.filter((o) => o !== b);
      if (!others.length) continue;
      const gold = others.length * (1 + f.mods.trade);
      this.gain(f, gold);
      let best = 0;
      for (const o of others) best = Math.max(best, befriend(b, o, 1));
      this.emit({ t: "trade", faction: b, gold, partners: others, regard: best, spoils });
    }
  }

  private steal(times: Map<Biome, number>, spoils: boolean) {
    const s = this.state;
    const jobs = [...times].flatMap(([b, n]) => {
      const f = this.fac(b);
      const from = f.shapes.includes("Globalization") ? BIOMES.filter((o) => o !== b) : touching(s, b);
      return from.map((o) => ({ b, o, want: (1 + f.mods.steal) * n, got: 0, regard: (1 + f.mods.steal) * n * (f.shapes.includes("Fair Weather Friends") && power(s, o) < power(s, b) ? 2 : 1) }));
    });
    // Several thieves at one purse share it coin by coin.
    for (const o of BIOMES) {
      const victim = this.fac(o), thieves = this.shuffle(jobs.filter((j) => j.o === o));
      let purse = victim.gold;
      for (let took = true; took && purse > 0; ) {
        took = false;
        for (const j of thieves) if (purse > 0 && j.got < j.want) { j.got++; purse--; took = true; }
      }
      victim.gold = purse;
    }
    for (const j of jobs) this.regard(j.b, j.o, -j.regard);
    for (const b of times.keys()) {
      const mine = jobs.filter((j) => j.b === b), gold = mine.reduce((n, j) => n + j.got, 0);
      this.gain(this.fac(b), gold);
      this.emit({ t: "steal", faction: b, gold, victims: mine.map((j) => ({ faction: j.o, gold: j.got, regard: -j.regard })), spoils });
    }
  }

  private expand(claims: Claim[]) {
    const s = this.state, start = { ...s.owner };
    const price = new Map(claims.map((c) => [c.f, cost(s, c.f)]));
    const able = (c: Claim) => c.target !== null && this.fac(c.f).gold >= price.get(c.f)!;
    const rivals = (c: Claim) => claims.some((o) => o !== c && o.f !== c.f && able(o) && able(c) && key(...o.target!) === key(...c.target!));
    const clash = new Set(claims.filter(rivals));
    for (const c of claims) {
      const f = this.fac(c.f), at = c.target && key(...c.target);
      const pay = cost(s, c.f);
      // Spoils need the loser to still hold the land; a second claim must not take what its faction just took.
      const stale = at !== null && (c.from ? s.owner[at] !== c.from : (s.owner[at] ?? null) !== (start[at] ?? null));
      const why = !c.target ? "nowhere" : clash.has(c) ? "contested" : stale ? "lost" : f.gold < pay ? "gold" : null;
      if (why) {
        const gold = 1 + f.mods.expand;
        this.gain(f, gold);
        this.emit({ t: "failed", faction: c.f, hex: c.target, gold, why, spoils: c.spoils });
        continue;
      }
      const from = s.owner[at!] ?? null;
      f.gold -= pay;
      f.gained.lands++;
      this.emit({ t: "expand", faction: c.f, hex: c.target!, cost: pay, from, spoils: c.spoils });
      this.claim(c.target!, c.f);
    }
  }

  private change(b: Biome, mod: Mod, spoils: boolean) {
    const f = this.fac(b);
    f.mods[mod]++;
    this.emit({ t: "change", faction: b, mod, spoils });
    if (!f.shapes.includes("Havoc")) return;
    const mine = idolsIn(this.state, b);
    if (!mine.length) return;
    const idol = this.pick(mine), from = idol.kind;
    idol.kind = this.pick(IDOLS.filter((k) => k !== from));
    this.emit({ t: "havoc", faction: b, hex: idol.hex, from, to: idol.kind });
  }

  // --- war -------------------------------------------------------------------------

  private soleGuide(w: War): number | null {
    const a = this.fac(w.a).guide, b = this.fac(w.b).guide;
    return a !== null && b === null ? a : b !== null && a === null ? b : null;
  }
  private *battlegrounds(): Generator<Decision[], void, void> {
    const s = this.state, asks: Decision[] = [], wars: War[] = [];
    const place = (w: War, ground: War["ground"], by: number | null) => { w.ground = ground; this.emit({ t: "ground", war: { ...w }, by }); };
    for (const w of [...s.wars]) {
      if (w.ground) continue;
      const line = border(s, w.a, w.b);
      // The land between them changed hands: with no border left there is nothing to fight over.
      if (!line.length) { s.wars.splice(s.wars.indexOf(w), 1); continue; }
      const by = this.soleGuide(w);
      if (by === null || line.length === 1) place(w, this.pick(line), by);
      else { asks.push(this.decision(by, "ground", [{ id: "ground", options: line.map((ground) => ({ ground })) }], { war: { ...w } })); wars.push(w); }
    }
    const got = yield* this.ask(asks);
    asks.forEach((d, i) => place(wars[i], got[i][0].ground!, d.player));
    this.beat("ground");
  }

  private *wars(): Generator<Decision[], void, void> {
    const s = this.state;
    const due = s.wars.filter((w) => s.era === 1 || w.declared < s.turn);
    if (!due.length) return;
    const pow = Object.fromEntries(BIOMES.map((b) => [b, power(s, b)])) as Record<Biome, number>;
    const asks: Decision[] = [];
    for (const w of due) {
      const sides: Part[] = [{ id: "side", options: [{ faction: w.a }, { faction: w.b }] }];
      if (s.era === 1) { const by = this.soleGuide(w); if (by !== null) asks.push(this.decision(by, "winner", sides, { war: { ...w }, faction: s.players[by].guiding! })); }
      else for (const b of [w.a, w.b]) { const g = this.fac(b).guide; if (g !== null) asks.push(this.decision(g, "support", sides, { war: { ...w }, faction: b })); }
    }
    const got = yield* this.ask(asks);
    const wins: { f: Biome; from: Biome; war: War }[] = [];
    for (const w of due) {
      const mine = asks.map((d, i) => ({ d, side: got[i][0].faction! })).filter((x) => x.d.war!.id === w.id);
      let winner: Biome | null = null, dice: { a: Dice; b: Dice } | null = null, by: number | null = null;
      if (s.era === 1 && mine.length) { winner = mine[0].side; by = mine[0].d.player; }
      else {
        const roll = (b: Biome): Dice => {
          const n = mine.filter((x) => x.side === b).reduce((k, x) => k + (s.players[x.d.player].adapts.includes("Battle Blessing") ? 3 : 1), 0);
          const base = this.die(), support = Array.from({ length: n }, () => this.die());
          return { base, support, power: pow[b], total: base + pow[b] + support.reduce((a, c) => a + c, 0) };
        };
        dice = { a: roll(w.a), b: roll(w.b) };
        winner = dice.a.total > dice.b.total ? w.a : dice.b.total > dice.a.total ? w.b : null;
      }
      const loser = winner && (winner === w.a ? w.b : w.a);
      this.emit({ t: "war", war: { ...w }, winner, loser, by, dice });
      s.wars.splice(s.wars.indexOf(w), 1);
      if (!winner || !loser) continue;
      this.fac(winner).gained.wars++;
      wins.push({ f: winner, from: loser, war: w });
      if (this.fac(winner).shapes.includes("Glory in War")) wins.push({ f: winner, from: loser, war: w });
      if (this.fac(loser).shapes.includes("Pyrrhic Defeat")) wins.push({ f: loser, from: winner, war: w });
      const r = this.fac(winner).regard[loser];
      const cheek = [winner, loser].find((b) => this.fac(b).shapes.includes("Turn the Other Cheek"));
      if (cheek && r < 0 && ![winner, loser].some((b) => this.fac(b).shapes.includes("Hellbound"))) {
        this.regard(winner, loser, -r);
        this.emit({ t: "mend", faction: cheek, other: cheek === winner ? loser : winner, regard: -r });
      }
    }
    this.beat("war");
    yield* this.spoils(wins);
  }

  private *spoils(wins: { f: Biome; from: Biome; war: War }[]): Generator<Decision[], void, void> {
    const s = this.state, list: Spoil[] = [], asks: Decision[] = [], chosen: number[] = [];
    for (const w of wins) {
      const f = this.fac(w.f);
      const ground = w.war.ground && (w.war.a === w.from ? w.war.ground.a : w.war.ground.b);
      const targets = s.era === 2 ? (ground ? [ground] : []) : [...new Map(border(s, w.f, w.from).map((p) => [key(...p.b), p.b])).values()];
      if (f.guide === null) { list.push({ f: w.f, from: w.from, agenda: this.pick(this.willing(f)), target: ground, mod: null, auto: true }); continue; }
      const hand = [...new Set(this.shuffle(this.willing(f)).slice(0, 1 + s.players[f.guide].influence))];
      const options = this.cardOptions(hand, targets);
      if (options.length === 1) { list.push({ f: w.f, from: w.from, agenda: options[0].agenda!, target: options[0].hex ?? null, mod: null, auto: false }); continue; }
      asks.push(this.decision(f.guide, "spoils", [{ id: "agenda", options }], { faction: w.f, war: { ...w.war } }));
      chosen.push(list.push({ f: w.f, from: w.from, agenda: "trade", target: null, mod: null, auto: false }) - 1);
    }
    const got = yield* this.ask(asks);
    chosen.forEach((n, i) => { list[n].agenda = got[i][0].agenda!; list[n].target = got[i][0].hex ?? null; });
    const draws: Decision[] = [], drawn: Spoil[] = [];
    for (const x of list) if (x.agenda === "change") {
      const before = draws.length;
      this.drawMods(x.f, draws, (m) => { x.mod = m; });
      if (draws.length > before) drawn.push(x);
    }
    const mods = yield* this.ask(draws);
    drawn.forEach((x, i) => { x.mod = mods[i][0].mod!; });

    if (!list.length) return;
    for (const x of list) this.emit({ t: "spoils", faction: x.f, from: x.from, agenda: x.agenda, by: this.fac(x.f).guide });
    const count = (a: Agenda) => { const m = new Map<Biome, number>(); for (const x of list) if (x.agenda === a) m.set(x.f, (m.get(x.f) ?? 0) + 1); return m; };
    const trades = count("trade"), steals = count("steal");
    if (trades.size) this.trade(trades, this.played.traders, this.played.expanders, true);
    if (steals.size) this.steal(steals, true);
    this.expand(list.filter((x) => x.agenda === "expand").map((x) => ({
      f: x.f, from: x.from, spoils: true, auto: x.auto,
      target: x.target ?? (s.era === 1 ? this.mostIdols([...new Map(border(s, x.f, x.from).map((p) => [key(...p.b), p.b])).values()]) : null),
    })));
    for (const x of list) if (x.agenda === "change") this.change(x.f, x.mod!, true);
    this.beat("spoils");
  }

  // --- the end of a turn ------------------------------------------------------------

  private *returns(): Generator<Decision[], void, void> {
    const s = this.state, asks: Decision[] = [];
    const back = (b: Biome, hex: Hex) => { this.emit({ t: "return", faction: b, hex }); this.claim(hex, b); };
    const free = voids(s);
    const alone: Biome[] = [];
    for (const f of this.all) {
      if (power(s, f.id) || !free.length) continue;
      this.emit({ t: "fall", faction: f.id, gold: f.gold });
      f.gold = 0;
      if (f.guide === null) alone.push(f.id);
      else asks.push(this.decision(f.guide, "respawn", [{ id: "hex", options: free.map((hex) => ({ hex })) }], { faction: f.id }));
    }
    const got = yield* this.ask(asks);
    asks.forEach((d, i) => {
      // Two peoples may pick the same place; the later one settles beside it.
      const want = got[i][0].hex!, open = voids(s);
      const hex = open.find((h) => key(...h) === key(...want)) ?? [...open].sort((a, b) => gap(a, want) - gap(b, want))[0];
      if (hex) back(d.faction!, hex);
    });
    for (const b of alone) { const open = voids(s); if (open.length) back(b, this.pick(open)); }
    this.beat("return");
  }

  private *scoring(): Generator<Decision[], void, void> {
    const s = this.state;
    for (const f of this.all) {
      if (f.worship === null) continue;
      const idols = idolsIn(s, f.id);
      for (const p of s.players) {
        const lines: ScoreLine[] = [];
        for (const idol of idols) {
          const mult = this.multiplier(p, f, idol.kind, idol.owner);
          const amount = { battle: f.gained.wars, affluence: f.gained.gold, sprawl: f.gained.lands }[idol.kind];
          if (!mult || !amount) continue;
          const line = lines.find((l) => l.kind === idol.kind && l.share === mult);
          const vp = VP[idol.kind] * amount * mult;
          if (line) { line.count++; line.vp += vp; } else lines.push({ kind: idol.kind, count: 1, amount, share: mult, vp });
        }
        const vp = Math.round(lines.reduce((n, l) => n + l.vp, 0));
        if (!vp) continue;
        p.vp += vp;
        this.emit({ t: "score", player: p.id, faction: f.id, vp, lines });
      }
    }
    this.beat("score");

    const top = Math.max(...s.players.map((p) => p.vp)), reached = top >= s.goal;
    if (reached && (s.era === 2 || this.setup.eras === "dawn")) {
      s.winners = s.players.filter((p) => p.vp === top).map((p) => p.id);
      this.emit({ t: "over", winners: s.winners });
      this.beat("over");
      return;
    }
    yield* this.ejections(s.players.filter((p) => p.guiding && (reached || p.influence <= 0)));
    if (!reached) return;
    s.era = 2;
    const reset = this.lapse;
    if (reset) for (const p of s.players) p.vp = 0;
    s.from = reset ? 0 : top;
    s.goal = s.from + 2 * this.setup.goal;
    this.lapse = false;
    this.emit({ t: "era", era: 2, goal: s.goal, reset });
    this.beat("era");
  }

  private multiplier(p: PlayerState, f: FactionState, kind: IdolKind, owner: number): number {
    let m: number;
    if (this.state.era === 1) m = f.worship === p.id ? 1 : 0;
    else {
      m = (f.worship === p.id ? 0.5 : 0) + (owner === p.id ? 0.5 : 0);
      if (f.worship === p.id && owner !== p.id && p.adapts.includes("Usurper")) m += 0.5;
      if (kind === "affluence") m *= 0.5;
    }
    for (const c of p.adapts) {
      if (c.endsWith(" Devotion")) m *= c.toLowerCase().startsWith(f.id) ? 3 : 0.5;
      if (c.startsWith("Avatar of ")) m *= c.toLowerCase().endsWith(kind) ? 2 : 0.5;
    }
    return m;
  }

  /** Without a single Expand no land would ever rise again, and no idol wake. */
  private lastExpand() { return this.all.flatMap((f) => f.pool).filter((a) => a === "expand").length === 1; }
  private *ejections(leaving: PlayerState[]): Generator<Decision[], void, void> {
    const asks = leaving.map((p) => {
      const f = this.fac(p.guiding!);
      return this.decision(p.id, "eject", [
        { id: "remove", options: AGENDAS.filter((a) => f.pool.includes(a) && !(a === "expand" && this.lastExpand())).map((agenda) => ({ agenda })) },
        { id: "add", options: AGENDAS.map((agenda) => ({ agenda })) },
      ], { faction: f.id });
    });
    const got = yield* this.ask(asks);
    asks.forEach((d, i) => {
      const p = this.state.players[d.player], f = this.fac(d.faction!);
      const swap = (out: Agenda, into: Agenda) => {
        // Two spirits leaving at once may each take out what was not yet the last one.
        if (out === "expand" && this.lastExpand()) into = out;
        f.pool[f.pool.indexOf(out)] = into;
        this.emit({ t: "swap", faction: f.id, player: p.id, out, in: into });
      };
      swap(got[i][0].agenda!, got[i][1].agenda!);
      if (p.adapts.includes("Changer of Ways")) swap(this.pick(f.pool), this.pick(AGENDAS));
      this.worship(f);
      f.guide = null; f.step = null; f.restrained = null; f.queue = [];
      p.guiding = null; p.influence = 0; p.placed = false;
      this.emit({ t: "eject", player: p.id, faction: f.id });
    });
    for (const f of this.all) if (f.guide !== null && f.step) f.step = f.step === "restrain" ? "shape" : f.step === "shape" ? "adapt" : "eject";
    this.beat("eject");
  }
}

const gap = (a: Hex, b: Hex) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[0] + a[1] - b[0] - b[1]));

/** What one player may see: never the seed, another player's choices, or a faction's secret order. */
export const censor = (s: State): State => ({ ...s, factions: Object.fromEntries(BIOMES.map((b) => [b, { ...s.factions[b], queue: [] }])) as unknown as State["factions"] });
export interface View { player: number; state: State; beats: Beat[]; decisions: Decision[]; waiting: number[] }
export function view(g: Game, player: number, since = 0): View {
  return {
    player, state: censor(g.state),
    beats: g.beats.slice(since).map((b) => ({ ...b, after: censor(b.after) })),
    decisions: player < 0 ? [] : g.owed(player), waiting: g.waitingFor(),
  };
}
