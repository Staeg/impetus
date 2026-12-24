/** Crowds and banners. Everyone of one people is a single draw call; limbs move on the GPU. */
import * as THREE from "three";
import type { MeshData } from "./mesher";
import { bannerModel, dwarfModel, elementalModel, elfModel, faeModel, goblinModel, orcModel } from "./models";
import { shared, toGeometry } from "./materials";

const mistFragment = (s: { fragmentShader: string; uniforms: Record<string, unknown> }) => {
  s.uniforms.uMist = shared.uMist;
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform vec3 uMist; varying float vDeep;")
    .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, uMist, smoothstep(-0.35, -2.2, vDeep) * 0.92);\n#include <opaque_fragment>");
};

export interface Pose { walk: number; attack: number; cheer: number; fall: number }
export const STILL: Pose = { walk: 0, attack: 0, cheer: 0, fall: 0 };

/** What makes each people move differently. `pack` scales how many stand together, `volley` that they shoot. */
export interface People { model: () => MeshData; hip: number; shoulder: number; hover: number; size: number; pack: number; volley: boolean }
export const PEOPLES: Record<string, People> = {
  Elves: { model: elfModel, hip: 0.14, shoulder: 0.235, hover: 0, size: 0.9, pack: 1, volley: true },
  Orcs: { model: orcModel, hip: 0.09, shoulder: 0.225, hover: 0, size: 0.95, pack: 0.8, volley: false },
  Fae: { model: faeModel, hip: 0, shoulder: 0.18, hover: 0.09, size: 0.82, pack: 1.2, volley: true },
  Dwarves: { model: dwarfModel, hip: 0.07, shoulder: 0.15, hover: 0, size: 0.92, pack: 1, volley: false },
  Goblins: { model: goblinModel, hip: 0.06, shoulder: 0.11, hover: 0, size: 0.84, pack: 1.5, volley: false },
  Elementals: { model: elementalModel, hip: 0.08, shoulder: 0.215, hover: 0.035, size: 1, pack: 0.8, volley: false },
};

export class Crowd extends THREE.Group {
  private body: THREE.InstancedMesh;
  private shadow: THREE.InstancedMesh;
  private pose: THREE.InstancedBufferAttribute;
  private cloth: THREE.InstancedBufferAttribute;
  private o = new THREE.Object3D();
  private n = 0;

