/** Menu, game setup, codex, settings, results and the leave dialog. */
import { useState } from "preact/hooks";
import { CODEX } from "./codex-text";
import type { ComponentChildren } from "preact";
import type { Setup } from "../rules/types";
import { IDOL } from "../game/names";
import type { IdolKind } from "../world/biomes";
import { recall, settings, type Settings } from "./settings";
import { Close, Spirit, Term, useApp } from "./parts";

export const Pick = <T,>({ id, label, value, options, onPick }: { id: string; label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) =>
  <fieldset><legend>{label}</legend><div class="pick">{options.map(([v, text], i) => <button key={text} id={`${id}-${i}`} aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div></fieldset>;

export function Menu() {
  const app = useApp();
  return <main id="menu" data-ui>
    <h1>Impetus</h1>
    <p class="lead">You are a spirit without a body. Whisper to the peoples of a broken world, raise it from the void, and be worshipped for it.</p>
    {app.note && <p class="note" role="alert">{app.note}</p>}
    {app.saved && <button id="continue" class="main" onClick={() => app.resume()}>Continue your game</button>}
    <button id="learn" class={app.saved || recall("played", false) ? "" : "main"} onClick={() => app.learn()}>First Dawn, a guided game</button>
    <button id="play" class={!app.saved && recall("played", false) ? "main" : ""} onClick={() => { app.screen = "setup"; app.bump(); }}>Play alone</button>
    <button id="friends-open" onClick={() => { app.screen = "friends"; app.note = ""; app.bump(); }}>Play with friends</button>
    <div class="row"><button id="menu-codex" onClick={() => app.show("codex")}>Codex</button><button id="menu-settings" onClick={() => app.show("settings")}>Settings</button></div>
  </main>;
}

export function SetupScreen() {
  const app = useApp(), s = app.setup, set = (p: Partial<Setup>) => { app.setup = { ...s, ...p }; app.bump(); };
  const rivals = s.seats.length - 1, strength = s.seats[1]?.ai ?? "keen";
  return <main id="setup" data-ui>
    <h2>Play alone</h2>
    <Pick id="rivals" label="Rival spirits" value={rivals} options={[1, 2, 3, 4].map((n) => [n, String(n)])} onPick={(n) => set({ seats: app.seats(n, strength) })} />
    <Pick id="strength" label="Rivals play" value={strength} options={[["calm", "Gently"], ["keen", "To win"]] as ["calm" | "keen", string][]} onPick={(v) => set({ seats: app.seats(rivals, v) })} />
    <Pick id="eras" label="Eras" value={s.eras as Setup["eras"]} options={[["dawn", "Dawn"], ["both", "Dawn and Dusk"], ["dusk", "Dusk"]] as [Setup["eras"], string][]} onPick={(eras) => set({ eras: eras! })} />
    <p class="hint">{{ dawn: "One era. The first to the goal ends the game.", both: "Reaching the goal begins a second era, with new rules and a higher goal.", dusk: "The first era plays itself out before you arrive." }[s.eras]}</p>
    <Pick id="goal" label="Goal" value={s.goal} options={[[60, "60 VP, short"], [100, "100 VP"], [150, "150 VP, long"]]} onPick={(goal) => set({ goal })} />
    <div class="row"><button id="setup-back" onClick={() => { app.screen = "menu"; app.bump(); }}>Back</button><button id="begin" class="main" onClick={() => app.play(app.setup)}>Begin</button></div>
  </main>;
}

/** Text with [[Term|shown]] links. */
const Rich = ({ text }: { text: string }) => <>{text.split(/(\[\[.+?\]\])/).map((t, i): ComponentChildren => { const m = /^\[\[(.+?)(?:\|(.+?))?\]\]$/.exec(t); return m ? <Term key={i} to={m[1]}>{m[2] ?? m[1]}</Term> : t; })}</>;

export function Codex() {
  const app = useApp(), [find, setFind] = useState(""), e = CODEX[app.term];
  const hit = (t: string) => !find || `${t} ${CODEX[t].text.join(" ")}`.toLowerCase().includes(find.toLowerCase());
  const groups = [...new Set(Object.values(CODEX).map((x) => x.group))];
  return <section id="codex" class="sheet" role="dialog" aria-label="Codex">
    <Close id="close-codex" /><h2>Codex</h2>
    <div class="split">
      <nav class="scroll"><input id="codex-find" type="search" placeholder="Search" aria-label="Search the codex" value={find} onInput={(x) => setFind(x.currentTarget.value)} />
        {groups.map((g) => { const terms = Object.keys(CODEX).filter((t) => CODEX[t].group === g && hit(t)); return terms.length ? <div key={g}><h3>{g}</h3>{terms.map((t) => <button key={t} id={`term-${t.replace(/ /g, "-")}`} aria-pressed={t === app.term} onClick={() => app.show("codex", t)}>{t}</button>)}</div> : null; })}
      </nav>
      <article class="scroll" key={app.term}><h3>{app.term}</h3>{e.text.map((t, i) => { const m = e.group === "Cards" ? /^(.+?): (.+)$/.exec(t) : null; return m ? <p key={i}><b>{m[1]}.</b> {m[2]}</p> : <p key={i}><Rich text={t} /></p>; })}
        {e.scene && <button id={`scene-${e.scene}`} class="main" onClick={() => app.scene(e.scene!)}>Play it out</button>}</article>
    </div>
  </section>;
}

export function SettingsSheet() {
  const app = useApp(), P = <K extends keyof Settings>(k: K, label: string, options: [Settings[K], string][]) => <Pick id={`set-${k}`} label={label} value={settings[k]} options={options} onPick={(v) => app.set(k, v)} />;
  return <section id="settings" class="sheet narrow" role="dialog" aria-label="Settings">
    <Close id="close-settings" /><h2>Settings</h2>
    <div class="scroll">
      {P("speed", "Speed of turns", [[1, "Normal"], [1.6, "Quick"], [2.6, "Fast"], [0, "No animation"]])}
      {P("quality", "Picture quality", [["auto", "Automatic"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]])}
      {document.fullscreenEnabled && <Pick id="set-screen" label="Window" value={!!document.fullscreenElement} options={[[false, "Window"], [true, "Full screen"]]} onPick={(on) => void (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).then(() => app.bump(), () => { /* the browser said no */ })} />}
      {P("text", "Text size", [[0.9, "Small"], [1, "Normal"], [1.15, "Large"], [1.3, "Larger"]])}
      {P("camera", "Camera during turns", [["off", "Still"], ["subtle", "Subtle"], ["cinematic", "Cinematic"]])}
      {P("motion", "Movement", [["system", "As my device"], ["full", "Full"], ["less", "Less"]])}
    </div>
  </section>;
}

export function Leave() {
  const app = useApp();
  return <section id="leave" class="sheet small" role="dialog" aria-label="Menu">
    <Close id="close-leave" /><h2>Impetus</h2>
    <button id="leave-back" class="main" onClick={() => app.show(null)}>Back to the game</button>
    <button id="leave-settings" onClick={() => app.show("settings")}>Settings</button>
    <button id="leave-codex" onClick={() => app.show("codex")}>Codex</button>
    <button id="leave-menu" onClick={() => void app.leave()}>Main menu</button>
    {app.table?.mode === "solo" && !app.shown?.winners && <p class="hint">Your game is kept. You can continue it from the main menu.</p>}
    {app.table?.mode === "host" && !app.shown?.winners && <p class="hint">If you leave, the others wait. Continue hosting from Play with friends.</p>}
    {app.table?.mode === "guest" && !app.shown?.winners && <p class="hint">Room {app.room?.code}. You can join again with the same code and keep your seat.</p>}
  </section>;
}

export function Results() {
  const app = useApp(), s = app.shown;
  if (!s?.winners) return null;
  const sums = s.players.map(() => ({ battle: 0, affluence: 0, sprawl: 0, other: 0 }));
  // Era 2 alone starts from zero, so only what counted is listed.
  const reset = app.beats.findIndex((b) => b.events.some((e) => e.t === "era" && e.reset));
  for (const b of app.beats.slice(reset + 1)) for (const e of b.events) {
    if (e.t === "score") { const raw = e.lines.reduce((n, l) => n + l.vp, 0); for (const l of e.lines) sums[e.player][l.kind] += (l.vp / raw) * e.vp; }
    if (e.t === "swell" || e.t === "short") sums[e.player].other += e.vp;
  }
  const order = [...s.players].sort((a, b) => b.vp - a.vp), kinds: IdolKind[] = ["battle", "affluence", "sprawl"], mine = s.winners.includes(app.me);
  return <section id="results" class="sheet" role="dialog" aria-label="Results">
    <h2>{mine ? (s.winners.length > 1 ? "You share the win" : "You win") : `${s.winners.map((w) => s.players[w].name).join(" and ")} win${s.winners.length > 1 ? "" : "s"}`}</h2>
    <p class="hint">{s.turn} turns. Where the points came from:</p>
    <div class="scroll"><table><thead><tr><th>Spirit</th>{kinds.map((k) => <th key={k}>{IDOL[k].name}</th>)}<th>Other</th><th>VP</th></tr></thead>
      <tbody>{order.map((p) => <tr key={p.id} class={s.winners!.includes(p.id) ? "won" : ""}><th><Spirit player={p.id} name={p.name} size={16} /></th>{kinds.map((k) => <td key={k}>{Math.round(sums[p.id][k])}</td>)}<td>{Math.round(sums[p.id].other)}</td><td><b>{p.vp}</b></td></tr>)}</tbody></table></div>
    <div class="row"><button id="results-menu" onClick={() => void app.leave()}>Main menu</button><button id="results-world" onClick={() => app.show(null)}>Look at the world</button>
      {app.table?.mode === "solo" && <button id="results-again" class="main" onClick={() => app.play(app.fresh())}>Play again</button>}
      {app.hosting && <button id="results-room" class="main" onClick={() => app.rematch()}>Back to the room</button>}</div>
  </section>;
}
