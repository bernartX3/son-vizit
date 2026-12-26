// Kural testleri için küçük harita: yan yana iki oda, aralarında her kilitten bir kapı.
// Asıl harita değişince kural testleri bozulmasın diye ondan bağımsızdır.

import { LevelBuilder } from '../shared/level/builder.js';

export const DOOR_X = { acik: -8, kat1: -4, bodrum: 0, jenerator: 4, zincir: 8 };

export function buildMini() {
  const b = new LevelBuilder('mini');
  const { level } = b;
  level.spawns = [-9, -7, -5, -3].map((x) => ({ x, y: 0, z: 6, yaw: 0 }));
  level.spawn = level.spawns[0];
  level.entitySpawn = { x: 9, y: 0, z: -9, yaw: 0 };
  level.rounds = [
    { id: 'r1', name: 'Bir', x: 9, y: 0, z: -9, wait: 2 },
    { id: 'r2', name: 'İki', x: -9, y: 0, z: -9, wait: 2 },
  ];

  b.area('guney', 'Güney', 0, 'oda', -12, 0, 12, 12, 3.4);
  b.slab('tile', -12, 0, 12, 12, 0);
  const openings = Object.values(DOOR_X).map((x) => ({ from: x, to: x + 1, bottom: 0, top: 2.2 }));
  b.wallX('wall', { z: 0, x0: -12, x1: 12, y0: 0, y1: 3.4, openings });
  b.wallX('wall', { z: 12, x0: -12, x1: 12, y0: 0, y1: 3.4 });
  for (const x of [-12, 12]) {
    b.wallZ('wall', { x, z0: 0, z1: 12, y0: 0, y1: 3.4 });
    b.wallZ('wall', { x, z0: -12, z1: 0, y0: 0, y1: 3.4 });
  }
  const locks = { acik: null, kat1: 'key:kat1', bodrum: 'key:bodrum', jenerator: 'power', zincir: 'chain' };
  for (const [id, x] of Object.entries(DOOR_X)) {
    b.door({ id, axis: 'x', at: 0, hinge: x, dir: 1, swing: -1, lock: locks[id], to: 'kuzey' });
  }
  b.station('fusebox', -11.7, 1.4, 4, 0.3, 0.8, 0.8);
  b.station('generator', -11, 0.7, 8, 1.4, 1.4, 1.4);
  b.station('chain', 10.5, 1.1, 0.25, 0.5, 0.5, 0.2);

  b.station('pano', -11.7, 1.4, 2, 0.3, 0.8, 0.8);
  b.station('kunye', -11.7, 1.4, 6, 0.3, 0.8, 0.8);
  b.station('kasa', 5.5, 0.6, 0.4, 0.6, 0.8, 0.3);

  const kinds = ['key:kat1', 'key:bodrum', 'battery', 'fuse', 'fuse', 'fuse', 'fuse', 'battery', 'battery', 'pills', 'pills'];
  kinds.forEach((kind, i) => b.item(`yer${i}`, kind, -10 + i * 2, 0.05, 11));
  ['film', 'film', 'film', 'tag', 'tag', 'tag'].forEach((kind, i) => b.item(`orta${i}`, kind, -8 + i * 2, 0.05, 8.5));
  level.hideSpots.push({
    id: 'dolap1', type: 'dolap', zone: 'guney', enter: { x: 11, y: 0, z: 6 }, inside: { x: 11.5, y: 0, z: 6 },
    yaw: Math.PI / 2, eye: 1.5,
  });
  b.lamp({ x: -9, y: 3, z: 6, channel: 'power', color: [1, 0.9, 0.7] });

  b.area('kuzey', 'Kuzey', 0, 'koridor', -12, -12, 12, 0, 3.4);
  b.slab('tile', -12, -12, 12, 0, 0);
  b.wallX('wall', { z: -12, x0: -12, x1: 12, y0: 0, y1: 3.4 });
  [7.6, 8.8, 10, 11.2].forEach((x, i) => level.hideSpots.push({
    id: `koltuk-${i}`, type: 'koltuk', zone: 'kuzey', seat: i, enter: { x, y: 0, z: -5 }, inside: { x, y: 0.4, z: -7 }, eye: 0.67, yaw: 0,
    box: { x0: x - 0.4, x1: x + 0.4, y0: 0.4, y1: 1.9, z0: -7.4, z1: -6.6 },
  }));
  return b.build();
}
