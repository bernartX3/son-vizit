// Yaşlı arazi arabasının ölçüleri ve ağları. Kendi ekseninde: ileri -Z, yer y=0.
// Boyalı saç, mat parçalar (lastik, döşeme, konsol) ve camlar ayrı ağlardır.

import * as THREE from 'three';

import { CAR, SEATS } from '../../../../shared/intro/car.js';
import { YardBatch } from './mesh.js';

export const WHEEL = { radius: 0.36, width: 0.2, track: 0.7, base: CAR.wheelbase / 2 };
export const STEERING = { x: SEATS[0].x, y: 1.23, z: -0.41, tilt: -0.5, radius: 0.195 };
export const GAUGE = { x: SEATS[0].x, y: 1.24, z: -0.6, width: 0.36, height: 0.13 };
export const LAMPS = { x: 0.56, y: 0.86, z: -2.09, radius: 0.105 };

const HALF = CAR.half;
const ROOF = 1.9;
const BELT = 1.16;
const NOSE = -2.04;
const TAIL = 2.1;
const COWL = { bottom: -0.8, top: -0.6 }; // ön camın eğimi
const PAINT = [0.045, 0.075, 0.058];
const CREAM = [0.34, 0.31, 0.24];
const CHROME = [0.62, 0.63, 0.62];
const BLACK = [0.035, 0.035, 0.036];
const VINYL = [0.15, 0.085, 0.05];
const VINYL_WORN = [0.23, 0.145, 0.09];
const FLOOR = [0.06, 0.058, 0.055];
const DASH = [0.095, 0.105, 0.098];

const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4()
  .makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
const pair = (fn) => [-1, 1].forEach(fn);

/** @returns {{paint:THREE.BufferGeometry, matt:THREE.BufferGeometry}} */
export function buildBody() {
  const batch = new YardBatch({ paint: 1.4, matt: 1 });
  const box = (name, x0, y0, z0, x1, y1, z1, tone) => batch.shape(
    name, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), tone,
  );
  const twin = (name, x0, y0, z0, x1, y1, z1, tone) => pair((s) => box(name, Math.min(s * x0, s * x1), y0, z0, Math.max(s * x0, s * x1), y1, z1, tone));

  addSides(batch);
  addFront(batch, box, twin);
  addRoofAndBack(batch, box, twin);
  addCabin(batch, box, twin);
  const parts = Object.fromEntries(batch.build());
  return { paint: parts.paint, matt: parts.matt };
}

/** Yan saç: çamurluk oyukları ve camları kesilmiş tek levha. */
function addSides(batch) {
  const outline = new THREE.Shape();
  const arch = (z) => outline.absarc(z, WHEEL.radius, 0.47, Math.PI - 0.303, 0.303, true);
  outline.moveTo(NOSE, 0.6);
  arch(-WHEEL.base);
  arch(WHEEL.base);
  outline.lineTo(TAIL, 0.58);
  outline.lineTo(TAIL, ROOF);
  outline.lineTo(COWL.top, ROOF);
  outline.lineTo(COWL.bottom, BELT);
  outline.lineTo(NOSE, 1.05);
  outline.closePath();
  const hole = (points) => {
    const path = new THREE.Path();
    points.forEach(([z, y], i) => (i === 0 ? path.moveTo(z, y) : path.lineTo(z, y)));
    path.closePath();
    outline.holes.push(path);
  };
  hole([[-0.68, 1.2], [0.42, 1.2], [0.42, 1.8], [-0.53, 1.8]]);
  hole([[0.52, 1.2], [1.28, 1.2], [1.28, 1.8], [0.52, 1.8]]);
  hole([[1.4, 1.24], [1.98, 1.24], [1.98, 1.78], [1.4, 1.78]]);
  const panel = new THREE.ExtrudeGeometry(outline, { depth: 0.035, bevelEnabled: false, curveSegments: 10 });
  pair((s) => {
    batch.shape('paint', panel, at(s > 0 ? HALF : -HALF + 0.035, 0, 0, 0, -Math.PI / 2, 0), PAINT);
    for (const z of [-WHEEL.base, WHEEL.base]) { // çamurluk dudağı ve içi
      batch.shape('matt', new THREE.TorusGeometry(0.475, 0.022, 5, 16, Math.PI - 0.6), at(s * HALF, WHEEL.radius, z, 0, Math.PI / 2, 0).multiply(new THREE.Matrix4().makeRotationZ(0.3)), BLACK);
      batch.shape('matt', new THREE.CylinderGeometry(0.47, 0.47, 0.34, 14, 1, true, 0, Math.PI), at(s * (HALF - 0.2), WHEEL.radius, z, 0, 0, Math.PI / 2), BLACK);
    }
    const strip = (z0, y0, z1, y1, tone, out = 0.004) => batch.shape('paint', new THREE.BoxGeometry(out * 2, y1 - y0, z1 - z0), at(s * HALF, (y0 + y1) / 2, (z0 + z1) / 2), tone);
    const seam = [0.03, 0.045, 0.037];
    for (const z of [-0.74, 0.47, 1.34]) strip(z - 0.004, z === 1.34 ? 0.84 : 0.55, z + 0.004, 1.84, seam);
    strip(-0.74, 0.545, 0.74, 0.553, seam);
    strip(NOSE, 1.055, -0.8, 1.075, CREAM, 0.009);
    strip(-0.8, 1.135, TAIL, 1.165, CREAM, 0.009);
    for (const z of [0.3, 1.18]) strip(z - 0.075, 1.045, z + 0.075, 1.07, CHROME, 0.022);
    strip(-0.68, 0.5, 0.66, 0.545, BLACK, 0.05); // basamak
    batch.shape('paint', new THREE.BoxGeometry(0.13, 0.1, 0.03), at(s * (HALF + 0.12), 1.3, -0.62, 0, s * 0.3, 0), BLACK); // yan ayna
    batch.shape('paint', new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), at(s * (HALF + 0.05), 1.24, -0.64, 0, 0, s * -0.9), CHROME);
  });
}

