/** Terrain worker: heavy generation happens here, never on the main thread. */
import { buildLand, cloudNoise, type LandInput, type LandOutput } from "./landgen";

export type Job = { id: number; kind: "land"; input: LandInput } | { id: number; kind: "clouds" };

self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  if (job.kind === "clouds") {
    const data = cloudNoise();
    self.postMessage({ id: job.id, result: data }, { transfer: [data.buffer] });
    return;
  }
  const result: LandOutput = buildLand(job.input);
  const parts = [result.land, result.water].flatMap((d) => (d ? [d.position.buffer, d.normal.buffer, d.color.buffer, d.aux.buffer] : []));
  self.postMessage({ id: job.id, result }, { transfer: [...parts, result.rim.buffer] as Transferable[] });
};
