// Bahçedeki yapılar: çevre duvarı, demir kapı, havuz, oturma yerleri, mezarlık.

import * as THREE from 'three';

import { YARD_THINGS } from '../../../../shared/intro/yard.js';
import { GARDEN_MODELS } from './gardenModels.js';
import { YardBatch } from './mesh.js';
import { FOUNTAIN, GATE, GATE_LAMP, GRAVES, seeded, YARD } from './plan.js';

/** @returns {{parts: [string, THREE.BufferGeometry][], posts: object[]}} posts: yere gölge düşüren kutular */
export function buildGrounds(metres) {
  const batch = new YardBatch(metres);
  const posts = [];
  const random = seeded(5);
  const box = (material, x0, y0, z0, x1, y1, z1, tone = 0.7, shadow = false) => {
    batch.box({ x0, y0, z0, x1, y1, z1, material }, (x, y) => tone * (0.55 + 0.45 * Math.min(1, Math.max(0, y / 1.2))));
    if (shadow) posts.push({ x0, x1, z0, z1, y1 });
  };

  // Çevre duvarı: bölme bölme, kimi yeri çökmüş.
  const wall = (axis, at, from, to) => {
    const count = Math.round((to - from) / 4);
    for (let i = 0; i < count; i++) {
      const a = from + ((to - from) * i) / count;
      const b = from + ((to - from) * (i + 1)) / count;
      if (axis === 'x' && at === GATE.z && a < GATE.half + 1 && b > -GATE.half - 1) continue;
      const height = random() < 0.12 ? 1.1 + random() * 0.6 : 2.55;
      const put = (material, lo, hi, y0, y1, half, tone, shadow) => (axis === 'x'
        ? box(material, lo, y0, at - half, hi, y1, at + half, tone, shadow)
        : box(material, at - half, y0, lo, at + half, y1, hi, tone, shadow));
      put('plaster', a, b, -0.4, height, 0.16, 0.55, true);
      if (height > 2) put('concrete', a, b, height, height + 0.12, 0.24, 0.75);
      put('concrete', a - 0.22, a + 0.22, -0.4, 2.85, 0.24, 0.7);
    }
  };
  wall('x', YARD.z0, YARD.x0, YARD.x1);
  wall('x', YARD.z1, YARD.x0, -GATE.half - 1);
  wall('x', YARD.z1, GATE.half + 1, YARD.x1);
  wall('z', YARD.x0, YARD.z0, YARD.z1);
  wall('z', YARD.x1, YARD.z0, YARD.z1);

  // Kapının iki babası; kanatlar gate.js'te, açılıp kapanır.
  for (const side of [-1, 1]) {
    const x = side * (GATE.half + 0.55);
    box('concrete', x - 0.55, -0.3, GATE.z - 0.5, x + 0.55, 3.1, GATE.z + 0.5, 0.8, true);
    box('concrete', x - 0.68, 3.1, GATE.z - 0.63, x + 0.68, 3.28, GATE.z + 0.63, 0.95);
  }
  box('metal', GATE_LAMP.x - 0.05, 3.28, GATE.z - 0.05, GATE_LAMP.x + 0.05, 3.46, GATE.z + 0.05, 0.4);

  const put = (name, matrix, seed) => {
    for (const { material, geometry, tone } of GARDEN_MODELS[name]({ seed })) {
      batch.shape(material === 'concrete' ? 'stone' : material, geometry, matrix, tone);
    }
  };
  put('havuz', new THREE.Matrix4().setPosition(FOUNTAIN.x, 0, FOUNTAIN.z), 1);
  posts.push({ x0: -0.5, x1: 0.5, z0: FOUNTAIN.z - 0.5, z1: FOUNTAIN.z + 0.5, y1: 2.6 });
  posts.push({ x0: -2.6, x1: 2.6, z0: FOUNTAIN.z - 2.6, z1: FOUNTAIN.z + 2.6, y1: 0.66 });
  YARD_THINGS.forEach(({ model, x, z, yaw, lean = 0, top, half }, i) => {
    put(model, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, yaw, 0, 'YXZ')).setPosition(x, 0, z), i + 1);
    const cast = (px, pz, w, d) => posts.push({ x0: px - w, x1: px + w, z0: pz - d, z1: pz + d, y1: top });
    if (model !== 'salincak') cast(x, z, ...half);
    else for (const side of [-1.4, 1.4]) cast(x + side * Math.cos(yaw), z - side * Math.sin(yaw), 0.08, 0.35);
  });

  // Arka bahçede adsız mezar taşları.
  for (let i = 0; i < GRAVES.columns * GRAVES.rows; i++) {
    if (random() < 0.12) continue;
    const x = GRAVES.x + ((i % GRAVES.columns) - (GRAVES.columns - 1) / 2) * 2 + (random() - 0.5) * 0.3;
    const z = GRAVES.z + (Math.floor(i / GRAVES.columns) - (GRAVES.rows - 1) / 2) * 2.6 + (random() - 0.5) * 0.3;
    const h = 0.7 + random() * 0.5;
    const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((random() - 0.5) * 0.35, (random() - 0.5) * 0.3, (random() - 0.5) * 0.22));
    batch.shape('concrete', new THREE.BoxGeometry(0.5, h, 0.12), lean.setPosition(x, h / 2 - 0.08, z), 0.85);
    batch.shape('concrete', new THREE.BoxGeometry(0.62, 0.14, 1.5), new THREE.Matrix4().setPosition(x, 0, z + 0.8), 0.5);
    posts.push({ x0: x - 0.25, x1: x + 0.25, z0: z - 0.06, z1: z + 0.06, y1: h });
  }
  return { parts: batch.build(), posts };
}
