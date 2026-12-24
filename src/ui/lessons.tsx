/** First Dawn: a real game in which each idea is explained the first time it matters. Nothing is ever locked. */
import type { ComponentChildren } from "preact";
import { NAMES } from "../world/biomes";
import { key } from "../world/hex";
import { cost, near, landsOf, idolsOn } from "../rules/board";
import type { DecisionKind, GameEvent, Part, Setup } from "../rules/types";
import { SCENES } from "../rules/scenes";
import type { App } from "./app";
import { Icon, Term, useApp } from "./parts";

export const FIRST_DAWN: Setup = { seed: 21, look: 4, goal: 40, eras: "dawn", scene: "first-dawn", seats: [{ name: "You" }, { name: "Catherine", ai: "calm" }] };

interface Lesson { id: string; when: (a: App) => boolean; title: string; text: (a: App) => ComponentChildren }
const at = (a: App, kind: DecisionKind, part?: Part["id"]) => a.step?.d.kind === kind && (!part || a.step.part.id === part);
/** Something of this kind happened in the last turn shown. */
const happened = <T extends GameEvent["t"]>(a: App, t: T, ok: (e: Extract<GameEvent, { t: T }>) => boolean = () => true) =>
  !!a.step && a.beats.slice(-16).some((b) => b.turn >= a.shown!.turn - 1 && b.events.some((e) => e.t === t && ok(e as Extract<GameEvent, { t: T }>)));
const mine = (a: App) => a.shown!.players[a.me].guiding!;
const nearby = (a: App) => { const s = a.shown!, f = mine(a); return !!f && landsOf(s, f).flatMap(near).find((h) => !s.owner[key(...h)] && idolsOn(s, h).some((i) => i.owner === a.me)); };

const LESSONS: Lesson[] = [
  { id: "guide", when: (a) => at(a, "vagrant", "guide"), title: "You are a spirit", text: (a) => <>Six peoples live on the last islands. You own none of them, but you can guide one for a few turns. Point at an island. White light always marks what you may pick. The {NAMES[a.shown!.players[a.me].biome]} share a bond with you, which wins <Term to="Contested">ties</Term>.</> },
  { id: "idol", when: (a) => at(a, "vagrant", "idol"), title: "Idols are your points", text: () => <>An idol pays you for what its people do: Battle for wars won, Affluence for gold, Sprawl for new land. Affluence is the steadiest to begin with.</> },
  { id: "place", when: (a) => at(a, "vagrant", "place"), title: "It waits in the void", text: () => <>An idol sleeps until land rises beneath it. Place it right beside the people you will guide, so they can reach it soon.</> },
  { id: "worship", when: (a) => at(a, "agenda") && a.shown!.factions[mine(a)]?.worship === a.me, title: "They worship you", text: (a) => <>See the wisps in your light, drifting all over their land. The {NAMES[mine(a)]} <Term to="Worship">worship</Term> you, and only spirits who are worshipped are paid. Now choose what they do. With 3 <Term to="Influence" /> you see four cards, and one fewer every turn.</> },
  { id: "agenda", when: (a) => at(a, "agenda") && !!nearby(a) && a.shown!.factions[mine(a)].gold >= cost(a.shown!, mine(a)), title: "Wake your idol", text: (a) => <>The {NAMES[mine(a)]} can afford to <Term to="Expand" />. Choose it, then the white light under your idol, and the land will rise to meet it.</> },
  { id: "poor", when: (a) => at(a, "agenda") && !!nearby(a), title: "Land costs gold", text: (a) => <>Your idol is within reach, but raising land costs gold equal to <Term to="Power" />. <Term to="Trade" /> earns some, and so does an Expand that fails.</> },
  { id: "contest", when: (a) => happened(a, "contest"), title: "Two spirits, one people", text: () => <>You both reached for the same people. <Term to="Affinity" /> decides who wins. If neither has the better bond, nobody does, and that people is closed to you for a turn.</> },
  { id: "change", when: (a) => at(a, "change"), title: "A lasting change", text: () => <>Whatever you pick stays with this people for the rest of the game, long after you have gone.</> },
  { id: "winner", when: (a) => at(a, "winner"), title: "War, and your word decides", text: () => <>Regard fell to −2, so <Term to="War" /> broke out. When only one side has a guide, that spirit names the winner. Otherwise dice decide.</> },
  { id: "spoils", when: (a) => at(a, "spoils"), title: "Spoils of war", text: () => <>The winners act once more, at once. Expand now takes land from the losers instead of the void.</> },
  { id: "eject", when: (a) => at(a, "eject"), title: "Your time here is over", text: () => <>Your influence is spent. As a last whisper, swap one card in their pool. If they worship you, leave them doing what your idols pay for: they go on without you.</> },
  { id: "score", when: (a) => happened(a, "score", (e) => e.player === a.me), title: "Your first points", text: (a) => <>Light ran from your idol to you. The first spirit to {a.shown!.goal} VP ends this era, and the sky darkens as the leader gets closer.</> },
  { id: "again", when: (a) => at(a, "vagrant") && a.shown!.turn > 3, title: "Move on", text: () => <>Peoples who worship you still pay you, so choose another. Place one more idol, and win them over too.</> },
  { id: "war", when: (a) => happened(a, "war"), title: "Peoples fight on their own", text: () => <>Without a guide on just one side, each army rolls a die and adds its <Term to="Power" />. Broken bridges and smoke warn you where <Term to="Regard" /> is running low.</> },
  { id: "look", when: (a) => !!a.step && a.shown!.turn > 4, title: "Look closer", text: () => <>Select any island for its gold, cards and feelings. The ghost button above drains the world to spirits and worship alone. Every dotted word opens the <Term to="Spirit">codex</Term>.</> },
];
const learnt = new Set<string>();
export const forget = () => learnt.clear();
let now: { id: string; decision: number } | null = null;

export function Lessons() {
  const app = useApp(), scene = app.table?.scene, s = app.shown;
  if (!s || !scene || app.panel) return null;
  if (scene !== "first-dawn") {
    const x = SCENES[scene], done = s.turn > 2;
    return <section id="lesson" data-ui role="status"><h3>{x.title}</h3><p>{done ? x.lesson : x.task}</p>
      <div class="row">{done && <button id="scene-again" onClick={() => app.scene(scene)}>Again</button>}<button id="scene-leave" class={done ? "main" : ""} onClick={() => void app.leave().then(() => app.show("codex"))}>Back to the codex</button></div></section>;
  }
  const here = app.step?.d.id;
  if (here === undefined || app.playing) return null;
  // One idea at a time. It stays while its moment lasts.
  const still = now?.decision === here ? LESSONS.find((l) => l.id === now!.id && !learnt.has(l.id) && l.when(app)) : undefined;
  const l = still ?? LESSONS.find((x) => !learnt.has(x.id) && x.when(app));
  if (now && now.id !== l?.id && now.decision !== here) learnt.add(now.id);
  if (!l || learnt.has(l.id)) { now = null; return null; }
  now = { id: l.id, decision: here };
  return <section id="lesson" data-ui role="status"><h3>{l.title}</h3><p>{l.text(app)}</p>
    <button id="lesson-ok" class="icon close" aria-label="Got it" onClick={() => { learnt.add(l.id); now = null; app.bump(); }}><Icon name="check" /></button></section>;
}
