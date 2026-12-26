// Arsanın planı: yollar, duvar, ağaçlar ve arazinin yüksekliği. Saf veri; her
// açılışta aynı bahçe çıksın diye rastgelelik tohumludur.

import { GATE, groundHeight, ROAD, roadBend, seeded, YARD } from '../../../../shared/intro/land.js';

export { FOUNTAIN, GATE, groundHeight, ROAD, roadBend, seeded, YARD } from '../../../../shared/intro/land.js';

export const GATE_LAMP = Object.freeze({ x: GATE.half + 0.55, y: 3.6, z: GATE.z });
export const ENTRANCE_LAMP = Object.freeze({ x: 0, y: 3.35, z: 2.62 }); // giriş kapısının üstü
/** Bahçe fenerlerinden hâlâ yanan ikisi. */
export const PATH_LAMPS = Object.freeze([{ x: 2.7, y: 3.3, z: 8.4 }, { x: -2.7, y: 3.3, z: 32.5 }]);
export const GRAVES = Object.freeze({ x: 16, z: -63, columns: 8, rows: 5 });

/** @returns {{pines: object[], bare: object[]}} x, y, z, yaw, scale */
export function plantTrees() {
  const random = seeded(1934);
  const pines = [];
  const place = (list, x, z, scale) => {
    list.push({ x, y: groundHeight(x, z) - 0.15, z, yaw: random() * Math.PI * 2, scale });
  };
  const roomFor = (x, z, gap) => pines.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > gap * gap);
  // Duvarın dışında sık orman, uzaklaştıkça seyrelir: arkası zaten sis.
  for (let tries = 0; tries < 3400 && pines.length < 330; tries++) {
    const x = -125 + random() * 254;
    const z = -160 + random() * 285;
    const dx = Math.max(YARD.x0 - x, 0, x - YARD.x1);
    const dz = Math.max(YARD.z0 - z, 0, z - YARD.z1);
    const away = Math.hypot(dx, dz);
    if (away < 3.5 || away > 84 || random() < away / 150) continue;
    if (z > GATE.z && Math.abs(x - roadBend(z)) < ROAD.forest) continue; // yolun ağaçlarını yol diker
    if (roomFor(x, z, 4.2)) place(pines, x, z, 0.8 + random() * 0.55);
  }
  for (const [x, z, scale] of [
    [-27, 10, 1.15], [-38, -4, 1], [-24, -33, 1.2], [-35, -52, 1.05], [-20, -70, 0.95], [31, 14, 1.1],
    [41, -10, 1.2], [29, -38, 1], [38, -57, 1.1], [27, 34, 0.9], [-34, 33, 1.05], [2, -74, 1.15], [35, -76, 0.9],
  ]) place(pines, x, z, scale);

  const bare = [];
  for (const z of [9, 16, 29, 36.5]) {
    for (const side of [-1, 1]) place(bare, side * (5.6 + random() * 0.8), z + random(), 0.85 + random() * 0.35);
  }
  for (const [x, z] of [[-37, -14], [38.5, -4], [-18.5, 21], [19.5, 19], [24, -58], [9, -56]]) place(bare, x, z, 0.9 + random() * 0.4);
  return { pines, bare };
}
