/** Small words that rise from places in the world: gold, points, dice. */
import { h, render } from "preact";
import * as THREE from "three";
import { Signs } from "./parts";

interface Item { e: HTMLElement; at: () => THREE.Vector3; t: number; row: number; text: string; n: number }
const LIFE = 1.9;
export class Floats {
  private box = document.getElementById("floats")!;
  private live: Item[] = [];
  private v = new THREE.Vector3();
  constructor(private camera: THREE.Camera) {}
  add(text: string, at: () => THREE.Vector3, tone = "plain", colour?: string) {
    const p = at(), twin = this.live.find((i) => i.text === text && i.t < 0.3 && i.at().distanceTo(p) < 0.9);
    if (twin) { render(h(Signs, { text: `${text} \u00d7${++twin.n}` }), twin.e); return; }
    const e = document.createElement("span");
    e.className = tone; render(h(Signs, { text }), e);
    if (colour) e.style.setProperty("--c", colour);
    this.box.append(e);
    // Two at one spot stack instead of covering each other.
    const row = this.live.filter((i) => i.t < LIFE * 0.8 && i.at().distanceTo(p) < 0.9).length;
    this.live.push({ e, at, t: 0, row, text, n: 1 });
  }
  clear() { for (const i of this.live) i.e.remove(); this.live = []; }
  update(dt: number) {
    for (const i of this.live) {
      i.t += dt;
      const k = i.t / LIFE;
      this.v.copy(i.at()).project(this.camera);
      i.e.style.transform = `translate(${(((this.v.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - this.v.y) / 2) * innerHeight - k * 26 - i.row * 24).toFixed(1)}px) translate(-50%, -50%)`;
      i.e.style.opacity = String(Math.min(1, k * 8, (1 - k) * 4));
      if (k >= 1) i.e.remove();
    }
    this.live = this.live.filter((i) => i.t < LIFE);
  }
}
