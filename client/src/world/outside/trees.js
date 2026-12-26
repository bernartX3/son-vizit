// Karaçamlar ve kuru çınarlar: tek ağ, yüzlerce örnek. İğneler tuvalde çizilir.

import * as THREE from 'three';

import { seeded } from './plan.js';

const SIZE = 512;
export const PINE_HEIGHT = 11;
export const BARE_HEIGHT = 7.5;

/** Atlas: solda ağacın yandan görünüşü, sağda tek dal. */
export function paintNeedles(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * 2;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const random = seeded(77);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2a211a';
  ctx.lineWidth = 9;
  line(ctx, SIZE / 2, SIZE, SIZE / 2, 90);
  ctx.lineWidth = 3;
  line(ctx, SIZE / 2, 120, SIZE / 2, 16); // sivri tepe
  // Karaçamın tacı katmanlı ve seyrektir: dallar kümeler hâlinde, arası boş.
  for (let tier = 0; tier < 19; tier++) {
    const t = tier / 18;
    const slim = Math.min(1, 0.22 + t * 3.2);
    const y = 26 + t * 374 + random() * 8 * slim;
    const reach = (3 + 219 * t ** 1.02) * (0.72 + random() * 0.4) * (t > 0.9 ? 0.7 : 1);
    for (const side of [-1, 1]) {
      const length = reach * (0.7 + random() * 0.4);
      const droop = (14 + random() * 26) * slim;
      for (let i = 0; i <= 30; i++) {
        const s = i / 30;
        if (random() < 0.12) continue;
        tuft(ctx, random, SIZE / 2 + side * length * s, y + droop * s * s + 8 * s, (6 + 11 * (1 - s * 0.4)) * slim, side * (1 - s * 0.4));
      }
    }
  }
  ctx.save();
  ctx.translate(SIZE, 0);
  ctx.strokeStyle = '#2a211a';
  ctx.lineWidth = 7;
  line(ctx, SIZE / 2, SIZE, SIZE / 2, 90);
  // Ana daldan ayrılan ince sürgünler; araları gökyüzünü gösterecek kadar açık.
  for (let i = 0; i < 13; i++) {
    const s = i / 12;
    const y = 480 - s * 385;
    for (const side of [-1, 1]) {
      const length = 215 * Math.sin(Math.PI * (0.2 + s * 0.72)) * (0.6 + random() * 0.45);
      const rise = 60 + random() * 34;
      ctx.strokeStyle = '#2a211a';
      ctx.lineWidth = 2.4;
      line(ctx, SIZE / 2, y, SIZE / 2 + side * length, y - rise);
      for (let k = 0; k <= 16; k++) tuft(ctx, random, SIZE / 2 + side * length * (k / 16), y - rise * (k / 16), 12, side * 0.8);
    }
  }
  ctx.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

function tuft(ctx, random, x, y, size, lean) {
  for (let i = 0; i < 7; i++) {
    const angle = -Math.PI / 2 + lean * 1.1 + (random() - 0.5) * 2.5;
    const shade = 34 + random() * 40;
    ctx.strokeStyle = `rgb(${shade * 0.62 | 0},${shade | 0},${shade * 0.7 | 0})`;
    ctx.lineWidth = 1.4 + random() * 1.6;
    line(ctx, x, y, x + Math.cos(angle) * size, y + Math.sin(angle) * size);
  }
}

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** Üç çapraz görünüş ve yukarıdan bakınca boş durmasın diye eğik dallar. */
export function pineGeometry(tiers = 9) {
  const position = [];
  const normal = [];
  const uv = [];
  const index = [];
  const quad = (corners, u0, u1) => {
    const base = position.length / 3;
    corners.forEach((p, i) => {
      position.push(...p);
      // Kartın kendi yönü değil tacın hacmi ışık alsın.
      const n = new THREE.Vector3(p[0], 1.1 + (p[1] - PINE_HEIGHT * 0.5) * 0.12, p[2]).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push([u0, u1, u1, u0][i], [0, 0, 1, 1][i]);
    });
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const half = PINE_HEIGHT * 0.48;
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI;
    const [c, s] = [Math.cos(angle) * half, Math.sin(angle) * half];
    quad([[-c, 0, -s], [c, 0, s], [c, PINE_HEIGHT, s], [-c, PINE_HEIGHT, -s]], 0, 0.5);
  }
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / 8;
    const y = PINE_HEIGHT * (0.9 - 0.64 * t);
    const reach = 0.9 + 3.1 * t ** 0.75;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + tier * 1.9 + 0.3 * Math.sin(i * 5 + tier);
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const w = reach * 0.44;
      const drop = reach * (0.2 + 0.2 * ((i * 3 + tier) % 4) / 3);
      quad([
        [-s * w, y, c * w], [s * w, y, -c * w],
        [c * reach + s * w, y - drop, s * reach - c * w], [c * reach - s * w, y - drop, s * reach + c * w],
      ], 0.5, 1);
    }
  }
  return geometryOf({ position, normal, uv, index });
}

