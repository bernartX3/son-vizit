// Kış bahçesinin camı ve eğik çatısı. Dik demirler haritadadır; burası yalnız
// haritanın kutularla anlatamadığı parçaları kurar.

import * as THREE from 'three';

import { GLASSHOUSE as G } from '../../../../shared/level/bati.js';

import { openAir } from './air.js';
import { YardBatch } from './mesh.js';
import { seeded } from './plan.js';

const BROKEN = 0.22; // düşmüş camların payı

/** @returns {THREE.Mesh[]} */
export function buildWinterGarden({ metal }, metres, dirt, time) {
  const batch = new YardBatch(metres);
  const bar = (a, b, width) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const length = from.distanceTo(to);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().sub(from).normalize());
    batch.shape('metal', new THREE.BoxGeometry(width, width, length), new THREE.Matrix4().compose(from.lerp(to, 0.5), turn, new THREE.Vector3(1, 1, 1)), 0.42);
  };
  const middle = (G.z0 + G.z1) / 2;
  const random = seeded(1961);
  const glass = { position: [], normal: [], uv: [], index: [] };
  const pane = (corners) => {
    if (random() < BROKEN) return;
    const base = glass.position.length / 3;
    const [a, b, c] = corners.map((p) => new THREE.Vector3(...p));
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const [u, v] = [random(), random()];
    corners.forEach((p, i) => {
      glass.position.push(...p);
      glass.normal.push(n.x, n.y, n.z);
      glass.uv.push(u + (i === 1 || i === 2 ? 0.45 : 0), v + (i > 1 ? 0.6 : 0));
    });
    glass.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const count = Math.round((G.x1 - G.x0) / G.bay);
  const x = (i) => G.x0 + ((G.x1 - G.x0) * i) / count;
  for (let i = 0; i <= count; i++) {
    for (const z of [G.z0, G.z1]) bar([x(i), G.eave, z], [x(i), G.ridge, middle], 0.055);
    if (i === count) break;
    for (const z of [G.z0, G.z1]) {
      const between = (f) => [G.eave + (G.ridge - G.eave) * f, z + (middle - z) * f];
      for (const [f0, f1] of [[0, 0.5], [0.5, 1]]) {
        const [[y0, z0], [y1, z1]] = [between(f0), between(f1)];
        pane([[x(i), y0, z0], [x(i + 1), y0, z0], [x(i + 1), y1, z1], [x(i), y1, z1]]);
      }
      const [y, across] = between(0.5);
      bar([x(i), y, across], [x(i + 1), y, across], 0.03);
      if (z === G.z0 && x(i) < G.open - 0.1) continue; // orada dişçinin duvarı var
      for (const [low, high] of [[G.sill, G.rail], [G.rail, G.eave]]) pane([[x(i), low, z], [x(i + 1), low, z], [x(i + 1), high, z], [x(i), high, z]]);
    }
  }
  bar([G.x0, G.ridge, middle], [G.x1, G.ridge, middle], 0.09);

  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(glass[name], size));
  geometry.setIndex(glass.index);
  const material = openAir(new THREE.MeshStandardMaterial({
    map: dirt, color: 0x9fb0b4, roughness: 0.2, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false,
  }), time, 'kisbahcesi', { emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.20, 0.27, 0.36);' });
  const panes = new THREE.Mesh(geometry, material);
  panes.renderOrder = 2;
  return [...batch.build().map(([, iron]) => new THREE.Mesh(iron, metal)), panes];
}
