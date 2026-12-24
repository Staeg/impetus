/** The sky as a clock: five moments, blended. 0 = first light of Era 1, 1 = nightfall of Era 2. */
import * as THREE from "three";

interface Moment {
  at: number; name: string;
  sun: number; sunPower: number; azimuth: number; height: number;
  above: number; below: number; fill: number;
  deep: number; mid: number; high: number; mist: number;
  stars: number;
}
export const MOMENTS: readonly Moment[] = [
  { at: 0, name: "First light", sun: 0xffb98a, sunPower: 2.9, azimuth: -58, height: 22, above: 0x98a4f0, below: 0x6a4a86, fill: 1.9, deep: 0x15143e, mid: 0x443a82, high: 0xd9839c, mist: 0x4a3f86, stars: 0.6 },
  { at: 0.27, name: "Dawn, high sun", sun: 0xfff1d8, sunPower: 3.3, azimuth: -34, height: 50, above: 0xb4ccff, below: 0x5a5a9c, fill: 1.9, deep: 0x16245c, mid: 0x3563a4, high: 0x9cc4e4, mist: 0x3a64a6, stars: 0.12 },
  { at: 0.5, name: "Late gold", sun: 0xffcb78, sunPower: 3.2, azimuth: 42, height: 30, above: 0xb0a4e8, below: 0x7a4a78, fill: 1.8, deep: 0x231c54, mid: 0x74508a, high: 0xf4b574, mist: 0x735189, stars: 0.2 },
  { at: 0.74, name: "Dusk", sun: 0xff8f70, sunPower: 2.7, azimuth: 62, height: 20, above: 0x9486e6, below: 0x5c3474, fill: 1.9, deep: 0x140f3c, mid: 0x422a74, high: 0xc25a94, mist: 0x452c76, stars: 0.6 },
  { at: 1, name: "Nightfall", sun: 0xb4c8ff, sunPower: 2.2, azimuth: -28, height: 48, above: 0x7488dc, below: 0x2c2c68, fill: 1.75, deep: 0x080a28, mid: 0x1b2258, high: 0x44569e, mist: 0x1c2359, stars: 1 },
];

export interface Sky {
  name: string; sunDir: THREE.Vector3; sun: THREE.Color; sunPower: number;
  above: THREE.Color; below: THREE.Color; fill: number;
  deep: THREE.Color; mid: THREE.Color; high: THREE.Color; mist: THREE.Color; stars: number;
}

export function skyAt(t: number): Sky {
  let i = 0;
  while (i < MOMENTS.length - 2 && t > MOMENTS[i + 1].at) i++;
  const a = MOMENTS[i], b = MOMENTS[i + 1];
  const k = THREE.MathUtils.clamp((t - a.at) / (b.at - a.at), 0, 1);
  const c = (n: "sun" | "above" | "below" | "deep" | "mid" | "high" | "mist") => new THREE.Color(a[n]).lerp(new THREE.Color(b[n]), k);
  const n = (n: "sunPower" | "azimuth" | "height" | "fill" | "stars") => THREE.MathUtils.lerp(a[n], b[n], k);
  const az = THREE.MathUtils.degToRad(n("azimuth")), el = THREE.MathUtils.degToRad(n("height"));
  return {
    name: (k < 0.5 ? a : b).name,
    sunDir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)),
    sun: c("sun"), sunPower: n("sunPower"), above: c("above"), below: c("below"), fill: n("fill"),
    deep: c("deep"), mid: c("mid"), high: c("high"), mist: c("mist"), stars: n("stars"),
  };
}
