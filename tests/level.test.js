import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';

import { CollisionWorld, isBlocked } from '../shared/collision.js';
import { PLAYER, TICK_DT, TICK_RATE } from '../shared/constants.js';
import { Room, ROOM_DT } from '../shared/game/room.js';
import { levelColliders } from '../shared/level/builder.js';
import { buildHospital } from '../shared/level/hastane.js';
import { NavGrid } from '../shared/nav.js';
import { BUTTON, createInput, createPlayer, stepPlayer } from '../shared/player.js';
import { addItem, createWorld, findTarget, setDoor } from '../shared/world.js';
import { GeometryBatch } from '../client/src/world/geometryBatch.js';
import { modelParts, partGeometry } from '../client/src/world/props.js';
import { Visibility } from '../client/src/world/visibility.js';

const level = buildHospital();
const { zones, portals, doors, rounds, itemSpots, hideSpots, stations, spawn } = level;
const area = new Map(zones.map((z) => [z.id, z]));
const indoorSpots = hideSpots.filter((spot) => spot.type !== 'koltuk'); // arabanın koltukları kaçışta açılır
const nav = new NavGrid(level);
const crawl = new NavGrid(level, { height: PLAYER.crouchHeight });
const axes = ['x', 'y', 'z'];
const locks = new Map(doors.map((d) => [d.id, d.lock]));
const all = ['key:kat1', 'key:bodrum', 'power', 'key:bati', 'chain'];

function doorCost(keys) {
  return (id) => !locks.get(id) || keys.includes(locks.get(id)) ? 0 : Infinity;
}

function overlaps(a, b) {
  return axes.every((k) => a[k + '1'] > b[k + '0'] && b[k + '1'] > a[k + '0']);
}

function contains(box, p) {
  return axes.every((k) => p[k] >= box[k + '0'] && p[k] < box[k + '1']);
}

function openWorld(keys) {
  const world = createWorld(level);
  const cost = doorCost(keys);
  for (const d of doors) if (cost(d.id) === 0) setDoor(world, d.id, true);
  for (const p of itemSpots) addItem(world, { ...p, kind: p.kinds[0] });
  return world;
}

test('geçerli kutular, tekil kimlikler, tutarlı bölge ve kapı bağlantıları', () => {
  const ids = new Set();
  for (const { id } of [...doors, ...rounds, ...itemSpots, ...hideSpots, ...stations]) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(id), id);
    ids.add(id);
  }
  assert.equal(zones.length, area.size);
  assert.equal(level.pickups.length, 0);
  // Açık bahçe binanın sınırlarına girmez.
  const open = new Set(zones.filter((z) => z.outdoors).map((z) => z.id));
  for (const b of [level.bounds, ...level.solids, ...levelColliders(level),
    ...zones.map((z) => ({ ...z.box, zone: z.id })), ...portals.map((p) => ({ ...p.box, zone: p.b })), ...stations.map((p) => p.box)]) {
    for (const k of axes) {
      assert.ok(b[k + '0'] < b[k + '1'], JSON.stringify(b));
      if (!open.has(b.zone)) assert.ok(b[k + '0'] >= level.bounds[k + '0'] && b[k + '1'] <= level.bounds[k + '1']);
    }
  }
  for (const z of zones) {
    assert.ok(portals.some((p) => p.a === z.id || p.b === z.id), z.id);
    for (const q of zones) if (z !== q) assert.ok(!overlaps(z.box, q.box), z.id + '/' + q.id);
  }
  for (const group of ['solids', 'doors', 'lamps', 'props', 'signs', 'windows', 'stations', 'hideSpots', 'itemSpots']) {
    for (const p of level[group]) {
      const z = area.get(p.zone);
      assert.ok(z, group + '/' + p.zone);
      if ('x' in p) assert.ok(contains(z.box, p), JSON.stringify(p));
    }
  }
  for (const p of portals) {
    assert.notEqual(p.a, p.b);
    for (const id of [p.a, p.b]) assert.ok(overlaps(area.get(id).box, p.box), JSON.stringify(p));
    if (p.door) assert.ok(locks.has(p.door));
  }
  for (const d of doors) {
    assert.equal(Boolean(d.lock), Boolean(d.locked));
    const links = portals.filter((p) => p.door === d.id);
    assert.equal(links.length, 1, d.id);
    const { box } = links[0];
    const normal = d.axis === 'x' ? 'z' : 'x';
    assert.equal((box[normal + '0'] + box[normal + '1']) / 2, d.at);
    assert.equal(box.y0, d.y);
    assert.ok(box[d.axis + '0'] <= Math.min(d.hinge, d.hinge + d.dir * d.width));
    assert.ok(box[d.axis + '1'] >= Math.max(d.hinge, d.hinge + d.dir * d.width));
  }
});

