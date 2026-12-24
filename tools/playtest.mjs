/**
 * Plays the built game in a real Chrome on the real graphics card, through the visible interface only,
 * and fails on anything a player would trip over. Usage: npm run build && npm run playtest.
 * Screenshots and report.txt land in playtest/.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { idle, launch, patch, serve } from "./lib.mjs";
import { relay } from "./relay.mjs";

const PORT = 4198, URL = `http://localhost:${PORT}/`, OUT = "playtest/";
const SIZES = [[1024, 768], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [390, 844]];
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) rmSync(OUT + f, { recursive: true, force: true });
const only = process.argv[2], want = (n) => !only || only.split(",").includes(n);
const report = [], failures = [];
const say = (t) => { console.log(t); report.push(t); };
const check = (ok, name, detail = "") => { say(`${ok ? "  ok " : "FAIL "} ${name}${detail ? `: ${detail}` : ""}`); if (!ok) failures.push(name); };
let seed = 42;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const any = (l) => l[Math.floor(rnd() * l.length)];

const server = await serve(PORT), browser = await launch();
/** How much this machine stutters on its own, and gets a cold Chrome over its first stall. */
let control = 0;
{
  const p = await browser.newPage();
  await p.goto("data:text/html,<canvas>");
  await p.evaluate(() => { document.querySelector("canvas").getContext("webgl2").clear(16384); });
  await p.waitForTimeout(1000);
  control = await p.evaluate(() => new Promise((done) => { const f = []; let last = performance.now(); const end = last + 2000; const tick = (t) => { f.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else { f.sort((a, b) => b - a); done(f[0]); } }; requestAnimationFrame(tick); }));
  say(`Blank page on this machine: worst frame ${control.toFixed(1)} ms`);
  await p.close();
}

const seen = new Set(), used = new Set(), dead = new Set();
const errors = new Set();
async function open(size, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
  if (o.context) await o.context(ctx);
  return visit(ctx, o);
}
async function visit(ctx, o = {}) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { if (!errors.has(e.message)) { errors.add(e.message); check(false, "no script errors", (e.stack ?? e.message).slice(0, 500)); } });
  page.on("console", (m) => { if (m.type() === "error" && !errors.has(m.text())) { errors.add(m.text()); check(false, "no console errors", m.text().slice(0, 300)); } });
  await page.addInitScript((s) => {
    if (s && !localStorage.getItem("impetus.settings")) localStorage.setItem("impetus.settings", JSON.stringify(s));
    window.__lessons = new Set(); addEventListener("DOMContentLoaded", () => new MutationObserver(() => { const t = document.querySelector("#lesson h3")?.textContent; if (t) window.__lessons.add(t); }).observe(document.body, { childList: true, subtree: true, characterData: true }));
    window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true });
  }, o.settings);
  if (o.prepare) await o.prepare(page);
  await page.goto(URL + (o.hash ?? ""));
  await page.waitForSelector(".ready");
  return page;
}
const note = async (page) => { for (const id of await page.evaluate(() => [...document.querySelectorAll("button, input")].map((e) => e.id || `?${e.textContent.slice(0, 20)}${e.dataset.term ? "[term]" : ""}`))) if (!id.endsWith("[term]")) seen.add(id); };
const kindOf = (id) => id.replace(/^(replay)-\d+$/, "$1").replace(/^(term)-.*/, "$1").replace(/^(step)-\d+$/, "$1");
/** Clicks a control and notes whether anything changed. */
async function press(page, id, wait = 60) {
  const look = () => page.evaluate(() => document.getElementById("ui").innerHTML.length + "|" + impetus.app.screen + impetus.app.panel + impetus.app.at + impetus.app.sending + JSON.stringify([...impetus.app.picks.values()]) + impetus.world.influenceView + impetus.stage.moving + document.documentElement.style.cssText + document.documentElement.className + impetus.stage.level + impetus.app.theatre.speed + impetus.app.theatre.instant + document.activeElement?.id + document.getElementById("ui").innerHTML);
  await note(page);
  const before = await look();
  await page.click(`#${id}`);
  await page.waitForTimeout(wait);
  used.add(kindOf(id));
  if ((await look()) === before) dead.add(id);
}

