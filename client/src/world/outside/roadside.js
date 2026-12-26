// Yol kenarında duranlar: elektrik direkleri, tabelalar ve kış boyunca yolda
// kalanlar. Yerler kapıya uzaklıkla (d) ve yolun ortasından açıklıkla (lane) yazılır.

import * as THREE from 'three';

import { LOGS } from '../../../../shared/intro/car.js';
import { CREEK, groundHeight, onRoad, ROAD, roadHeight, seeded } from '../../../../shared/intro/land.js';
import { ROAD_MODELS } from './roadModels.js';

export const POLES = { lane: -5, every: 40, wires: 7 };
export const BOARD = { width: 1.46, height: 0.74, y: 1.75, z: 0.056 };

/** Levhalar. back: eve dönenin okuduğu yüzde durur. */
export const SIGNS = [
  { d: 634, lane: 4.6, text: 'HASTANE 5 KM' },
  { d: 366, lane: -4.7, text: 'YOL KAPALI' },
  { d: 96, lane: 4.6, text: 'KARAÇAM' },
  { d: 118, lane: -4.7, text: 'KASABA 6 KM', back: true },
  { d: 548, lane: -4.7, text: 'KASABA 1 KM', back: true },
];

/** turn: yola göre dönüş (0 gelen arabaya bakar). clear: çevresine ağaç dikilmeyen yarıçap. */
export const THINGS = [
  { model: 'traktor', d: 606, lane: -6.3, turn: 0.7, clear: 3 },
  { model: 'kutukYigini', d: 527, lane: 6.6, turn: -1.4, clear: 3.2 },
  { model: 'cesme', d: 474, lane: 5.6, turn: -1.25, clear: 2.4 },
  { model: 'kutukYigini', d: 402, lane: -6.9, turn: 1.5, clear: 3.2 },
  { model: 'bariyer', d: 361, lane: -4.1, turn: 0.5, clear: 1.6 },
  { model: 'bisiklet', d: 350, lane: 3.5, turn: 2.1, clear: 1 },
  { model: 'otobus', d: 231, lane: 6.2, turn: 0.42, clear: 4.6 },
  { model: 'bariyer', d: 72, lane: 4.5, turn: -0.7, clear: 1.6 },
];

/** Ağaç ve çalı bu noktaya dikilebilir mi? */
export function isClear(d, lane) {
  if (Math.abs(d - CREEK.d) < 5) return false;
  if (Math.abs(lane - POLES.lane) < 1.2 && Math.abs((d % POLES.every) - POLES.every / 2) < 1.4) return false;
  return THINGS.every((thing) => (thing.d - d) ** 2 + (thing.lane - lane) ** 2 > thing.clear ** 2)
    && SIGNS.every((sign) => (sign.d - d) ** 2 + (sign.lane - lane) ** 2 > 1.7);
}

/** Yol kenarındaki noktanın yeri; turn yola göre dönüş. */
export function standAt(d, lane, turn = 0) {
  const { x, z, yaw } = onRoad(d, lane);
  return { x, y: groundHeight(x, z), z, yaw: yaw + turn };
}

/** [from, to) aralığına düşen her şeyi toplayıcıya ekler. */
export function furnish(batch, from, to) {
  const inside = (d) => d >= from && d < to;
  const put = (model, place, seed, y = place.y) => {
    const matrix = at(place.x, y, place.z, place.yaw);
    for (const { material, geometry, tone } of ROAD_MODELS[model]({ seed })) batch.shape(material, geometry, matrix, tone);
  };

  for (let d = POLES.every / 2; d < ROAD.end + POLES.every; d += POLES.every) {
    if (!inside(d)) continue;
    const [pole, next] = [standAt(d, POLES.lane), standAt(d + POLES.every, POLES.lane)];
    put('direk', pole, d);
    for (const side of [-0.75, -0.35, 0.35, 0.75]) {
      const end = (p) => new THREE.Vector3(p.x + side * Math.cos(p.yaw), p.y + POLES.wires, p.z - side * Math.sin(p.yaw));
      const [a, b] = [end(pole), end(next)];
      const wire = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -1.5 - side * 0.2, 0)), b);
      batch.shape('metal', new THREE.TubeGeometry(wire, 10, 0.011, 3), new THREE.Matrix4(), 0.16);
    }
  }
  for (let d = 100; d < ROAD.end; d += 100) if (inside(d)) put('kilometreTasi', standAt(d, 3.95), d);
  for (const sign of SIGNS) if (inside(sign.d)) put('tabelaDirek', signPlace(sign), sign.d);
  for (const { model, d, lane, turn } of THINGS) if (inside(d)) put(model, standAt(d, lane, turn), d);
  if (inside(CREEK.d)) {
    // Köprünün döşemesi yolun eğimine yatar.
    const { x, z, yaw } = onRoad(CREEK.d);
    const slope = (roadHeight(z + 4) - roadHeight(z - 4)) / 8;
    const matrix = at(x, roadHeight(z) - 0.02, z, yaw, -Math.atan(slope));
    for (const { material, geometry, tone } of ROAD_MODELS.kopru({ seed: 5 })) batch.shape(material, geometry, matrix, tone);
  }
  LOGS.forEach(({ d, side }, i) => { if (inside(d)) fellTree(batch, d, side, i); });
}

/** Levha sürücüye hafifçe döner. */
export function signPlace({ d, lane, back = false }) {
  const lean = -Math.sign(lane) * 0.14;
  return standAt(d, lane, back ? Math.PI - lean : lean);
}

function at(x, y, z, yaw = 0, pitch = 0, roll = 0) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z);
}

/** Kökünden devrilmiş çam: kalın ucu ormanda, tepesi yolun ortasında. */
function fellTree(batch, d, side, seed) {
  const random = seeded(90 + seed);
  const { x, z, yaw } = onRoad(d);
  const y = groundHeight(x, z);
  const tip = side * 0.15;
  const length = 8.6;
  const middle = tip + (side * length) / 2;
  const lay = (lane) => [x + lane * Math.cos(yaw), z - lane * Math.sin(yaw)];
  const [mx, mz] = lay(middle);
  batch.shape('wood', new THREE.CylinderGeometry(0.13, 0.3, length, 9, 3), at(mx, y + 0.24, mz, yaw, 0, side * (Math.PI / 2 - 0.02)), 0.42);
  for (let i = 0; i < 16; i++) {
    const [bx, bz] = lay(tip + side * (0.3 + random() * 5.2));
    const reach = 0.5 + random() * 1.1;
    const branch = new THREE.CylinderGeometry(0.008, 0.032, reach, 4).translate(0, reach / 2, 0);
    batch.shape('wood', branch, at(bx, y + 0.3, bz, random() * 7, (random() - 0.3) * 1.9, 0), 0.34);
  }
}