test('yürünebilir ızgaranın her noktası bir bölgede', () => {
  const region = crawl.region[crawl.nearest(spawn.x, spawn.y, spawn.z)];
  for (let i = 0; i < crawl.count; i++) {
    if (crawl.region[i] !== region) continue;
    const p = { x: crawl.x[i], y: crawl.y[i], z: crawl.z[i] };
    assert.ok(zones.some((z) => contains(z.box, p)), JSON.stringify(p));
  }
});

test('eşya dağılımı, yüzeyler, saklanma yerleri ve katlar', () => {
  const counts = { 'key:kat1': 4, 'key:bodrum': 4, fuse: 9, film: 6, tag: 9, battery: 22, pills: 16 };
  const floors = { 'key:kat1': [0], 'key:bodrum': [1], fuse: [0, 1], film: [0, 1], tag: [0, 2, 3] };
  const boxes = levelColliders(level);
  for (const [kind, count] of Object.entries(counts)) {
    const items = itemSpots.filter((p) => p.kinds.includes(kind));
    assert.ok(items.length >= count, kind);
    for (const p of items) {
      if (floors[kind]) assert.ok(floors[kind].includes(Math.floor(p.y / 4)), p.id);
      assert.ok(boxes.some((b) => Math.abs(b.y1 - p.y) < 0.05 && p.x >= b.x0 && p.x <= b.x1
        && p.z >= b.z0 && p.z <= b.z1), p.id);
    }
  }
  assert.ok(hideSpots.length >= 32);
  assert.ok(rounds.length >= 12 && rounds.length <= 24);
  for (let storey = -2; storey <= 3; storey++) {
    assert.ok(hideSpots.filter((p) => p.enter.y === storey * 4).length >= 3);
    assert.ok(rounds.some((p) => p.y === storey * 4));
    for (const kind of ['pills', 'battery']) {
      assert.ok(itemSpots.some((p) => Math.floor(p.y / 4) === storey && p.kinds.includes(kind)));
    }
  }
  assert.deepEqual(stations.map((s) => s.type).sort(), ['chain', 'fusebox', 'generator', 'kasa', 'kunye', 'pano']);
  assert.equal(level.spawns.length, 4);
  assert.equal(level.props.filter((p) => p.zone === 'kogus' && p.type === 'bed').length, 3);
  assert.ok(level.signs.some((s) => s.text === '4 hasta'));
  assert.ok(level.solids.some((s) => s.material === 'water' && !s.collide && s.render));
  assert.ok(boxes.some((s) => s.material === 'water' && s.y1 === 4));
});

function aim(world, from, to) {
  const p = createPlayer(from);
  p.yaw = Math.atan2(p.x - to.x, p.z - to.z);
  p.pitch = Math.atan2(to.y - p.y - p.eye, Math.hypot(to.x - p.x, to.z - p.z));
  return findTarget(world, p)?.id;
}

// Masa üstü ayrı bir ızgara adasıdır. Oyuncunun basabildiği ve gerçek etkileşim
// ışınının hedefe ulaştığı bir düğüme kadar, aşamanın kilitleriyle yol ara.
function canUse(grid, world, target, cost) {
  const y = Math.floor(target.y / 4) * 4;
  for (let i = -6; i <= 6; i++) {
    for (let j = -6; j <= 6; j++) {
      const x = (Math.round(target.x * 4) + i) / 4;
      const z = (Math.round(target.z * 4) + j) / 4;
      if (grid.nearest(x, y, z, 0.02) < 0 || isBlocked(world.collision, x, y, z, PLAYER.radius, PLAYER.standHeight)) continue;
      const from = { x, y, z };
      if (aim(world, from, target) === target.id && grid.findPath(spawn, from, cost)) return true;
    }
  }
  return false;
}

