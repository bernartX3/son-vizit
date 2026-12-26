import * as THREE from 'three';

import { t } from '../../core/language.js';
import { fitFont, letteredTexture } from '../lettering.js';
import { modelParts, partGeometry } from '../props.js';
import { body } from './body.js';
import { crewBody } from './crew.js';
import { Skin } from './skin.js';

/** Karanlıkta duran biri: arkadaşlarından birinin duruşu, yüzü seçilmeden. */
function silhouette(lamps, color) {
  const { mesh, head, spine, arms, lens } = crewBody(lamps, color);
  lens.removeFromParent();
  spine.rotation.x = -0.05;
  head.rotation.set(-0.2, 0, 0.16);
  for (const { arm, spread } of arms) arm.rotation.z = spread * 0.72;
  const { material } = mesh;
  material.color.setHex(0x14171a);
  material.transparent = material.forceSinglePass = true;
  material.depthWrite = false;
  material.roughness = 1;
  mesh.name = 'silhouette';
  return mesh;
}

const SHARED = new Set(['position', 'normal', 'uv']);
const PAINT = { fabric: 0x442c25, leather: 0x442c25, wood: 0x66503a, black: 0x1b1a18, brass: 0x7c6438, sheet: 0x6b5a40 };

function wheelchair(lamps) {
  const parts = new Skin();
  const frame = parts.joint(null, 'frame');
  for (const p of modelParts('wheelchair')) {
    const { geometry, matrix } = partGeometry(p);
    // Kumaş ve boya parçaları ek köşe verisi taşıyor. Tek ağda birleşmeleri için ortak olanlar kalsın.
    for (const name of Object.keys(geometry.attributes)) {
      if (!SHARED.has(name)) geometry.deleteAttribute(name);
    }
    parts.add(frame, geometry.applyMatrix4(matrix), PAINT[p.m] ?? 0x858889, {
      shade: (c) => c.multiplyScalar(typeof p.tint === 'number' ? p.tint : 1),
    });
  }
  const mesh = parts.build(lamps, 'wheelchair');
  mesh.geometry.translate(0, -mesh.geometry.boundingBox.min.y, 0);
  mesh.geometry.computeBoundingBox();
  return mesh;
}

function note(lamps) {
  const map = typeof document === 'undefined' ? null : letteredTexture(384, 512, drawNote, 1);
  const mat = lamps.installActor(new THREE.MeshStandardMaterial({ map, roughness: 1 }));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.48), mat);
  mesh.name = 'note';
  return mesh;
}

function drawNote(ctx) {
  const line = (text, x, y, font, size) => {
    fitFont(ctx, t(text), font, size, 348 - x);
    ctx.fillText(t(text), x, y);
  };
  ctx.fillStyle = '#c8b993';
  ctx.fillRect(0, 0, 384, 512);
  ctx.fillStyle = '#534d40';
  line('KARAÇAM    /    VİZİT', 36, 65, (size) => `bold ${size}px serif`, 23);
  line('III. KOĞUŞ       03.00', 37, 105, (size) => `${size}px monospace`, 19);
  for (let y = 121; y < 486; y += 49) ctx.fillRect(25, y, 332, 1);
  ctx.rotate(-0.046);
  ctx.fillStyle = '#652622';
  const hand = (size) => `italic ${size}px serif`;
  line('Dört hasta.', 44, 224, hand, 38);
  line('Bir yatak boş.', 28, 318, hand, 38);
  line('Tekrar say.', 61, 414, hand, 38);
}

/** Tek karelik yüz: Başhekim, çenesi düşmüş. Kök başın ortasında, +z bakana döner. */
function face(lamps) {
  const { mesh, joints } = body(lamps, 'doctor');
  const { hips, spine, head, jaw, saw } = joints;
  jaw.rotation.x = -0.62;
  head.rotation.z = 0.19;
  saw.scale.setScalar(0.0001);
  hips.rotation.y = Math.PI;
  hips.position.set(0, 0, 0);
  mesh.updateMatrixWorld(true);
  hips.position.copy(head.getWorldPosition(new THREE.Vector3()).add(spine.position)).multiplyScalar(-1);
  const { material } = mesh;
  material.emissive.setHex(0x4c4640);
  material.emissiveMap = material.map;
  mesh.name = 'face';
  mesh.boundingSphere.center.set(0, 0, 0);
  return mesh;
}

export function apparitions(lamps) {
  const shadow = silhouette(lamps, 1);
  shadow.name = 'shadow';
  return [silhouette(lamps, 2), note(lamps), shadow, wheelchair(lamps), face(lamps)];
}