/** Uzaktaki karaçam: yalnız üç çapraz görünüş. */
export function farPineGeometry() {
  return pineGeometry(0);
}

/** Yakından geçilen çamın gövdesi: kart yandan incelmesin diye gerçek silindir. */
export function trunkGeometry() {
  const out = { position: [], normal: [], uv: [], index: [] };
  limb(out, new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0.02, 0.5, 0), 0.27, 0.185, 7);
  limb(out, new THREE.Vector3(0.02, 0.5, 0), new THREE.Vector3(0.05, PINE_HEIGHT * 0.72, 0.03), 0.185, 0.07, 7);
  // Kurumuş alt dallar: gövde far ışığında çıplak direk gibi durmaz.
  const random = seeded(8);
  for (let i = 0; i < 7; i++) {
    const [angle, y, length] = [i * 2.4 + random(), 1.5 + i * 0.36, 0.5 + random() * 0.8];
    const from = new THREE.Vector3(0.03, y, 0.01);
    const to = from.clone().add(new THREE.Vector3(Math.cos(angle) * length, 0.1 - random() * 0.35, Math.sin(angle) * length));
    limb(out, from, to, 0.022, 0.006, 3);
  }
  return geometryOf(out);
}

/** Yol kenarındaki eğrelti ve çalı: dal kartları yere serilir. */
export function shrubGeometry() {
  const out = { position: [], normal: [], uv: [], index: [] };
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.3 * (i % 2);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const base = out.position.length / 3;
    for (const [w, reach, y] of [[-0.34, 0.03, 0], [0.34, 0.03, 0], [0.4, 0.62, 0.62 - (i % 2) * 0.16], [-0.4, 0.62, 0.62 - (i % 2) * 0.16]]) {
      out.position.push(c * reach - s * w, y, s * reach + c * w);
      out.normal.push(c * 0.3, 0.95, s * 0.3);
    }
    out.uv.push(0.52, 0.02, 0.98, 0.02, 0.98, 0.98, 0.52, 0.98);
    out.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return geometryOf(out);
}

/** Kuru ağaç: gövdeden çatallanarak incelen dallar. */
export function bareGeometry() {
  const random = seeded(12);
  const out = { position: [], normal: [], uv: [], index: [] };
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (from, direction, length, radius, depth) => {
    const to = from.clone().addScaledVector(direction, length);
    limb(out, from, to, radius, radius * 0.66, depth > 2 ? 6 : 3);
    if (depth === 0) return;
    const forks = depth > 3 ? 3 : 2 + (random() < 0.4 ? 1 : 0);
    const turn = random() * Math.PI * 2;
    for (let i = 0; i < forks; i++) {
      const angle = turn + (i / forks) * Math.PI * 2 + random() * 0.7;
      const side = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const next = direction.clone().addScaledVector(side, 0.5 + random() * 0.45).addScaledVector(up, 0.16).normalize();
      grow(to, next, length * (0.62 + random() * 0.18), radius * 0.62, depth - 1);
    }
  };
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 1, 0.03).normalize(), BARE_HEIGHT * 0.3, 0.2, 5);
  return geometryOf(out);
}

function limb({ position, normal, uv, index }, from, to, r0, r1, sides) {
  const axis = to.clone().sub(from).normalize();
  const a = new THREE.Vector3(axis.y, axis.z, axis.x).cross(axis).normalize();
  const b = axis.clone().cross(a);
  const base = position.length / 3;
  for (const [end, radius, v] of [[from, r0, 0], [to, r1, 1]]) {
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const n = a.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle));
      position.push(end.x + n.x * radius, end.y + n.y * radius, end.z + n.z * radius);
      normal.push(n.x, n.y, n.z);
      uv.push(i / sides, v);
    }
  }
  for (let i = 0; i < sides; i++) {
    const p = base + i;
    const q = p + sides + 1;
    index.push(p, p + 1, q + 1, p, q + 1, q);
  }
}

function geometryOf({ position, normal, uv, index }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

export function instances(geometry, material, trees) {
  const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  trees.forEach(({ x, y, z, yaw, scale }, i) => {
    turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const stretch = 0.92 + ((i * 37) % 17) / 100;
    mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(scale, scale * stretch, scale)));
  });
  mesh.computeBoundingSphere();
  return mesh;
}
