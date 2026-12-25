/** The tray: only what you can do now, one step at a time, with one Confirm. */
import { CLOTH, NAMES, type Biome } from "../world/biomes";
import { cost, power } from "../rules/board";
import { ADAPTS, SHAPES } from "../rules/cards";
import { AGENDAS, type Agenda, type Option, type State, type War } from "../rules/types";
import { AGENDA, IDOL, list, people, signed } from "../game/names";
import { touching } from "../rules/board";
import type { App, Step } from "./app";
import { AgendaIcon, Crest, Icon, IdolIcon, Signs, Wisp, css, useApp } from "./parts";

const LABEL: Record<string, string> = { guide: "Guide", idol: "Idol", place: "Place", agenda: "Agenda", mod: "Modifier", side: "Side", ground: "Battleground", card: "Card", remove: "Take out", add: "Put in", hex: "Place" };

/** A faction's name in the colour of its land. */
const Tinted = ({ b, children }: { b: Biome; children: preact.ComponentChildren }) => <span class="tinted" style={{ "--c": css(CLOTH[b]) }}>{children}</span>;
/** Both sides of a war, the one you guide first. */
const sides = (app: App, s: State, w: War): [Biome, Biome] => (s.players[app.me].guiding === w.b ? [w.b, w.a] : [w.a, w.b]);

function question(app: App, s: State, x: Step): preact.ComponentChildren {
  const { d, part } = x, name = d.faction && people(s, d.faction), f = d.war && d.faction ? <Tinted b={d.faction}>{name}</Tinted> : name;
  const [us, them] = d.war ? sides(app, s, d.war) : [], foe = us && them && <>the <Tinted b={us}>{NAMES[us]}</Tinted> and the <Tinted b={them}>{NAMES[them]}</Tinted></>;
  switch (part.id) {
    case "guide": return part.options[0].swell ? "Nobody can be guided this turn" : "Which people will you guide?";
    case "idol": return "Which idol will you place?";
    case "place": return "Where in the void will it wait?";
    case "agenda":
      if (app.card === "expand" && app.spots.length > 1) return d.kind === "spoils" ? <>Which land will the {f} take?</> : <>Where will the {f} expand?</>;
      return d.kind === "restrain" ? <>What will the {f} not do?</> : d.kind === "spoils" ? <>Spoils of war for the {f}</> : <>What will the {f} do?</>;
    case "mod": return <>How will the {f} change?</>;
    case "side": return d.kind === "winner" ? <>Who wins the war between {foe}?</> : <>Who will you support between {foe}?</>;
    case "ground": return <>Where will {foe} fight?</>;
    case "card": return d.kind === "shape" ? <>Shape the {f}</> : "Adapt yourself";
    case "remove": return <>Leaving the {f}: take out a card</>;
    case "add": return <>Leaving the {f}: put in a card</>;
    case "hex": return d.kind === "respawn" ? <>Where will the {f} return?</> : <>Where will the {f} expand?</>;
  }
}
/** What a card would do right now. */
function outlook(s: State, b: Biome, a: Agenda, spoils: boolean): string {
  const f = s.factions[b], m = f.mods;
  if (a === "trade") return `+1 gold, and ${signed(1 + m.trade)} gold and Regard per other trader`;
  if (a === "steal") { const n = touching(s, b); return n.length ? `Up to ${1 + m.steal} gold and ${signed(-1 - m.steal)} Regard from each of ${n.length} neighbour${n.length > 1 ? "s" : ""}` : "No neighbours to steal from"; }
  if (a === "expand") { const c = cost(s, b), what = spoils ? "Take land from the loser" : "Raise land"; return f.gold >= c ? `${what} for ${c} of your ${f.gold} gold` : `Costs ${c}, you have ${f.gold}: fails for ${signed(1 + m.expand)} gold`; }
  return "One permanent modifier. Choosing this commits you before you see them";
}

const Card = ({ id, on, onClick, icon, name, text }: { id: string; on: boolean; onClick: () => void; icon?: preact.ComponentChildren; name: string; text: string }) =>
  <button id={id} class="card" aria-pressed={on} onClick={onClick}><b>{icon}{name}</b><small><Signs text={text} /></small></button>;

const why = (s: State, b: Biome, me: number, barred: Biome[]) => {
  const f = s.factions[b];
  return f.guide !== null ? `${s.players[f.guide].name} guides` : f.worship === me ? "Worships you" : barred.includes(b) ? "Contested" : "";
};

