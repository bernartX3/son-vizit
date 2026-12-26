import * as THREE from 'three';

import { body, loadBody } from './body.js';
import { hardware } from './surfaces.js';

// Oda renginin sırası: hardal pelerin astarı, petrol atkı, kızıl kolluk, mor boyunbağı.
export const CREW = ['hemsire', 'bekci', 'hastabakici', 'tamirci'];

const GLASS = new THREE.SphereGeometry(0.0275, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.24, 1).rotateX(-Math.PI / 2);

export async function preloadCrew(pictures) {
  await loadBody('/modeller/oyuncu.bin', pictures);
}

function torchGlass(lamps, { lens, torch }) {
  const material = hardware(lamps, 0x99958a, 0.27);
  material.emissive.setHex(0xffe0a4);
  material.emissiveIntensity = 0;
  const glass = new THREE.Mesh(GLASS, material);
  glass.name = 'lens';
  glass.position.fromArray(lens);
  glass.rotation.x = torch - Math.PI / 2;
  return glass;
}

export function crewBody(lamps, color = 0) {
  const { mesh, joints, item } = body(lamps, CREW[color % CREW.length]);
  const { hips, spine, head } = joints;
  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const thigh = joints['thigh' + side];
    legs.push({ side, thigh, x: thigh.position.x, knee: joints['knee' + side], foot: joints['foot' + side],
      planted: false, anchorX: 0, anchorZ: 0 });
    const arm = joints['arm' + side];
    arms.push({ side, arm, elbow: joints['elbow' + side], hand: joints['hand' + side], spread: arm.userData.spread });
  }
  const lens = torchGlass(lamps, item.marks);
  arms[1].hand.add(lens);
  const { max } = item.geometry.boundingBox;
  return { mesh, hips, spine, head, legs, arms, lens, near: item.geometry, far: item.distant,
    height: hips.position.y, length: -legs[0].knee.position.y, tall: max.y, lie: max.z + 0.008,
    torch: item.marks.torch, sway: 0.017 };
}