  constructor(readonly people: People, readonly max = 260) {
    super();
    const g = toGeometry(people.model());
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.cloth = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("pose", this.pose);
    g.setAttribute("cloth", this.cloth);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.uTime;
      s.uniforms.uBuild = { value: new THREE.Vector3(people.hip, people.shoulder, people.hover) };
      s.vertexShader = s.vertexShader
        .replace("#include <common>", /* glsl */ `#include <common>
          uniform vec3 uBuild; // hip, shoulder, hover
          attribute vec2 aux; attribute vec4 pose, cloth; uniform float uTime; varying float vDeep;
          // pose: walk, attack, cheer, fall. cloth: rgb and a personal rhythm.
          mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
          float limbAngle(out vec3 pivot) {
            float t = uTime * 9.0 + cloth.w * 6.283; int limb = int(aux.x + 0.5);
            pivot = vec3(0.0, uBuild.x, 0.0);
            if (limb == 1) return sin(t) * 0.85 * pose.x;
            if (limb == 2) return -sin(t) * 0.85 * pose.x;
            pivot = vec3(0.0, uBuild.y, 0.0);
            if (limb == 3) return -0.25 * pose.y * (0.5 + 0.5 * sin(t * 0.6 + 2.0)) - pose.z * 0.9;
            if (limb == 4) { float w = fract(t * 0.13); float hit = w < 0.6 ? -1.7 * smoothstep(0.0, 0.6, w) : mix(-1.7, 0.75, smoothstep(0.6, 0.75, w)) * (1.0 - smoothstep(0.85, 1.0, w));
              return hit * pose.y - 2.7 * pose.z + sin(t) * 0.35 * pose.x; }
            return 0.0;
          }`)
        .replace("#include <beginnormal_vertex>", /* glsl */ `#include <beginnormal_vertex>
          vec3 pivot; float la = limbAngle(pivot); objectNormal.yz = turn(la) * objectNormal.yz; objectNormal.yz = turn(-1.5 * pose.w) * objectNormal.yz;`)
        .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
          transformed -= pivot; transformed.yz = turn(la) * transformed.yz; transformed += pivot;
          { float t = uTime * 9.0 + cloth.w * 6.283;
            transformed.y += abs(sin(t)) * 0.016 * pose.x + abs(sin(t * 0.7)) * 0.07 * pose.z;
            if (aux.x < 0.5 || aux.x > 2.5) transformed.y += sin(uTime * 2.0 + cloth.w * 20.0) * 0.003;
            transformed.y += uBuild.z * (1.0 - pose.w) * (1.0 + 0.25 * sin(uTime * 2.6 + cloth.w * 30.0));
            int limb = int(aux.x + 0.5);
            if (limb >= 5) { float w = sin(uTime * 26.0 + cloth.w * 9.0) * 0.55 * (1.0 - pose.w); transformed.xz = turn(limb == 5 ? -w : w) * transformed.xz; }
            transformed.z += pose.y * 0.035 * sin(t * 0.82);
            transformed.yz = turn(-1.5 * pose.w) * transformed.yz; }
          { vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vDeep = wp.y; }`)
        .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vColor.rgb * cloth.rgb, aux.y);");
      mistFragment(s);
    };
    mat.customProgramCacheKey = () => "crowd";
    this.body = new THREE.InstancedMesh(g, mat, max);
    this.shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 10).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x0a0820, transparent: true, opacity: 0.34, depthWrite: false }), max);
    for (const x of [this.body, this.shadow]) { x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.frustumCulled = false; this.add(x); }
    this.shadow.renderOrder = 2;
  }

  begin() { this.n = 0; }
  put(x: number, y: number, z: number, heading: number, size: number, cloth: THREE.Color, rhythm: number, p: Pose) {
    if (this.n >= this.max || size <= 0) return;
    const i = this.n++;
    this.o.position.set(x, y, z);
    this.o.rotation.set(0, heading, 0);
    this.o.scale.setScalar(size);
    this.o.updateMatrix();
    this.body.setMatrixAt(i, this.o.matrix);
    this.o.position.y += 0.012;
    this.o.updateMatrix();
    this.shadow.setMatrixAt(i, this.o.matrix);
    this.pose.setXYZW(i, p.walk, p.attack, p.cheer, p.fall);
    this.cloth.setXYZW(i, cloth.r, cloth.g, cloth.b, rhythm);
  }
  end() {
    this.body.count = this.shadow.count = this.n;
    this.body.instanceMatrix.needsUpdate = this.shadow.instanceMatrix.needsUpdate = this.pose.needsUpdate = this.cloth.needsUpdate = true;
  }
}

export class Banners extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  private cloth: THREE.InstancedBufferAttribute;
  private o = new THREE.Object3D();
  constructor(readonly max = 40) {
    const g = toGeometry(bannerModel());
    const cloth = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("cloth", cloth);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.uTime;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aux; attribute vec3 cloth; uniform float uTime; varying float vDeep;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          transformed.z += aux.x * sin(transformed.x * 16.0 - uTime * 6.0 + instanceMatrix[3].x * 5.0) * transformed.x * 0.16;
          vDeep = (instanceMatrix * vec4(transformed, 1.0)).y;`)
        .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vColor.rgb * cloth, aux.y);");
      mistFragment(s);
    };
    super(g, mat, max);
    this.cloth = cloth;
    this.frustumCulled = false;
    this.count = 0;
  }
  begin() { this.count = 0; }
  put(x: number, y: number, z: number, heading: number, size: number, c: THREE.Color) {
    if (this.count >= this.max || size <= 0) return;
    this.o.position.set(x, y, z); this.o.rotation.set(0, heading, 0); this.o.scale.setScalar(size); this.o.updateMatrix();
    this.cloth.setXYZ(this.count, c.r, c.g, c.b);
    this.setMatrixAt(this.count++, this.o.matrix);
  }
  end() { this.instanceMatrix.needsUpdate = this.cloth.needsUpdate = true; }
}
