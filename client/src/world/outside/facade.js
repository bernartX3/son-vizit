// Cephenin oynanmayan kısmı: üst katlar, eğimli damlar, saat kulesi, sütunlu
// giriş. İçerideki harita değişmeden bina bahçeden asıl büyüklüğüyle görünür.

import * as THREE from 'three';

import { seeded } from './plan.js';

/** Haritada olmayan katlar; kabuk bunları oda sayıp duvarını, saçağını çıkarır. */
export const MASSES = Object.freeze([
  mass('sahte-dogu', 8, 30, 8, 11.5, -12, -1.5),
  mass('sahte-dogu-kose', 30, 34.4, 8, 12.4, -12, -4),
  mass('sahte-bati', -33, -20, 4, 7.7, -16, -2),
]);

const ROOFS = [
  { x0: 8, x1: 30, z0: -12, z1: -1.5, y: 11.6, rise: 3.7, run: 4.6 },
  { x0: 30, x1: 34.4, z0: -12, z1: -4, y: 12.5, rise: 4.2, run: 2.2 },
  { x0: -33, x1: -20, z0: -16, z1: -2, y: 7.8, rise: 3.6, run: 4.8 },
];
const COURSE = 0.36; // m: arduvaz sırası

/** Boş katların pencereleri. candle: içinde mum yanan. */
export const FALSE_WINDOWS = Object.freeze([
  ...[10.9, 14.3, 17.3, 21.2, 24.3, 27.2].map((x) => pane('sahte-dogu', 'x', -1.5, -1, x, 9, 10.8)),
  ...[-10, -6.6].map((z) => pane('sahte-dogu-kose', 'z', 34.4, -1, z, 9.2, 11)),
  pane('sahte-dogu-kose', 'x', -4, -1, 32.2, 9.4, 11.2),
  pane('sahte-dogu-kose', 'x', -4, -1, 32.2, 5.2, 7),
  pane('sahte-dogu-kose', 'x', -4, -1, 32.2, 1.2, 3),
  ...[-31.2, -27.6, -24.2, -21.2].map((x) => pane('sahte-bati', 'x', -2, -1, x, 5, 6.8, 1.3)),
  ...[-13.4, -9.2, -5.2].map((z) => pane('sahte-bati', 'z', -33, 1, z, 5, 6.8)),
]);

/** Birinin durup baktığı pencere: doğu kanadının en üst katı. */
export const WATCHER = Object.freeze({ x: 14.3, y: 9.9, z: -1.41, width: 1.3, height: 1.8 });

function mass(id, x0, x1, y0, y1, z0, z1) {
  return Object.freeze({ id, ambience: 'oda', box: { x0, x1, y0, y1, z0, z1 } });
}

function pane(zone, axis, at, inward, centre, bottom, top, width = 1.4) {
  return Object.freeze({ zone, axis, at: at - inward * 0.034, inward, from: centre - width / 2, to: centre + width / 2, bottom, top });
}

