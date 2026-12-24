/** Everything between the rules, the world and the screen: what is shown, what is picked, what happens next. */
import * as THREE from "three";
import { BIOMES, type Biome, type IdolKind } from "../world/biomes";
import { centre, hexAt, key, type Hex } from "../world/hex";
import type { Stage } from "../world/stage";
import type { Choice, World } from "../world/world";
import { landsOf } from "../rules/board";
import { Game, type Save, type View } from "../rules/game";
import type { Agenda, Beat, Decision, Option, Part, Setup, State } from "../rules/types";
import { SCENES } from "../rules/scenes";
import { FIRST_DAWN, forget } from "./lessons";
import { Rules, solo, type Table } from "../game/table";
import { Guest, Host, cleanCode, type Hosted, type Room } from "../game/room";
import { Theatre } from "../game/theatre";
import { Floats } from "./floats";
import { calm, recall, remember, settings, type Settings } from "./settings";

export type Screen = "menu" | "setup" | "friends" | "game";
export type Panel = "codex" | "settings" | "chronicle" | "results" | "leave" | null;
export interface Step { d: Decision; part: Part; index: number }

const AI_NAMES = ["Catherine", "Amadeus", "Eudokia", "Grem", "Hanno", "Ivah", "Kairos", "Dumisai"];

/** The room this tab is in, so a refresh returns to it. */
function stay(room?: { host: boolean; code: string } | null): { host: boolean; code: string } | null {
  try {
    if (room === null) sessionStorage.removeItem("impetus.room"); else if (room) sessionStorage.setItem("impetus.room", JSON.stringify(room));
    return JSON.parse(sessionStorage.getItem("impetus.room") ?? "null");
  } catch { return null; }
}

export class App {
  screen: Screen = "menu";
  panel: Panel = null;
  term = "Spirit";
  table: Table | null = null;
  view: View | null = null;
  /** The state on screen; it trails the rules while a turn plays. */
  shown: State | null = null;
  beats: Beat[] = [];
  selected: Biome | null = null;
  place: Hex | null = null;
  /** Answers so far, one slot per part of each open decision. */
  picks = new Map<number, (number | null)[]>();
  at = 0;
  /** The agenda card in hand, before its place is chosen. */
  card: Agenda | null = null;
  sending = false;
  note = "";
  replaying: Beat | null = null;
  title: { big: string; small: string } | null = null;
  setup: Setup;
  readonly theatre: Theatre;
  readonly floats: Floats;
  /** Hooks for the tutorial and the network, which live elsewhere. */
  onChange: () => void = () => {};
  over = false;
  private subs = new Set<() => void>();
  private feed: Promise<void> = Promise.resolve();

  constructor(readonly stage: Stage, readonly world: World) {
    this.setup = this.fresh();
    this.theatre = new Theatre(world);
    this.floats = new Floats(stage.camera);
    this.theatre.float = (t, at, tone, colour) => this.floats.add(t, at, tone, colour);
    this.theatre.onGrow = () => { if (!this.stage.touched) this.home(); };
    this.theatre.onShot = (points, secs) => this.shoot(points, secs);
    this.theatre.onBeat = (b) => this.beat(b);
    stage.onFrame = (dt) => { this.theatre.tick(dt); this.floats.update(dt * world.rate); };
    this.apply();
    this.listen();
  }

  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  bump() {
    this.onChange();
    for (const f of this.subs) f();
    // Once the new interface is laid out, the world makes room for it.
    if (!this.looking) { this.looking = true; requestAnimationFrame(() => { this.looking = false; this.look(); }); }
  }
  private looking = false;
  private framed = "";
  /** Space kept free at the bottom: the tallest tray seen in this window, so the camera stays calm. */
  private keep = 0;
  private look() {
    if (this.screen !== "game" || !this.shown || this.stage.touched) return;
    const f = this.free(), key = [Object.values(f).map((n) => Math.round(n / 12)), this.world.choices.length > 20, Object.keys(this.shown.owner).length, this.shown.idols.length, this.shown.players.map((p) => !p.guiding)].join();
    if (key === this.framed || this.playing) return;
    this.framed = key;
    this.home();
  }
  get me() { return this.table?.seat ?? 0; }
  get playing() { return this.theatre.playing; }

  // --- settings ------------------------------------------------------------------