function Options({ app, x, s }: { app: App; x: Step; s: State }) {
  const { part, d } = x, picked = app.pickOf(x), o = part.options, me = s.players[app.me];
  switch (part.id) {
    case "guide": {
      if (o[0].swell) return <p class="plain">You swell with power instead and gain 10 VP.</p>;
      return <div class="peoples">{(Object.keys(s.factions) as Biome[]).map((b) => {
        const i = o.findIndex((p) => p.faction === b), f = s.factions[b];
        const bond = [me.biome === b && "land", me.race === f.race && "people"].filter(Boolean).join(", ");
        return <button id={`guide-${b}`} class="people" key={b} disabled={i < 0} aria-pressed={i === picked && i >= 0} onClick={() => app.pick(i)} onMouseEnter={() => { if (i >= 0) app.world.hover = i; }} onMouseLeave={() => { app.world.hover = null; }}>
          <Crest b={b} race={f.race} /><span><b>{NAMES[b]}</b><small>{i < 0 ? why(s, b, app.me, me.barred) : bond ? `Your ${bond}` : f.race}</small></span>
        </button>;
      })}</div>;
    }
    case "idol": return <div class="cards">{o.map((p, i) => <Card key={p.idol} id={`idol-${p.idol}`} on={i === picked} onClick={() => app.pick(i)} icon={<IdolIcon kind={p.idol!} />} name={IDOL[p.idol!].name} text={IDOL[p.idol!].pays} />)}</div>;
    case "agenda": case "remove": case "add": {
      const kinds = AGENDAS.filter((a) => o.some((p) => p.agenda === a)), chosen = app.card ?? (picked === null ? null : o[picked].agenda);
      const pool = d.faction && s.factions[d.faction].pool;
      const text = (a: Agenda) => part.id === "agenda" && d.kind !== "restrain" ? outlook(s, d.faction!, a, d.kind === "spoils") : part.id === "add" ? AGENDA[a].short : `${pool!.filter((p) => p === a).length} of 4 in the pool`;
      return <div class="cards">{kinds.map((a) => <Card key={a} id={`card-${a}`} on={a === chosen} onClick={() => app.hold(a)} icon={<AgendaIcon a={a} />} name={AGENDA[a].name} text={text(a)} />)}</div>;
    }
    case "mod": return <div class="cards">{o.map((p, i) => <Card key={p.mod} id={`mod-${p.mod}`} on={i === picked} onClick={() => app.pick(i)} icon={<AgendaIcon a={p.mod!} />} name={`+1 ${AGENDA[p.mod!].name}`} text={{ trade: "+1 gold and Regard per other trader", steal: "+1 gold stolen, −1 more Regard", expand: "1 gold cheaper, +1 gold when it fails" }[p.mod!]} />)}</div>;
    case "card": return <div class="cards wide">{o.map((p, i) => <Card key={p.card} id={`pick-${i}`} on={i === picked} onClick={() => app.pick(i)} name={p.card!} text={(SHAPES[p.card!] ?? ADAPTS[p.card!])[1]} />)}</div>;
    case "side": return <div class="cards">{o.map((p, i) => <Card key={p.faction} id={`side-${i}`} on={i === picked} onClick={() => app.pick(i)} icon={<Crest b={p.faction!} race={s.factions[p.faction!].race} size={22} />} name={people(s, p.faction!)} text={side(s, p, d.faction!)} />)}</div>;
    default: return null; // places are chosen on the map, where they are lit
  }
}
const side = (s: State, p: Option, mine: Biome) => `Power ${power(s, p.faction!)}${p.faction === mine ? ", your people" : ""}`;

const Versus = ({ sides: [a, b] }: { sides: [Biome, Biome] }) => <span><Tinted b={a}>{NAMES[a]}</Tinted>–<Tinted b={b}>{NAMES[b]}</Tinted></span>;

export function Tray() {
  const app = useApp(), s = app.shown;
  if (!s || app.panel === "results") return null;
  if (app.replaying) return <section id="tray" class="slim" data-ui><p class="plain">Replaying turn {app.replaying.turn}</p></section>;
  if (app.playing) return <section id="tray" class="slim" data-ui><button id="skip" onClick={() => app.theatre.skip()}><Icon name="skip" />Skip to the end of the turn</button></section>;
  const steps = app.steps, x = app.step;
  if (!x) {
    if (s.winners) return <section id="tray" class="slim" data-ui><button id="see-results" class="main" onClick={() => app.show("results")}>Results</button><button id="to-menu" onClick={() => void app.leave()}>Main menu</button></section>;
    const who = (app.view?.waiting ?? []).filter((p) => p !== app.me).map((p) => s.players[p].name);
    return <section id="tray" class="slim" data-ui role="status"><p class="plain">{who.length ? `Waiting for ${list(who)}` : "The world turns"}</p></section>;
  }
  const commits = steps.some((y) => y.part.id === "agenda" && y.d.kind !== "restrain" && (app.pickOf(y) ?? -1) >= 0 && y.part.options[app.pickOf(y)!].agenda === "change");
  return <section id="tray" data-ui aria-label="Your choices">
    {steps.length > 1 && <ol class="steps">{steps.map((y, i) => <li key={i}><button id={`step-${i}`} aria-current={i === app.at ? "step" : undefined} class={app.pickOf(y) === null ? "" : "done"} onClick={() => app.go(i)}>{app.pickOf(y) !== null && <Icon name="check" size={14} />}{LABEL[y.part.id]}{y.d.war && <Versus sides={sides(app, s, y.d.war)} />}</button></li>)}</ol>}
    <h2><Wisp player={app.me} /><span>{question(app, s, x)}</span></h2>
    <Options app={app} x={x} s={s} />
    {app.note && <p class="note" role="alert">{app.note}</p>}
    <button id="confirm" class="main" disabled={!app.ready} onClick={() => void app.confirm()}>{commits ? "Commit to Change" : "Confirm"}</button>
  </section>;
}
