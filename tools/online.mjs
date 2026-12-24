/** One room over the real public meeting points, to see that they still work. Only a random room code goes out. */
import { launch, serve } from "./lib.mjs";
const srv = await serve(4195), b = await launch(), open = async (hash = "") => { const p = await (await b.newContext()).newPage(); await p.goto(`http://localhost:4195/${hash}`); await p.waitForSelector(".ready"); return p; };
const host = await open();
await host.click("#friends-open"); await host.click("#host"); await host.waitForTimeout(3000);
const code = await host.evaluate(() => impetus.app.room.code), guest = await open(`#join=${code}`), t = Date.now();
await guest.click("#join");
const ok = await guest.waitForFunction(() => impetus.app.room?.lobby, null, { timeout: 40000 }).then(() => true, () => false);
console.log(ok ? `Joined over the public meeting points in ${Date.now() - t} ms` : `No connection: ${await guest.evaluate(() => impetus.app.room.trouble)}`);
await b.close(); srv.close(); process.exit(ok ? 0 : 1);
