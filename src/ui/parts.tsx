/** Small shared pieces: icons, names with their sigils, and words that open the codex. */
import type { ComponentChildren } from "preact";
import { createContext } from "preact";
import { useContext, useEffect, useReducer } from "preact/hooks";
import { CLOTH, NAMES, PLAYERS, type Biome, type IdolKind, type Sigil as SigilName } from "../world/biomes";
import type { Agenda } from "../rules/types";
import type { App } from "./app";

export const AppContext = createContext<App>(null as never);
export function useApp(): App {
  const app = useContext(AppContext), [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const off = app.subscribe(() => again(0)); return () => { off(); }; }, [app]);
  return app;
}
export const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

const poly = (n: number, turn: number, k: (i: number) => number) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return `${(12 + Math.cos(a) * 9 * k(i)).toFixed(2)},${(12 + Math.sin(a) * 9 * k(i)).toFixed(2)}`; }).join(" ");
const SHAPE: Record<SigilName, string> = {
  circle: "", star: poly(10, -Math.PI / 2, (i) => (i % 2 ? 0.46 : 1.12)), square: poly(4, Math.PI / 4, () => 1.08),
  diamond: poly(4, 0, (i) => (i % 2 ? 1.15 : 0.72)), triangle: poly(3, -Math.PI / 2, () => 1.14),
};
export const Sigil = ({ player, size = 18 }: { player: number; size?: number }) => {
  const p = PLAYERS[player];
  return <svg class="sigil" width={size} height={size} viewBox="0 0 24 24" fill={css(p.light)} aria-hidden="true">{p.sigil === "circle" ? <circle cx="12" cy="12" r="7.8" /> : <polygon points={SHAPE[p.sigil]} />}</svg>;
};
const PATH: Record<Agenda, string> = {
  trade: "M8 22H54M42 10L54 22L42 34M56 44H10M22 32L10 44L22 56",
  steal: "M12 52L44 20M36 8H56V28M10 34L28 54M46 48a1 1 0 1 0 .1 0",
  expand: "M32 10V54M10 32H54M24 17L32 9L40 17M24 47L32 55L40 47M17 24L9 32L17 40M47 24L55 32L47 40",
  change: "M15 22A20 20 0 0 1 50 40M42 34L51 40L57 30M49 42A20 20 0 0 1 13 25M22 30L13 24L7 34",
};
export const AgendaIcon = ({ a, size = 20 }: { a: Agenda; size?: number }) => <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATH[a]} /></svg>;
const IDOL_PATH: Record<IdolKind, string> = {
  battle: "M6 5L18 19M18 5L6 19M5 15L9 19M19 15L15 19", affluence: "M5 8a7 3 0 1 0 14 0a7 3 0 1 0-14 0M5 8v4a7 3 0 0 0 14 0V8M5 12v4a7 3 0 0 0 14 0v-4", sprawl: "M12 21V9M12 13C8 13 6 10 6 6C10 6 12 9 12 13M12 10C12 6 14 4 18 4C18 8 16 10 12 10",
};
export const IdolIcon = ({ kind, size = 20 }: { kind: IdolKind; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={IDOL_PATH[kind]} /></svg>;

const ICON = {
  menu: "M4 7H20M4 12H20M4 17H20", codex: "M5 4H16A3 3 0 0 1 19 7V20H8A3 3 0 0 1 5 17ZM9 8H15M9 12H15", home: "M4 9V4H9M20 9V4H15M4 15V20H9M20 15V20H15", spirits: "M12 3C7 3 6 8 6 12C6 17 5 19 4 21L8 19L12 21L16 19L20 21C19 19 18 17 18 12C18 8 17 3 12 3M10 10h.1M14 10h.1",
  close: "M6 6L18 18M18 6L6 18", left: "M14 6L8 12L14 18", right: "M10 6L16 12L10 18", gold: "M12 4a8 8 0 1 0 .1 0M12 9a3 3 0 1 0 .1 0", power: "M12 3L20 7.5V16.5L12 21L4 16.5V7.5Z", war: "M6 5L18 19M18 5L6 19M4 14L9 19M20 14L15 19", skip: "M5 5L13 12L5 19ZM17 5V19", replay: "M6 12a6 6 0 1 0 2-4.5M8 3V8H13", check: "M5 13L10 18L19 7",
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
