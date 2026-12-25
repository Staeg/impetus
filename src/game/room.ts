/**
 * Playing with friends. One browser hosts: it runs the rules, holds the save and sends each guest only what they may see.
 * Browsers find each other through public relays by room code, then talk directly.
 */
import type { JsonValue, Room as Net } from "trystero";
import { RULES_VERSION, type Save, type View } from "../rules/game";
import type { Answer, Setup } from "../rules/types";
import { Rules, type Table } from "./table";

const APP = "impetus-islands-of-the-void", VERSION = `1.${RULES_VERSION}`, SEATS = 5, SLOW = 60_000, PATIENCE = 12_000;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const cleanCode = (s: string) => [...s.toUpperCase()].filter((c) => LETTERS.includes(c)).join("").slice(0, CODE_LENGTH);
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), (n) => LETTERS[n % LETTERS.length]).join("");
const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 16) : "") || "Guest";

export interface Person { name: string; seat: number; ready: boolean; here: boolean; watch: boolean }
export interface Lobby { phase: "lobby" | "game"; rivals: number; strength: "calm" | "keen"; eras: Setup["eras"]; goal: number; people: Person[]; /** Seats that may be handed to the AI, with the votes so far. */ stuck: { seat: number; votes: number }[]; need: number }
/** What stands between a guest and the host. */
export type Trouble = "searching" | "missing" | "blocked" | "offline" | "away" | "version" | null;
export interface Room {
  readonly host: boolean;
  readonly code: string;
  lobby: Lobby | null;
  /** This browser's place in the list of people. */
  you: number;
  trouble: Trouble;
  voted: Set<number>;
  onChange: () => void;
  onTable: (t: Table) => void;
  ready(on: boolean): void;
  watch(on: boolean): void;
  vote(seat: number): void;
  close(): void;
}
/** What the host's browser keeps, so a closed tab never ends a game. */
export interface Hosted { code: string; save: Save; lobby: Lobby; ids: string[] }

type Up = { t: "hello"; version: string; name: string; tab: string } | { t: "ready" | "watch"; on: boolean } | { t: "vote"; seat: number } | { t: "answer"; decision: number; answer: Answer };
type Reply = { host: boolean; error: string | null };
type Down = { t: "lobby"; lobby: Lobby; you: number } | { t: "view"; game: string; fresh: boolean; view: View };

