/** Playing with friends: opening a room, joining one, the lobby, and who is missing during a game. */
import { useEffect, useState } from "preact/hooks";
import { CODE_LENGTH, cleanCode, type Lobby } from "../game/room";
import { PLAYERS } from "../world/biomes";
import type { Setup } from "../rules/types";
import { Pick } from "./screens";
import { Icon, Spirit, Wisp, css, useApp } from "./parts";
import { settings } from "./settings";

const NEWS = {
  searching: "Looking for the room…",
  missing: "Still looking for the room. This can take a minute. Meanwhile, check the code, and that the host still has the game open.",
  blocked: "Found the room, but could not connect to the host yet. Still trying, so keep this open. If either device asks to let the browser reach your local network, allow it. On an iPhone, iPad or Mac, look in Settings under Privacy & Security, Local Network. If nothing helps, try another network, such as a phone hotspot.",
  offline: "The meeting points on the internet cannot be reached. Check your connection.",
  away: "The host is away. This goes on by itself when they return.",
  version: "You and the host have different versions of Impetus. Both reload the page, then join again.",
} as const;
const HOST_BLOCKED = "Someone found your room, but could not connect yet. Still trying, so keep this open. If either device asks to let the browser reach your local network, allow it. On an iPhone, iPad or Mac, look in Settings under Privacy & Security, Local Network.";

function Door() {
  const app = useApp(), [code, setCode] = useState(app.invite), ok = code.length === CODE_LENGTH;
  useEffect(() => { void import("trystero"); }, []);
  return <>
    <label>Your name<input id="friend-name" type="text" maxLength={16} value={settings.name} placeholder="Guest" onChange={(e) => app.set("name", e.currentTarget.value.trim())} /></label>
    {app.hosted && <button id="host-continue" class="main" onClick={() => app.hostAgain()}>Continue hosting room {app.hosted.code}</button>}
    <button id="host" class={ok || app.hosted ? "" : "main"} onClick={() => app.openRoom()}>Open a new room</button>
    <form class="row" onSubmit={(e) => { e.preventDefault(); if (ok) app.enter(code); }}>
      <input id="join-code" type="text" aria-label="Room code" placeholder="Room code" autocomplete="off" spellcheck={false} value={code} onInput={(e) => { const c = cleanCode(e.currentTarget.value); e.currentTarget.value = c; setCode(c); }} />
      <button id="join" type="submit" class={ok ? "main" : ""} disabled={!ok}>Join</button>
    </form>
    <p class="hint">Your browsers talk to each other directly, so everyone in a room can find out the others' IP addresses. Play with people you trust.</p>
    <button id="friends-back" onClick={() => { app.screen = "menu"; app.bump(); }}>Back</button>
  </>;
}

function Waiting({ l }: { l: Lobby }) {
  const app = useApp(), room = app.room!, me = l.people[room.you], h = app.hosting, [copied, setCopied] = useState(false);
  const link = `${location.origin}${location.pathname}#join=${room.code}`;
  let seat = 0;
  return <>
    <div class="code"><b>{room.code}</b><button id="copy-link" onClick={() => { navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false)); }}>{copied ? "Link copied" : "Copy invite link"}</button></div>
    <ul class="folk">{l.people.map((p, i) => { const n = p.watch ? -1 : seat++; return <li key={i} style={n < 0 ? {} : { "--c": css(PLAYERS[n].light) }}>
      {n < 0 ? <Icon name="spirits" size={16} /> : <Wisp player={n} size={16} />}<span class="spirit">{p.name}{i === room.you ? " (you)" : ""}</span><small>{i === 0 ? "Host" : p.watch ? "Watching" : p.ready ? "Ready" : "Not ready"}</small></li>; })}</ul>
    {h ? <>
      <Pick id="room-rivals" label="Computer rivals" value={h.rivals} options={[0, 1, 2, 3, 4].filter((n) => n <= 5 - h.seated.length).map((n) => [n, String(n)])} onPick={(rivals) => h.set({ rivals })} />
      <Pick id="room-strength" label="They play" value={l.strength} options={[["calm", "Gently"], ["keen", "To win"]] as [Lobby["strength"], string][]} onPick={(strength) => h.set({ strength })} />
      <Pick id="room-eras" label="Eras" value={l.eras} options={[["dawn", "Dawn"], ["both", "Dawn and Dusk"], ["dusk", "Dusk"]] as [Setup["eras"], string][]} onPick={(eras) => h.set({ eras })} />
      <Pick id="room-goal" label="Goal" value={l.goal} options={[[60, "60 VP"], [100, "100 VP"], [150, "150 VP"]]} onPick={(goal) => h.set({ goal })} />
      <div class="row"><button id="room-leave" onClick={() => void app.leave()}>Close</button><button id="room-begin" class="main" disabled={!h.able} onClick={() => app.beginRoom()}>Begin</button></div>
      {!h.able && <p class="hint">{h.seated.length + h.rivals < 2 ? "Send the code to a friend, or add a computer rival." : "Waiting for everyone to be ready."}</p>}
    </> : <>
      <p class="hint">{{ dawn: "Dawn only", both: "Dawn and Dusk", dusk: "Dusk only" }[l.eras]}, first to {l.goal} VP{l.rivals ? `, up to ${l.rivals} computer rival${l.rivals > 1 ? "s" : ""}` : ""}. The host begins once everyone is ready.</p>
      <div class="row"><button id="room-leave" onClick={() => void app.leave()}>Leave</button><button id="room-watch" aria-pressed={me?.watch} onClick={() => room.watch(!me?.watch)}>Only watch</button>
        {!me?.watch && <button id="room-ready" class={me?.ready ? "" : "main"} aria-pressed={me?.ready} onClick={() => room.ready(!me?.ready)}>{me?.ready ? "Not ready yet" : "Ready"}</button>}</div>
    </>}
  </>;
}

export function Friends() {
  const app = useApp(), room = app.room;
  return <main id="friends" data-ui>
    <h2>Play with friends</h2>
    {app.note && <p class="note" role="alert">{app.note}</p>}
    {room?.trouble && <p class="note" role="status">{room.host && room.trouble === "blocked" ? HOST_BLOCKED : NEWS[room.trouble]}</p>}
    {!room ? <Door /> : room.lobby && room.trouble !== "version" ? <Waiting l={room.lobby} /> : <><p class="code"><b>{room.code}</b></p><button id="room-leave" onClick={() => void app.leave()}>Stop</button></>}
  </main>;
}

/** Who holds the game up, and what can be done about it. */
export function Absent() {
  const app = useApp(), room = app.room, l = room?.lobby;
  if (!room || !l || app.panel || app.shown?.winners) return null;
  const mine = l.people[room.you]?.seat ?? -1, stuck = l.stuck.filter((s) => s.seat !== mine);
  if (!room.trouble && !stuck.length) return null;
  return <aside id="absent" data-ui aria-live="polite">
    {room.trouble && <p>{NEWS[room.trouble]}</p>}
    {!room.trouble && stuck.map(({ seat, votes }) => { const p = l.people.find((x) => x.seat === seat); return p && <p key={seat}><Spirit player={seat} name={p.name} /> {p.here ? "is taking a while" : "is away, and may still return"}.{" "}
      {mine >= 0 && <button id={`vote-${seat}`} disabled={room.voted.has(seat)} onClick={() => room.vote(seat)}>Let the computer play for them{l.need > 1 ? ` (${votes} of ${l.need})` : ""}</button>}</p>; })}
  </aside>;
}
