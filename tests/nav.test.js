import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildKabul } from '../shared/level/kabul.js';
import { NavGrid } from '../shared/nav.js';

const level = buildKabul();
const nav = new NavGrid(level);
const HALL = { x: 0, y: 0, z: -4 };

test('merdivenden galeriye yol bulur', () => {
  const path = nav.findPath(HALL, { x: -6, y: 4, z: -10.3 });
  assert.ok(path);
  assert.ok(Math.abs(path.at(-1).y - 4) < 0.01);
  assert.ok(path.some((p) => p.x > 6.4 && p.y > 1 && p.y < 3), 'merdivenden geçmeli');
});

test('kapılardan geçer, geçişi kapı kimliğiyle bildirir', () => {
  const path = nav.findPath(HALL, { x: 4, y: 0, z: -17 });
  assert.ok(path.some((p) => p.door === 'muayene'));
});

test('geçilemez kapı yolu keser', () => {
  assert.equal(nav.findPath(HALL, { x: 4, y: 0, z: -17 }, (id) => (id === 'muayene' ? Infinity : 0)), null);
});

test('gizli koğuş ayaktaki gövdeye kapalı, çömelen gövdeye açık', () => {
  const ward = { x: -4.5, y: 0, z: -16.8 };
  const archive = { x: -2.5, y: 0, z: -23 };
  assert.equal(nav.connected(archive, ward), false);
  assert.equal(new NavGrid(level, { height: 1 }).connected(archive, ward), true);
});

test('yol boyunca her adım yürünebilir uzaklıkta', () => {
  const path = nav.findPath({ x: -6, y: 4, z: -10.3 }, { x: 0, y: 0, z: -31 });
  for (let i = 1; i < path.length; i++) {
    assert.ok(nav.nearest(path[i].x, path[i].y, path[i].z, 0.3) >= 0);
  }
});

test('hız: uzun yol 25 ms altında', () => {
  nav.findPath({ x: -6, y: 4, z: -10.3 }, { x: 5, y: 0, z: -18 });
  const start = performance.now();
  for (let i = 0; i < 10; i++) nav.findPath({ x: -6, y: 4, z: -10.3 }, { x: 5, y: 0, z: -18 });
  assert.ok((performance.now() - start) / 10 < 25);
});
