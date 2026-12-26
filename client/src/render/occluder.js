// Kapatıcı yüzeylerin derinliği renkten önce çizilir: duvarın arkasında kalacak
// pikselin ışığı hiç hesaplanmaz. Ayrı geçiş değil, aynı geçişte öne alınmış
// ikiz ağ; ayrı geçiş çoklu örneklemeyi iki kez çözdürürdü.

import * as THREE from 'three';

const FIRST = -20;

// Küçük geri itme, iki çizimin yuvarlama farkında yüzeyin kendisini elemesini önler.
const depthOnly = (side) => new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side });
const materials = { [THREE.FrontSide]: depthOnly(THREE.FrontSide), [THREE.DoubleSide]: depthOnly(THREE.DoubleSide) };

/** Yalnız opak ağlar için. Ağ bütünüyle taşınabilir; köşeyi gölgelendiricide kaydıran malzemede tutmaz. */
export function occlude(mesh) {
  const twin = new THREE.Mesh(mesh.geometry, materials[mesh.material.side]);
  twin.renderOrder = FIRST;
  twin.matrixAutoUpdate = false;
  twin.name = 'derinlik';
  mesh.add(twin);
  return mesh;
}
