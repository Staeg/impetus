import * as THREE from "three";
import { expect, test } from "vitest";
import { Sparks } from "../src/world/sparks";

test("a spark stays a number through its last frame", () => {
  const s = new Sparks(), fade = s.geometry.attributes.fade.array;
  s.emit([0, 0, 0], [0, 1, 0], new THREE.Color(1, 1, 1), 0.1, 0.05);
  for (let i = 0; i < 6; i++) { s.update(0.016, 1); expect([...fade].every(Number.isFinite)).toBe(true); }
  expect(fade[0]).toBe(0);
});
