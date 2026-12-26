// Durgun, karanlık su: havuz ve köprünün altındaki dere aynı malzemeyi kullanır.

import * as THREE from 'three';

import { NOISE, openAir } from './air.js';

/** Durgun, karanlık su: ayı ve göğü yansıtır, ağır ağır kıpırdar. */
export function waterMaterial(time) {
  return openAir(new THREE.MeshStandardMaterial({ color: 0x05080a, roughness: 0.07, metalness: 0 }), time, 'havuz', {
    head: NOISE,
    color: /* glsl */ `
float ripple = yardNoise(vWorld.xz * 2.3 + uYardTime * vec2(0.11, 0.07)) + 0.5 * yardNoise(vWorld.xz * 6.1 - uYardTime * vec2(0.16, 0.05));
float scum = smoothstep(0.56, 0.74, yardNoise(vWorld.xz * 1.35 + 3.0) * 0.7 + yardNoise(vWorld.xz * 6.0) * 0.3);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.046, 0.022) * (0.6 + 0.8 * yardNoise(vWorld.xz * 24.0)), scum);`,
    emissive: /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.9, scum);
normal = yardBump(normal, ripple * 0.014 * (1.0 - scum));
vec3 toEye = normalize(cameraPosition - vWorld);
float skim = pow(1.0 - max(toEye.y, 0.0), 3.0);
totalEmissiveRadiance += (1.0 - scum) * vec3(0.020, 0.029, 0.042) * (0.16 + skim);`,
  });
}