const audit = (page, world = true) => page.evaluate((world) => {
  const bad = [], W = innerWidth, H = innerHeight;
  const parts = [...document.querySelectorAll("[data-ui], .sheet")].flatMap((e) => (e.id === "top" ? [...e.children] : [e])).filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && e.textContent.trim() + e.querySelectorAll("svg").length; });
  const box = (e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.className || e.tagName, l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const sheet = document.querySelector(".sheet"), boxes = parts.map(box);
  boxes.forEach((a, i) => {
    if (a.l < -0.5 || a.t < -0.5 || a.r > W + 0.5 || a.b > H + 0.5) bad.push(`${a.id} leaves the window`);
    if (sheet) return; // a dialog covers the rest on purpose
    for (const c of boxes.slice(i + 1)) if (a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5) bad.push(`${a.id} overlaps ${c.id}`);
  });
  const root = sheet ?? document.getElementById("ui");
  for (const e of root.querySelectorAll("button, h2, h3, small, b, dd, label, legend")) {
    if (e.closest("#chronicle ul, .who")) continue;
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") bad.push(`"${e.textContent.slice(0, 30)}" is clipped`);
    const r = e.getBoundingClientRect(), scroll = e.closest(".scroll, #inspector, #setup, #friends");
    if (r.width && !scroll && (r.right > W + 0.5 || r.bottom > H + 0.5 || r.left < -0.5 || r.top < -0.5)) bad.push(`"${e.textContent.slice(0, 30)}" is off screen`);
  }
  for (const e of document.querySelectorAll(".scroll, #inspector, #setup, #friends, #menu")) if (e.scrollWidth > e.clientWidth + 1) bad.push(`${e.id || e.className} is cut off sideways`);
  if (world && !sheet) {
    const cam = impetus.stage.camera, v = cam.position.clone();
    for (const c of impetus.world.choices) {
      v.set(c.at[0], 0, c.at[1]).project(cam);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      if (x < 0 || y < 0 || x > W || y > H) bad.push(`choice ${c.id} is off screen`);
      else if (document.elementFromPoint(x, y)?.id !== "world") bad.push(`choice ${c.id} is hidden by ${document.elementFromPoint(x, y)?.closest("[id]")?.id}`);
    }
  }
  const area = sheet ? 0 : boxes.reduce((n, r) => n + (r.r - r.l) * (r.b - r.t), 0) / (W * H);
  return { bad: [...new Set(bad)], free: 1 - area };
}, world);
const settle = async (page) => { await page.waitForTimeout(80); await idle(page); await page.waitForTimeout(60); };

// ---------------------------------------------------------------- playing by hand

