// Yolun canlıları: farların önünde donup kalan geyik ve araba yaklaşınca
// havalanan kargalar. Yalnız görüntüdür; her ekran kendi arabasına göre oynatır.

import * as THREE from 'three';

import { GATE, groundHeight, roadBend, seeded } from '../../../../shared/intro/land.js';
import { YardBatch } from './mesh.js';
import { ROAD_MODELS } from './roadModels.js';
import { standAt } from './roadside.js';

/** way: kaçtığı yan; notice: araba bu kadar yaklaşınca kaçar. */
const DEER = {
  yol: [{ d: 584, lane: -0.4, turn: 1.45, way: 1, notice: 18 }, { d: 176, lane: -5.2, turn: 1.2, way: -1, notice: 17 }],
  donus: [{ d: 318, lane: 5, turn: 2.6, way: 1, notice: 15 }, { d: 326, lane: 6.6, turn: 2.2, way: 1, notice: 20 }],
};
const FLOCKS = [
  { d: 527, lane: 6.6, height: 1.5, count: 4, spread: 1.3 },
  { d: 474, lane: 5.6, height: 2.6, count: 2, spread: 0.6 },
  { d: 231, lane: 6.2, height: 2.75, count: 5, spread: 2.2 },
  { d: 96, lane: 4.6, height: 2.36, count: 2, spread: 0.5 },
];
const SCARE = 27; // m: kargaların kalktığı uzaklık
const SEEN = 95;
const STRIDE = 0.52; // sn: bir sıçrayış
const FLIGHT = 6;

export class Wildlife {
  constructor(materials, metres) {
    this.group = new THREE.Group();
    this.group.name = 'yolun canlıları';
    const forge = (name) => {
      const batch = new YardBatch(metres);
      for (const { material, geometry, tone } of ROAD_MODELS[name]({ seed: 11 })) batch.shape(material, geometry, new THREE.Matrix4(), tone);
      return batch.build();
    };
    const body = (parts) => {
      const group = new THREE.Group();
      for (const [name, geometry] of parts) {
        const mesh = new THREE.Mesh(geometry, materials[name]);
        mesh.castShadow = true;
        group.add(mesh);
      }
      group.rotation.order = 'YXZ';
      this.group.add(group);
      return group;
    };
    const [still, running] = [forge('geyik'), forge('geyikKosan')];
    this.deer = [0, 1].map(() => ({ still: body(still), running: body(running), plan: null, fled: -1 }));
    const [perched, flying] = [forge('kargaTuneyen'), forge('karga')];
    const random = seeded(612);
    this.crows = FLOCKS.flatMap(({ d, lane, height, count, spread }) => Array.from({ length: count }, () => {
      const at = d + (random() - 0.5) * spread;
      const place = standAt(at, lane + (random() - 0.5) * 0.5, random() * 6);
      place.y = standAt(d, lane).y + height;
      return {
        d, place, still: body(perched), flying: body(flying), fled: -1, late: random() * 0.7,
        heading: random() * Math.PI * 2, climb: 2 + random() * 1.6, beat: 17 + random() * 6,
      };
    }));
  }

  /** @param {string|null} route 'yol' | 'donus' | null */
  update(dt, route, car) {
    this.group.visible = Boolean(route);
    if (route !== this.route) this.#settle(route);
    if (!route) return;
    const d = car.z - GATE.z;
    const way = route === 'donus' ? -1 : 1;
    for (const deer of this.deer) if (deer.plan) this.#runDeer(deer, dt, d, way);
    for (const crow of this.crows) this.#flyCrow(crow, dt, d, way);
  }

  /** Yeni yolculuk: herkes yerine döner. */
  #settle(route) {
    this.route = route;
    this.deer.forEach((deer, i) => {
      Object.assign(deer, { plan: DEER[route]?.[i] ?? null, fled: -1 });
      deer.still.visible = deer.running.visible = false;
    });
    for (const crow of this.crows) crow.fled = -1;
  }

  #runDeer(deer, dt, d, way) {
    const { still, running, plan } = deer;
    const gap = (d - plan.d) * way;
    if (deer.fled < 0 && gap < plan.notice) deer.fled = 0;
    if (deer.fled >= 0) deer.fled += dt;
    const near = Math.abs(gap) < SEEN && deer.fled < 5;
    // Önce başını kaldırıp bakar, sonra sıçrar.
    const t = deer.fled - 0.45;
    still.visible = near && t < 0;
    running.visible = near && t >= 0;
    if (!near) return;
    if (t < 0) {
      const { x, y, z, yaw } = standAt(plan.d, plan.lane, plan.turn);
      still.position.set(x, y, z);
      still.rotation.y = yaw;
      return;
    }
    const run = 9.5 * Math.max(0, t - 0.12);
    const x = roadBend(GATE.z + plan.d) + plan.lane + plan.way * run;
    const z = GATE.z + plan.d - way * run * 0.35;
    const hop = (t / STRIDE) % 1;
    running.position.set(x, groundHeight(x, z) + 0.62 * 4 * hop * (1 - hop), z);
    running.rotation.set((hop - 0.5) * 0.5, Math.atan2(plan.way, -way * 0.35), 0);
  }

  #flyCrow(crow, dt, d, way) {
    const { place, still, flying } = crow;
    const gap = (d - crow.d) * way;
    if (crow.fled < 0 && gap < SCARE && gap > -8) crow.fled = 0;
    if (crow.fled >= 0) crow.fled += dt;
    const t = crow.fled - crow.late;
    const near = Math.abs(gap) < SEEN;
    still.visible = near && (crow.fled < 0 || t < 0);
    flying.visible = near && t >= 0 && crow.fled >= 0 && t < FLIGHT;
    if (still.visible) {
      still.position.copy(place);
      still.rotation.y = place.yaw;
    }
    if (!flying.visible) return;
    const speed = 3 + 4 * Math.min(1, t);
    const heading = crow.heading + 0.5 * Math.sin(t * 0.8 + crow.late * 9);
    flying.position.set(place.x + Math.sin(heading) * speed * t, place.y + 0.15 + crow.climb * t, place.z + Math.cos(heading) * speed * t);
    const flap = Math.sin(t * crow.beat);
    flying.rotation.set(-0.3, heading, 0.16 * Math.sin(t * 2.1));
    flying.scale.set(0.72 + 0.28 * Math.abs(flap), 1 + 2.4 * flap, 1); // kanatlar yatay ağdır: çırpış yükseklikle okunur
  }
}