function addFront(batch, box, twin) {
  const run = COWL.bottom - NOSE;
  const slope = -Math.atan2(BELT - 1.05, run); // burun alçak
  const lid = (width, height, up) => batch.shape('paint', new THREE.BoxGeometry(width, height, run), at(0, (BELT + 1.05) / 2 + up, NOSE + run / 2, slope, 0, 0), PAINT);
  lid(HALF * 2 - 0.02, 0.03, 0);
  lid(0.5, 0.035, 0.02); // ortası kabarık
  twin('paint', 0.28, 1.13, -1.35, 0.31, 1.145, -1.05, BLACK);
  // Burun: ızgara, farlar, tampon.
  box('paint', -HALF + 0.02, 0.6, NOSE, HALF - 0.02, 1.06, NOSE + 0.04, PAINT);
  box('matt', -0.4, 0.68, NOSE - 0.006, 0.4, 0.98, NOSE, [0.012, 0.012, 0.012]);
  for (let i = 0; i <= 8; i++) box('paint', -0.4 + i * 0.1 - 0.018, 0.68, NOSE - 0.022, -0.4 + i * 0.1 + 0.018, 0.98, NOSE - 0.002, CREAM);
  pair((s) => {
    batch.shape('paint', new THREE.CylinderGeometry(0.128, 0.122, 0.06, 20), at(s * LAMPS.x, LAMPS.y, NOSE - 0.02, Math.PI / 2, 0, 0), CHROME);
    batch.shape('paint', new THREE.BoxGeometry(0.09, 0.05, 0.03), at(s * 0.72, 0.7, NOSE - 0.01), [0.5, 0.2, 0.04]);
  });
  box('matt', -HALF - 0.02, 0.44, NOSE - 0.12, HALF + 0.02, 0.58, NOSE - 0.03, [0.12, 0.12, 0.118]);
  twin('matt', 0.42, 0.4, NOSE - 0.15, 0.48, 0.66, NOSE - 0.12, BLACK);
  box('paint', -0.21, 0.455, NOSE - 0.128, 0.21, 0.555, NOSE - 0.119, [0.5, 0.49, 0.44]); // boş plaka
  box('matt', -0.7, 0.4, NOSE + 0.06, 0.7, 0.52, TAIL - 0.06, [0.03, 0.027, 0.024]); // şasi
  // Ön camın çerçevesi: iki parça cam, ortada dikme.
  const lean = Math.atan2(COWL.top - COWL.bottom, ROOF - BELT);
  const tall = Math.hypot(COWL.top - COWL.bottom, ROOF - BELT);
  const onGlass = (geometry, x, up, tone, out = 0) => batch.shape('paint', geometry, at(
    x, BELT + (ROOF - BELT) * up, COWL.bottom + (COWL.top - COWL.bottom) * up - out, lean, 0, 0,
  ), tone);
  onGlass(new THREE.BoxGeometry(0.034, tall, 0.03), 0, 0.5, PAINT);
  pair((s) => onGlass(new THREE.BoxGeometry(0.05, tall, 0.035), s * (HALF - 0.045), 0.5, PAINT));
  onGlass(new THREE.BoxGeometry(HALF * 2 - 0.04, 0.05, 0.035), 0, 0.03, PAINT);
  onGlass(new THREE.BoxGeometry(HALF * 2 - 0.04, 0.07, 0.035), 0, 0.95, PAINT);
  pair((s) => {
    const wiper = new THREE.BoxGeometry(0.42, 0.012, 0.012).translate(0.21, 0, 0);
    batch.shape('matt', wiper, at(s * 0.42 + 0.24, BELT + 0.075, COWL.bottom - 0.01, 0, 0, Math.PI - 0.1), BLACK);
  });
}

