import * as THREE from 'three';

let surfaces;

function texture(bytes) {
  const map = new THREE.DataTexture(bytes, 256, 512);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Aynı ağ içinde deri ve kumaş var. Atlasın iki yarısı ayrı yükseklik alanları.
function weave() {
  const normal = new Uint8Array(256 * 512 * 4);
  const rough = new Uint8Array(normal.length);
  const heights = new Float32Array(256 * 256);
  let seed = 937;
  const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) - 0.5;
  for (let layer = 0; layer < 2; layer++) {
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const a = Math.PI * x / 128;
        const b = Math.PI * y / 128;
        const crease = Math.sin(8 * a + 2 * Math.sin(b + a) + Math.cos(3 * b));
        heights[x + 256 * y] = layer
          ? 0.13 * noise() + 0.035 * Math.sin(25 * a + 3 * Math.sin(9 * b)) - (noise() > 0.46 ? 0.16 : 0)
          : 1.05 * crease + 0.21 * Math.sin(15 * b + 4 * Math.cos(a * 3))
            + 0.11 * Math.sin(64 * a) * Math.cos(64 * b) + 0.16 * noise();
      }
    }
    const h = (x, y) => heights[(x & 255) + 256 * (y & 255)];
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = 4 * (x + y * 256 + layer * 65536);
        const dx = h(x - 1, y) - h(x + 1, y);
        const dy = h(x, y - 1) - h(x, y + 1);
        const s = 127 / Math.sqrt(1 + dx * dx + dy * dy);
        normal.set([128 + s * dx, 128 + s * dy, 128 + s, 255], i);
        const r = (layer ? 164 : 223) + noise() * 35 - h(x, y) * 9;
        rough.set([r, r, r, 255], i);
      }
    }
  }
  return { normalMap: texture(normal), roughnessMap: texture(rough) };
}

export function bodyMaterial(lamps, name) {
  surfaces ??= weave();
  return lamps.installActor(new THREE.MeshStandardMaterial({
    name, ...surfaces, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide,
  }));
}

export function hardware(lamps, color, roughness = 0.72) {
  return lamps.installActor(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.32 }));
}

export function sampleLight(lamps, material, x, y, z) {
  if (lamps.baker) lamps.sampleActor(material, lamps.baker, x, y, z);
}
