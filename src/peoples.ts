/** Viewer at #peoples: every people in every land's cloth, in every pose. For checking the models. */
import * as THREE from "three";
import { BIOMES, CLOTH, NAMES } from "./world/biomes";
import { shared } from "./world/materials";
import { Crowd, PEOPLES, STILL, type Pose } from "./world/people";

const POSES: [string, Pose][] = [["Idle", STILL], ["March", { ...STILL, walk: 1 }], ["Attack", { ...STILL, attack: 1 }], ["Cheer", { ...STILL, cheer: 1 }], ["Fallen", { ...STILL, fall: 1 }]];
export async function peoples() {
  const canvas = document.getElementById("world") as HTMLCanvasElement, r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight, false); r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), h = 1.72, w = (h * innerWidth) / innerHeight, cam = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 50);
  scene.background = new THREE.Color(0x3b4a86);
  cam.position.set(0, 9, 10); cam.lookAt(0, 0.1, 0);
  const sun = new THREE.DirectionalLight(0xfff1d8, 3.2); sun.position.set(-4, 7, 5);
  scene.add(sun, new THREE.HemisphereLight(0xb4ccff, 0x5a5a9c, 1.9));
  const crowds = Object.entries(PEOPLES).map(([n, p]) => ({ n, c: new Crowd(p) }));
  scene.add(...crowds.map((x) => x.c));
  let pose = 0;
  const label = document.getElementById("ui")!;
  const show = () => { label.innerHTML = `<p style="position:fixed;left:12px;bottom:8px">${POSES.map((p, i) => (i === pose ? `<b>${p[0]}</b>` : p[0])).join(" &middot; ")} &middot; click for the next pose. Rows: ${crowds.map((c) => c.n).join(", ")}. Columns: ${BIOMES.map((b) => NAMES[b]).join(", ")}.</p>`; };
  addEventListener("click", () => { pose = (pose + 1) % POSES.length; show(); });
  document.body.classList.add("ready"); show();
  let last = 0;
  r.setAnimationLoop((t) => {
    shared.uTime.value += Math.min(0.05, (t - last) / 1000); last = t;
    crowds.forEach(({ c }, row) => {
      c.begin();
      BIOMES.forEach((b, col) => { for (let i = 0; i < 2; i++) c.put((col - 2.5) * 0.92 + (i - 0.5) * 0.36, 0, (row - 2.4) * 0.66, i ? 0.9 : -0.25, c.people.size * 1.15, new THREE.Color(CLOTH[b]), i * 0.4, POSES[pose][1]); });
      c.end();
    });
    r.render(scene, cam);
  });
}
