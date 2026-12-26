// Dışarının havası: uzaklık ve yere çöken sis. Her dış malzeme aynı işlevi
// kullanır, böylece orman ve tepeler gökyüzünün ufuk rengine karışır.

import * as THREE from 'three';

import '../../render/leanLights.js'; // aydınlatma parçası yalınlaşmış metinden türetilir

import { ENTRANCE_LAMP, GATE_LAMP, PATH_LAMPS } from './plan.js';

export const HORIZON = [0.010, 0.015, 0.022]; // Sky.js ufkuyla aynı

/** Bütün dış malzemelerin paylaştığı hava. flash: şimşek (0-1), mist: sisin koyuluğu (1 olağan). */
export const WEATHER = { flash: { value: 0 }, mist: { value: 1 } };

export const AIR = /* glsl */ `
uniform float uYardTime, uYardFlash, uYardMist;
vec3 yardAir(vec3 color, vec3 world) {
  float d = distance(world, cameraPosition);
  float bank = 0.62 + 0.38 * sin(world.x * 0.071 + uYardTime * 0.05 + sin(world.z * 0.053)) * sin(world.z * 0.083 - uYardTime * 0.04);
  float low = exp(-max(world.y, 0.0) * 0.5) * bank * bank * (1.0 - exp(-d * 0.016 * uYardMist)) * min(0.9, 0.5 * uYardMist);
  float glare = 1.0 + 1.6 * uYardFlash;
  color = mix(color, vec3(0.0105, 0.0158, 0.0230) * glare, low);
  float far = 1.0 - exp(-pow(d * 0.0080 * uYardMist, 2.1));
  return mix(color, vec3(${HORIZON.join(', ')}) * glare, far);
}`;

const at = ({ x, y, z }) => `vec3(${[x, y, z].map((v) => v.toFixed(3)).join(', ')})`;

/** Bahçe kapısının, girişin ve yoldaki iki fenerin ampulü: gerçek ışık değil, yakındaki yüzeylere hesapla düşer. */
export const LAMPS = /* glsl */ `
vec3 yardLamp(vec3 to, vec3 facing) {
  float square = dot(to, to) + 0.12;
  return vec3(1.0, 0.55, 0.22) * max(dot(facing, to), 0.0) / (square * sqrt(square));
}
vec3 yardLamps(vec3 view) {
  vec3 facing = (vec4(view, 0.0) * viewMatrix).xyz;
  return yardLamp(${at(GATE_LAMP)} - vWorld, facing) * 4.2 + yardLamp(${at(ENTRANCE_LAMP)} - vWorld, facing) * 3.4
    ${PATH_LAMPS.map((lamp) => `+ yardLamp(${at(lamp)} - vWorld, facing) * 4.6`).join('\n    ')};
}`;

/** Yapıların üstüne düşen gök ışığı: gerçek ay yandan geldiği için cephe tek başına karanlıkta kalır. */
export const SKYLIGHT = /* glsl */ `
vec3 yardSky(vec3 view) {
  vec3 facing = (vec4(view, 0.0) * viewMatrix).xyz;
  return vec3(0.40, 0.52, 0.70) * (1.0 + 1.5 * uYardFlash) * (0.14 + 0.95 * max(dot(facing, vec3(-0.45, 0.34, 0.83)), 0.0));
}`;

/** Tekrar etmeyen yer dokuları için değer gürültüsü. */
export const NOISE = /* glsl */ `
float yardHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float yardNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(yardHash(i), yardHash(i + vec2(1, 0)), f.x), mix(yardHash(i + vec2(0, 1)), yardHash(i + vec2(1, 1)), f.x), f.y);
}
/** Yüksekliğe göre eğilen normal: yandan vuran far toprağın pürüzünü göstersin. */
vec3 yardBump(vec3 view, float height) {
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec3 n = normalize((vec4(view, 0.0) * viewMatrix).xyz);
  vec3 a = cross(dy, n), b = cross(n, dx);
  float det = dot(dx, a);
  vec3 bent = abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b);
  return normalize((viewMatrix * vec4(normalize(bent + n * 1e-9), 0.0)).xyz);
}
float yardShade = 1.0; // ayın ne kadarı geçiyor: ağaçların gölgesi`;

const MOON = 'getDirectionalLightInfo( directionalLight, directLight );';

/** Malzemeyi dış havaya bağlar. extra: ek uniform ve gölgelendirici parçaları; shaded: rengi hesaplayan parça ay gölgesini yardShade'e yazar. */
export function openAir(material, time, key, { uniforms = {}, vertexHead = '', vertexBody = '', head = '', color = '', emissive = '', shaded = false } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uYardTime: time, uYardFlash: WEATHER.flash, uYardMist: WEATHER.mist });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nuniform float uYardTime;\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${vertexBody}
        vec4 yardPlace = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          yardPlace = instanceMatrix * yardPlace;
        #endif
        vWorld = (modelMatrix * yardPlace).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${AIR}\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`)
      .replace('#include <lights_fragment_begin>', shaded
        ? THREE.ShaderChunk.lights_fragment_begin.replace(MOON, `${MOON}\n directLight.color *= yardShade;`)
        : '#include <lights_fragment_begin>')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = yardAir(gl_FragColor.rgb, vWorld);');
  };
  material.customProgramCacheKey = () => `yard-${key}`;
  return material;
}
