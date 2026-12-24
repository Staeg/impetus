import "@fontsource/modern-antiqua/latin-400.css";
import "@fontsource/proza-libre/latin-500.css";
import "@fontsource/proza-libre/latin-700.css";
import "./ui/style.css";
import { render } from "preact";
import { Stage } from "./world/stage";
import { World } from "./world/world";
import { Game } from "./rules/game";
import { App } from "./ui/app";
import { AppContext, useApp } from "./ui/parts";
import { Chronicle, Crests, Inspector, Mine, Top } from "./ui/hud";
import { Codex, Leave, Menu, Results, SettingsSheet, SetupScreen } from "./ui/screens";
import { Absent, Friends } from "./ui/friends";
import { Lessons } from "./ui/lessons";
import { rehearse } from "./ui/rehearse";
import { Tray } from "./ui/tray";

const PANELS = { codex: Codex, settings: SettingsSheet, results: Results, leave: Leave, chronicle: Chronicle } as const;
function Ui() {
  const app = useApp(), Panel = app.panel && PANELS[app.panel], game = app.screen === "game";
  return <>
    {!Panel && app.screen === "menu" && <Menu />}
    {!Panel && app.screen === "setup" && <SetupScreen />}
    {game && app.shown && <><Top /><Crests /><Inspector />{app.panel !== "chronicle" && <Chronicle />}<Mine /><Lessons /><Absent /><Tray /></>}
    {game && app.title && <div id="herald" role="status"><b>{app.title.big}</b><span>{app.title.small}</span></div>}
    {!Panel && app.screen === "friends" && <Friends />}
    {Panel && <Panel />}
  </>;
}

async function begin() {
  const stage = new Stage(document.getElementById("world") as HTMLCanvasElement);
  const world = new World(), app = new App(stage, world);
  await Promise.all([stage.load(), app.backdrop()]);
  stage.setWorld(world);
  render(<AppContext.Provider value={app}><Ui /></AppContext.Provider>, document.getElementById("ui")!);
  app.home(true);
  stage.turning = true;
  world.update(0);
  const clear = world.rehearse();
  await Promise.all([stage.warm(), rehearse(app)]);
  clear();
  stage.start();
  app.arrive();
  document.body.classList.add("ready");
  performance.mark("world-visible");
  if (import.meta.env.PROD && "serviceWorker" in navigator) setTimeout(() => navigator.serviceWorker.register("sw.js").catch(() => { /* the game works without it */ }), 3000);
  // For the browser playtest.
  Object.assign(window, { impetus: { stage, world, app, Game, idle: () => !stage.moving && !app.playing && !app.replaying } });
}

// Let the page paint before the graphics card is asked for anything.
const page = () => (location.hash === "#peoples" ? import("./peoples").then((m) => m.peoples()) : begin());
requestAnimationFrame(() => setTimeout(() => page().catch((e: unknown) => {
  console.error(e);
  const f = document.getElementById("fatal")!;
  f.hidden = false;
  f.textContent = "Impetus could not start its 3D view. It needs a browser with WebGL 2 and hardware acceleration turned on.";
}), 0));