/** Makes one full set of choices through the interface, by mouse where the world offers it. */
async function choose(page) {
  for (let guard = 0; guard < 40; guard++) {
    const now = await page.evaluate(() => {
      const a = impetus.app, s = a.step;
      if (!s) return null;
      const open = a.steps.findIndex((x) => a.pickOf(x) === null);
      return { ready: a.ready, open, at: a.at, part: s.part.id, spots: a.spots, choices: impetus.world.choices.map((c) => ({ id: c.id, at: c.at })), cards: [...document.querySelectorAll("#tray .card, #tray .people:not(:disabled)")].map((e) => e.id) };
    });
    if (!now) return false;
    if (now.ready) {
      // Change your mind now and then.
      if (guard < 12 && now.cards.length > 1 && rnd() < 0.4) { const alt = now.cards.filter((c) => !used.has(kindOf(c))); if (alt.length) { await press(page, alt[0]); continue; } }
      await press(page, "confirm"); return true;
    }
    if (now.open !== now.at) { await press(page, `step-${now.open}`); continue; }
    if (now.choices.length) await settle(page);
    if (now.choices.length && (now.part !== "guide" || rnd() < 0.5)) {
      if (!page.viewportSize || rnd() < 0.15) { await page.keyboard.press(any(["ArrowLeft", "ArrowRight"])); await page.waitForTimeout(30); continue; }
      const c = any(now.choices), p = await page.evaluate((at) => { const v = impetus.stage.camera.position.clone().set(at[0], 0, at[1]).project(impetus.stage.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }, c.at);
      await page.mouse.move(...p); await page.mouse.click(...p); await page.waitForTimeout(40);
      if (now.part === "guide") used.add("world:people"); else used.add("world:place");
      continue;
    }
    await press(page, now.cards.find((c) => !used.has(kindOf(c))) ?? any(now.cards));
  }
  throw new Error("the bot could not finish a choice");
}
const start = async (page, o = {}) => {
  await press(page, "play");
  for (const id of o.picks ?? []) await press(page, id);
  o.clicked?.();
  await press(page, "begin", 0);
};

async function wholeGame(name, size, o) {
  const page = await open(size, { settings: { speed: 0, ...(o.settings ?? {}) } });
  await start(page, o);
  const kinds = new Set();
  let n = 0;
  for (; n < 400; n++) {
    await settle(page);
    const s = await page.evaluate(() => ({ over: !!impetus.app.shown.winners, turn: impetus.app.shown.turn, era: impetus.app.shown.era, kinds: impetus.app.steps.map((x) => `${x.d.kind}:${x.part.id}`) }));
    if (s.over) break;
    if (!s.kinds.length) throw new Error("nothing to choose and not over");
    const fresh = s.kinds.filter((k) => !kinds.has(k));
    if (fresh.length && o.audit) {
      fresh.forEach((k) => kinds.add(k));
      for (let i = 0; i < s.kinds.length; i++) {
        if (!fresh.includes(s.kinds[i])) continue;
        if (s.kinds.length > 1) await press(page, `step-${i}`);
        if (s.kinds[i].endsWith(":agenda") && (await page.$("#card-expand"))) await press(page, "card-expand");
        await auditSizes(page, `${o.audit}${s.kinds[i].replace(":", "-")}`, o.sizes);
      }
      await page.setViewportSize({ width: size[0], height: size[1] }); await settle(page);
    }
    await choose(page);
  }
  const end = await page.evaluate(() => ({ winners: impetus.app.shown.winners, turn: impetus.app.shown.turn, era: impetus.app.shown.era, panel: impetus.app.panel }));
  check(!!end.winners && end.panel === "results", `${name}: played to the end by clicking`, `${end.turn} turns, ended in era ${end.era}, ${n} rounds of choices`);
  return { page, kinds };
}
const worst = new Map();
async function auditSizes(page, name, sizes = SIZES) {
  const bads = [];
  let shot = null;
  for (const s of sizes) {
    await page.setViewportSize({ width: s[0], height: s[1] });
    await page.waitForTimeout(60); await page.evaluate(() => { impetus.stage.touched = false; impetus.app.bump(); }); await settle(page); await page.waitForTimeout(40);
    await note(page);
    const a = await audit(page), at = s.join("x"), free = (s[0] <= 720 ? 0.5 : name.startsWith("large") ? 0.55 : 0.7) - (/^(lesson|lobby|scene$)/.test(name) ? 0.1 : 0);
    if (a.bad.length) bads.push(`${at}: ${a.bad.slice(0, 4).join("; ")}`);
    if (a.free < free && !name.includes("inspect")) bads.push(`${at}: only ${Math.round(a.free * 100)}% free`);
    worst.set(at, Math.min(worst.get(at) ?? 1, a.free));
    shot = `${OUT}${name}-${at}.png`;
    await page.screenshot({ path: shot });
  }
  check(!bads.length, `layout of ${name}`, bads.join(" | "));
}

if (want("size")) {
  say("\nDownload size");
  const size = await import("./size.mjs");
  check(size.ok, "within the download budget", size.text);
}

if (want("speed")) {
  say("\nLoading (20 Mbps, 40 ms latency)");
  const page = await open([1920, 1080], { prepare: async (p) => { const c = await p.context().newCDPSession(p); await c.send("Network.enable"); await c.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 }); } });
  const t = await page.evaluate(() => performance.getEntriesByName("world-visible")[0].startTime);
  check(t < 1500, "menu and world visible within 1.5 s", `${Math.round(t)} ms`);
  say(`      long tasks while loading (start, length): ${JSON.stringify(await page.evaluate(() => window.__long))}`);
  await page.waitForTimeout(1000);

  say("\nSmoothness at 1920x1080, a whole game at normal speed");
  const clean = () => page.evaluate(() => { window.__long.length = 0; impetus.stage.frames.length = 0; });
  const read = () => page.evaluate(() => { const f = [...impetus.stage.frames].slice(2).sort((a, b) => a - b), n = Math.max(1, Math.floor(f.length / 100)); return { n: f.length, fps: 1000 / (f.reduce((a, b) => a + b, 0) / f.length), worst: f.slice(-n).reduce((a, b) => a + b, 0) / n, max: f.at(-1), long: Math.max(0, ...window.__long.map((l) => l[1])), level: impetus.stage.level, calls: impetus.stage.renderer.info.render.calls, tris: impetus.stage.renderer.info.render.triangles }; });
  let from = 0;
  await start(page, { picks: ["rivals-3", "goal-0"], clicked: () => { from = Date.now(); } });
  await page.waitForFunction(() => impetus.app.shown);
  check(Date.now() - from < 300, "Begin to visible game under 300 ms", `${Date.now() - from} ms`);
  let most = { calls: 0, tris: 0 }, all = [], slowest = 0, longest = 0;
  await page.evaluate(() => { const s = impetus.stage, play = s.play.bind(s); window.__shots = []; s.play = (x, f) => { play(x, f); setTimeout(() => window.__shots.push(!!s.shot), x.secs * 450); }; });
  await clean();
  for (let i = 0; i < 90; i++) {
    const t0 = Date.now();
    await settle(page);
    slowest = Math.max(slowest, Date.now() - t0);
    const r = await read();
    if (r.n > 60) all.push(r);
    most = { calls: Math.max(most.calls, r.calls), tris: Math.max(most.tris, r.tris) }; longest = Math.max(longest, r.long);
    await clean();
    if (await page.evaluate(() => !!impetus.app.shown.winners)) break;
    // Taking a picture stalls the page, so it is kept out of the measurement.
    if (i % 6 === 3) { await page.screenshot({ path: `${OUT}play-${i}.png` }); await page.waitForTimeout(200); await clean(); }
    await choose(page);
    if (i % 5 === 2) { await page.waitForTimeout(2600); await page.screenshot({ path: `${OUT}turn-${i}.png` }).catch(() => {}); await page.waitForTimeout(200); await clean(); }
  }
  const frames = all.reduce((n, r) => n + r.n, 0), fps = frames / all.reduce((n, r) => n + r.n / r.fps, 0), w = all.map((r) => r.worst).sort((a, b) => a - b);
  check(fps >= 58, "60 frames a second across the game", `${fps.toFixed(0)}`);
  check(w[Math.floor(w.length * 0.5)] < 25, "worst 1% of frames under 25 ms in a typical turn", `median ${w[w.length >> 1].toFixed(1)} ms, worst turns ${w.slice(-3).map((x) => x.toFixed(1)).join(", ")} ms, longest frame ${Math.max(...all.map((r) => r.max)).toFixed(0)} ms`);
  const shots = await page.evaluate(() => window.__shots);
  check(shots.some(Boolean), "wars get a closer look", `${shots.filter(Boolean).length} of ${shots.length} chances taken`);
  check(longest <= 50, "no task over 50 ms during play", `${longest || "none"} ms`);
  check(slowest < 11500, "no stretch of animation much over 8 s", `longest ${(slowest / 1000).toFixed(1)} s, including the camera`);
  check(most.calls <= 150 && most.tris <= 400000, "within drawing budget", `at most ${most.calls} calls, ${Math.round(most.tris / 1000)}k triangles, quality step ${all.at(-1).level}`);
  await page.context().close();
}

