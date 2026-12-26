// Açılışın dünyası: orman evi (pişirilen tek oda), evin önü ve hastanenin
// bahçesi. Bina haritasından ayrıdır; maç başlayınca atılır.

import { createWorld } from '../world.js';
import { LevelBuilder } from '../level/builder.js';
import { GATE, HOUSE, ROAD } from './land.js';
import { besideSeat, carBoxes, seatBox } from './parked.js';
import { ARRIVAL_D } from './script.js';
import { fenceYard } from './yard.js';

const GROUND = -0.05;
const CEILING = HOUSE.floor + 2.5;
export const PORCH_LAMP = Object.freeze({ x: HOUSE.x0 - 0.32, y: 2.5, z: HOUSE.door + 0.95 });
/** Yatak yetmeyince yere serilen döşekler. */
const MATS = [[9.15, 747.3], [11.05, 746.05], [8.75, 746.2]];
/** Uyunan yerler: başın yastıktaki yeri. İlki karyola. */
export const BEDS = Object.freeze([
  { x: 10.72, y: HOUSE.floor + 0.6, z: 747.4 }, ...MATS.map(([x, z]) => ({ x: x - 0.66, y: HOUSE.floor + 0.2, z })),
].map((bed) => Object.freeze({ ...bed, yaw: -Math.PI / 2 })));
export const ENTRANCE = Object.freeze({ z: 1.98, half: 1.05, height: 2.5 }); // sundurmanın dış kapısı

export function buildRoadLevel() {
  const b = new LevelBuilder('Orman evi');
  const { x0, x1, z0, z1, floor, door } = HOUSE;
  b.level.zones.push({ id: 'ev', name: 'Orman evi', storey: 0, ambience: 'oda', box: { x0, y0: floor, z0, x1, y1: 4.2, z1 } });
  b.in('ev');
  // Ayın yönü hastanedekiyle aynı: gökyüzü tek.
  const length = Math.hypot(0.72, 0.62, 0.3);
  b.level.moon = { x: 0.72 / length, y: -0.62 / length, z: -0.3 / length };

  b.slab('wood', x0 - 0.15, z0 - 0.15, x1 + 0.15, z1 + 0.15, floor, 0.45);
  b.slab('wood', x0 - 0.15, z0 - 0.15, x1 + 0.15, z1 + 0.15, CEILING + 0.12, 0.12);
  const span = { y0: floor, y1: CEILING };
  const pane = { bottom: floor + 0.95, top: floor + 1.95 };
  const front = { from: z0 + 0.75, to: z0 + 1.75, ...pane };
  const side = { from: x0 + 2.6, to: x0 + 3.8, ...pane };
  b.wallZ('wood', { x: x0, z0, z1, ...span, openings: [front, { from: door - 0.5, to: door + 0.5, bottom: floor, top: floor + 2.1 }] });
  b.wallZ('wood', { x: x1, z0, z1, ...span });
  b.wallX('wood', { z: z0, x0, x1, ...span });
  b.wallX('wood', { z: z1, x0, x1, ...span, openings: [side] });
  b.window({ axis: 'z', at: x0, inward: 1, columns: 2, rows: 2, ...front });
  b.window({ axis: 'x', at: z1, inward: -1, columns: 2, rows: 2, ...side });
  b.door({ id: 'ev-kapi', axis: 'z', at: x0, hinge: door + 0.5, dir: -1, swing: 1, width: 1, height: 2.1, y: floor });

  // Sundurma: iki basamak, iki direk, düz saçak.
  b.slab('wood', x0 - 1.7, door - 1.7, x0 - 0.15, door + 1.7, floor, 0.2);
  b.slab('wood', x0 - 2.1, door - 0.8, x0 - 1.7, door + 0.8, 0.13, 0.2);
  for (const z of [door - 1.6, door + 1.6]) b.solid('wood', x0 - 1.66, floor, z - 0.06, x0 - 1.54, 2.62, z + 0.06, { tint: 0.8 });
  b.solid('wood', x0 - 1.85, 2.62, door - 1.85, x0 - 0.15, 2.7, door + 1.85, { tint: 0.7 });
  b.prop('evCatisi', (x0 + x1) / 2, CEILING + 0.12, (z0 + z1) / 2, 0, { width: x1 - x0, depth: z1 - z0 });
  b.lamp({ ...PORCH_LAMP, channel: 'desk', intensity: 1.7, range: 9, fixture: 'bulb' });

  // İçerisi: sofradan yeni kalkılmış.
  b.prop('dining', 9.7, floor, 743.35, 0, { meal: true });
  b.prop('chair', 9.2, floor, 744.15, 2).prop('chair', 10.3, floor, 744.2, 2);
  b.lamp({ x: 10.55, y: floor + 1.16, z: 743.3, channel: 'desk', intensity: 4.6, range: 9, fixture: 'desk' });
  b.prop('bed', 11.4, floor, 747.4, 0);
  for (const [x, z] of MATS) b.prop('dosek', x, floor, z, 0);
  b.prop('locker', 7.35, floor, 747.65, 2);
  b.prop('bench', 12.2, floor, 744.6, 3);
  b.prop('bench', 5.62, floor, 747.05, 1); // sundurmada
  b.prop('papers', 8.1, floor, 744.6, 0, { count: 5, radius: 0.5 });
  b.sign('GECE VİZİTİ|03.00|Eksiksiz gelinecek', { x: 9.7, y: floor + 1.55, z: z0 + 0.165, facing: '+z', width: 0.95, height: 0.72, style: 'board' });

  outdoors(b);
  return b.build();
}

