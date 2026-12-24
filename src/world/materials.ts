import * as THREE from "three";
import type { MeshData } from "./mesher";

/** Uniforms shared by every material, so light and time change in one place. */
export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  uMist: { value: new THREE.Color() },
  uLight: { value: new THREE.Color() },
  uMistTop: { value: -0.35 },
  /** Influence view: 1 drains the land of colour, so only spirits speak. */
  uMute: { value: 0 },
  /** Battles: x, z, and how far the land around them has bowed (0..1). */
  uBows: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
};

export function toGeometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(d.normal, 4, true));
  g.setAttribute("color", new THREE.BufferAttribute(d.color, 4, true));
  g.setAttribute("aux", new THREE.BufferAttribute(d.aux, 2));
  // Lands and crowds are always near the view; measuring them would cost more than it saves.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
  return g;
}

const BOW_FREE = "0.12", BOW_DEPTH = "0.86";
/** The same bow for things standing on the ground right at the battle. */
export const bowed = (y: number, k: number) => y - Math.max(0, y - 0.12) * 0.86 * k;

const landVertexHead = /* glsl */ `
attribute vec2 aux;
uniform float uTime;
uniform float uGrow;
uniform vec3 uBows[12];
varying vec3 vWorld;
`;
const landVertex = /* glsl */ `
#include <begin_vertex>
#ifndef USE_INSTANCING
{
  // A shard climbs as bare, low land in its own colours. Its hills, and what lives on them, grow once it has settled.
  float relief = mix(0.35, 1.0, uGrow);
  if (aux.x == 0.0) transformed.y *= transformed.y > 0.0 ? relief : 1.0;
  else if (uGrow < 0.001) transformed = vec3(0.0, -60.0, 0.0);
  else transformed.y = max(aux.x, 0.0) * relief + min(aux.x, 0.0) + (transformed.y - aux.x) * uGrow;

  // Tall land bows down around a battle so it can be seen.
  float bow = 0.0;
  for (int i = 0; i < 12; i++) bow = max(bow, uBows[i].z * (1.0 - smoothstep(0.95, 1.4, distance(transformed.xz, uBows[i].xy + vec2(0.0, 0.25)))));
  float tall = max(transformed.y - aux.x - ${BOW_FREE}, 0.0);
  transformed.y -= tall * bow * ${BOW_DEPTH};
}
#endif
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  float gust = sin(uTime * 1.5 + wp.x * 1.9 + wp.z * 1.3) + 0.5 * sin(uTime * 3.1 + wp.x * 4.0);
  transformed.x += gust * aux.y;
  transformed.z += gust * aux.y * 0.4;
  vWorld = wp.xyz;
}
`;

/** Shadows follow the same growing and bowing as the land itself. */
export function landShadow(grow = { value: 1 }): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: { value: 0 }, uBows: shared.uBows, uGrow: grow });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + landVertexHead).replace("#include <begin_vertex>", landVertex);
  };
  m.customProgramCacheKey = () => "land-shadow";
  return m;
}

/** Ground, rock and everything built from the mesher. uGrow 0..1 raises the hills and everything standing on them. */
export function landMaterial(grow = { value: 1 }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uMist: shared.uMist, uMistTop: shared.uMistTop, uBows: shared.uBows, uMute: shared.uMute, uGrow: grow });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + landVertexHead).replace("#include <begin_vertex>", landVertex);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uMist; uniform float uMistTop, uMute; uniform float uGrow; varying vec3 vWorld;")
      .replace("#include <opaque_fragment>", /* glsl */ `
        float sink = smoothstep(uMistTop, uMistTop - 1.9 - 2.8 * (1.0 - uGrow), vWorld.y); // rising land shows its colours early
        outgoingLight = mix(outgoingLight, vec3(0.05, 0.05, 0.1) + dot(outgoingLight, vec3(0.3, 0.6, 0.1)) * vec3(0.2, 0.2, 0.26), uMute);
        outgoingLight = mix(outgoingLight, uMist, sink * 0.92);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "land";
  return m;
}

/** Totems. aux.x says what a part is: 0 wood and stone, 1 painted in its spirit's colour, 2 lit by it. */
export function totemMaterial(): THREE.MeshLambertMaterial {
  const m = landMaterial(), land = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    land.call(m, s, r);
    s.vertexShader = s.vertexShader.replace("#include <common>", "attribute vec4 spirit; varying vec4 vSpirit; varying float vPart;\n#include <common>")
      .replace("#include <begin_vertex>", "vSpirit = spirit; vPart = aux.x;\n#include <begin_vertex>");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "varying vec4 vSpirit; varying float vPart;\n#include <common>")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat paint = min(vPart, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vSpirit.rgb, paint);")
      .replace("0.26), uMute);", "0.26), uMute * (1.0 - paint));\noutgoingLight += vSpirit.rgb * (0.12 * paint + max(vPart - 1.0, 0.0) * vSpirit.a);");
  };
  m.customProgramCacheKey = () => "totem";
  return m;
}

export function waterMaterial(grow = { value: 1 }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uGrow: grow },
    vertexShader: /* glsl */ `
      attribute vec4 color; attribute vec2 aux;
      varying vec3 vC; varying vec3 vW; varying float vFall;
      void main() { vC = color.rgb; vFall = aux.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uGrow, uMute; uniform sampler2D uNoise; uniform vec3 uLight, uMist;
      varying vec3 vC; varying vec3 vW; varying float vFall;
      void main() {
        float a = texture2D(uNoise, vW.xz * 0.42 + vec2(uTime * 0.02, uTime * 0.013)).g;
        float b = texture2D(uNoise, vW.zx * 0.55 - vec2(uTime * 0.017, uTime * 0.021)).b;
        vec3 c = vC * uLight * (0.85 + 0.4 * a);
        c += uLight * smoothstep(0.55, 0.8, a * b * 1.8) * 0.5;
        c = mix(c, vec3(0.05, 0.05, 0.1) + dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.2, 0.2, 0.26), uMute);
        float alpha = 1.0;
        if (vFall > 0.0) {
          float s = texture2D(uNoise, vec2((vW.x + vW.z) * 1.3, vW.y * 0.35 + uTime * 0.42)).a;
          c = mix(c, uLight * 1.05, smoothstep(0.45, 0.8, s) * 0.8);
          c = mix(c, uMist, vFall * 0.6);
          alpha = (1.0 - smoothstep(0.35, 1.0, vFall)) * (0.65 + 0.35 * s) * smoothstep(0.2, 1.0, uGrow);
        }
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