test('ilerleme sırasıyla bütün adaylara yol ve engelsiz etkileşim var, kilitler atlanamıyor', () => {
  const stages = [
    [['key:kat1'], 'banko'],
    [['key:bodrum', 'fuse'], 'motor'],
    [['fusebox', 'generator'], 'laboratuvar'],
    [['film', 'pano', 'kasa'], 'limonluk'],
    [['tag', 'kunye', 'chain'], 'sundurma'],
    [['battery', 'pills'], null],
  ];
  for (let stage = 0; stage < stages.length; stage++) {
    const keys = all.slice(0, stage);
    const cost = doorCost(keys);
    const world = openWorld(keys);
    const [kinds, blocked] = stages[stage];
    const goals = [...itemSpots, ...stations].filter((p) => kinds.includes(p.type ?? p.kinds[0]));
    for (const p of goals) {
      const grid = ['kogus', 'siginak', 'keten'].includes(p.zone) ? crawl : nav;
      assert.ok(canUse(grid, world, p, cost), p.id);
    }
    if (blocked) {
      const goal = rounds.find((p) => p.id === 'visit-' + blocked) ?? { x: 0, y: 0, z: 1 };
      assert.equal(crawl.findPath(spawn, goal, cost), null, blocked);
    }
  }
});

test('doğuşlar, vizit sırası ve saklanma girişleri ulaşılabilir', () => {
  const world = openWorld(all);
  const cost = doorCost(all);
  let from = spawn;
  for (const p of [...level.spawns, level.entitySpawn, ...rounds, rounds[0]]) {
    assert.ok(nav.nearest(p.x, p.y, p.z, 0.2) >= 0);
    assert.ok(nav.findPath(from, p, cost), p.id);
    assert.ok(!isBlocked(world.collision, p.x, p.y, p.z, PLAYER.radius, 2), p.id);
    from = p;
  }
  for (const { id, zone, enter, inside, eye, yaw } of indoorSpots) {
    assert.ok(contains(area.get(zone).box, enter) && contains(area.get(zone).box, inside), id);
    assert.ok(!isBlocked(world.collision, enter.x, enter.y, enter.z, PLAYER.radius, PLAYER.standHeight), id);
    assert.ok((zone === 'kogus' ? crawl : nav).findPath(spawn, enter, cost), id);
    assert.equal(aim(world, enter, { ...inside, y: inside.y + eye }), id);
    assert.ok((inside.x - enter.x) * Math.sin(yaw) + (inside.z - enter.z) * Math.cos(yaw) > 0.7, id);
  }
});

test('gizli üç odaya yalnız çömelerek girilir', () => {
  for (const [x, y, z] of [[-5, 0, -17], [-11, -4, -15], [4, 4, -29]]) {
    const to = { x, y, z };
    assert.equal(nav.findPath(spawn, to, doorCost(all)), null);
    assert.ok(crawl.findPath(spawn, to, doorCost(all)));
  }
});

test('her katta gerçek bir engeli dolanan kesintisiz halka var', () => {
  const loops = [
    [-8, [-1.5, -16], [[-3, -14], [3.75, -14], [3.75, -21], [-3, -21]]],
    [-4, [3.5, -23], [[0, -29], [6, -29.75], [6.75, -21.5], [5.5, -15.5], [0, -15.5]]],
    [0, [3.5, -26], [[0, -24], [5.5, -24], [5.5, -29.5], [0, -29.5]]],
    [4, [-4, -26], [[0, -19], [-5, -19], [-7.5, -25], [-7.5, -29], [0, -29]]],
    [8, [4, -26], [[0, -29.75], [7, -29.75], [7, -24.75], [5.25, -18.75], [0, -18.75]]],
    [12, [0, -20.5], [[-4, -23.5], [4, -23.5], [4, -18], [-4, -18]]],
  ];
  for (const [y, [cx, cz], points] of loops) {
    assert.ok(isBlocked(nav.collision, cx, y, cz, 0.3, 2));
    let angle = 0;
    let from = { x: points.at(-1)[0], y, z: points.at(-1)[1] };
    for (const [x, z] of points) {
      const path = nav.findPath(from, { x, y, z }, doorCost(all));
      assert.ok(path && path.every((p) => p.y === y), String(y));
      for (const p of path) {
        const ax = from.x - cx;
        const az = from.z - cz;
        const bx = p.x - cx;
        const bz = p.z - cz;
        angle += Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
        from = p;
      }
    }
    assert.ok(Math.abs(Math.abs(angle) - 2 * Math.PI) < 0.01, String(y));
  }
});

