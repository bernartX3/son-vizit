// Bina içinin malzemeleri: dokular ve pişirilmiş lamba ışığı.

import * as THREE from 'three';

/** @param {import('./lampLight.js').LampChannels} lamps */
export function createMaterials(textures, lamps) {
  const standard = (options) => lamps.install(new THREE.MeshStandardMaterial({
    vertexColors: true,
    shadowSide: THREE.DoubleSide, // gömülü yüzler atıldığı için tek yüz köşelerden ışık sızdırır
    ...options,
  }));
  const materials = {};
  for (const name of ['wall', 'plaster', 'tile', 'terrazzo', 'wood', 'metal', 'fabric', 'concrete', 'screed', 'bedding', 'enamel', 'sheet']) {
    const { map, normalMap, roughnessMap } = textures[name];
    materials[name] = standard({ name, map, normalMap, roughnessMap });
  }
  materials.water = standard({ name: 'water', ...pick(textures.water), transparent: true, opacity: 0.8 });
  materials.paper = standard({ name: 'paper', color: 0xb9b19a, roughness: 0.93 });
  materials.item = standard({ name: 'item', roughness: 0.32, emissive: 0xff9a4a, emissiveIntensity: 0.012 });
  return materials;
}

function pick({ map, normalMap, roughnessMap }) {
  return { map, normalMap, roughnessMap };
}