/** Views repeat the whole state many times over, so they shrink about thirtyfold. */
const pack = async (m: Down) => new Uint8Array(await new Response(new Blob([JSON.stringify(m)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
const unpack = async (b: BlobPart) => JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as Down;
/** Survives a refresh, but differs between two tabs of one browser. */
function tab() {
  try { const t = sessionStorage.getItem("impetus.tab") ?? crypto.randomUUID(); sessionStorage.setItem("impetus.tab", t); return t; } catch { return crypto.randomUUID(); }
}
async function connect(code: string) {
  const { joinRoom } = await import("trystero");
  const net: Net = joinRoom({ appId: APP }, code);
  return { net, up: net.makeAction<JsonValue, JsonValue>("up", { kind: "request" }), down: net.makeAction<Uint8Array>("down") };
}
type Line = Awaited<ReturnType<typeof connect>>;

export class Host implements Room {
  readonly host = true;
  readonly code: string;
  lobby: Lobby;
  you = 0;
  trouble: Trouble = null;
  voted = new Set<number>();
  onChange = () => {};
  onTable: (t: Table) => void = () => {};
  onFail: (m: string) => void = () => {};
  /** One id and one live connection for each person, in the order of `lobby.people`. */
  private ids: string[] = ["host"];
  private peers: (string | null)[] = [null];
  private line: Line | null = null;
  private rules: Rules | null = null;
  private table: Table | null = null;
  private votes = new Map<number, Set<string>>();
  private waiting: number[] = [];
  private since = new Map<number, number>();
  private queue: Promise<unknown> = Promise.resolve();
  private game = 0;
  private closed = false;
  private clock = setInterval(() => this.stall(), 5000);

  constructor(name: string, private keep: (h: Hosted | null) => void, private old?: Hosted) {
    this.code = old?.code ?? newCode();
    if (old) { this.lobby = old.lobby; this.ids = old.ids; this.lobby.people.forEach((p, i) => { p.here = i === 0; }); this.peers = old.ids.map(() => null); }
    else this.lobby = { phase: "lobby", rivals: 0, strength: "keen", eras: "both", goal: 100, stuck: [], need: 1, people: [{ name: cleanName(name), seat: 0, ready: true, here: true, watch: false }] };
    connect(this.code).then((line) => {
      if (this.closed) { void line.net.leave(); return; }
      this.line = line;
      line.up.onRequest((m, c) => this.hear(m as unknown as Up, c.userId, c.peerId) as unknown as JsonValue);
      line.net.onPeerLeave(({ peerId }) => this.gone(peerId));
      line.net.onError((e) => { if (e.code === "relay-failed") { this.trouble = "offline"; this.onChange(); } else if (e.code === "peer-connect-failed" && this.lobby.phase === "lobby" && !this.trouble) { this.trouble = "blocked"; this.onChange(); } });
    }).catch((e: unknown) => { console.error(e); this.trouble = "offline"; this.onChange(); });
  }
  /** Carries on with a kept game. Called once the listeners are in place. */
  resume() { if (this.old) this.run({ save: this.old.save }); }

  private hear(m: Up, user: string, peer: string): Reply {
    const no = (error: string): Reply => ({ host: true, error });
    if (!m || typeof m !== "object") return no("?");
    if (m.t === "hello") {
      if (m.version !== VERSION) return no("version");
      this.welcome(`${user}/${String(m.tab).slice(0, 40)}`, user, peer, cleanName(m.name));
      return { host: true, error: null };
    }
    const n = this.peers.indexOf(peer), p = this.lobby.people[n];
    if (n < 1) return no("Join the room first.");
    if (m.t === "answer") return p.seat < 0 || !this.rules ? no("You are watching this game.") : (this.rules.answer(p.seat, m.decision, m.answer).then((error) => ({ host: true, error })) as unknown as Reply);
    if (m.t === "vote") this.count(m.seat, this.ids[n]);
    else if (this.lobby.phase === "lobby" && m.t === "ready") p.ready = !!m.on;
    else if (this.lobby.phase === "lobby" && m.t === "watch") { p.watch = !!m.on; p.ready = p.watch; }
    this.tell();
    return { host: true, error: null };
  }
  private welcome(id: string, user: string, peer: string, name: string) {
    const people = this.lobby.people;
    this.unblock();
    let n = this.ids.indexOf(id);
    // Someone who closed the page comes back with a new tab: give them the seat they left.
    if (n < 0) n = this.ids.findIndex((x, i) => i > 0 && x.startsWith(`${user}/`) && !people[i].here);
    if (n < 0) {
      n = people.length;
      const watch = this.lobby.phase === "game" || people.filter((p) => !p.watch).length >= SEATS;
      people.push({ name, seat: this.spare(), ready: watch, here: true, watch });
    }
    if (this.lobby.phase === "lobby") people[n].name = name;
    this.ids[n] = id; this.peers[n] = peer; people[n].here = true;
    this.votes.delete(people[n].seat); this.since.delete(people[n].seat);
    this.stall(false);
    this.tell();
    if (this.lobby.phase === "game") this.rules?.send({ kind: "again", seat: people[n].seat });
  }
  /** The hint about a failed connection is only for the lobby, until somebody gets in. */
  private unblock() { if (this.trouble === "blocked") this.trouble = null; }
  /** Those who watch sit at -1, -2 and so on. */
  private spare() { return Math.min(0, ...this.lobby.people.map((p) => p.seat)) - 1; }
  private gone(peer: string) {
    const n = this.peers.indexOf(peer);
    if (n < 1) return;
    this.peers[n] = null;
    const p = this.lobby.people[n];
    p.here = false;
    if (this.lobby.phase === "game") this.rules?.send({ kind: "drop", seat: p.seat });
    // Before a game there is no seat to hold, and nobody misses someone who only watched.
    if (this.lobby.phase === "lobby" || p.seat < 0) { this.lobby.people.splice(n, 1); this.ids.splice(n, 1); this.peers.splice(n, 1); }
    this.stall(false);
    this.tell();
  }

  private send(n: number, m: Down) {
    const peer = this.peers[n];
    if (peer) this.queue = this.queue.then(async () => { await this.line?.down.send(await pack(m), { target: peer }); }).catch(() => { /* they left; the room hears of it separately */ });
  }
  private tell() { this.lobby.people.forEach((_, n) => { if (n) this.send(n, { t: "lobby", lobby: structuredClone(this.lobby), you: n }); }); this.onChange(); }

  set(p: Partial<Pick<Lobby, "rivals" | "strength" | "eras" | "goal">>) { Object.assign(this.lobby, p); this.tell(); }
  ready() { /* the host starts the game instead */ }
  watch() { /* the host always plays */ }
  get seated() { return this.lobby.people.filter((p) => !p.watch); }
  get rivals() { return Math.min(this.lobby.rivals, SEATS - this.seated.length); }
  get able() { return this.seated.every((p) => p.ready) && this.seated.length + this.rivals > 1; }

  begin(aiNames: string[]) {
    if (!this.able) return;
    this.unblock();
    const l = this.lobby, n = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
    let seat = 0, out = -1;
    for (const p of l.people) p.seat = p.watch ? out-- : seat++;
    l.phase = "game";
    this.run({ setup: { seed: n(), look: n(), goal: l.goal, eras: l.eras, seats: [...this.seated.map((p) => ({ name: p.name })), ...aiNames.slice(0, this.rivals).map((name) => ({ name, ai: l.strength }))] } });
    this.tell();
  }
  private run(how: { setup: Setup } | { save: Save }) {
    const rules = (this.rules = new Rules()), game = ++this.game, first = new Set("setup" in how ? this.lobby.people.map((p) => p.seat) : []);
    this.votes.clear(); this.since.clear(); this.voted.clear(); this.waiting = []; this.lobby.stuck = [];
    const table: Table = (this.table = { seat: 0, mode: "host", resumed: "save" in how, onView: () => {}, answer: (d, a) => rules.answer(0, d, a), close: () => { rules.onViews = () => {}; rules.stop(); if (this.rules === rules) this.rules = null; } });
    rules.onFail = (m) => this.onFail(m);
    rules.onViews = (views, save, over) => {
      this.keep(over ? null : structuredClone({ code: this.code, save, lobby: this.lobby, ids: this.ids }));
      for (const v of views) {
        if (v.player === 0) { table.onView(v); this.waiting = v.waiting; continue; }
        const n = this.lobby.people.findIndex((p) => p.seat === v.player);
        if (n > 0) this.send(n, { t: "view", game: `${game}:${v.player}`, fresh: first.delete(v.player), view: v });
      }
      this.stall();
    };
    const seats = this.lobby.people.filter((p) => p.here).map((p) => p.seat);
    rules.send("setup" in how ? { kind: "start", setup: how.setup, seats } : { kind: "load", save: how.save, seats });
    this.onTable(table);
  }
  /** Back to the lobby with the same people. */
  again() {
    this.table?.close();
    this.lobby.phase = "lobby"; this.lobby.stuck = [];
    for (let n = this.ids.length - 1; n > 0; n--) if (!this.peers[n]) { this.lobby.people.splice(n, 1); this.ids.splice(n, 1); this.peers.splice(n, 1); }
    this.lobby.people.forEach((p, n) => { p.ready = !n || p.watch; });
    this.tell();
  }

  /** Works out who holds everyone up: anyone who is away, or has kept the others waiting for a minute. */
  private stall(tell = true) {
    if (this.lobby.phase !== "game") return;
    const now = Date.now(), late: number[] = [];
    for (const s of [...this.since.keys()]) if (!this.waiting.includes(s)) { this.since.delete(s); this.votes.delete(s); }
    for (const s of this.waiting) {
      if (!this.since.has(s)) this.since.set(s, now);
      const p = this.lobby.people.find((x) => x.seat === s);
      if (s > 0 && p && (!p.here || (now - this.since.get(s)! > SLOW && !this.waiting.includes(0)))) late.push(s);
    }
    const stuck = late.map((seat) => ({ seat, votes: this.votes.get(seat)?.size ?? 0 })), was = JSON.stringify([this.lobby.stuck, this.lobby.need]);
    this.lobby.stuck = stuck;
    // More than half of the players who are here and not late themselves.
    this.lobby.need = Math.floor(this.lobby.people.filter((p) => p.here && p.seat >= 0 && !late.includes(p.seat)).length / 2) + 1;
    if (tell && was !== JSON.stringify([stuck, this.lobby.need])) this.tell();
  }
  vote(seat: number) { this.voted.add(seat); this.count(seat, "host"); this.tell(); }
  private count(seat: number, by: string) {
    const from = this.lobby.people[this.ids.indexOf(by)], p = this.lobby.people.find((x) => x.seat === seat);
    if (!p || !from || from.seat < 0 || from.seat === seat || !this.lobby.stuck.some((s) => s.seat === seat)) return;
    const set = this.votes.get(seat) ?? new Set<string>();
    this.votes.set(seat, set.add(by));
    this.stall(false);
    if (set.size < this.lobby.need) return;
    // The seat goes to the AI for good. Its owner may still watch.
    this.votes.delete(seat); this.voted.delete(seat);
    const n = this.lobby.people.indexOf(p);
    this.rules?.send({ kind: "drop", seat });
    p.seat = this.spare(); p.watch = true;
    if (p.here) this.rules?.send({ kind: "again", seat: p.seat });
    else { this.lobby.people.splice(n, 1); this.ids.splice(n, 1); this.peers.splice(n, 1); }
    this.rules?.send({ kind: "ai", player: seat });
    this.lobby.stuck = this.lobby.stuck.filter((s) => s.seat !== seat);
  }
  close() { this.closed = true; clearInterval(this.clock); void this.queue.then(() => this.line?.net.leave()); }
}

export class Guest implements Room {
  readonly host = false;
  lobby: Lobby | null = null;
  you = -1;
  trouble: Trouble = "searching";
  voted = new Set<number>();
  onChange = () => {};
  onTable: (t: Table) => void = () => {};
  private line: Line | null = null;
  /** The host's connection, and who they are: nobody else may take over the room. */
  private at: string | null = null;
  private who: string | null = null;
  private table: Table | null = null;
  private game = "";
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  private patience = setTimeout(() => this.worry("missing"), PATIENCE);

  constructor(readonly code: string, private name: string) {
    connect(code).then((line) => {
      if (this.closed) { void line.net.leave(); return; }
      this.line = line;
      line.up.onRequest(() => ({ host: false, error: null }));
      line.down.onMessage((b, c) => { if (!this.who || c.userId === this.who) this.queue = this.queue.then(async () => this.hear(await unpack(b as unknown as BlobPart))).catch((e: unknown) => console.error(e)); });
      line.net.onPeerJoin(({ peerId, userId }) => void this.greet(peerId, userId));
      line.net.onPeerLeave(({ peerId }) => { if (peerId === this.at) { this.at = null; this.trouble = "away"; this.onChange(); } });
      line.net.onError((e) => { if (e.code === "relay-failed") this.worry("offline"); else if (e.code === "peer-connect-failed") this.worry("blocked"); });
    }).catch((e: unknown) => { console.error(e); this.worry("offline"); });
  }
  /** Explains a silence, unless the host has been heard already. */
  private worry(t: Trouble) { if (!this.at && !this.closed && this.trouble !== "away" && this.trouble !== "version") { this.trouble = t; this.onChange(); } }
  private async greet(peer: string, user: string) {
    if (this.who && this.who !== user) return;
    const r = await this.ask({ t: "hello", version: VERSION, name: this.name, tab: tab() }, peer);
    if (!r?.host || this.closed) return;
    clearTimeout(this.patience);
    this.at = peer; this.who = user;
    this.trouble = r.error ? "version" : null;
    this.onChange();
  }
  private async ask(m: Up, target = this.at): Promise<Reply | null> {
    if (!this.line || !target) return null;
    try { return (await this.line.up.request(m as unknown as JsonValue, { target, timeoutMs: 10_000 })) as unknown as Reply; } catch { return null; }
  }
  private hear(m: Down) {
    if (this.closed) return;
    if (m.t === "lobby") {
      this.lobby = m.lobby; this.you = m.you;
      for (const s of this.voted) if (!m.lobby.stuck.some((x) => x.seat === s)) this.voted.delete(s);
      this.onChange();
      return;
    }
    if (m.game !== this.game || !this.table) {
      this.game = m.game;
      this.table = { seat: m.view.player, mode: "guest", resumed: !m.fresh, onView: () => {}, close: () => { this.table = null; }, answer: async (decision, answer) => { const r = await this.ask({ t: "answer", decision, answer }); return r ? r.error : "The host did not answer. Try again in a moment."; } };
      this.onTable(this.table);
    }
    this.table.onView(m.view);
    this.table.resumed = true;
  }
  ready(on: boolean) { void this.ask({ t: "ready", on }); }
  watch(on: boolean) { void this.ask({ t: "watch", on }); }
  vote(seat: number) { this.voted.add(seat); void this.ask({ t: "vote", seat }); this.onChange(); }
  close() { this.closed = true; clearTimeout(this.patience); void this.line?.net.leave(); }
}
