/** Photographs random boards without the interface, and writes the truth to a separate file to compare a reading with. */
import { writeFileSync, mkdirSync } from "node:fs";
import { serve, launch, idle } from "./lib.mjs";
mkdirSync("playtest/clarity", { recursive: true });
const srv = await serve(4196), b = await launch(), page = await b.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto("http://localhost:4196/"); await page.waitForSelector(".ready"); await page.click("#play"); await page.click("#begin"); await page.waitForTimeout(300);
const FILTER = { colour: "", grey: "grayscale(1)", deutan: "url(#deutan)" };
await page.evaluate(() => { document.body.insertAdjacentHTML("beforeend", '<svg width="0" height="0" style="position:absolute"><filter id="deutan" color-interpolation-filters="linearRGB"><feColorMatrix values="0.367 0.861 -0.228 0 0 0.280 0.673 0.047 0 0 -0.012 0.043 0.969 0 0 0 0 0 1 0"/></filter></svg>'); });
const truth = {};
for (const [name, part, filter] of [["early", 0.25, "colour"], ["middle", 0.6, "colour"], ["late", 1, "colour"], ["grey", 0.8, "grey"], ["deutan", 0.7, "deutan"]]) {
  truth[name] = await page.evaluate(async ([part, filter]) => {
    const { app, world, stage, Game } = impetus, n = () => Math.floor(Math.random() * 2 ** 31);
    app.theatre.skip(); await app.theatre.stop();
    const g = new Game({ seed: n(), look: n(), goal: 100, eras: "both", seats: Array.from({ length: 4 }, (_, i) => ({ name: "P" + i, ai: "keen" })) });
    const all = g.beats.filter((x) => x.kind === "steal"), s = all[Math.floor((all.length - 1) * part)].after;
    await world.show(s, s.look); stage.setHour(s.era === 1 ? 0.25 : 0.85, true);
    document.getElementById("ui").style.display = "none"; world.choices = []; world.marks = [];
    stage.canvas.style.filter = filter;
    stage.frame(world.outline(), { top: 10, bottom: 10, left: 10, right: 10 }, true);
    const at = ([q, r]) => { const v = stage.camera.position.clone().set(Math.sqrt(3) * (q + r / 2), 0, 1.5 * r).project(stage.camera); return [Math.round(((v.x + 1) / 2) * 1600), Math.round(((1 - v.y) / 2) * 900)]; };
    const biomes = Object.keys(s.factions), names = ["circle", "star", "square", "diamond"];
    return { era: s.era, factions: biomes.map((b) => `${b}: ${s.factions[b].race}, guide ${names[s.factions[b].guide] ?? "-"} (${s.factions[b].guide === null ? "" : s.players[s.factions[b].guide].influence}), worships ${names[s.factions[b].worship] ?? "-"}, lands ${Object.entries(s.owner).filter(([, o]) => o === b).map(([k]) => at(k.split(",").map(Number)).join("/")).join(" ")}`), idols: s.idols.map((i) => `${i.kind} ${names[i.owner]} at ${at(i.hex).join("/")}`), wars: s.wars.map((w) => `${w.a}-${w.b}`), regard: biomes.flatMap((a, i) => biomes.slice(i + 1).map((c) => [a, c, s.factions[a].regard[c]])).filter((x) => x[2]).map((x) => x.join(" ")) };
  }, [part, FILTER[filter]]);
  await page.waitForTimeout(1800); await page.screenshot({ path: `playtest/clarity/${name}.png` });
}
void idle;
writeFileSync("playtest/clarity/truth.json", JSON.stringify(truth, null, 1));
await b.close(); srv.close();
