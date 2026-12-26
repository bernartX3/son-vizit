// Hastane arsası ile kasabaya inen orman yolunun yer şekli. Saf veri: sunucu
// arabayı, istemci hem arabayı hem görüntüyü bundan hesaplar.

export const YARD = Object.freeze({ x0: -42, x1: 46, z0: -82, z1: 46 });
export const GATE = Object.freeze({ x: 0, z: YARD.z1, half: 2.1 });
export const FOUNTAIN = Object.freeze({ x: 0, z: 22, radius: 3 });

/** Yol: uzunluklar bahçe kapısından ölçülür, araba büyükten küçüğe gider. */
export const ROAD = Object.freeze({
  half: 2.5, // tekerlek izlerinin dışındaki sert zemin
  edge: 3.7, // arabanın merkezi buradan öteye geçemez
  forest: 46, // iki yanda ağaçların dikildiği genişlik
  parked: 700, // arabanın evin önünde durduğu yer
  end: 726,
});

/** Ormandaki ev: yolun doğusunda, kapısı yola bakar. */
export const HOUSE = Object.freeze({ x0: 6.6, x1: 12.6, z0: 742.4, z1: 748.2, floor: 0.3, door: 745.2 });

/** Yolun köprüyle geçtiği dere. Yolun düz indiği yerdedir: döşeme eğime oturur. */
export const CREEK = Object.freeze({ d: 449, depth: 2.3, narrow: 0.85 }); // narrow: köprüde kenarın daraldığı pay

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Yolun ortası. Kapıdan sonra ağaçların arasına kıvrılır, evin önünde düzleşir. */
export function roadBend(z) {
  const d = Math.max(0, z - GATE.z);
  return (7 * Math.sin(d * 0.045) + 15 * ease((d - 40) / 120) * Math.sin(d * 0.0185 + 0.6)) * (1 - ease((d - 590) / 70));
}

export function roadHeight(z) {
  const d = Math.max(0, z - GATE.z);
  return ease((d - 24) / 70) * (1 - ease((d - 610) / 60)) * (2.3 * Math.sin(d * 0.021) + 1.1 * Math.sin(d * 0.047 + 1));
}

/** Arsa düz, duvarın ötesi dalgalı, ufukta tepeler; yolun iki yanı düzlenmiş. */
export function groundHeight(x, z) {
  const dx = Math.max(YARD.x0 - x, 0, x - YARD.x1);
  const dz = Math.max(YARD.z0 - z, 0, z - YARD.z1);
  const away = Math.hypot(dx, dz);
  if (away === 0) return 0;
  const roll = Math.sin(x * 0.061 + 1.3) * Math.sin(z * 0.047 + 0.6) + 0.5 * Math.sin(x * 0.13 - z * 0.09);
  const angle = Math.atan2(x, z);
  // Kapının baktığı yönde vadi açılır, kasabanın ışıkları oradan görünür.
  const valley = 1 - 0.82 * Math.exp(-((angle - 0.12) ** 2) / 0.09);
  const ridge = (15 + 7 * Math.sin(angle * 3 + 0.8) + 4 * Math.sin(angle * 7 + 2.1)) * valley;
  const wild = ease(away / 14) * roll * 1.1 + ease((away - 18) / 95) * ridge;
  if (z <= GATE.z) return wild;

  const lane = Math.abs(x - roadBend(z));
  const bank = roadHeight(z) + ease((lane - 5) / 16) * (roll * 0.8 + 1.1 + Math.sin(z * 0.031 + (x < roadBend(z) ? 2 : 0)));
  const gully = CREEK.depth * ease((lane - 3.1) / 1.4) * (1 - ease((Math.abs(z - GATE.z - CREEK.d) - 1.4) / 4)) * (1 - ease((lane - 36) / 9));
  const clearing = Math.hypot((x - 5) / 15, (z - 746) / 17);
  const side = clearing < 1.6 ? bank * ease((clearing - 1) / 0.6) : bank;
  return side - gully + (wild - side) * ease((lane - 30) / 34) * ease((140 - (z - GATE.z)) / 60);
}

/** Yolun d metresindeki duruş: yön hastaneye doğru. */
export function onRoad(d, lane = 0) {
  const z = GATE.z + d;
  const slope = (roadBend(z + 0.5) - roadBend(z - 0.5));
  return { x: roadBend(z) + lane, z, yaw: Math.atan(slope) };
}

export function ease(t) {
  const v = Math.min(Math.max(t, 0), 1);
  return v * v * (3 - 2 * v);
}