test('eşyalar kapı eşiklerini, geçişi ve kanadın süpürdüğü alanı kapatmaz', () => {
  const world = openWorld(all);
  const boxes = levelColliders({ solids: [], props: level.props });
  for (const { def, closedBox, openBox } of world.doors.values()) {
    const sweep = {};
    for (const k of axes) {
      sweep[k + '0'] = Math.min(closedBox[k + '0'], openBox[k + '0']);
      sweep[k + '1'] = Math.max(closedBox[k + '1'], openBox[k + '1']);
    }
    for (const box of boxes) {
      assert.ok(!overlaps(closedBox, box), def.id);
      if (def.lock !== 'never') assert.ok(!overlaps(sweep, box), def.id + '/' + box.material);
    }
    const center = def.hinge + def.dir * def.width / 2;
    for (let d = -0.75; d <= 0.75; d += 0.125) {
      if (def.lock === 'never' && d * def.swing >= -0.3) continue;
      const x = def.axis === 'x' ? center : def.at + d;
      const z = def.axis === 'z' ? center : def.at + d;
      assert.ok(!isBlocked(world.collision, x, def.y, z, PLAYER.radius, 2), def.id);
    }
  }
});

test('kırık parapet terasa, yük kapağı morga indirir', () => {
  const { collision } = openWorld(all);
  for (const [x, y, z, yaw, zone] of [[6.7, 12, -19.5, -Math.PI / 2, 'teras'], [3.7, -4, -17.5, 0, 'soguk']]) {
    const p = createPlayer({ x, y, z });
    const input = { ...createInput(), yaw, moveZ: 1, buttons: BUTTON.SPRINT };
    for (let i = 0; i < 2 * TICK_RATE; i++) stepPlayer(p, input, TICK_DT, collision);
    assert.equal(p.y, y - 4);
    assert.ok(p.grounded && contains(area.get(zone).box, p), zone);
    assert.ok(nav.findPath(spawn, p, doorCost(all)));
  }
});

test('altı kata dağıtılmış 60 rastgele oyuncu 60 saniyede binadan ve bahçeden taşamaz', () => {
  let seed = 5351;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const { collision } = openWorld(all);
  const starts = [...rounds, ...hideSpots.map((s) => s.enter), ...level.spawns];
  for (let n = 0; n < 60; n++) {
    const p = createPlayer(starts[n % starts.length]);
    const input = createInput();
    let zone = zones.find((z) => contains(z.box, p));
    for (let i = 0; i < 60 * TICK_RATE; i++) {
      if (i % 35 === 0) {
        input.yaw += (random() - 0.5) * 3.2;
        input.moveZ = random() < 0.92 ? 1 : -1;
        input.moveX = random() * 2 - 1;
        input.buttons = random() < 0.65 ? BUTTON.SPRINT : random() < 0.5 ? BUTTON.CROUCH : 0;
      }
      stepPlayer(p, input, TICK_DT, collision);
      if (!contains(zone.box, p)) zone = zones.find((z) => contains(z.box, p));
      if (!zone || p.y < -8 || p.y > 12 || !(zone.outdoors || contains(level.bounds, p))) {
        assert.fail('Oyuncu ' + n + ', tik ' + i + ': ' + JSON.stringify(p));
      }
    }
  }
});

test('görüşü kapalı kapı keser, aralık kapı geçirir, arkadaki portal görünmez', () => {
  const view = new Visibility(level);
  const camera = new PerspectiveCamera(66, 1.6, 0.03, 80);
  camera.position.set(0, 1.62, -17.1);
  camera.lookAt(4, 1.62, -17.1);
  const result = view.update(camera, () => false);
  assert.deepEqual([...result], ['koridor']);
  assert.equal(view.update(camera, (id) => id === 'muayene' ? 0.01 : 0), result);
  assert.ok(result.has('muayene'));
  camera.lookAt(-4, 1.62, -17.1);
  assert.ok(!view.update(camera, () => true).has('muayene'));
  camera.position.set(-14, -2.6, -15);
  assert.ok(view.update(camera, () => false).has('siginak'));
});

