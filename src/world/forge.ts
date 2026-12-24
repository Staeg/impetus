/** Promise front for the terrain worker. */
import type { LandInput, LandOutput } from "./landgen";
import type { Job } from "./worker";

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const waiting = new Map<number, { done: (v: never) => void; fail: (e: Error) => void }>();
let next = 1;
worker.onmessage = (e) => { waiting.get(e.data.id)?.done(e.data.result as never); waiting.delete(e.data.id); };
worker.onerror = (e) => { for (const w of waiting.values()) w.fail(new Error(e.message || "terrain worker failed")); waiting.clear(); };

function ask<T>(job: Omit<Job, "id">): Promise<T> {
  const id = next++;
  return new Promise<T>((done, fail) => { waiting.set(id, { done, fail }); worker.postMessage({ ...job, id }); });
}
export const forgeLand = (input: LandInput) => ask<LandOutput>({ kind: "land", input } as Omit<Job, "id">);
export const forgeClouds = () => ask<Uint8Array<ArrayBuffer>>({ kind: "clouds" });