function addRoofAndBack(batch, box, twin) {
  box('paint', -HALF - 0.015, ROOF - 0.01, COWL.top - 0.05, HALF + 0.015, ROOF + 0.035, TAIL + 0.02, CREAM);
  box('matt', -HALF + 0.04, ROOF - 0.035, COWL.top, HALF - 0.04, ROOF - 0.012, TAIL - 0.03, [0.2, 0.185, 0.155]); // tavan döşemesi
  for (const z of [0.47, 1.34]) box('matt', -HALF + 0.05, ROOF - 0.055, z - 0.02, HALF - 0.05, ROOF - 0.03, z + 0.02, [0.13, 0.12, 0.1]);
  // Portbagaj: üstünde bağlı bir bavul ve yatak dengi.
  twin('paint', 0.66, ROOF + 0.035, 0.1, 0.69, ROOF + 0.13, 0.13, BLACK);
  twin('paint', 0.66, ROOF + 0.035, 1.8, 0.69, ROOF + 0.13, 1.83, BLACK);
  twin('paint', 0.66, ROOF + 0.11, 0.05, 0.69, ROOF + 0.135, 1.88, BLACK);
  for (const z of [0.1, 0.55, 1, 1.45, 1.82]) box('paint', -0.68, ROOF + 0.11, z - 0.012, 0.68, ROOF + 0.13, z + 0.012, BLACK);
  box('matt', -0.5, ROOF + 0.13, 0.95, 0.12, ROOF + 0.31, 1.4, VINYL_WORN);
  batch.shape('matt', new THREE.CylinderGeometry(0.15, 0.15, 0.9, 10), at(0.12, ROOF + 0.28, 0.6, 0, 0.2, Math.PI / 2), [0.19, 0.185, 0.16]);
  // Arka: camlı kapak, stepne, kırmızı lambalar.
  box('paint', -HALF + 0.02, 0.56, TAIL - 0.035, HALF - 0.02, 1.22, TAIL, PAINT);
  box('paint', -HALF + 0.02, 1.8, TAIL - 0.035, HALF - 0.02, ROOF, TAIL, PAINT);
  twin('paint', 0.62, 1.2, TAIL - 0.035, HALF - 0.02, 1.82, TAIL, PAINT);
  pair((s) => batch.shape('paint', new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), at(s * 0.7, 0.82, TAIL + 0.01, Math.PI / 2, 0, 0), [0.32, 0.012, 0.01]));
  batch.shape('matt', new THREE.TorusGeometry(0.27, 0.1, 8, 20), at(0, 0.98, TAIL + 0.1), BLACK);
  batch.shape('paint', new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), at(0, 0.98, TAIL + 0.09, Math.PI / 2, 0, 0), CREAM);
  box('matt', -HALF, 0.44, TAIL, HALF, 0.56, TAIL + 0.07, [0.12, 0.12, 0.118]);
}