test('ilk açıklığın dışında kalan ikinci portal ve karşı duvar elenir', () => {
  const view = new Visibility(level);
  const camera = new PerspectiveCamera(90, 1.7, 0.03, 80);
  camera.position.set(0, 1.6, -3);
  assert.ok(view.update(camera, () => true).has('kule'), 'koridorun dibi karşıdan görünür');
  camera.position.x = -6; // eğik bakış: koridor ağzından yalnız karşı duvar görünür
  const visible = view.update(camera, () => true);
  assert.ok(visible.has('koridor'));
  assert.ok(!visible.has('kogus'));
  assert.ok(!visible.has('kule'));
});

test('gerçek yüz bölmeleri ve modellerle üçgen ve aydınlatma bütçesi', (t) => {
  assert.ok(level.lamps.length <= 80);
  assert.ok(level.windows.length <= 48);
  const structure = new CollisionWorld(levelColliders(level, { props: false }));
  // Gömülü yüz elemesi gerçek çarpışma ile yapılır. Işık değerleri indeks sayısını etkilemez.
  const batch = new GeometryBatch({ structure, lamps() {}, occlusion: () => 1 }, () => 1);
  const counts = new Map(zones.map(({ id }) => [id, 0]));
  const add = (zone, n) => counts.set(zone, counts.get(zone) + n);
  for (const solid of level.solids) if (solid.render) batch.addSolid(solid);
  for (const { zone, geometry } of batch.build()) {
    add(zone, geometry.index.count / 3);
    geometry.dispose();
  }
  function model(type, p) {
    for (const part of modelParts(type, p)) {
      const { geometry, matrix } = partGeometry(part);
      assert.ok(matrix.elements.every(Number.isFinite));
      add(p.zone, geometry.index.count / 3);
      geometry.dispose();
    }
  }
  for (const p of level.props) model(p.type, p);
  for (const lamp of level.lamps) {
    if (!lamp.fixture) continue;
    model(lamp.fixture + 'Body', lamp);
    add(lamp.zone, lamp.fixture === 'bulb' ? 170 : 34);
  }
  // WorldView kapısı 19 kutu ve 4 ince çubuktan oluşur.
  for (const door of doors) add(door.zone, 19 * 12 + 4 * 28);
  for (const quad of [...level.signs, ...level.windows]) add(quad.zone, 2);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const [zone, peak] = [...counts].sort((a, b) => b[1] - a[1])[0];
  t.diagnostic('Toplam ' + total + ' üçgen, en yoğun bölge ' + zone + ' (' + peak + ')');
  assert.ok(total < 700000 && peak < 45000);
});

test('her saklanma yerinde konuşan yakındaki yaratığa yakalanır', () => {
  for (const spot of indoorSpots) {
    let found = false;
    let seed = 7;
    const random = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
    const room = new Room({ level, nav, random, emit: (to, type, data) => { found ||= type === 'entity' && data.type === 'drag-out'; } });
    room.start([0, 1].map((i) => ({ id: `p${i}`, name: '', color: i })));
    Object.assign(room.players.get('p0').body, spot.inside, { hidden: spot.id, eye: spot.eye });
    room.world.hideSpots.get(spot.id).user = 'p0';
    const start = openPlace(room.world.collision, spot.enter);
    assert.ok(start, `${spot.id}: önünde açık yer yok`);
    Object.assign(room.entity, start, { wakeAt: 0, rounds: [{ ...start, id: 'dur', name: '', wait: 60 }] });
    room.entity.director.rounds = room.entity.rounds;
    for (let t = 0; t < 14 / ROOM_DT && !found; t++) {
      room.speak('p0', 0.6);
      room.tick();
    }
    assert.ok(found, spot.id);
  }
});

/** Hedefi arada engel olmadan duyan, 2-4 m ötedeki en uzak düğüm. */
function openPlace(collision, to) {
  let best = null;
  for (let n = 0; n < nav.count; n++) {
    const from = { x: nav.x[n], y: nav.y[n], z: nav.z[n] };
    const [dx, dy, dz] = [to.x - from.x, to.y - from.y - 0.4, to.z - from.z];
    const d = Math.hypot(dx, dy, dz);
    if (nav.door[n] >= 0 || Math.abs(from.y - to.y) > 0.3 || d < 2 || d > 4.2 || d < (best?.d ?? 0)) continue;
    if (collision.raycast(from.x, from.y + 1.4, from.z, dx / d, dy / d, dz / d, d).box) continue;
    if (nav.findPath(from, to, () => 1)) best = { ...from, d };
  }
  return best && { x: best.x, y: best.y, z: best.z };
}