  set<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; remember("settings", settings); this.apply(); this.bump(); }
  private apply() {
    this.theatre.speed = settings.speed || 1;
    this.theatre.instant = settings.speed === 0;
    document.documentElement.style.setProperty("--text", String(settings.text));
    document.documentElement.classList.toggle("calm", calm());
    this.stage.choose({ auto: null, high: 0, medium: 2, low: 3 }[settings.quality]);
  }

  // --- games -----------------------------------------------------------------------

  /** The next game's setup is made early, so its world already turns behind the menu. */
  fresh(): Setup {
    const n = () => Math.floor(Math.random() * 2 ** 31);
    const last = recall<{ rivals: number; strength: "calm" | "keen"; goal: number; eras: Setup["eras"] }>("setup", { rivals: 3, strength: "keen", goal: 100, eras: "both" });
    return { seed: n(), look: n(), goal: last.goal, eras: last.eras, seats: this.seats(last.rivals, last.strength) };
  }
  seats(rivals: number, ai: "calm" | "keen") { return [{ name: settings.name || "You" }, ...AI_NAMES.slice(0, rivals).map((name) => ({ name, ai }))]; }
  /** Shows the coming world on the menu. */
  async backdrop() {
    const s = new Game({ ...this.setup, seats: this.setup.seats.map((x) => ({ ...x, ai: undefined })), eras: "both" }).beats[0].after;
    await this.world.show({ ...s, players: [] }, s.look);
    this.stage.setHour(0.06);
  }
  get saved(): Save | null { return recall<Save | null>("save", null); }
  play(setup: Setup) {
    const [, ...rivals] = setup.seats;
    remember("setup", { rivals: rivals.length, strength: rivals[0]?.ai ?? "keen", goal: setup.goal, eras: setup.eras });
    this.begin(this.alone({ setup }));
  }
  /** One rule, played out in a prepared situation. */
  scene(id: string) { const x = SCENES[id]; this.begin(this.alone({ setup: { seed: x.seed, look: 7, goal: 100, eras: "both", scene: id, seats: [{ name: "You" }, { name: "Catherine", ai: "keen" }] } })); }
  learn() { forget(); this.begin(this.alone({ setup: { ...FIRST_DAWN, seats: [{ name: settings.name || "You" }, FIRST_DAWN.seats[1]] } })); }
  resume() { const save = this.saved; if (save) this.begin(this.alone({ save })); }
  private alone(how: { setup: Setup } | { save: Save }) {
    const rules = new Rules();
    rules.onFail = (m) => this.fail(m);
    return solo(rules, how, (s, over) => { if (!s.setup.scene) remember("save", over ? null : s); });
  }
  fail(message: string) { console.error(message); this.note = message; remember("save", null); void this.leave(); }

  // --- friends ---------------------------------------------------------------------

  room: Room | null = null;
  /** A code from an invite link. */
  invite = "";
  get hosting() { return this.room instanceof Host ? this.room : null; }
  get hosted(): Hosted | null { return recall<Hosted | null>("hosted", null); }
  openRoom(old?: Hosted) {
    const h = new Host(settings.name || "Host", (x) => remember("hosted", x), old);
    h.onFail = (m) => { console.error(m); void this.leave().then(() => { remember("hosted", null); this.note = m; this.screen = "friends"; this.bump(); }); };
    this.sit(h);
    h.resume();
  }
  hostAgain() { const h = this.hosted; if (h) this.openRoom(h); }
  enter(code: string) { this.sit(new Guest(code, settings.name || "Guest")); }
  private sit(room: Room) {
    this.room?.close();
    this.room = room; this.note = ""; this.screen = "friends";
    stay({ host: room.host, code: room.code });
    room.onChange = () => {
      if (this.room !== room) return;
      // The host went back to the lobby.
      if (!room.host && room.lobby?.phase === "lobby" && this.screen === "game") void this.toLobby();
      this.bump();
    };
    room.onTable = (t) => { if (this.room === room) this.begin(t); };
    this.bump();
  }
  beginRoom() { this.hosting?.begin(AI_NAMES); }
  rematch() { this.hosting?.again(); void this.toLobby(); }
  private async toLobby() { await this.clear(); this.screen = "friends"; this.bump(); }
  /** After a refresh, go straight back to the room. An invite link only fills in the code. */
  arrive() {
    const code = /^#join=(.+)$/.exec(location.hash)?.[1], was = stay();
    if (code) { this.invite = cleanCode(code); this.screen = "friends"; history.replaceState(null, "", location.pathname + location.search); }
    if (was && (!code || this.invite === was.code)) { if (!was.host) this.enter(was.code); else if (this.hosted?.code === was.code) this.hostAgain(); }
    this.bump();
  }

  begin(table: Table) {
    this.table?.close();
    this.table = table;
    this.reset();
    this.screen = "game"; this.panel = null; this.note = "";
    this.stage.turning = false;
    table.onView = (v) => { this.feed = this.feed.then(() => this.take(table, v)); };
    this.bump();
  }
  private reset() {
    this.view = null; this.shown = null; this.beats = []; this.selected = null; this.place = null; this.picks.clear(); this.at = 0; this.card = null;
    this.sending = false; this.replaying = null; this.title = null; this.over = false; this.fresher = true;
    this.offer();
  }
  private fresher = true;

  /** One view from the rules: play what is new, then offer the choices. */
  private async take(table: Table, v: View) {
    if (this.table !== table) return;
    if (v.beats[0]?.n === 0 && this.beats.length) { this.beats = []; this.fresher = true; }
    this.view = v;
    let news = v.beats;
    if (this.fresher) {
      this.fresher = false;
      // A new game starts from its first beat. A resumed one starts where it stopped.
      const from = table.resumed ? v.beats.length : 1;
      this.beats = v.beats.slice(0, from);
      this.shown = this.beats.at(-1)!.after;
      await this.world.show(this.shown, this.shown.look);
      this.home(); this.clock();
      this.bump();
      news = v.beats.slice(from);
    }
    if (this.replaying) await this.endReplay();
    const from = this.shown!;
    const quiet = this.world.choices.length;
    this.world.choices = []; this.world.shut = [];
    if (quiet) this.bump();
    if (this.table !== table) return;
    await this.theatre.play(news, from);
    this.stage.cut();
    if (this.table !== table) return;
    this.shown = v.state;
    this.sending = false;
    this.open(v.decisions);
    if (v.state.winners && !this.over) { this.over = true; this.panel = "results"; remember("played", true); }
    this.bump();
  }

  /** Wars and the change of era get a closer look, if the player wants one. */
  private shoot(points: THREE.Vector3[], secs: number) {
    if (settings.camera === "off" || calm()) return;
    const film = settings.camera === "cinematic", s = this.stage, era = points.length > 12 && !this.world.wars.length;
    // Turn to the side that shows the chasm between two peoples more squarely.
    const [a, b] = points, view = s.controls.target.clone().sub(s.camera.position), side = a && b ? (b.x - a.x) * view.x + (b.z - a.z) * view.z : 1, cross = a && b ? (b.x - a.x) * view.z - (b.z - a.z) * view.x : 1;
    s.play({ points, near: era ? -0.05 : film ? 0.42 : 0.2, round: (Math.sign(side * cross) || 1) * (film ? 0.105 : 0.055), lower: film ? 0.16 : 0.06, secs }, this.free());
  }
  private beat(b: Beat) {
    if (!this.replaying) { this.beats.push(b); this.shown = b.after; }
    this.clock();
    const era = b.events.find((e) => e.t === "era");
    if (b.kind === "start" && b.turn === 1) this.herald("Genesis", "Every people acts on its own before the first turn");
    if (era && era.t === "era") this.herald("Dusk", `The new goal is ${era.goal} VP`);
    this.bump();
  }
  private herald(big: string, small: string) {
    const t = { big, small };
    this.title = t;
    setTimeout(() => { if (this.title === t) { this.title = null; this.bump(); } }, 2600);
  }
  /** The sky follows the leader. */
  private clock() {
    const s = this.shown;
    if (!s) return;
    const top = Math.max(0, ...s.players.map((p) => p.vp)), k = Math.min(1, Math.max(0, (top - s.from) / Math.max(1, s.goal - s.from)));
    this.stage.setHour(s.era === 1 ? 0.03 + 0.47 * k : 0.72 + 0.28 * k);
  }

  async leave() {
    this.room?.close(); this.room = null; stay(null);
    await this.clear();
  }
  private async clear() {
    const table = this.table;
    this.table = null;
    table?.close();
    await this.theatre.stop();
    this.floats.clear();
    this.reset();
    this.screen = "menu"; this.panel = null;
    this.world.influenceView = false;
    this.setup = this.fresh();
    await this.backdrop();
    this.stage.turning = true;
    this.home();
    this.bump();
  }

  // --- choosing -----------------------------------------------------------------------

  get steps(): Step[] { return this.playing || this.replaying || this.sending ? [] : (this.view?.decisions ?? []).flatMap((d) => d.parts.map((part, index) => ({ d, part, index }))); }
  get step(): Step | null { return this.steps[this.at] ?? null; }
  pickOf(s: Step) { return this.picks.get(s.d.id)?.[s.index] ?? null; }
  get ready() { const s = this.steps; return s.length > 0 && s.every((x) => this.pickOf(x) !== null); }

  private open(list: Decision[]) {
    this.picks.clear(); this.at = 0; this.card = null;
    for (const d of list) this.picks.set(d.id, d.parts.map((p) => {
      if (p.options.length === 1) return 0;
      // Your own people are the sensible default in their wars.
      if (p.id === "side") return Math.max(0, p.options.findIndex((o) => o.faction === d.faction));
      return null;
    }));
    const first = this.steps.findIndex((s) => this.pickOf(s) === null);
    this.at = Math.max(0, first);
    this.offer();
  }
  go(n: number) { this.at = n; this.card = null; this.offer(); this.bump(); }

  /** Takes an option for the step in hand and moves on to the next open one. */
  pick(n: number) {
    const s = this.step;
    if (!s || !s.part.options[n]) return;
    const slot = this.picks.get(s.d.id)!, first = slot[s.index] === null;
    slot[s.index] = n;
    if (s.part.options[n].agenda) this.card = s.part.options[n].agenda!;
    if (first) { const next = this.steps.findIndex((x) => this.pickOf(x) === null); if (next >= 0) { this.at = next; this.card = null; } }
    this.offer(); this.bump();
  }
  /** Chooses an agenda card. Expand still needs its place. */
  hold(a: Agenda) {
    const s = this.step;
    if (!s) return;
    const own = s.part.options.flatMap((o, i) => (o.agenda === a ? [i] : []));
    if (own.length === 1) { this.pick(own[0]); return; }
    this.card = a;
    if (!own.includes(this.pickOf(s) ?? -1)) this.picks.get(s.d.id)![s.index] = null;
    this.offer(); this.bump();
  }
  /** Options that are chosen by pointing at the world. */
  get spots(): number[] {
    const s = this.step;
    if (!s) return [];
    return s.part.options.flatMap((o, i) => (o.ground || o.hex || (o.faction && !o.agenda) ? (o.agenda && o.agenda !== this.card ? [] : [i]) : []));
  }
  /** Walks through the places without a pointer. */
  cycle(by: number) {
    const spots = this.spots, s = this.step;
    if (!spots.length || !s) return;
    const now = spots.indexOf(this.pickOf(s) ?? -1), at = this.at, card = this.card;
    this.pick(spots[(now + by + spots.length + (now < 0 && by < 0 ? 1 : 0)) % spots.length]);
    if (this.at !== at) { this.at = at; this.card = card; this.offer(); this.bump(); }
  }

  /** Tells the world what is on offer. */
  offer() {
    const w = this.world, s = this.step, state = this.shown;
    w.hover = null; w.ghost = null; w.lean = null; w.shut = [];
    if (!s || !state) { w.choices = []; w.picked = null; return; }
    const spot = (o: Option, id: number): Choice => {
      if (o.ground) { const a = centre(...o.ground.a), b = centre(...o.ground.b); return { id, hexes: [o.ground.a, o.ground.b], at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], edge: true }; }
      if (o.hex) return { id, hexes: [o.hex], at: centre(...o.hex) };
      const h = w.heart(o.faction!) ?? [0, 0];
      return { id, hexes: landsOf(state, o.faction!), at: centre(...h) };
    };
    w.choices = this.spots.map((i) => spot(s.part.options[i], i));
    w.picked = this.pickOf(s);
    if (s.part.id === "guide") w.shut = BIOMES.filter((b) => !s.part.options.some((o) => o.faction === b) && state.factions[b].guide === null);
    this.preview();
  }
  private preview() {
    const w = this.world, v = this.steps.find((s) => s.d.kind === "vagrant")?.d;
    if (!v) return;
    const got = this.picks.get(v.id)!, by = (id: Part["id"]) => { const i = v.parts.findIndex((p) => p.id === id); return i < 0 || got[i] === null ? null : v.parts[i].options[got[i]!]; };
    const people = by("guide")?.faction, kind = by("idol")?.idol as IdolKind | undefined;
    w.lean = people ? { player: this.me, biome: people } : null;
    const over = this.step?.part.id === "place" && w.hover !== null ? this.step.part.options[w.hover]?.hex : null;
    const hex = over ?? by("place")?.hex;
    w.ghost = kind && hex ? { kind, owner: this.me, hex } : null;
  }

  async confirm() {
    if (!this.ready || !this.table || this.sending) return;
    const table = this.table, list = (this.view?.decisions ?? []).map((d) => [d.id, this.picks.get(d.id)!.map((n) => n!)] as const);
    this.sending = true; this.note = "";
    this.offer(); this.bump();
    for (const [id, a] of list) {
      const error = await table.answer(id, a);
      if (error && this.table === table) { this.sending = false; this.note = error; this.offer(); this.bump(); return; }
    }
  }

  // --- chronicle -------------------------------------------------------------------------

  async replay(b: Beat) {
    if (this.playing || !this.shown) return;
    const before = this.beats[this.beats.indexOf(b) - 1]?.after ?? b.after;
    this.replaying = b; this.panel = null; this.offer(); this.bump();
    await this.world.show(before);
    for (const e of b.events) if (e.t === "war") this.world.startWar(e.war);
    await this.theatre.play([b], before);
    this.stage.cut();
    if (this.replaying === b) await this.endReplay();
  }
  private async endReplay() {
    await this.theatre.stop();
    await this.world.show(this.shown!);
    this.replaying = null;
    this.clock(); this.offer(); this.bump();
  }

  // --- looking around ----------------------------------------------------------------------

  /** The part of the window the interface leaves to the world. */
  free() {
    const box = (id: string) => { const e = document.getElementById(id); const r = e?.getBoundingClientRect(); return r?.width ? r : null; };
    const w = innerWidth, h = innerHeight, small = w <= 720;
    if (this.screen !== "game") return small ? { top: 60, bottom: h * 0.52, left: 10, right: 10 } : { top: 30, bottom: 30, left: Math.min(w * 0.42, 520), right: 20 };
    const top = small ? (box("lesson")?.bottom ?? box("crests")?.bottom ?? 120) : (box("top")?.bottom ?? 60);
    const tray = document.getElementById("tray");
    if (tray && !tray.classList.contains("slim")) this.keep = Math.max(this.keep, h - tray.getBoundingClientRect().top);
    return { top: top + 4, bottom: Math.min(h * 0.5, this.keep || 150), left: small ? 8 : (box("crests")?.right ?? 190) + 10, right: small ? 8 : w - Math.min(w, box("inspector")?.left ?? w, box("lesson")?.left ?? w) + 14 };
  }
  home(now = false) { this.stage.frame(this.world.outline(), this.free(), now || calm()); }
  select(b: Biome | null, place: Hex | null = null) { this.selected = b; this.place = place; this.world.marks = place ? [place] : b && this.shown ? landsOf(this.shown, b) : []; this.bump(); }
  mark(hexes: Hex[], factions: Biome[]) { this.world.marks = hexes.length ? hexes : this.shown ? factions.flatMap((b) => landsOf(this.shown!, b)) : []; }
  unmark() { this.select(this.selected, this.place); }
  spirits(on = !this.world.influenceView) { this.world.influenceView = on; this.bump(); }
  show(p: Panel, term?: string) { this.panel = p; if (term) this.term = term; this.bump(); }

  private listen() {
    const c = this.stage.canvas, ray = new THREE.Raycaster(), sea = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p = new THREE.Vector3(), ndc = new THREE.Vector2();
    const under = (e: PointerEvent) => {
      ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      ray.setFromCamera(ndc, this.stage.camera);
      return ray.ray.intersectPlane(sea, p) ? { hex: hexAt(p.x, p.z), choice: this.world.choiceAt(p.x, p.z, hexAt(p.x, p.z)) } : null;
    };
    let down = [0, 0];
    c.addEventListener("pointermove", (e) => {
      if (this.screen !== "game" || e.buttons) return;
      const h = under(e)?.choice?.id ?? null;
      if (h === this.world.hover) return;
      this.world.hover = h;
      this.preview();
      c.style.cursor = h === null ? "grab" : "pointer";
    });
    c.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    c.addEventListener("pointerup", (e) => {
      if (this.screen !== "game" || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const at = under(e);
      if (at?.choice) { this.pick(at.choice.id); return; }
      const s = this.shown, k = at && key(...at.hex), b = k ? (s?.owner[k] ?? null) : null;
      this.select(b, at && (b || s?.idols.some((i) => key(...i.hex) === k)) ? at.hex : null);
    });
    addEventListener("resize", () => { this.keep = 0; requestAnimationFrame(() => this.home(true)); });
    addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") { if (this.panel) this.show(null); else if (this.selected || this.place) this.select(null); else if (this.screen === "game") this.show("leave"); return; }
      if (this.screen !== "game" || this.panel) return;
      const button = e.target instanceof HTMLButtonElement;
      if (e.key === " " && !button && this.playing) { e.preventDefault(); this.theatre.skip(); }
      else if (e.key === "Enter" && !button) void this.confirm();
      else if (e.key === "ArrowRight") this.cycle(1);
      else if (e.key === "ArrowLeft") this.cycle(-1);
      else if (e.key === "i") this.spirits();
      else if (e.key === "h") this.home();
    });
  }
}