if (want("skip")) {
  say("\nSkipping a turn");
  const page = await open([1366, 768]);
  await start(page); await page.waitForSelector("#skip");
  const t = Date.now(); await press(page, "skip", 0); await page.waitForFunction(() => !impetus.app.playing && impetus.app.steps.length);
  check(Date.now() - t < 1000, "Skip goes straight to the next choice", `${Date.now() - t} ms`);
  await page.context().close();
}

if (want("slow")) {
  say("\nFreezing on a slow processor (4x slower)");
  const page = await open([1366, 768], { prepare: async (p) => { await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: 4 }); } });
  await start(page, { picks: ["rivals-3"] });
  await page.waitForFunction(() => impetus.app.shown); await page.waitForTimeout(400);
  const marks = [];
  await page.evaluate(() => { window.__long.length = 0; window.__beats = []; const o = impetus.app.theatre.onBeat; impetus.app.theatre.onBeat = (b) => { window.__beats.push([performance.now(), b.kind]); o(b); }; });
  for (let i = 0; i < 9; i++) { await settle(page); if (await page.evaluate(() => !!impetus.app.shown.winners)) break; await choose(page); }
  await settle(page);
  const { long, beats } = await page.evaluate(() => ({ long: window.__long, beats: window.__beats }));
  const named = long.map(([t, d]) => [beats.findLast((b) => b[0] <= t + d)?.[1] ?? "?", d]).sort((a, b) => b[1] - a[1]);
  check((named[0]?.[1] ?? 0) <= 100, "nothing holds the page over 100 ms, even here", JSON.stringify(named.slice(0, 6)));
  void marks;
  await page.context().close();
}