/** @param {import('./mesh.js').YardBatch} batch  @param {Record<string, Function>} models GARDEN_MODELS */
export function buildFacade(batch, models) {
  const put = (name, x, y, z, yaw = 0, seed = 1) => {
    const place = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const { material, geometry, tone } of models[name]({ seed })) batch.shape(material, geometry, place, tone);
  };
  const box = (material, x0, y0, z0, x1, y1, z1, tone) => batch.box({ x0, y0, z0, x1, y1, z1, material }, () => tone);

  ROOFS.forEach((roof, i) => slateRoof(batch, roof, 60 + i));
  put('saatKulesi', 0, 8, -3.6);
  box('concrete', -2.35, 7.95, -5.95, 2.35, 8.5, -1.25, 0.66);
  put('revak', 0, 0, 0.06);

  // Damdan çıkan küçük pencereler, bacalar ve yağmur boruları.
  for (const [i, x] of [12.2, 16.8, 21.4, 26].entries()) put('catiPenceresi', x, 12.75, -2.75, 0, i);
  for (const [i, x] of [-29.4, -23.6].entries()) put('catiPenceresi', x, 8.85, -3.3, 0, 7 + i);
  for (const [i, [x, y, z]] of [[-6.4, 8, -5.8], [6.2, 8, -6.2], [14.4, 13.6, -6.6], [23.8, 13.6, -6.9], [-26.4, 9.9, -9.4]].entries()) put('baca', x, y, z, i, i);
  for (const [i, x] of [-7.6, 7.6].entries()) put('oluk', x, 0, 0.07, 0, i);
  for (const [i, x] of [13.4, 22.2, 29.4].entries()) put('oluk', x, 0, -1.43, 0, 3 + i);
  put('balkon', 17.3, 8.1, -1.44, 0, 2);
  put('balkon', -27.6, 4.1, -1.94, 0, 5);

  // Köşe taşları: bir uzun bir kısa.
  for (const [x, z, sx, top] of [[-8, 0, -1, 7.5], [8, 0, 1, 7.5], [30, -1.5, 1, 11], [34.4, -4, 1, 11.9], [-33, -2, -1, 7.2], [-20, -2, 1, 7.2]]) {
    for (let y = 0.62, i = 0; y < top; y += 0.46, i++) {
      const [w, d] = i % 2 ? [0.62, 0.34] : [0.34, 0.62];
      const [a, b] = [x + sx * 0.1, x - sx * w];
      box('concrete', Math.min(a, b), y, z - d, Math.max(a, b), y + 0.43, z + 0.1, 0.7 + 0.12 * ((i * 7) % 3 - 1));
    }
  }
  // Kat silmesi: cepheyi yatayda böler.
  for (const [x0, x1, z, y] of [[8, 30, -1.5, 3.85], [8, 30, -1.5, 7.85], [-33, -20, -2, 3.85], [-8, 8, 0, 4.1]]) {
    box('concrete', x0, y, z, x1, y + 0.13, z + 0.19, 0.82);
    box('concrete', x0, y - 0.1, z, x1, y, z + 0.12, 0.62);
  }
}

/** Kırma dam: her sıra bir öncekinin üstüne biner, kimi arduvaz düşmüştür. */
function slateRoof(batch, { x0, x1, z0, z1, y, rise, run }, seed) {
  const random = seeded(seed);
  const slope = Math.hypot(rise, run);
  const rows = Math.round(slope / COURSE);
  const position = [];
  const uv = [];
  const color = [];
  const lay = (a, b, c, d, tone) => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p);
      uv.push((p[0] + p[2]) / 3, (p[1] + p[2] * 0.4) / 3);
      color.push(tone, tone, tone);
    }
  };
  const eave = 0.42;
  for (let r = 0; r < rows; r++) {
    const [t0, t1] = [r / rows, (r + 1.12) / rows];
    const inset = (t) => -eave + t * (run + eave);
    const height = (t, lift) => y + t * rise + lift;
    const [a, b] = [inset(t0), inset(t1)];
    const [h0, h1] = [height(t0, 0.05), height(t1, 0.0)];
    const sides = [
      [[x0 + a, z1 - a], [x1 - a, z1 - a], [x1 - b, z1 - b], [x0 + b, z1 - b]],
      [[x1 - a, z0 + a], [x0 + a, z0 + a], [x0 + b, z0 + b], [x1 - b, z0 + b]],
      [[x1 - a, z1 - a], [x1 - a, z0 + a], [x1 - b, z0 + b], [x1 - b, z1 - b]],
      [[x0 + a, z0 + a], [x0 + a, z1 - a], [x0 + b, z1 - b], [x0 + b, z0 + b]],
    ];
    for (const [p, q, s, u] of sides) {
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const count = Math.max(1, Math.round(long / 1.5));
      for (let i = 0; i < count; i++) {
        const at = (from, to, f, h) => [from[0] + (to[0] - from[0]) * f, h, from[1] + (to[1] - from[1]) * f];
        const [f0, f1] = [i / count, (i + 1) / count];
        const sunk = random() < 0.035 ? 0.09 : 0; // kırık arduvazın yerinde çukur
        lay(at(p, q, f0, h0 - sunk), at(p, q, f1, h0 - sunk), at(u, s, f1, h1 - sunk), at(u, s, f0, h1 - sunk), 0.3 + random() * 0.24);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  batch.shape('screed', geometry, new THREE.Matrix4());
  // Tepedeki düzlük ve mahya.
  const inner = run - 0.02;
  if (x1 - x0 > inner * 2 && z1 - z0 > inner * 2) {
    batch.box({ x0: x0 + inner, x1: x1 - inner, y0: y + rise - 0.2, y1: y + rise + 0.05, z0: z0 + inner, z1: z1 - inner, material: 'metal' }, () => 0.4);
  }
}
