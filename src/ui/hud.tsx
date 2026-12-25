/** The game screen around the tray: era, goal, peoples, inspector and chronicle. */
import { BIOMES, NAMES, PLAYERS } from "../world/biomes";
import { key } from "../world/hex";
import { holds, idolsIn, power, wouldWorship } from "../rules/board";
import { ADAPTS, SHAPES } from "../rules/cards";
import { AGENDAS, STEPS, type PlayerState, type State } from "../rules/types";
import { AGENDA, ERA, IDOL, STEP, people, signed } from "../game/names";
import { tellBeat } from "../game/tell";
import { Affinity, AgendaIcon, Close, Coin, Crest, Handshake, Icon, IdolIcon, Spirit, Term, Wisp, css, useApp } from "./parts";

const Player = ({ p, s, me, waiting }: { p: PlayerState; s: State; me: boolean; waiting: boolean }) =>
  <li class={me ? "me" : ""} style={{ "--c": css(PLAYERS[p.id].light), "--k": `${Math.min(100, Math.max(0, (p.vp / s.goal) * 100))}%` }}>
    <div class="banner"><Wisp player={p.id} size={16} /><span class="who spirit">{p.name}</span><b>{p.vp}</b>{waiting && <i title="Choosing" />}</div>
    <Affinity b={p.biome} race={p.race} />
  </li>;

export function Top() {
  const app = useApp(), s = app.shown;
  if (!s) return null;
  return <header id="top" data-ui>
    <div class="era"><b>{ERA[s.era]}</b><span>Turn {s.turn}</span></div>
    <div class="race">
      <ol>{s.players.map((p) => <Player key={p.id} p={p} s={s} me={p.id === app.me} waiting={!app.playing && (app.view?.waiting.includes(p.id) ?? false)} />)}</ol>
    </div>
    <nav>
      <button id="spirits-view" class="icon" aria-label="Influence view" title="Influence view (I)" aria-pressed={app.world.influenceView} onClick={() => app.spirits()}><Icon name="spirits" /></button>
      <button id="whole-world" class="icon" aria-label="Show the whole world" title="Whole world (H)" onClick={() => app.home()}><Icon name="home" /></button>
      <button id="open-codex" class="icon" aria-label="Codex" title="Codex" onClick={() => app.show("codex")}><Icon name="codex" /></button>
      <button id="open-menu" class="icon" aria-label="Menu" title="Menu" onClick={() => app.show("leave")}><Icon name="menu" /></button>
    </nav>
  </header>;
}

export function Crests() {
  const app = useApp(), s = app.shown;
  if (!s) return null;
  return <nav id="crests" data-ui aria-label="Peoples">{BIOMES.map((b) => {
    const f = s.factions[b], war = s.wars.some((w) => w.a === b || w.b === b);
    const label = `${people(s, b)}: ${f.gold} gold, Power ${power(s, b)}${f.guide === null ? "" : `, guided by ${s.players[f.guide].name}`}${f.worship === null ? "" : `, worships ${s.players[f.worship].name}`}${war ? ", at war" : ""}`;
    return <button id={`crest-${b}`} key={b} class={war ? "war" : ""} aria-label={label} aria-pressed={app.selected === b} onClick={() => app.select(app.selected === b ? null : b)}
      onMouseEnter={() => app.mark([], [b])} onMouseLeave={() => app.unmark()}>
      <Crest b={b} race={f.race} size={30} />
      <span class="name"><b>{NAMES[b]}</b><small>{f.race}</small></span>
      <span class="sum"><span><Coin size={14} />{f.gold}</span><span><Icon name="power" size={13} />{power(s, b)}</span></span>
      <span class="marks">
        <span class="slot" title={f.guide === null ? undefined : `Guided by ${s.players[f.guide].name}`}>{f.guide !== null && <Wisp player={f.guide} size={16} />}</span>
        <span class="slot act" title="Agenda this turn">{f.played && <AgendaIcon a={f.played} size={15} />}</span>
      </span>
    </button>;
  })}</nav>;
}

