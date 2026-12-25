/** Small shared pieces: icons, spirits and their names, and words that open the codex. */
import type { ComponentChildren } from "preact";
import { createContext } from "preact";
import { useContext, useEffect, useReducer } from "preact/hooks";
import { CLOTH, NAMES, PLAYERS, type Biome, type IdolKind } from "../world/biomes";
import type { Agenda, Race } from "../rules/types";
import type { App } from "./app";

export const AppContext = createContext<App>(null as never);
export function useApp(): App {
  const app = useContext(AppContext), [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const off = app.subscribe(() => again(0)); return () => { off(); }; }, [app]);
  return app;
}
export const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/** A spirit, drawn in its own light. */
export const Wisp = ({ player, size = 18 }: { player: number; size?: number }) => <svg class="wisp" width={size} height={size} viewBox="0 0 24 24" fill={css(PLAYERS[player].light)} fill-rule="evenodd" aria-hidden="true"><path d="M12 1.5C7 1.5 5 6 5 11C5 15.5 4.2 18.8 2.8 22C5.6 21.8 7.2 20.8 8.5 19.3C9.5 20.9 10.6 22 12 23C13.4 22 14.5 20.9 15.5 19.3C16.8 20.8 18.4 21.8 21.2 22C19.8 18.8 19 15.5 19 11C19 6 17 1.5 12 1.5ZM9.3 7.4a1.5 2.4 0 1 0 .01 0ZM14.7 7.4a1.5 2.4 0 1 0 .01 0Z" /></svg>;
export const Spirit = ({ player, name, size = 15 }: { player: number; name: string; size?: number }) => <><Wisp player={player} size={size} /><span class="spirit">{name}</span></>;
const PATH: Record<Agenda, string> = {
  trade: "M8 22H54M42 10L54 22L42 34M56 44H10M22 32L10 44L22 56",
  steal: "M12 52L44 20M36 8H56V28M10 34L28 54M46 48a1 1 0 1 0 .1 0",
  expand: "M32 10V54M10 32H54M24 17L32 9L40 17M24 47L32 55L40 47M17 24L9 32L17 40M47 24L55 32L47 40",
  change: "M15 22A20 20 0 0 1 50 40M42 34L51 40L57 30M49 42A20 20 0 0 1 13 25M22 30L13 24L7 34",
};
export const AgendaIcon = ({ a, size = 20 }: { a: Agenda; size?: number }) => <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATH[a]} /></svg>;
const IDOL_PATH: Record<IdolKind, string> = {
  battle: "M8 9H16V21H8ZM8 10C4 10 3 7 4 3M16 10C20 10 21 7 20 3M10.6 13h.1M13.4 13h.1M10 17.5H14", affluence: "M8 10V4L10.5 6H13.5L16 4V10M8 10C5 12 5 21 8 21H16C19 21 19 12 16 10ZM10.5 8.2h.1M13.5 8.2h.1M12 13.2a2.4 2.4 0 1 0 .1 0", sprawl: "M9.5 8H14.5V21H9.5ZM9.5 11C6 11 3 9 2 6M9.5 15C6.5 15 4 13.5 3 11M14.5 11C18 11 21 9 22 6M14.5 15C17.5 15 20 13.5 21 11M12 8V5M12 5C12 3 10.5 2 9 2M12 5C12 3 13.5 2 15 2",
};
export const IdolIcon = ({ kind, size = 20 }: { kind: IdolKind; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={IDOL_PATH[kind]} /></svg>;

const ICON = {
  menu: "M4 7H20M4 12H20M4 17H20", codex: "M5 4H16A3 3 0 0 1 19 7V20H8A3 3 0 0 1 5 17ZM9 8H15M9 12H15", home: "M4 9V4H9M20 9V4H15M4 15V20H9M20 15V20H15", spirits: "M12 3C7 3 6 8 6 12C6 17 5 19 4 21L8 19L12 21L16 19L20 21C19 19 18 17 18 12C18 8 17 3 12 3M10 10h.1M14 10h.1",
  close: "M6 6L18 18M18 6L6 18", power: "M12 3L20 7.5V16.5L12 21L4 16.5V7.5Z", war: "M6 5L18 19M18 5L6 19M4 14L9 19M20 14L15 19", skip: "M5 5L13 12L5 19ZM17 5V19", replay: "M6 12a6 6 0 1 0 2-4.5M8 3V8H13", check: "M5 13L10 18L19 7",
} as const;
export const Icon = ({ name, size = 20 }: { name: keyof typeof ICON; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICON[name]} /></svg>;

const HEX = "M12 2L20.7 7V17L12 22L3.3 17V7Z";
const RACE: Record<Race, string> = {
  Elves: "M9 6.5C16.5 8 16.5 16 9 17.5M9 6.5V17.5M6.5 12H18M15.6 9.8L18 12L15.6 14.2",
  Orcs: "M12 6V18M12 8C9.8 9 8 8.2 6.8 6.8C6 9 6 12 6.8 14.2C8 12.8 9.8 12 12 13C14.2 12 16 12.8 17.2 14.2C18 12 18 9 17.2 6.8C16 8.2 14.2 9 12 8",
  Fae: "M12 8V17M12 12C10.5 7 6 6.5 6.5 10C6.8 12 9.5 12.6 12 12C9 13 7.5 16.8 9.8 16.8C11.2 16.8 12 14.5 12 12C13.5 7 18 6.5 17.5 10C17.2 12 14.5 12.6 12 12C15 13 16.5 16.8 14.2 16.8C12.8 16.8 12 14.5 12 12",
  Dwarves: "M7.5 7.5H15L17 9.5V11.5H7.5ZM12 11.5V18",
  Goblins: "M5.5 8.5L9 10C10 8 14 8 15 10L18.5 8.5L15.8 13C15 16 13.5 17.2 12 17.2S9 16 8.2 13ZM10.6 12.4h.1M13.4 12.4h.1",
  Elementals: "M12.5 6C13 9 16.5 10.3 16.5 13.8A4.5 4.2 0 0 1 7.5 13.8C7.5 11.8 8.5 10.8 9.4 9.8C9.8 11 10.6 11.4 11.3 11C12.3 10 11.6 8 12.5 6Z",
};
/** The land gives the hex its colour, the people its sign. Without a land it is colourless; without a people it is blank. */
export const Crest = ({ b, race, size = 26 }: { b?: Biome; race?: Race; size?: number }) => {
  const ink = b ? "#17133c" : "#f4efff";
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={HEX} fill={b ? css(CLOTH[b]) : "rgb(244 239 255 / .1)"} stroke={ink} stroke-width="1" />{race && <path d={RACE[race]} fill="none" stroke={ink} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />}</svg>;
};
/** A spirit's bond: the hex of its land beside the sign of its people. */
export const Affinity = ({ b, race }: { b: Biome; race: Race }) => <span class="bond" role="img" aria-label={`Affinity: ${NAMES[b]}, ${race}`} title={`Affinity: ${NAMES[b]}, ${race}`}><Crest b={b} size={20} /><Crest race={race} size={20} /></span>;

/** Gold and Regard, wherever a label counts them. */
export const Coin = ({ size = 16 }: { size?: number }) => <svg class="sign" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="gold"><circle cx="12" cy="12" r="10" fill="#f6b91c" stroke="#8a4f00" stroke-width="1.6" /><circle cx="12" cy="12" r="6.6" fill="#ffd24a" stroke="#b87408" stroke-width="1.5" /><path d="M12 8.4L15.1 10.2V13.8L12 15.6L8.9 13.8V10.2Z" fill="#b87408" /><path d="M5 9.2A7.8 7.8 0 0 1 9.2 5" fill="none" stroke="#fff6c8" stroke-width="1.7" stroke-linecap="round" /></svg>;
export const Handshake = ({ size = 18 }: { size?: number }) => <svg class="sign" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Regard"><path d="M1.5 5.5L4.5 5V14.5L1.5 15M22.5 5.5L19.5 5V14.5L22.5 15M4.5 6.8H8.5L11.5 8M19.5 6.8H14.5C13 6.8 12 7.4 11 8.6L8.6 11.4C10 13 12 12.4 13.4 10.8L18 14.6M4.5 13.6L9.6 18.2C10.8 19.2 12.2 18.4 12 17.2C13.4 18.4 15 17.4 14.6 16C16 16.8 17.4 16 17.2 14.4L19.5 13.4" /></svg>;
/** A short text with the words gold and Regard shown as their signs, each kept on one line with the word or number before it. */
export const Signs = ({ text }: { text: string }) => <>{text.split(/((?:\S+ )?\b(?:gold|regard)\b)/i).map((t, i) => {
  if (i % 2 === 0) return t;
  const [, before, word] = /^(.*?)(gold|regard)$/i.exec(t)!;
  return <span key={i} class="count">{before}{word.toLowerCase() === "gold" ? <Coin /> : <Handshake />}</span>;
})}</>;

/** A word that opens its codex entry. */
export const Term = ({ to, children }: { to: string; children?: ComponentChildren }) => {
  const app = useContext(AppContext);
  return <button class="term" data-term={to} onClick={() => app.show("codex", to)}>{children ?? to}</button>;
};
export const Close = ({ id }: { id: string }) => { const app = useContext(AppContext); return <button id={id} class="icon close" aria-label="Close" onClick={() => app.show(null)}><Icon name="close" /></button>; };
