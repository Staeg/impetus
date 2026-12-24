/** What this browser remembers. */
export interface Settings { name: string; quality: "auto" | "high" | "medium" | "low"; speed: number; motion: "system" | "less" | "full"; text: number; camera: "off" | "subtle" | "cinematic" }
const DEFAULT: Settings = { name: "", quality: "auto", speed: 1, motion: "system", text: 1, camera: "subtle" };

export function recall<T>(key: string, other: T): T {
  try { const v = localStorage.getItem(`impetus.${key}`); return v ? (JSON.parse(v) as T) : other; } catch { return other; }
}
export function remember(key: string, value: unknown) {
  try { if (value === null) localStorage.removeItem(`impetus.${key}`); else localStorage.setItem(`impetus.${key}`, JSON.stringify(value)); } catch { /* private window: nothing is kept */ }
}
export const settings: Settings = { ...DEFAULT, ...recall<Partial<Settings>>("settings", {}) };
export const calm = () => settings.motion === "less" || (settings.motion === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches);