function addCabin(batch, box, twin) {
  box('matt', -HALF + 0.04, 0.52, COWL.bottom, HALF - 0.04, 0.56, TAIL - 0.03, FLOOR);
  box('matt', -0.13, 0.56, COWL.bottom, 0.13, 0.7, 0.4, FLOOR); // şanzıman tüneli
  box('matt', -HALF + 0.04, 0.56, COWL.bottom - 0.02, HALF - 0.04, 1.15, COWL.bottom, FLOOR);
  twin('matt', HALF - 0.075, 0.58, -0.72, HALF - 0.035, 1.12, 1.95, VINYL);
  twin('matt', HALF - 0.1, 0.98, -0.5, HALF - 0.05, 1.03, 0.3, BLACK);
  twin('matt', HALF - 0.1, 0.98, 0.6, HALF - 0.05, 1.03, 1.15, BLACK);
  // Konsol: düz saç, sürücünün önünde gösterge kutusu.
  box('matt', -HALF + 0.05, 0.93, -0.79, HALF - 0.05, 1.135, -0.62, DASH);
  batch.shape('matt', new THREE.BoxGeometry(HALF * 2 - 0.1, 0.03, 0.26), at(0, 1.142, -0.69, 0.06, 0, 0), [0.045, 0.048, 0.046]);
  box('matt', GAUGE.x - 0.2, 1.13, GAUGE.z - 0.1, GAUGE.x + 0.2, GAUGE.y + 0.075, GAUGE.z - 0.003, [0.05, 0.053, 0.05]);
  box('matt', 0.18, 0.97, -0.618, 0.62, 1.1, -0.612, [0.06, 0.066, 0.062]); // torpido gözü
  box('paint', 0.385, 1.06, -0.612, 0.415, 1.085, -0.6, CHROME);
  box('matt', -0.09, 0.97, -0.62, 0.1, 1.1, -0.606, [0.03, 0.03, 0.03]); // radyo
  for (const x of [-0.065, 0.075]) batch.shape('paint', new THREE.CylinderGeometry(0.014, 0.016, 0.03, 10), at(x, 1.035, -0.595, Math.PI / 2, 0, 0), CHROME);
  // Direksiyon mili, vites, el freni, pedallar.
  batch.shape('matt', new THREE.CylinderGeometry(0.026, 0.03, 0.5, 8), at(STEERING.x, STEERING.y - 0.13, STEERING.z - 0.18, Math.PI / 2 + STEERING.tilt), BLACK);
  batch.shape('matt', new THREE.CylinderGeometry(0.01, 0.014, 0.42, 6), at(0, 0.88, -0.38, 0.3, 0, 0), CHROME);
  batch.shape('matt', new THREE.SphereGeometry(0.03, 10, 8), at(0, 1.08, -0.32), BLACK);
  for (const x of [-0.52, -0.39, -0.26]) batch.shape('matt', new THREE.BoxGeometry(0.06, 0.09, 0.015), at(x, 0.68, -0.66, -0.5, 0, 0), BLACK);
  // Dikiz aynası ve güneşlikler.
  batch.shape('matt', new THREE.BoxGeometry(0.24, 0.07, 0.02), at(0, 1.77, -0.56, 0.12, 0, 0), BLACK);
  twin('matt', 0.1, 1.79, -0.56, 0.66, 1.81, -0.4, [0.17, 0.155, 0.13]);
  // Koltuklar: önde iki tekli, arkada bir sıra.
  pair((s) => {
    const { x, y, z } = SEATS[s < 0 ? 0 : 1];
    cushion(batch, x, y - 0.09, z, 0.5, 0.18, 0.5, 0.05);
    cushion(batch, x, y + 0.27, z + 0.31, 0.48, 0.56, 0.13, 0.16);
    box('matt', x - 0.2, 0.56, z - 0.2, x + 0.2, y - 0.16, z + 0.24, BLACK);
  });
  const rear = SEATS[2];
  cushion(batch, 0, rear.y - 0.09, rear.z + 0.02, 1.44, 0.18, 0.5, 0.04);
  cushion(batch, 0, rear.y + 0.26, rear.z + 0.34, 1.44, 0.54, 0.13, 0.14);
  box('matt', -0.7, 0.56, rear.z - 0.2, 0.7, rear.y - 0.16, rear.z + 0.3, BLACK);
  // Bagajda gaz tenekesi ve urgan.
  box('matt', 0.3, 0.56, 1.6, 0.56, 0.92, 1.8, [0.13, 0.03, 0.02]);
  batch.shape('matt', new THREE.TorusGeometry(0.16, 0.035, 6, 16), at(-0.3, 0.6, 1.75, Math.PI / 2, 0, 0), [0.24, 0.19, 0.12]);
}

