// Hastane bahçesinin planı: ne nerede duruyor, neresinden geçilmiyor. Görüntü de
// çarpışma da bunu okur; açılıştaki bahçe ile kaçışta koşulan bahçe aynıdır.

import { FOUNTAIN, GATE, YARD } from './land.js';

const GROUND = -0.05;
const quarter = Math.PI / 2;

/** half: gövdenin çarpışan yarı eni ve boyu, top: yüksekliği. half yoksa içinden geçilir. */
export const YARD_THINGS = Object.freeze([
  ...[[2.7, 8.4, 0], [2.7, 32.5, 0.07], [-2.7, 32.5, 0], [-2.7, 41, 0.03], [2.7, 41, 0], [-2.7, 8.4, -0.1]]
    .map(([x, z, lean], i) => ({ model: 'lamba', x, z, yaw: i * 1.3, lean, half: [0.16, 0.16], top: 3.4 })),
  { model: 'bank', x: -8.9, z: 22, yaw: quarter, half: [0.32, 0.9], top: 0.85 },
  { model: 'bank', x: 8.9, z: 22, yaw: -quarter, half: [0.32, 0.9], top: 0.85 },
  { model: 'bank', x: -3.5, z: 11.6, yaw: quarter, half: [0.32, 0.9], top: 0.85 },
  { model: 'bank', x: 3.5, z: 36.4, yaw: -quarter, half: [0.32, 0.9], top: 0.85 },
  { model: 'vazo', x: -4.3, z: 3.4, yaw: 0.4, half: [0.4, 0.4], top: 1.3 },
  { model: 'vazo', x: 4.3, z: 3.4, yaw: 2.1, half: [0.4, 0.4], top: 1.3 },
  { model: 'vazo', x: -6.3, z: 28.9, yaw: 1, half: [0.4, 0.4], top: 1.3 },
  { model: 'vazo', x: 6.3, z: 15.2, yaw: 3, half: [0.4, 0.4], top: 1.3 },
  { model: 'salincak', x: -14.6, z: 15, yaw: 0.35, half: [1.5, 0.5], top: 2.3 },
  { model: 'kamelya', x: 15, z: 27.5, yaw: -2, half: [1.9, 1.9], top: 3 },
  { model: 'kuyu', x: -15.4, z: 29.5, yaw: 0.8, half: [0.85, 0.85], top: 2 },
  { model: 'ambulans', x: 10.6, z: 6.6, yaw: 0.95, half: [2, 1.8], top: 2.2 },
  { model: 'camasirlik', x: -14.2, z: 6.2, yaw: -0.2, half: [2.3, 0.18], top: 1.9 },
]);

/** Salıncağın iki oturağı, iskeletin kendi ekseninde asıldığı yer. */
export const SWINGS = Object.freeze([{ x: -0.62, y: 2.2 }, { x: 0.62, y: 2.2 }]);

/** Yürünen bahçenin görünmeyen zemini, çiti ve engelleri. ground: zeminin başladığı yer */
export function fenceYard(b, { wide = 21, ground = -2 } = {}) {
  const fence = (x0, z0, x1, z1, top = 4) => b.barrier(x0, GROUND, z0, x1, top, z1);
  b.solid('gravel', -30, GROUND - 1, ground, 32, GROUND, GATE.z + 24, { render: false });
  fence(-wide - 0.5, 0, -wide, GATE.z);
  fence(wide, 0, wide + 0.5, GATE.z);
  fence(-wide, YARD.z1 - 0.2, -GATE.half - 0.05, YARD.z1 + 0.2);
  fence(GATE.half + 0.05, YARD.z1 - 0.2, wide, YARD.z1 + 0.2);
  for (const side of [-1, 1]) {
    fence(side * (GATE.half + 0.55) - 0.55, GATE.z - 0.5, side * (GATE.half + 0.55) + 0.55, GATE.z + 0.5);
    fence(side * 7.5 + 2 - 0.25, GATE.z, side * 7.5 + 2 + 0.25, GATE.z + 20); // yol kapıda doğuya bakar
    // Girişin sütunları.
    for (const z of [0.55, 2.5]) fence(side * 2.7 - 0.62, z - 0.45, side * 2.7 + 0.62, z + 0.45, 5);
  }
  fence(-6, GATE.z + 17, 11, GATE.z + 17.5);
  for (const { x, z, yaw, half, top } of YARD_THINGS) {
    if (!half) continue;
    // Dik duranlar için yarı ölçüler zaten dönmüş yazılıdır; eğik duranlar kareye yakındır.
    const turned = Math.abs(yaw) === quarter ? half : swing(half, yaw);
    b.solid('concrete', x - turned[0], GROUND, z - turned[1], x + turned[0], top, z + turned[1], { render: false });
  }
  const { x, z, radius } = FOUNTAIN;
  for (const [w, d] of [[1, 0.42], [0.42, 1], [0.8, 0.72]]) {
    b.solid('concrete', x - radius * w, GROUND, z - radius * d, x + radius * w, 0.66, z + radius * d, { render: false });
  }
}

function swing([w, d], yaw) {
  const [s, c] = [Math.abs(Math.sin(yaw)), Math.abs(Math.cos(yaw))];
  return w === d || w > 1.7 && d > 1.7 ? [w, d] : [w * c + d * s, d * c + w * s];
}
