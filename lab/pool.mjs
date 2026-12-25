/** Runs jobs on several cores. A script that uses it is also its own worker. */
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

export { isMainThread, workerData };
/** Half the cores: the user may be using the rest. */
const CORES = Math.max(1, Math.min(8, availableParallelism() >> 1));

/** Every job is plain data; results come back in the order of the jobs. */
export async function spread(url, data, jobs) {
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CORES, jobs.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(url), { workerData: data });
    let at = -1;
    const give = () => { if (next >= jobs.length) { w.terminate(); done(); } else w.postMessage(jobs[at = next++]); };
    w.on("message", (m) => { if (m !== "ready") out[at] = m; give(); });
    w.on("error", fail);
  })));
  return out;
}
export function work(run) {
  parentPort.on("message", (job) => parentPort.postMessage(run(job)));
  parentPort.postMessage("ready");
}
