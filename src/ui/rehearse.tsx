/**
 * Paints the real interface in its main states once, all but invisibly, while the page loads.
 * Browsers prepare a small graphics program the first time they paint a new kind of label or panel. Mid-game that would freeze a few frames.
 */
import { render } from "preact";
import { BIOMES } from "../world/biomes";
import { ADAPTS, SHAPES } from "../rules/cards";
import { Game } from "../rules/game";
import { AGENDAS, IDOLS, MODS, type Decision, type Option, type Part, type War } from "../rules/types";
import type { App, Panel } from "./app";
import { Chronicle, Crests, Inspector, Mine, Top } from "./hud";
import { Codex, Leave } from "./screens";
import { AppContext, Icon, Signs } from "./parts";
import { Tray } from "./tray";

export async function rehearse(app: App) {
  const box = document.createElement("div");
  box.id = "rehearsal"; box.setAttribute("aria-hidden", "true"); box.inert = true;
  document.body.append(box);

  const seats = [{ name: "You" }, { name: "Catherine" }, { name: "Amadeus" }], g = new Game({ seed: 3, look: 3, goal: 100, eras: "both", seats }), s = structuredClone(g.state);
  const war: War = { id: 1, a: "plains", b: "mesa", declared: 1, ground: null };
  s.wars = [war]; s.players[0].vp = 40; s.players[1].vp = 70; s.players[0].adapts = Object.keys(ADAPTS).slice(0, 1);
  BIOMES.forEach((b, i) => { const f = s.factions[b]; f.played = AGENDAS[i % 4]; f.gold = 12 + i; f.regard[BIOMES[(i + 1) % 6]] = i - 3; if (i < 3) { f.guide = f.worship = i; s.players[i].guiding = b; } });
  s.idols = IDOLS.map((kind, owner) => ({ kind, owner, hex: Object.keys(s.owner)[owner].split(",").map(Number) as [number, number] }));

  const one = (kind: Decision["kind"], id: Part["id"], options: Option[], extra: Partial<Decision> = {}): Decision => ({ id: 1, player: 0, kind, faction: "mountain", parts: [{ id, options }], ...extra });
  const vagrant = g.owed(0)[0];
  /** A stand-in for the app: the real one, with these fields laid over it. */
  const as = (o: { list?: Decision[]; pick?: number | null; at?: number; panel?: Panel; playing?: boolean; selected?: App["selected"]; card?: App["card"] }) => {
    const list = o.list ?? [], steps = list.flatMap((d) => d.parts.map((part, index) => ({ d, part, index })));
    const fields = { shown: s, view: { waiting: [1] }, beats: g.beats, steps, step: steps[o.at ?? 0] ?? null, at: o.at ?? 0, picks: new Map(list.map((d) => [d.id, d.parts.map(() => o.pick ?? null)])), card: o.card ?? null, panel: o.panel ?? null, playing: !!o.playing, selected: o.selected ?? null, place: null, replaying: null, me: 0, subscribe: () => () => {} };
    return Object.create(app, Object.fromEntries(Object.entries(fields).map(([k, value]) => [k, { value, writable: true }]))) as App;
  };
  const agendas = AGENDAS.map((agenda) => ({ agenda }));
  const scenes: App[] = [
    as({ playing: true }), as({ list: [vagrant], selected: "river" }), as({ list: [vagrant], at: 1, pick: 0 }), as({ list: [vagrant], at: 2 }),
    as({ list: [one("agenda", "agenda", agendas)], selected: "plains" }), as({ list: [one("agenda", "agenda", agendas)], pick: 0, card: "trade" }), as({}),
    as({ list: [one("winner", "side", [{ faction: "plains" }, { faction: "mesa" }], { war })], pick: 0 }), as({ list: [one("change", "mod", MODS.map((mod) => ({ mod })))], pick: 1 }),
    as({ list: [one("shape", "card", Object.keys(SHAPES).slice(0, 3).map((card) => ({ card })))], pick: 1 }), as({ list: [one("eject", "remove", agendas), { ...one("eject", "add", agendas), id: 2 }], pick: 0 }),
    as({ panel: "leave" }), as({ panel: "codex" }),
  ];
  for (const [i, a] of scenes.entries()) {
    box.style.setProperty("--fade", String([0.3, 0.7, 1, 0.5][i % 4])); box.style.setProperty("--shift", `${i * 1.3}px`);
    render(<AppContext.Provider value={a}>
      <Top /><Crests /><Inspector /><Chronicle /><Mine /><Tray />
      {["gold", "bad", "war", "vp", "plain"].map((tone, n) => <span key={tone} class={`float ${tone}`} style={{ top: `${20 + n * 40}px` }}><Signs text="+4 gold ⚀⚁⚂⚃⚄⚅ + 3 = 9 ×2" /></span>)}
      <div id="herald"><b>Dusk</b><span>The new goal is 200 VP</span></div>
      <section id="lesson" data-ui><h3>Lesson</h3><p>Words</p><button class="icon close"><Icon name="check" /></button></section>
      {a.panel === "leave" && <Leave />}{a.panel === "codex" && <Codex />}
    </AppContext.Provider>, box);
    for (let k = 0; k < 2; k++) await new Promise((r) => requestAnimationFrame(r));
  }
  render(null, box);
  box.remove();
}
