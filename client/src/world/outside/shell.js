// Binanın dış kabuğu: iç odalar elendiğinde de çatıdan görülen cephe, saçak ve
// alt damlar. Harita bölgelerinden ve oynanmayan katlardan türetilir.

import { FALSE_WINDOWS, MASSES } from './facade.js';

const SKIN = 0.05; // iç duvarın dış yüzüyle çakışmasın
const GROUND = 0;
const TOP = 15.1; // en üst odaların duvar bitimi
const EAVE = 0.24;
const PARAPET = 0.42;

/**
 * @returns {{faces: object[], inner: object[], boxes: object[]}} faces: dışa bakan düz yüzler
 *   { axis, side, at, u0, u1, v0, v1, material }, boxes: { x0..z1, material }
 *   inner: kış bahçesine bakan duvarlar; bölgenin kendisi çizilirken gizlenir
 */
export function buildShell(level) {
  const rooms = [...level.zones.filter((zone) => zone.box.y1 > GROUND && !zone.outdoors), ...MASSES];
  const lines = (axis) => [...new Set(rooms.flatMap(({ box }) => [box[axis + '0'], box[axis + '1']]))]
    .filter((v) => axis !== 'y' || v >= GROUND).sort((a, b) => a - b);
  const grid = { x: lines('x'), y: lines('y'), z: lines('z') };
  const roomAt = (i, j, k) => {
    const [x, y, z] = [middle(grid.x, i), middle(grid.y, j), middle(grid.z, k)];
    return rooms.find(({ box: b }) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1);
  };
  const isOpen = (room) => room?.ambience === 'cati';
  const isSolid = (room) => Boolean(room) && !isOpen(room);

  // Bahçeye gerçekten açılan kapılar cephede delik ister.
  const outside = new Set(level.zones.filter((zone) => zone.outdoors).map((zone) => zone.id));
  const holes = level.portals.filter(({ a, b }) => outside.has(a) !== outside.has(b)).map(({ box }) => box);

  const faces = [];
  const inner = [];
  const boxes = [];
  for (let i = 0; i < grid.x.length - 1; i++) {
    for (let j = 0; j < grid.y.length - 1; j++) {
      for (let k = 0; k < grid.z.length - 1; k++) {
        const room = roomAt(i, j, k);
        if (!isSolid(room)) continue;
        const cell = {
          x0: grid.x[i], x1: grid.x[i + 1], z0: grid.z[k], z1: grid.z[k + 1],
          y0: grid.y[j], y1: Math.min(grid.y[j + 1], TOP),
        };
        const material = room.id === 'kulube' ? 'wood' : 'plaster';
        const above = roomAt(i, j + 1, k);
        const roofed = !isSolid(above) && cell.y1 < TOP;
        if (!above && cell.y1 < TOP) {
          faces.push({ axis: 'y', side: 1, at: cell.y1, u0: cell.x0, u1: cell.x1, v0: cell.z0, v1: cell.z1, material: 'screed' });
        }
        if (cell.y0 > GROUND && !roomAt(i, j - 1, k)) {
          faces.push({ axis: 'y', side: -1, at: cell.y0, u0: cell.x0, u1: cell.x1, v0: cell.z0, v1: cell.z1, material: 'screed' });
        }
        for (const [axis, side, next] of [
          ['x', -1, roomAt(i - 1, j, k)], ['x', 1, roomAt(i + 1, j, k)],
          ['z', -1, roomAt(i, j, k - 1)], ['z', 1, roomAt(i, j, k + 1)],
        ]) {
          if (next && !(isOpen(next) && cell.y0 === GROUND)) continue; // açık çatının duvarı kendi bölgesinde çiziliyor
          const across = axis === 'x' ? 'z' : 'x';
          const wall = {
            axis, side, at: cell[axis + (side > 0 ? '1' : '0')] + side * SKIN, material,
            u0: cell[across + '0'] - SKIN, u1: cell[across + '1'] + SKIN, v0: cell.y0, v1: cell.y1,
          };
          if (next) {
            inner.push(wall);
            continue;
          }
          for (const part of pierce(wall, holes)) {
            faces.push(part);
            if (part.v0 === GROUND) boxes.push(strip(part, GROUND - 0.1, 0.62, 0.1, 'concrete', part !== wall));
          }
          if (roofed) boxes.push(strip(wall, cell.y1 - 0.42, cell.y1 + (above ? -0.02 : PARAPET), EAVE, 'concrete'));
          else if (cell.y1 < TOP) boxes.push(strip(wall, cell.y1 - 0.12, cell.y1 + 0.1, 0.07, 'concrete'));
        }
      }
    }
  }
  for (const { box, id } of rooms) {
    if (box.y1 <= TOP || !['kule', 'kulube'].includes(id)) continue;
    boxes.push({
      x0: box.x0 - 0.3, x1: box.x1 + 0.3, z0: box.z0 - 0.3, z1: box.z1 + 0.3, y0: TOP + 0.02, y1: TOP + 0.34, material: 'concrete',
    });
  }
  return { faces, inner, boxes };
}