/** Kenarları inmiş, dikişli minder. */
function cushion(batch, x, y, z, w, h, d, tilt) {
  const shape = new THREE.BoxGeometry(w, h, d, 8, 3, 3);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, v, k] = [(p.getX(i) / w) * 2, (p.getY(i) / h) * 2, (p.getZ(i) / d) * 2];
    const round = 1 - 0.09 * (u ** 6 * v ** 2 + v ** 6 * k ** 2 + u ** 6 * k ** 2);
    p.setXYZ(i, p.getX(i) * (0.985 + 0.015 * round), p.getY(i) * round, p.getZ(i) * round);
  }
  shape.computeVertexNormals();
  batch.shape('matt', shape, at(x, y, z, tilt, 0, 0), VINYL_WORN);
  const rows = Math.round(w / 0.12);
  for (let i = 1; i < rows; i++) {
    const seam = new THREE.BoxGeometry(0.004, h * 0.93, d * 1.004);
    batch.shape('matt', seam, at(x - w / 2 + (w * i) / rows, y, z, tilt, 0, 0), VINYL);
  }
}

/** Camlar: ön iki parça, yanlar, arka. Tek ağ. */
export function buildGlass() {
  const position = [];
  const index = [];
  const pane = (corners) => {
    const base = position.length / 3;
    for (const corner of corners) position.push(...corner);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const w = HALF - 0.05;
  pane([[-w, BELT, COWL.bottom], [w, BELT, COWL.bottom], [w, ROOF - 0.04, COWL.top], [-w, ROOF - 0.04, COWL.top]]);
  pair((s) => {
    const x = s * (HALF - 0.018);
    pane([[x, 1.2, -0.68], [x, 1.2, 0.42], [x, 1.8, 0.42], [x, 1.8, -0.53]]);
    pane([[x, 1.2, 0.52], [x, 1.2, 1.28], [x, 1.8, 1.28], [x, 1.8, 0.52]]);
    pane([[x, 1.24, 1.4], [x, 1.24, 1.98], [x, 1.78, 1.98], [x, 1.78, 1.4]]);
  });
  pane([[-0.62, 1.22, TAIL - 0.02], [0.62, 1.22, TAIL - 0.02], [0.62, 1.8, TAIL - 0.02], [-0.62, 1.8, TAIL - 0.02]]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Tekerlek: dişli lastik, sac jant. Ekseni X. */
export function buildWheel() {
  const batch = new YardBatch({ matt: 1 });
  const turn = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const tyre = new THREE.LatheGeometry([[0.2, -0.09], [0.3, -0.1], [0.35, -0.085], [0.355, 0], [0.35, 0.085], [0.3, 0.1], [0.2, 0.09]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
  batch.shape('matt', tyre, turn, BLACK);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const lug = new THREE.BoxGeometry(0.09, 0.022, 0.045).rotateY(side * 0.35).translate(side * 0.048, 0.355, 0);
      batch.shape('matt', lug, new THREE.Matrix4().makeRotationX(a + (side > 0 ? 0.13 : 0)), BLACK);
    }
  }
  for (const side of [-1, 1]) {
    batch.shape('matt', new THREE.CylinderGeometry(0.205, 0.205, 0.02, 20), new THREE.Matrix4().makeTranslation(side * 0.07, 0, 0).multiply(turn), CREAM);
    batch.shape('matt', new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12), new THREE.Matrix4().makeTranslation(side * 0.08, 0, 0).multiply(turn), CHROME);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      batch.shape('matt', new THREE.CylinderGeometry(0.028, 0.028, 0.006, 8), new THREE.Matrix4().makeTranslation(side * 0.081, Math.cos(a) * 0.135, Math.sin(a) * 0.135).multiply(turn), BLACK);
    }
  }
  return batch.build()[0][1];
}

/** Direksiyon simidi: ekseni +Z, üç kollu. */
export function buildSteering() {
  const batch = new YardBatch({ matt: 1 });
  const { radius } = STEERING;
  batch.shape('matt', new THREE.TorusGeometry(radius, 0.013, 8, 36), new THREE.Matrix4(), [0.05, 0.045, 0.04]);
  for (const a of [Math.PI / 2 + Math.PI, 0.25, Math.PI - 0.25]) {
    const arm = new THREE.BoxGeometry(radius, 0.022, 0.008).translate(radius / 2, 0, -0.012);
    batch.shape('matt', arm, new THREE.Matrix4().makeRotationZ(a), CHROME.map((v) => v * 0.5));
  }
  batch.shape('matt', new THREE.CylinderGeometry(0.045, 0.05, 0.035, 16).rotateX(Math.PI / 2), new THREE.Matrix4(), [0.05, 0.045, 0.04]);
  return batch.build()[0][1];
}
