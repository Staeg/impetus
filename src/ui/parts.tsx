/** Small shared pieces: icons, spirits and their names, and words that open the codex. */
import type { ComponentChildren } from "preact";
import { createContext } from "preact";
import { useContext, useEffect, useReducer } from "preact/hooks";
import { CLOTH, NAMES, PLAYERS, type Biome, type IdolKind } from "../world/biomes";
import type { Agenda } from "../rules/types";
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
  close: "M6 6L18 18M18 6L6 18", gold: "M12 4a8 8 0 1 0 .1 0M12 9a3 3 0 1 0 .1 0", power: "M12 3L20 7.5V16.5L12 21L4 16.5V7.5Z", war: "M6 5L18 19M18 5L6 19M4 14L9 19M20 14L15 19", skip: "M5 5L13 12L5 19ZM17 5V19", replay: "M6 12a6 6 0 1 0 2-4.5M8 3V8H13", check: "M5 13L10 18L19 7",
} as const;
export const Icon = ({ name, size = 20 }: { name: keyof typeof ICON; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICON[name]} /></svg>;

export const Crest = ({ b, size = 26 }: { b: Biome; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L20.7 7V17L12 22L3.3 17V7Z" fill={css(CLOTH[b])} stroke="#17133c" stroke-width="1" /><path d={GLYPH[b]} fill="none" stroke="#17133c" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" /></svg>;
const GLYPH: Record<Biome, string> = {
  mountain: "M6.5 16L10.5 8.5L13 12.5L14.5 10.5L17.5 16", mesa: "M6.5 16H8.5V10H15.5V16H17.5M8.5 13H15.5", sand: "M6 11C8 8 10 8 12 11S16 14 18 11M6 15.5C8 12.5 10 12.5 12 15.5S16 18 18 15.5",
  plains: "M8 16.5V10.5M12 16.5V7.5M16 16.5V10.5M6 16.5H18", river: "M9 6.5C13 9 7 12 11 14.5C12.5 15.5 12 17 11.5 18M13.5 6.5C17 9 11.5 12 15 14.5C16.5 15.5 16 17 15.5 18", jungle: "M12 17.5V11M12 13C7 13 7 7.5 12 7C17 7.5 17 13 12 13",
};
export const Land = ({ b }: { b: Biome }) => <span class="land"><Crest b={b} size={18} />{NAMES[b]}</span>;

/** A word that opens its codex entry. */
export const Term = ({ to, children }: { to: string; children?: ComponentChildren }) => {
  const app = useContext(AppContext);
  return <button class="term" data-term={to} onClick={() => app.show("codex", to)}>{children ?? to}</button>;
};
export const Close = ({ id }: { id: string }) => { const app = useContext(AppContext); return <button id={id} class="icon close" aria-label="Close" onClick={() => app.show(null)}><Icon name="close" /></button>; };
