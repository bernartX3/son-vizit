import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FALSE_WINDOWS } from '../client/src/world/outside/facade.js';
import { GATE, groundHeight, plantTrees, YARD } from '../client/src/world/outside/plan.js';
import { buildShell, shellWindows } from '../client/src/world/outside/shell.js';
import { buildHospital } from '../shared/level/hastane.js';

const level = buildHospital();
const { faces, boxes } = buildShell(level);

/** Işın ilk hangi kabuk yüzüne çarpıyor? */
function hit(from, to) {
  let best = 1;
  for (const { axis, side, at, u0, u1, v0, v1 } of faces) {
    const step = to[axis] - from[axis];
    if (step * side >= 0) continue; // arka yüz çizilmez
    const t = (at - from[axis]) / step;
    if (t <= 0 || t >= best) continue;
    const p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
    const [u, v] = axis === 'x' ? [p.z, p.y] : axis === 'z' ? [p.x, p.y] : [p.x, p.z];
    if (u >= u0 && u <= u1 && v >= v0 && v <= v1) best = t;
  }
  return boxes.some((box) => crosses(from, to, box)) ? 0 : best;
}

test('dışarıdan bakan her ışın odaya girmeden kabuğa çarpar', () => {
  const rooms = level.zones.filter(({ ambience, box }) => ambience !== 'cati' && box.y0 >= 0);
  const open = level.zones.filter(({ ambience, outdoors }) => ambience === 'cati' && !outdoors)
    .concat(level.portals.filter(({ b }) => b === 'bahce')); // kaçışta açılan ön kapı
  for (const { id, box } of rooms) {
    const target = { x: (box.x0 + box.x1) / 2, y: box.y0 + 1.5, z: (box.z0 + box.z1) / 2 };
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const from = { x: target.x + Math.sin(angle) * 70, y: target.y + 9 + (i % 3) * 14, z: target.z + Math.cos(angle) * 70 };
      const through = open.some(({ box: b }) => crosses(from, target, b));
      if (!through) assert.ok(hit(from, target) < 1, `${id} ${i}. yönden açık`);
    }
  }
});

test('kabuk açık çatının içine yüz koymaz', () => {
  for (const { box: b } of level.zones.filter(({ ambience, outdoors }) => ambience === 'cati' && !outdoors)) {
    for (const { axis, at, u0, u1, v0, v1 } of faces) {
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      const p = axis === 'x' ? { x: at, y: v, z: u } : axis === 'z' ? { x: u, y: v, z: at } : { x: u, y: at, z: v };
      assert.ok(!(p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1), JSON.stringify(p));
    }
  }
  assert.ok(boxes.every((box) => box.x0 < box.x1 && box.y0 < box.y1 && box.z0 < box.z1));
  assert.equal(shellWindows(level).length, level.windows.length + FALSE_WINDOWS.length);
});

test('bahçe düz, yollar açık, ağaçlar binanın dışında', () => {
  const { pines, bare } = plantTrees();
  assert.ok(pines.length > 200);
  for (const { x, z } of [...pines, ...bare]) {
    assert.ok(x < -10 || x > 15 || z < -42 || z > 4, `ağaç binada: ${x} ${z}`);
    assert.ok(Math.abs(x) > 4 || z < 0 || z > GATE.z, `ağaç yolda: ${x} ${z}`);
  }
  for (const [x, z] of [[YARD.x0, YARD.z0], [0, 0], [YARD.x1, YARD.z1]]) assert.equal(groundHeight(x, z), 0);
  assert.deepEqual(plantTrees(), { pines, bare });
});

function crosses(from, to, b) {
  let near = 0;
  let far = 1;
  for (const axis of ['x', 'y', 'z']) {
    const step = to[axis] - from[axis] || 1e-9;
    const a = (b[axis + '0'] - from[axis]) / step;
    const c = (b[axis + '1'] - from[axis]) / step;
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  }
  return near < far;
}