export function Inspector() {
  const app = useApp(), s = app.shown;
  if (!s || (!app.selected && !app.place) || app.panel) return null;
  const b = app.selected, here = app.place ? s.idols.filter((i) => key(...i.hex) === key(...app.place!)) : [];
  const f = b && s.factions[b];
  return <aside id="inspector" data-ui aria-label="Details">
    <button id="close-inspector" class="icon close" aria-label="Close" onClick={() => app.select(null)}><Icon name="close" /></button>
    <h2>{b ? <><Crest b={b} race={s.factions[b].race} />{people(s, b)}</> : "The void"}</h2>
    {here.length > 0 && <section><h3>Idols here</h3>{here.map((i) => <p key={i.owner}><IdolIcon kind={i.kind} size={16} />{IDOL[i.kind].name}, placed by <Spirit player={i.owner} name={s.players[i.owner].name} /></p>)}</section>}
    {f && b && <>
      <dl>
        <dt><Coin size={18} /></dt><dd>{f.gold}{f.gained.gold > 0 && <em>{signed(f.gained.gold)} this turn</em>}</dd>
        <dt><Term to="Power" /></dt><dd>{power(s, b)}{f.gained.lands > 0 && <em>{signed(f.gained.lands)} this turn</em>}</dd>
        <dt>Guide</dt><dd>{f.guide === null ? "Nobody" : <><Spirit player={f.guide} name={s.players[f.guide].name} /><span>· {f.step ? STEP[f.step] : `${s.players[f.guide].influence} influence`}</span></>}</dd>
        <dt><Term to="Worship">Worships</Term></dt><dd>{f.worship === null ? "Nobody" : <Spirit player={f.worship} name={s.players[f.worship].name} />}</dd>
      </dl>
      {app.steps.some((x) => x.part.id === "guide") && f.guide === null && f.worship !== app.me && <p class="hint">{wouldWorship(s, app.me, b) ? "They will worship you if you guide them." : `Guide them with ${holds(s, f.worship!, b) - holds(s, app.me, b)} more of your idols on their land, and they will worship you.`}</p>}
      {f.step && <ol class="cycle">{STEPS.map((x) => <li key={x} aria-current={x === f.step ? "step" : undefined}>{STEP[x]}</li>)}</ol>}
      <section><h3><Term to="Agenda">Agenda pool</Term></h3><p class="pool">{AGENDAS.map((a) => <span key={a} class={f.pool.includes(a) ? "" : "none"}><AgendaIcon a={a} size={16} />{f.pool.filter((p) => p === a).length}{a !== "change" && f.mods[a] > 0 && <em>{signed(f.mods[a])}</em>}<small>{AGENDA[a].name}</small></span>)}</p>{f.restrained && <p>Restrained: no {AGENDA[f.restrained].name}</p>}</section>
      <section><h3><Handshake size={20} /><Term to="Regard" /></h3><ul class="regard">{BIOMES.filter((o) => o !== b).map((o) => <li key={o} class={f.regard[o] > 0 ? "good" : f.regard[o] < 0 ? "bad" : ""}><Crest b={o} race={s.factions[o].race} size={20} />{NAMES[o]}<b>{signed(f.regard[o])}</b>{s.wars.some((w) => (w.a === b && w.b === o) || (w.b === b && w.a === o)) && <span class="atwar">War</span>}</li>)}</ul></section>
      {idolsIn(s, b).length > 0 && <section><h3><Term to="Idols">Idols on its land</Term></h3><p class="tally">{s.players.map((p) => { const n = idolsIn(s, b).filter((i) => i.owner === p.id); return n.length ? <span key={p.id}><Wisp player={p.id} size={14} />{n.map((i, k) => <IdolIcon key={k} kind={i.kind} size={15} />)}</span> : null; })}</p></section>}
      {f.shapes.length > 0 && <section><h3><Term to="Shape cards">Shaped by</Term></h3>{f.shapes.map((c) => <p key={c}><b>{c}.</b> {SHAPES[c][0]}</p>)}</section>}
    </>}
  </aside>;
}

export function Chronicle() {
  const app = useApp(), s = app.shown;
  if (!s) return null;
  if (app.panel === "chronicle") {
    const turns = new Map<number, typeof app.beats>();
    for (const b of app.beats) turns.set(b.turn, [...(turns.get(b.turn) ?? []), b]);
    return <section id="chronicle-full" class="sheet" role="dialog" aria-label="Chronicle">
      <Close id="close-chronicle" /><h2>Chronicle</h2>
      <div class="scroll">{[...turns].reverse().map(([t, beats]) => <section key={t}><h3>{t === 1 ? "Genesis" : `Turn ${t}`}</h3>
        {beats.map((b) => { const lines = tellBeat(b, app.me); return lines.length ? <div class="beat" key={b.n}>
          <ul>{lines.map((l, i) => <li key={i} class={l.big ? "big" : ""} onMouseEnter={() => app.mark(l.hexes, l.factions)} onMouseLeave={() => app.unmark()}>{l.players[0] !== undefined && <Wisp player={l.players[0]} size={13} />}{l.text}</li>)}</ul>
          <button id={`replay-${b.n}`} class="icon" aria-label={`Replay: ${lines[0].text}`} title="Replay" disabled={app.playing} onClick={() => void app.replay(b)}><Icon name="replay" size={17} /></button>
        </div> : null; })}</section>)}</div>
    </section>;
  }
  const recent = app.beats.slice(-14).flatMap((b) => tellBeat(b, app.me).filter((l) => l.big || l.players.length).map((l) => ({ l, n: b.n }))).slice(-3);
  return <section id="chronicle" data-ui aria-label="Chronicle">
    <button id="open-chronicle" onClick={() => app.show("chronicle")}>Chronicle</button>
    <ul>{recent.map(({ l, n }, i) => <li key={`${n}-${i}`} onMouseEnter={() => app.mark(l.hexes, l.factions)} onMouseLeave={() => app.unmark()}>{l.text}</li>)}</ul>
  </section>;
}

export function Mine() {
  const app = useApp(), s = app.shown, p = s?.players[app.me];
  if (!p?.adapts.length) return null;
  return <p id="adapts" data-ui>{p.adapts.map((c) => <Term key={c} to="Adapt cards"><span title={ADAPTS[c][1]}>{c}</span></Term>)}</p>;
}