/** Pencerelerin dıştan görünüşü: kasa, denizlik ve cam. */
export function shellWindows(level) {
  return [...level.windows, ...FALSE_WINDOWS].map((w) => {
    const out = -w.inward;
    const wall = w.at - out * 0.034; // bölge sınırı
    const box = (a0, a1, y0, y1, d0, d1) => {
      const near = wall + out * d0;
      const far = wall + out * d1;
      const depth = [Math.min(near, far), Math.max(near, far)];
      return w.axis === 'x'
        ? { x0: a0, x1: a1, y0, y1, z0: depth[0], z1: depth[1] }
        : { z0: a0, z1: a1, y0, y1, x0: depth[0], x1: depth[1] };
    };
    const { from, to, bottom, top } = w;
    const bars = [1, 2].map((i) => from + ((to - from) * i) / 3);
    return {
      zone: w.zone,
      glass: { axis: w.axis === 'x' ? 'z' : 'x', side: out, at: wall + out * 0.07, u0: from, u1: to, v0: bottom, v1: top },
      frame: [
        box(from - 0.07, from + 0.05, bottom, top + 0.07, SKIN, 0.13),
        box(to - 0.05, to + 0.07, bottom, top + 0.07, SKIN, 0.13),
        box(from + 0.05, to - 0.05, top - 0.05, top + 0.07, SKIN, 0.13),
        ...bars.map((a) => box(a - 0.02, a + 0.02, bottom, top - 0.05, SKIN, 0.1)),
        box(from + 0.05, to - 0.05, (bottom + top) / 2 - 0.025, (bottom + top) / 2 + 0.025, SKIN, 0.1),
      ],
      sill: box(from - 0.14, to + 0.14, bottom - 0.1, bottom, 0, 0.2),
    };
  });
}

/** Duvarı içinden geçen boşluğun çevresinde kalan parçalara böler. */
function pierce(wall, holes) {
  const { axis, at, u0, u1, v0, v1 } = wall;
  const across = axis === 'x' ? 'z' : 'x';
  const hole = holes.find((box) => box[axis + '0'] < at && box[axis + '1'] > at - 0.1 && box[across + '0'] > u0 && box[across + '1'] < u1 && box.y0 <= v0 && box.y1 < v1);
  if (!hole) return [wall];
  const [a, b] = [hole[across + '0'], hole[across + '1']];
  return [{ ...wall, u1: a }, { ...wall, u0: b }, { ...wall, u0: a, u1: b, v0: hole.y1 }];
}

function strip({ axis, side, at, u0, u1 }, y0, y1, reach, material, flush = false) {
  const inner = at - side * 0.3;
  const outer = at + side * reach;
  const depth = [Math.min(inner, outer), Math.max(inner, outer)];
  const box = { y0, y1, material };
  const more = flush ? 0 : reach; // kapının iki yanındaki parça eşiğe taşmaz
  return axis === 'x'
    ? { ...box, x0: depth[0], x1: depth[1], z0: u0 - more, z1: u1 + more }
    : { ...box, z0: depth[0], z1: depth[1], x0: u0 - more, x1: u1 + more };
}

const middle = (lines, i) => (i < 0 || i >= lines.length - 1 ? Infinity : (lines[i] + lines[i + 1]) / 2);
