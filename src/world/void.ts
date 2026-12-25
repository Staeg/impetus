/** The void: a slow sea of cloud far below, faint stars, and wisps drifting between the islands. */
import * as THREE from "three";
import { shared } from "./materials";
import { rng } from "./noise";
import type { Sky } from "./sky";

export class Void extends THREE.Group {
  private u = {
    ...shared,
    uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() }, uStars: { value: 0 },
  };

  constructor() {
    super();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(80, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.u,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uStars; uniform sampler2D uNoise; uniform vec3 uDeep, uMid, uHigh, uSunDir;
          varying vec3 vP;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float stars(vec2 p, float d) {
            vec2 c = floor(p), f = fract(p) - 0.5;
            float h = hash(c);
            vec2 o = vec2(hash(c + 7.0), hash(c + 13.0)) * 0.6 - 0.3;
            float tw = 0.65 + 0.35 * sin(uTime * (0.6 + h * 1.6) + h * 40.0);
            return step(d, h) * smoothstep(0.075, 0.0, length(f - o)) * tw;
          }
          void main() {
            vec3 dir = normalize(vP);
            float down = max(-dir.y, 0.02);
            vec2 p1 = cameraPosition.xz + dir.xz * (cameraPosition.y + 9.0) / down;
            vec2 p2 = cameraPosition.xz + dir.xz * (cameraPosition.y + 17.0) / down;
            float t = uTime * 0.0016;
            float swell = texture2D(uNoise, p2 * 0.0065 + vec2(t, -t * 0.6)).r;
            float bank = texture2D(uNoise, p1 * 0.013 + vec2(-t * 1.6, t) + swell * 0.09).r;
            float wisp = texture2D(uNoise, p1 * 0.031 + vec2(t * 2.2, t * 0.8) + bank * 0.05).g;
            float ridge = texture2D(uNoise, p2 * 0.017 - vec2(t, t) + bank * 0.05).b;
            vec3 c = mix(uDeep, uMid, smoothstep(0.35, 1.0, swell * 0.65 + bank * 0.45));
            float lit = smoothstep(0.5, 1.0, bank * 0.7 + wisp * 0.42);
            float glow = exp(-dot(p2, p2) * 0.0024);
            c = mix(c, uHigh, lit * (0.1 + 0.3 * glow));
            c += uHigh * ridge * 0.07 * (0.4 + glow);
            c += uMid * glow * 0.12;
            float hollow = 1.0 - smoothstep(0.2, 0.65, swell * 0.5 + bank * 0.5);
            float s = stars(p2 * 0.62, 0.8) + 0.7 * stars(p1 * 1.7 + 40.0, 0.9);
            c += vec3(0.75, 0.82, 1.0) * s * uStars * hollow * 0.9;
            float horizon = smoothstep(0.3, 0.0, down);
            c = mix(c, mix(uMid, uHigh, 0.28 + 0.4 * pow(max(dot(dir.xz / max(length(dir.xz), 1e-4), -normalize(uSunDir.xz)), 0.0), 2.0)), horizon * 0.6);
            c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = 10; // after the land, so only the visible sky is shaded
    this.add(dome, this.wisps());
  }

  private wisps() {
    const n = 7, r = rng(5);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv; varying float vI;
        void main() { vUv = uv; vI = float(gl_InstanceID);
          vec4 w = instanceMatrix * vec4(position, 1.0);
          w.x += sin(uTime * 0.03 + vI * 2.1) * 1.4; w.z += cos(uTime * 0.024 + vI) * 1.0;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uNoise; uniform vec3 uMid, uHigh; varying vec2 vUv; varying float vI;
        void main() {
          vec2 d = vUv - 0.5; float e = 1.0 - smoothstep(0.1, 0.5, length(d));
          float a = texture2D(uNoise, vUv * 0.55 + vI * 0.17 + uTime * 0.004).r;
          float b = texture2D(uNoise, vUv * 1.1 - vI * 0.11 - uTime * 0.006).g;
          float m = e * smoothstep(0.35, 0.95, a * 0.75 + b * 0.45);
          gl_FragColor = vec4(mix(uMid, uHigh, 0.45 * a), m * 0.32);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, l = 2 + r() * 9, s = 6 + r() * 8;
      o.position.set(Math.cos(a) * l, -1.7 - r() * 2.4, Math.sin(a) * l);
      o.scale.set(s * 1.5, 1, s);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  setSky(s: Sky) {
    this.u.uDeep.value.copy(s.deep); this.u.uMid.value.copy(s.mid); this.u.uHigh.value.copy(s.high);
    this.u.uSunDir.value.copy(s.sunDir); this.u.uStars.value = s.stars;
  }
}
