/** Short-lived things that say what just happened: ships, thieves, streams of light, signs. */
import * as THREE from "three";
import type { Glyph, Glyphs } from "./glyphs";
import { hash, smooth } from "./noise";
import { STILL, type Crowd } from "./people";

type Point = () => THREE.Vector3;
interface Stream { from: Point; to: Point; colour: THREE.Color; n: number; dur: number; glyph: Glyph; arc: number; size: number; t: number }
interface Sign { glyph: Glyph; at: Point; colour: THREE.Color; dur: number; size: number; t: number }
interface Ship { from: Point; to: Point; t: number; dur: number }
interface Raid { from: Point; to: Point; ground: (x: number, z: number) => number; crowd: Crowd; cloth: THREE.Color; t: number; dur: number }

export class Effects {
  private streams: Stream[] = [];
  private signs: Sign[] = [];
  private ships: Ship[] = [];
  private raids: Raid[] = [];
  private v = new THREE.Vector3();
  private o = new THREE.Object3D();

  get busy() { return this.streams.length + this.signs.length + this.ships.length + this.raids.length > 0; }
  clear() { this.streams = []; this.signs = []; this.ships = []; this.raids = []; }
  stream(from: Point, to: Point, colour: THREE.Color, o: Partial<Pick<Stream, "n" | "dur" | "glyph" | "arc" | "size">> = {}) {
    this.streams.push({ from, to, colour, n: 6, dur: 1.2, glyph: "mote", arc: 0.5, size: 0.24, t: 0, ...o });
  }
  sign(glyph: Glyph, at: Point, colour: THREE.Color, dur = 1.4, size = 0.6) { this.signs.push({ glyph, at, colour, dur, size, t: 0 }); }
  ship(from: Point, to: Point, dur = 1.5) { if (this.ships.length < 30) this.ships.push({ from, to, dur, t: 0 }); }
  raid(from: Point, to: Point, ground: Raid["ground"], crowd: Crowd, cloth: THREE.Color, dur = 1.5) { this.raids.push({ from, to, ground, crowd, cloth, dur, t: 0 }); }

  update(dt: number, g: Glyphs, ships: THREE.InstancedMesh) {
    const live = <T extends { t: number; dur: number }>(l: T[]) => l.filter((e) => (e.t += dt) < e.dur);
    this.streams = live(this.streams); this.signs = live(this.signs); this.ships = live(this.ships); this.raids = live(this.raids);
    for (const s of this.streams) {
      const a = s.from(), b = s.to(), span = 0.55;
      for (let i = 0; i < s.n; i++) {
        const k = (s.t / s.dur - (i / s.n) * (1 - span)) / span;
        if (k <= 0 || k >= 1) continue;
        this.v.lerpVectors(a, b, smooth(0, 1, k));
        const w = (hash(i, s.n, 3) - 0.5) * 0.24 * Math.sin(k * Math.PI);
        g.put(s.glyph, this.v.x + w, this.v.y + Math.sin(k * Math.PI) * s.arc, this.v.z + w, s.size, s.colour, 1.5 * Math.sin(k * Math.PI) ** 0.5, { back: s.glyph === "coin" ? 0.6 : 0, lift: 0.4 });
      }
    }
    for (const s of this.signs) {
      const p = s.at(), k = smooth(0, 0.18, s.t) * (1 - smooth(s.dur - 0.3, s.dur, s.t));
      g.put(s.glyph, p.x, p.y + 0.1 * k, p.z, s.size * (0.7 + 0.3 * k), s.colour, 1.15 * k, { back: 0.95 * k, lift: 0.6 });
    }
    let n = 0;
    for (const s of this.ships) {
      const a = s.from(), b = s.to(), k = smooth(0, 1, s.t / s.dur), up = Math.sin(k * Math.PI);
      this.o.position.lerpVectors(a, b, k); this.o.position.y += up * 0.35;
      this.o.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0.08 * Math.sin(s.t * 6));
      this.o.scale.setScalar(1.35 * Math.min(1, up * 4)); this.o.updateMatrix();
      ships.setMatrixAt(n++, this.o.matrix);
    }
    ships.count = n; ships.instanceMatrix.needsUpdate = true;
    for (const r of this.raids) {
      // Out empty-handed, back with the gold.
      const a = r.from(), b = r.to(), k = r.t / r.dur, out = k < 0.5, go = out ? smooth(0, 0.45, k) : 1 - smooth(0.55, 1, k);
      const side = Math.atan2(b.x - a.x, b.z - a.z);
      for (let i = 0; i < 3; i++) {
        const w = (i - 1) * 0.13, x = a.x + (b.x - a.x) * go + Math.cos(side) * w, z = a.z + (b.z - a.z) * go - Math.sin(side) * w;
        const y = r.ground(x, z) + Math.abs(Math.sin(go * Math.PI)) * 0.1;
        r.crowd.put(x, y, z, side + (out ? 0 : Math.PI), r.crowd.people.size * Math.min(1, k * 10, (1 - k) * 10), r.cloth, i * 0.3, { ...STILL, walk: 1.4 });
        if (!out) g.put("coin", x, y + 0.42, z, 0.17, GOLD, 1.1, { back: 0.5, lift: 0.3 });
      }
    }
  }
}
export const GOLD = new THREE.Color(0xf2c14a);