if (want("layout")) {
  say("\nWhole games through the interface, with every new kind of choice checked at every size");
  const covered = new Set();
  const [a, b, c] = await Promise.all([
    wholeGame("Dawn and Dusk", [1366, 768], { picks: ["rivals-2", "strength-0", "eras-1", "goal-0"], audit: "" }),
    wholeGame("Dusk alone, five spirits", [1920, 1080], { picks: ["rivals-3", "strength-1", "eras-2", "goal-0"], audit: "dusk-", sizes: SIZES.slice(0, 2).concat([SIZES[5]]) }),
    wholeGame("Dawn alone, large text", [1280, 720], { picks: ["rivals-0", "eras-0", "goal-0"], audit: "large-", sizes: [[1280, 720], [1920, 1080]], settings: { text: 1.3 } }),
  ]);
  for (const g of [a, b, c]) for (const k of g.kinds) covered.add(k.split(":")[0]);
  say(`      kinds of choice met: ${[...covered].join(", ")}`);
  const p = a.page;
  await auditSizes(p, "results");
  await press(p, "results-world"); await settle(p);
  await press(p, "see-results"); await press(p, "results-world");
  for (const f of ["mountain", "mesa", "sand", "plains", "river", "jungle"]) await press(p, `crest-${f}`);
  await auditSizes(p, "inspect", SIZES.slice(0, 5)); await press(p, "close-inspector");
  await press(p, "spirits-view", 500); await p.screenshot({ path: `${OUT}influence.png` }); await press(p, "spirits-view");
  await p.mouse.move(700, 380); await p.mouse.wheel(0, -500); await p.waitForTimeout(400); await press(p, "whole-world");
  await settle(p);
  await press(p, "open-chronicle"); await auditSizes(p, "chronicle"); await press(p, "close-chronicle"); await press(p, "open-chronicle");
  const replays = await p.$$eval("[id^=replay-]", (l) => l.map((e) => e.id));
  await press(p, any(replays), 200); await settle(p);
  check(await p.evaluate(() => !impetus.app.replaying && impetus.world.state.turn === impetus.app.shown.turn), "a replay returns to the present");
  await press(p, "open-codex"); await auditSizes(p, "codex");
  for (const id of await p.$$eval("[id^=term-]", (l) => l.map((e) => e.id))) await press(p, id, 10);
  await p.fill("#codex-find", "gold"); used.add("codex-find"); check((await p.$$("[id^=term-]")).length < 20, "the codex search narrows the list");
  await press(p, "close-codex");
  await press(p, "open-menu"); await auditSizes(p, "leave"); await press(p, "leave-settings"); await auditSizes(p, "settings");
  for (const id of await p.$$eval("#settings [id^=set-]", (l) => l.map((e) => e.id))) await press(p, id);
  await p.click("#set-text-1"); await p.click("#set-quality-0"); await p.click("#set-motion-0"); await p.click("#set-speed-3");
  await press(p, "close-settings"); await press(p, "open-menu"); await press(p, "leave-codex"); await press(p, "close-codex");
  await press(p, "open-menu"); await press(p, "close-leave"); await press(p, "open-menu"); await press(p, "leave-back");
  await press(p, "to-menu", 600); await settle(p);
  await auditSizes(p, "menu"); await press(p, "menu-codex"); await press(p, "close-codex"); await press(p, "menu-settings"); await press(p, "close-settings");
  await press(p, "play"); await auditSizes(p, "setup");
  for (const id of await p.$$eval("#setup [id]", (l) => l.map((e) => e.id).filter((i) => !["begin", "setup-back"].includes(i)))) await press(p, id);
  await press(p, "setup-back"); await press(p, "play"); await p.click("#eras-1"); await press(p, "begin", 100);
  // Leaving, coming back, skipping.
  await settle(p); await press(p, "step-2"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowLeft"); await choose(p); await settle(p);
  const was = await p.evaluate(() => JSON.stringify([impetus.app.shown.turn, impetus.app.shown.owner, impetus.app.steps.length]));
  await p.reload(); await p.waitForSelector(".ready"); await auditSizes(p, "menu-continue", SIZES.slice(0, 2));
  await press(p, "continue", 200); await settle(p);
  check((await p.evaluate(() => JSON.stringify([impetus.app.shown.turn, impetus.app.shown.owner, impetus.app.steps.length]))) === was, "a game continues after closing the page");
  await press(p, "open-menu"); await press(p, "leave-settings"); await p.click("#set-speed-0"); await press(p, "close-settings");
  await choose(p); await p.waitForTimeout(500); if (await p.$("#skip")) await press(p, "skip", 300); await settle(p);
  await press(p, "open-menu"); await press(p, "leave-menu", 500); await settle(p);
  await press(b.page, "results-menu", 400); await press(c.page, "results-again", 400); await settle(c.page);

  for (const g of [a, b, c]) await g.page.context().close();
}

if (want("learn")) {
  say("\nFirst Dawn, played twice");
  for (const wild of [false, true]) {
    const page = await open([1366, 768], { settings: { speed: 2.6 } });
    await press(page, "learn", 200);
    const ids = new Set();
    let i = 0;
    for (; i < 90; i++) {
      await settle(page);
      if (await page.evaluate(() => !!impetus.app.shown.winners)) break;
      const title = await page.evaluate(() => document.querySelector("#lesson h3")?.textContent);
      if (title && !ids.has(title)) {
        ids.add(title);
        if (!wild) await auditSizes(page, `lesson-${ids.size}`, [[1024, 768], [1366, 768], [390, 844]]);
        await page.setViewportSize({ width: 1366, height: 768 }); await settle(page);
        if (await page.$("#lesson-ok") && rnd() < 0.4) await press(page, "lesson-ok");
      }
      if (wild) {
        // Everything except what the lesson asks for.
        await page.mouse.click(700, 60 + rnd() * 500); await page.keyboard.press("Enter"); await page.keyboard.press("Escape"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("i"); await page.keyboard.press("i");
        await page.waitForTimeout(60);
        if (await page.$("#close-leave")) await press(page, "close-leave");
        if (await page.$("#confirm[disabled]")) await page.click("#confirm", { force: true }).catch(() => {});
      }
      if (!(await page.evaluate(() => !!impetus.app.step))) continue;
      await choose(page);
    }
    for (const t of await page.evaluate(() => [...window.__lessons])) ids.add(t);
    check(await page.evaluate(() => !!impetus.app.shown.winners), `First Dawn reaches its end${wild ? ", doing everything wrong" : ""}`, `${i} rounds, ${ids.size} lessons: ${[...ids].join("; ")}`);
    await page.context().close();
  }
  say("\nPlayable codex scenes, doing what they ask");
  const page = await open([1366, 768], { settings: { speed: 2.6 } });
  const me = () => page.evaluate(() => { const a = impetus.app, s = a.shown; return { vp: s.players[0].vp, guiding: s.players[0].guiding, worship: Object.values(s.factions).filter((f) => f.worship === 0).map((f) => f.id), events: a.beats.flatMap((b) => b.events) }; });
  for (const [term, id, card, ok] of [
    ["Contested", "contested", "guide-jungle", (r) => r.guiding === "jungle" && r.events.some((e) => e.t === "contest" && e.winner === 0 && e.by === "land")],
    ["Worship", "worship", "guide-sand", (r) => r.worship.includes("sand")],
    ["Trade", "trade", "card-trade", (r) => r.vp >= 10],
    ["Expand", "expand", "card-expand", (r) => r.vp >= 5],
    ["War", "war", "card-steal", (r) => r.vp >= 5 && r.events.some((e) => e.t === "spoils" && e.by === 0)],
    ["Dusk", "battle", "pick-0", (r) => r.events.some((e) => e.t === "war" && e.dice && e.dice.a.support.length + e.dice.b.support.length === 1)],
  ]) {
    await press(page, "menu-codex"); await press(page, `term-${term}`); await press(page, `scene-${id}`, 300); await settle(page);
    if (id === "war") await auditSizes(page, "scene", [[1024, 768], [1366, 768], [390, 844]]);
    for (let n = 0; n < 8; n++) {
      await settle(page);
      const s = await page.evaluate((card) => ({ turn: impetus.app.shown.turn, card: !!document.querySelector(`#tray #${card}`), expand: impetus.app.card === "expand", ready: impetus.app.ready }), card);
      if (s.turn > 2) break;
      if (s.card && !s.ready) {
        await press(page, card);
        if (id === "expand") await page.evaluate(() => { const a = impetus.app, i = a.shown.idols[0].hex; a.pick(a.step.part.options.findIndex((o) => o.hex && o.hex[0] === i[0] && o.hex[1] === i[1])); });
      }
      await choose(page);
    }
    await settle(page);
    const r = await me(), said = await page.evaluate(() => document.querySelector("#lesson p")?.textContent ?? "");
    check(ok(r) && said.length > 40 && (await page.$("#scene-again")), `scene "${id}" teaches what it says`, `${r.vp} VP, guiding ${r.guiding}`);
    if (id === "trade") { await press(page, "scene-again", 300); await settle(page); }
    await press(page, "scene-leave", 500); await settle(page); await press(page, "close-codex");
  }
  await page.context().close();
}

if (want("rooms")) {
  say("\nPlaying with friends, in separate browsers");
  const post = relay(), settings = (name) => ({ name, speed: 0, quality: "low" });
  const join = (name, o = {}) => open(o.size ?? [1280, 720], { settings: settings(name), hash: o.hash, context: async (c) => { await post.serve(c); if (o.context) await o.context(c); } });
  const lobby = (page) => page.evaluate(() => { const r = impetus.app.room; return r && { trouble: r.trouble, you: r.you, lobby: r.lobby, code: r.code, seat: impetus.app.table?.seat, screen: impetus.app.screen }; });
  const until = (page, f, arg, timeout = 30000) => page.waitForFunction(f, arg, { timeout }).then(() => true, () => false);

  const host = await join("Hana");
  await press(host, "friends-open");
  await press(host, "friends-back"); await press(host, "friends-open");
  await host.fill("#friend-name", "Hanna"); await host.press("#friend-name", "Tab"); used.add("friend-name");
  check(await host.evaluate(() => JSON.parse(localStorage.getItem("impetus.settings")).name) === "Hanna", "a name is remembered");
  await auditSizes(host, "friends-door", SIZES);
  await press(host, "host");
  const code = (await lobby(host)).code;
  // Someone with a wrong code, and someone with another version.
  const lost = await join("Lost");
  await press(lost, "friends-open"); await lost.fill("#join-code", code[0] === "A" ? "BBBBBB" : "AAAAAA"); used.add("join-code"); await press(lost, "join");
  const old = await join("Olga", { context: (c) => c.route(/index-.*\.js/, async (r) => { try { const res = await r.fetch(), body = await res.text(); await r.fulfill({ response: res, body: body.replace(/version:`1\.1`|version:([\w$]+)(?=,name:)/, "version:`0.9`") }); } catch { /* that window has closed */ } }) });
  await press(old, "friends-open"); await old.fill("#join-code", code); await press(old, "join");
  check(await until(old, () => impetus.app.room?.trouble === "version"), "another version is told so", await old.textContent("#friends .note"));
  await old.context().close();

  const ann = await join("Ann", { hash: `#join=${code}` });
  check((await ann.inputValue("#join-code")) === code, "an invite link fills in the code, and does not join by itself", String((await lobby(ann)) === null));
  let t = Date.now();
  await press(ann, "join");
  const found = await until(ann, () => !!impetus.app.room?.lobby);
  check(found && Date.now() - t < 5000, "joining a room takes under 5 s", `${Date.now() - t} ms`);
  const bo = await join("Bo", { size: [390, 844] }), wil = await join("Wil");
  for (const p of [bo, wil]) { await press(p, "friends-open"); await p.fill("#join-code", code); await press(p, "join"); await until(p, () => !!impetus.app.room?.lobby); }
  await press(wil, "room-watch", 400);
  for (const id of ["room-rivals-2", "room-rivals-0", "room-strength-0", "room-strength-1", "room-eras-1", "room-eras-2", "room-goal-0", "room-goal-1"]) { await press(host, id, 200); check((await host.getAttribute(`#${id}`, "aria-pressed")) === "true", `${id} is taken`); }
  await host.context().grantPermissions(["clipboard-read", "clipboard-write"]); await press(host, "copy-link", 300);
  check((await host.evaluate(() => navigator.clipboard.readText())).endsWith(`#join=${code}`), "the invite link is copied");
  await press(host, "room-rivals-1", 300); await press(host, "room-goal-0", 300); await press(host, "room-goal-2", 300); await press(host, "room-eras-0", 300); await press(host, "room-strength-0", 300);
  check(await host.isDisabled("#room-begin"), "the host cannot begin before everyone is ready");
  await press(ann, "room-ready", 300); await press(bo, "room-ready", 500);
  await auditSizes(host, "lobby-host", SIZES); await auditSizes(ann, "lobby-guest", SIZES);
  await host.setViewportSize({ width: 1280, height: 720 }); await ann.setViewportSize({ width: 1280, height: 720 });
  check(await until(host, () => !document.querySelector("#room-begin").disabled), "ready up");
  check(await until(lost, () => impetus.app.room?.trouble === "missing", null, 20000), "a wrong code is explained", (await lost.textContent("#friends .note")));
  await lost.context().close();
  await press(host, "room-begin", 0);
  const table = { host, ann, bo, wil };
  for (const p of Object.values(table)) await until(p, () => impetus.app.screen === "game" && !!impetus.app.shown);
  const seats = Object.fromEntries(await Promise.all(Object.entries(table).map(async ([k, p]) => [k, (await lobby(p)).seat])));
  check(seats.host === 0 && seats.ann === 1 && seats.bo === 2 && seats.wil < 0, "everyone has their own seat", JSON.stringify(seats));
  const turn = (p) => p.evaluate(() => ({ turn: impetus.app.shown?.turn ?? 0, over: !!impetus.app.shown?.winners, todo: impetus.app.steps.length, sig: JSON.stringify(impetus.app.view?.state) }));
  /** Lets these people play until a turn is reached. */
  const go = async (who, to) => {
    for (let n = 0; n < 400; n++) {
      const s = await turn(table.host);
      if (s.over || s.turn >= to) return s;
      for (const k of who) { await settle(table[k]); if ((await turn(table[k])).todo) await choose(table[k]); }
      await table.host.waitForTimeout(60);
    }
    throw new Error("the room stands still");
  };
  const end0 = await go(["host", "ann", "bo"], 3);
  await settle(ann);

  check(!end0.over, "the room game is under way");
  // A refresh in the middle of a choice.
  await until(ann, () => impetus.app.steps.length > 0, null, 5000);
  await ann.reload(); await ann.waitForSelector(".ready");
  check(await until(ann, () => impetus.app.screen === "game" && !!impetus.app.shown), "a guest who refreshes is back in the game");
  check((await lobby(ann)).seat === 1, "and keeps their seat");
  await go(["host", "ann", "bo"], 4);

  // Closing the page and coming back later.
  const boCtx = bo.context();
  await bo.close();
  check(await until(host, () => impetus.app.room.lobby.people.some((p) => p.name === "Bo" && !p.here), null, 40000), "the others notice that someone is gone");
  table.bo = await visit(boCtx, { hash: `#join=${code}` });
  await press(table.bo, "join"); await until(table.bo, () => !!impetus.app.shown);
  check((await lobby(table.bo)).seat === 2, "someone who closed the page returns to their seat");
  await go(["host", "ann", "bo"], 5);

  // Gone for good: the others vote.
  await table.bo.close();
  for (let i = 0; i < 40 && !(await host.$("#vote-2")); i++) for (const k of ["host", "ann"]) { await settle(table[k]); if ((await turn(table[k])).todo) await choose(table[k]); }
  const asked = await until(host, () => !!document.querySelector("#vote-2"), null, 40000);
  if (!asked) say(JSON.stringify(await host.evaluate(() => ({ lobby: impetus.app.room.lobby, waiting: impetus.app.view.waiting }))));
  check(asked, "the others may give an absent player's seat to the computer");
  if (asked) {
    await auditSizes(host, "absent", SIZES); await host.setViewportSize({ width: 1280, height: 720 });
    await press(host, "vote-2", 300); seen.delete("vote-2"); used.delete("vote-2");
    check(await until(host, () => /1 of 2/.test(document.querySelector("#absent")?.textContent ?? "")), "one vote of two is not enough", await host.textContent("#absent"));
    check(!(await wil.$("#vote-2")), "watchers have no vote");
    await press(ann, "vote-2", 300);
    check(await until(host, () => impetus.app.view.state.players[2].ai), "two votes hand the seat over");
  }
  await go(["host", "ann"], 6);

  // The host refreshes, then closes the page and opens it again.
  await host.reload(); await host.waitForSelector(".ready");
  check(await until(host, () => impetus.app.screen === "game" && !!impetus.app.shown), "a host who refreshes carries on");
  check(await until(ann, () => impetus.app.room.trouble === null && impetus.app.view, null, 40000), "the guests find the host again");
  await go(["host", "ann"], 7);
  const hostCtx = host.context();
  await host.close();
  check(await until(ann, () => impetus.app.room.trouble === "away", null, 40000), "the guests are told the host is away", (await ann.textContent("#absent").catch(() => "no message")));
  await auditSizes(ann, "host-away", SIZES); await ann.setViewportSize({ width: 1280, height: 720 });
  table.host = await visit(hostCtx);
  await press(table.host, "friends-open"); await press(table.host, "host-continue");
  await until(table.host, () => !!impetus.app.shown);
  check(await until(ann, () => impetus.app.room.trouble === null, null, 40000), "the host closed the page and still finds everyone again");
  const end = await go(["host", "ann"], 999);
  await settle(ann); await settle(wil);
  const states = await Promise.all([table.host, ann, wil].map(turn));
  check(end.over && states.every((s) => s.over && s.sig === states[0].sig), "played to the end, and everyone saw the same game", `${end.turn} turns`);
  check(await ann.evaluate(() => Object.values(impetus.app.view.state.factions).every((f) => !f.queue.length)), "nobody receives the secret cards");
  await press(table.host, "results-room", 800);
  check(await until(ann, () => impetus.app.screen === "friends" && impetus.app.room.lobby.phase === "lobby"), "back to the room for another game");
  await press(ann, "room-leave", 500);
  check(await until(table.host, () => !impetus.app.room.lobby.people.some((p) => p.name === "Ann")), "leaving empties the place");
  post.up = false;
  const off = await join("Off");
  await press(off, "friends-open"); await press(off, "host");
  check(await until(off, () => impetus.app.room.trouble === "offline", null, 30000), "no connection is explained", await off.textContent("#friends .note").catch(() => "no message"));
  for (const p of [off, ann, wil, table.host]) await p.context().close();
}

if (want("offline")) {
  say("\nWithout a connection, and after an update");
  const own = await serve(PORT + 1), ctx = await browser.newContext(), page = await ctx.newPage(), at = `http://localhost:${PORT + 1}/`;
  await page.goto(at); await page.waitForSelector(".ready");
  const kept = await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { timeout: 20000 }).then(() => true, () => false);
  check(kept, "the first visit keeps the game for later");
  patch("index.html", (t) => t.replace("<title>Impetus", "<title>Impetus, updated"));
  await page.goto(at); await page.waitForSelector(".ready");
  check((await page.title()) === "Impetus, updated", "an update shows on the next visit", await page.title());
  patch("index.html", null);
  own.close(); own.closeAllConnections();
  await page.reload(); await page.waitForSelector(".ready", { timeout: 10000 }).catch(() => {});
  await page.click("#play"); await page.click("#begin");
  check(await page.waitForFunction(() => impetus.app.shown, null, { timeout: 10000 }).then(() => true, () => false), "a game starts without a connection");
  await ctx.close();
}

if (!only) {
  say("\nControls");
  const ids = [...new Set([...seen].map(kindOf))], missed = ids.filter((i) => !used.has(i));
  check(!ids.some((i) => i.startsWith("?")), "every control has an id", ids.filter((i) => i.startsWith("?")).join(", "));
  check(!missed.length, `every control was used (${ids.length})`, missed.join(", "));
  check(!dead.size, "every control does something", [...dead].join(", "));
  say(`      least room left for the world: ${[...worst].map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ")}`);
}

await browser.close();
server.close();
say(failures.length ? `\n${failures.length} failed` : "\nAll passed");
writeFileSync(`${OUT}report.txt`, report.join("\n"));
process.exit(failures.length ? 1 : 0);