/** Görünmeyen zemin ve engeller: görüntüsünü dış dünya çizer. */
function outdoors(b) {
  b.in('yol');
  const ground = (material, x0, z0, x1, z1) => b.solid(material, x0, GROUND - 1, z0, x1, GROUND, z1, { render: false });
  const fence = (x0, z0, x1, z1) => b.barrier(x0, GROUND, z0, x1, 4, z1);
  ground('gravel', -14, 728, 24, 764);
  fence(-6.5, 733, -6, 759);
  fence(-6.5, 758.5, 20, 759);
  fence(-6.5, 732.5, 20, 733);
  fence(15.5, 733, 16, 759);

  // Bahçe: kapının önünden sundurmaya.
  fenceYard(b);
  b.solid('wall', -30, GROUND, -14, 32, 9, 0.12, { render: false });
  b.solid('concrete', -1.8, GROUND, 0, 1.8, 4, ENTRANCE.z, { render: false });
}

let level = null;

/** Haritanın tek örneği: dünya da görüntüsü de bunu kullanır. */
export function roadLevel() {
  level ??= buildRoadLevel();
  return level;
}

/** Açılışın değişen dünyası. Sunucu ve istemci aynı kapıları, koltukları açıp kapar. */
export function createRoadWorld() {
  const world = createWorld(roadLevel());
  const { collision, stations } = world;
  const parked = carBoxes(ROAD.parked).map((box) => collision.add(box));
  const arrived = carBoxes(ARRIVAL_D).map((box) => collision.add(box));
  const shut = collision.add({ x0: -GATE.half, x1: GATE.half, y0: GROUND, y1: 3, z0: GATE.z - 0.06, z1: GATE.z + 0.06, material: 'metal' });
  const leaves = [-1, 1].map((side) => collision.add({
    x0: side * GATE.half - 0.06, x1: side * GATE.half + 0.06, y0: GROUND, y1: 3, z0: GATE.z - 2, z1: GATE.z, material: 'metal', enabled: false,
  }));

  /** @param {{chapter:string, seats:(string|null)[], gate:boolean}} state */
  world.arrange = ({ chapter, seats, gate }) => {
    for (const box of parked) box.enabled = chapter === 'ev' || chapter === 'gece';
    for (const box of arrived) box.enabled = chapter === 'bahce';
    shut.enabled = !gate;
    for (const box of leaves) box.enabled = gate;
    stations.clear();
    if (chapter === 'ev') {
      seats.forEach((user, i) => { if (user === null) addStation(stations, `koltuk-${i}`, i === 0 ? 'direksiyon' : 'koltuk', seatBox(ROAD.parked, i)); });
    } else if (chapter === 'gece') {
      BEDS.forEach(({ x, y, z }, i) => {
        if (seats[i] === null) addStation(stations, `yatak-${i}`, 'yatak', { x0: x - 0.3, x1: x + 1.6, y0: y - 0.25, y1: y + 0.2, z0: z - 0.42, z1: z + 0.42 });
      });
    } else if (chapter === 'bahce') {
      if (!gate) addStation(stations, 'bahce-kapisi', 'bahce-kapisi', { ...pick(shut), z0: GATE.z - 0.1, z1: GATE.z + 0.1 });
      addStation(stations, 'giris', 'giris', {
        x0: -ENTRANCE.half, x1: ENTRANCE.half, y0: 0, y1: ENTRANCE.height, z0: ENTRANCE.z - 0.1, z1: ENTRANCE.z + 0.08,
      });
    }
  };
  return world;
}

function addStation(stations, id, type, box) {
  stations.set(id, { def: { id, type, box }, box });
}

const pick = ({ x0, y0, z0, x1, y1, z1 }) => ({ x0, y0, z0, x1, y1, z1 });

/** Bölüm başındaki yerler. index: oyuncunun sırası. */
export function spotFor(chapter, index) {
  if (chapter === 'bahce') {
    return besideSeat(ARRIVAL_D, index);
  }
  if (chapter === 'gece') return { x: [1.75, 1.75, 1.75, 2.7][index], y: GROUND, z: [744.4, 745.5, 746.6, 746][index] };
  if (chapter === 'izle') return { x: 7.3, y: HOUSE.floor, z: 743.3 };
  const [x, z] = [[8.4, 744.95], [9.3, 745.25], [10.2, 744.95], [11.1, 745.25]][index];
  return { x, y: HOUSE.floor, z };
}

