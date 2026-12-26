// Dokuları açılışta GPU'da üretir, işçilerde sıkıştırır: indirilecek görsel yok.
// Her yüzeyden renk, pürüzlülük ve (yükseklikten) normal haritası çıkar.

import * as THREE from 'three';

import { pickFormats, toTexture } from './textures/pool.js';
import { COMMON, MAIN, SURFACES } from './textures/surfaces.js';

const MODES = { map: 0, roughnessMap: 1, normalMap: 2 };
const KINDS = { map: 'color', roughnessMap: 'grey', normalMap: 'normal' };

/**
 * @param {import('./textures/pool.js').BlockPool} pool sıkıştırma işçileri, kapatmak çağırana aittir
 * @returns {Promise<Record<string, {metres:number, map:THREE.Texture, roughnessMap?:THREE.Texture, normalMap?:THREE.Texture}>>}
 */
export async function forgeTextures(renderer, pool) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene();
  const jobs = Object.entries(SURFACES).map(([name, surface]) => {
    const quad = new THREE.Mesh(plane, surfaceMaterial(surface));
    scene.add(quad);
    return { name, quad, ...surface };
  });
  // Sürücü gölgelendiricileri aynı anda derler; hedef seçiliyken derlenmezse program iki kez kurulur.
  const probe = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  renderer.setRenderTarget(probe);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await compiled;

  const formats = pickFormats(renderer);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const result = {};
  const work = [];
  for (const { name, quad, metres, size, only } of jobs) {
    result[name] = { metres };
    for (const slot of only ?? Object.keys(MODES)) {
      const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
      quad.material.uniforms.uMode.value = MODES[slot];
      for (const other of scene.children) other.visible = other === quad;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const finish = async () => {
        const pixels = new Uint8Array(size * size * 4);
        await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels);
        target.dispose();
        const kind = KINDS[slot];
        const levels = await pool.run({ pixels, size, kind, compress: formats[kind] !== THREE.RGBAFormat });
        const texture = toTexture(levels, formats[kind]);
        texture.name = `${name}.${slot}`;
        texture.colorSpace = slot === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.anisotropy = anisotropy;
        result[name][slot] = texture;
      };
      work.push(finish());
    }
  }
  renderer.setRenderTarget(null);
  try {
    await Promise.all(work);
  } finally {
    probe.dispose();
    plane.dispose();
    for (const { quad } of jobs) quad.material.dispose();
  }
  return result;
}

function surfaceMaterial({ glsl, size, metres }) {
  return new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: COMMON + glsl + MAIN,
    uniforms: { uMode: { value: 0 }, uTexel: { value: 1 / size }, uMetres: { value: metres } },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
