import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PLAYER, TICK_DT } from '../shared/constants.js';
import { Director } from '../shared/game/director.js';
import { Entity } from '../shared/game/entity.js';
import { distance, listen, sight } from '../shared/game/senses.js';
import { buildKabul } from '../shared/level/kabul.js';
import { NavGrid } from '../shared/nav.js';
import { BUTTON, createInput, createPlayer, stepPlayer } from '../shared/player.js';
import { createWorld, setDoor } from '../shared/world.js';

const DT = 1 / 20;
const pos = (x, z, y = 0) => ({ x, y, z });
const spawn = { ...pos(0, -2), yaw: 0 };
const rounds = [pos(0, -10), pos(4, -17), pos(0, -25), pos(-2, -10, 4), pos(-3, -4)]
  .map((p, i) => ({ ...p, id: String(i), name: String(i), wait: 2 }));
const spot = {
  id: 'screen', type: 'perde', zone: 'hol', enter: pos(0, -6), inside: pos(-0.6, -6), yaw: 0, eye: 1.1,
};
const level = { ...buildKabul(), rounds, hideSpots: [spot], entitySpawn: spawn };
const nav = new NavGrid(level);

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function player(at, extra = {}) {
  return { ...createPlayer(at), id: 'a', speed: 0, sanity: 1, ...extra };
}

function game(players = [], { seed = 1, start = spawn, stops = rounds, time = 110, grid = nav } = {}) {
  const map = { ...level, entitySpawn: start, rounds: stops };
  const world = createWorld(map);
  const entity = new Entity({ level: map, collision: world.collision, nav: grid, random: seeded(seed) });
  const view = { time, stage: 1, power: false, doors: world.doors, players };
  function tick() {
    view.time += DT;
    return entity.step(DT, view);
  }
  function run(seconds, until) {
    const events = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      events.push(...tick());
      if (until && entity.snapshot().mode === until) break;
    }
    return events;
  }
  return { entity, view, world, tick, run, state: () => entity.snapshot() };
}

const has = (events, type) => events.some((e) => e.type === type);

test('ilk zil 75–110 sn içinde çalar, yalnız çok yakın yüksek ses uykuyu kısaltır', () => {
  function wake(radius, z = -3) {
    const g = game([], { time: 0 });
    if (radius) g.entity.hear({ ...pos(0, z), radius, kind: 'step' });
    assert.equal(g.state().mode, 'dormant');
    const events = g.run(111, 'patrol');
    assert.deepEqual(events, [{ type: 'bell' }]);
    return g.view.time;
  }
  const normal = wake();
  assert.ok(normal >= 75 && normal <= 110);
  assert.equal(normal, wake(3));
  assert.equal(normal, wake(20, -10));
  assert.ok(wake(20) < normal);
  const g = game([], { time: 0 });
  g.view.stage = 2;
  assert.ok(has(g.tick(), 'bell'));
});

test('vizit sırası, durakta bakınma, uzaklaşma ve ikinci zil', () => {
  const stops = [{ ...pos(0, -4), wait: 2 }, { ...pos(0, -8), wait: 1 }];
  const g = game([], { stops });
  assert.ok(has(g.tick(), 'bell'));
  assert.equal(g.state().speed, 1.25);
  g.run(1.55);
  assert.ok(distance(g.state(), stops[0]) < 1e-6);
  const yaw = g.state().yaw;
  g.run(1.9);
  assert.notEqual(g.state().yaw, yaw);
  assert.ok(distance(g.state(), stops[0]) < 1e-6);
  g.run(6, 'retreat');
  assert.equal(g.state().mode, 'retreat');
  assert.ok(distance(g.state(), stops[1]) < 1e-6);
  const t = g.view.time;
  assert.ok(has(g.run(51, 'patrol'), 'bell'));
  assert.ok(g.view.time - t >= 25 && g.view.time - t <= 50.01);
  assert.equal(g.state().round, 2);
  assert.ok(distance(g.state(), stops[0]) < 1e-6);
});

test('110° koni, duvar, karanlık, elektrik, çömelme, fener ve iki ışın', () => {
  const { collision } = createWorld(level);
  const see = (at, extra, power = false) => sight(collision, spawn, player(at, extra), power);
  assert.equal(see(pos(0, -1)), 0);
  assert.ok(see(pos(-2.8, -4)) > 0);
  assert.equal(see(pos(-3, -4)), 0);
  assert.ok(see(pos(0, -9)) > 0);
  assert.equal(see(pos(0, -9.01)), 0);
  assert.ok(see(pos(0, -15), {}, true) > 0);
  assert.equal(see(pos(0, -15.1), {}, true), 0);
  assert.ok(see(pos(0, -5.8), { crouched: true }) > 0);
  assert.equal(see(pos(0, -5.9), { crouched: true }), 0);
  assert.equal(see(pos(0, -10), { crouched: true }, true), 0);
  assert.ok(see(pos(0, -18), { flashlightOn: true }) > 0);
  assert.equal(see(pos(0, -18.1), { flashlightOn: true }), 0);
  assert.equal(see(pos(0, -17), { flashlightOn: true, yaw: Math.PI }), Infinity);
  assert.ok(Number.isFinite(see(pos(0, -17), { flashlightOn: true, yaw: Math.PI, pitch: 1 })));
  assert.equal(sight(collision, { ...pos(0, -15), yaw: -Math.PI / 2 }, player(pos(3, -15)), true), 0);
  collision.add({ x0: -1, x1: 1, y0: 1.55, y1: 2, z0: -4, z1: -3.9 });
  assert.ok(see(pos(0, -6)) > 0);
  collision.add({ x0: -1, x1: 1, y0: 0, y1: 1.55, z0: -4, z1: -3.9 });
  assert.equal(see(pos(0, -6)), 0);
});

test('farkındalık yakında hızlı dolar, doğrudan fener anında ele verir', () => {
  function delay(z, extra) {
    const g = game([player(pos(0, z), extra)]);
    const events = g.run(2, 'hunt');
    assert.ok(has(events, 'spotted'));
    return g.view.time - 110;
  }
  assert.ok(delay(-4) > DT);
  assert.ok(delay(-8) > delay(-4));
  assert.ok(delay(-16, { flashlightOn: true, yaw: Math.PI }) <= DT);
  for (const status of ['down', 'dead', 'escaped']) {
    const g = game([player(pos(0, -4), { status })]);
    g.entity.hear({ ...pos(0, -4), kind: 'step', radius: 12, playerId: 'a' });
    assert.deepEqual(g.run(1), [{ type: 'bell' }]);
    assert.equal(g.state().targetId, null);
  }
});

test('duvar, kapı ve kat sesi zayıflatır, uzak sesin yönü daha belirsizdir', () => {
  const world = createWorld(level);
  const hear = (a, b, radius) => listen(world.collision, a, { ...b, radius, kind: 'step' }, seeded(9));
  assert.equal(hear(pos(0, -15), pos(3, -15), 7), null);
  assert.ok(hear(pos(0, -15), pos(3, -15), 10));
  assert.equal(hear(pos(0, -17), pos(3, -17), 4), null);
  assert.ok(hear(pos(0, -17), pos(3, -17), 6));
  setDoor(world, 'muayene', true);
  assert.ok(hear(pos(0, -17), pos(3, -17), 4));
  assert.equal(hear(spawn, pos(0, -2, 4), 8), null);
  assert.ok(hear(spawn, pos(0, -2, 4), 10));
  const error = (z) => distance(pos(0, z), hear(spawn, pos(0, z), 10));
  assert.ok(error(-9) > error(-4) && error(-4) > 0);
});

test('soruşturma, çevre araması ve vizite dönüş', () => {
  const g = game();
  g.entity.hear({ ...pos(0, -6), radius: 6, kind: 'step' });
  g.tick();
  assert.equal(g.state().mode, 'investigate');
  assert.equal(g.state().speed, 1.9);
  g.run(4, 'search');
  assert.equal(g.state().mode, 'search');
  assert.ok(distance(g.state(), spot.enter) < 1);
  assert.ok(has(g.run(30, 'patrol'), 'search-spot'));
  assert.equal(g.state().mode, 'patrol');
});

/** Oyuncu saniyede iki buçuk kez duyulan kesintisiz bir konuşma yapar. */
function chat(g, p, seconds, { radius = 9, until } = {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    if (i % 8 === 0) g.entity.hear({ x: p.x, y: p.y, z: p.z, radius, kind: 'speech', playerId: p.id });
    events.push(...g.tick());
    if (until && has(events, until)) break;
  }
  return events;
}

test('konuşanın yanına gelir, uzaktaki ve yerdeki oyuncunun sesine gelmez', () => {
  const p = player(pos(0, -8), { crouched: true });
  const g = game([p], { start: { ...spawn, yaw: Math.PI } }); // sırtı dönük, görmüyor
  const events = chat(g, p, 0.2);
  assert.equal(g.state().mode, 'investigate');
  assert.ok(events.some((e) => e.type === 'heard' && e.playerId === p.id));
  assert.ok(events.some((e) => e.type === 'voice' && e.kind === 'mutter'));

  for (const [at, extra] of [[pos(0, -14), {}], [pos(0, -8), { status: 'down' }]]) {
    const quiet = player(at, { crouched: true, ...extra });
    const other = game([quiet], { start: { ...spawn, yaw: Math.PI } });
    assert.ok(!has(chat(other, quiet, 0.4), 'heard'));
    assert.equal(other.state().mode, 'patrol');
  }
});

test('saklanırken yanında konuşan her seferinde bulunur, susan çoğu zaman bulunmaz', () => {
  let silent = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const p = player(spot.inside, { hidden: spot.id });
    const g = game([p], { seed });
    g.tick();
    assert.ok(has(chat(g, p, 12, { until: 'drag-out' }), 'drag-out'), `tohum ${seed}`);

    const q = player(spot.inside, { hidden: spot.id });
    const still = game([q], { seed });
    still.tick();
    still.entity.hear({ ...spot.enter, radius: 9, kind: 'step' });
    if (has(still.run(12), 'drag-out')) silent++;
  }
  assert.ok(silent < 12, `susanlardan ${silent} kişi bulundu`);
});

test('avdan saklanıp konuşmaya devam eden dolapta bulunur', () => {
  const p = player(pos(0, -6), { yaw: Math.PI, flashlightOn: true });
  const g = game([p]);
  g.run(1, 'hunt');
  Object.assign(p, pos(0, -20), { flashlightOn: false });
  g.run(1);
  Object.assign(p, spot.inside, { hidden: spot.id });
  assert.ok(has(chat(g, p, 15, { until: 'drag-out' }), 'drag-out'));
});

test('görülen girişte saklanan oyuncu yalnız yakından çıkarılır', () => {
  const p = player(spot.enter);
  const g = game([p]);
  g.run(2, 'hunt');
  Object.assign(p, spot.inside, { hidden: spot.id });
  assert.ok(!has(g.tick(), 'drag-out'));
  assert.equal(g.state().mode, 'search');
  const events = g.run(4, 'hunt');
  assert.deepEqual(events.slice(0, 2), [
    { type: 'search-spot', id: spot.id }, { type: 'drag-out', playerId: p.id },
  ]);
  assert.ok(distance(g.state(), spot.enter) <= 1.2);
  assert.ok(distance(g.state(), p) <= 1.2);
  assert.equal(p.hidden, spot.id);
});

test('görülmeden girilince her kontrol yakalamaz, aynı yer sık kullanıldıkça risk artar', () => {
  function catches(repeats) {
    let count = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const p = player(spot.inside, { hidden: spot.id, flashlightOn: true });
      const g = game([p], { time: 0, seed });
      for (let i = 0; i < repeats; i++) {
        p.hidden = i % 2 ? null : spot.id;
        g.tick();
      }
      g.view.time = 110;
      assert.deepEqual(g.tick(), [{ type: 'bell' }]);
      g.entity.hear({ ...spot.enter, radius: 8, kind: 'step' });
      const events = g.run(4);
      assert.ok(has(events, 'search-spot'));
      if (has(events, 'drag-out')) count++;
    }
    return count;
  }
  const first = catches(1);
  assert.ok(first > 0 && first < 12);
  assert.ok(catches(9) > first + 15);
});

test('avda önce son konumu sonra hareket yönünü arar, takımda 6–9 sn, yalnızda 3,5–6,5 sn sonra izi kaybeder', () => {
  for (const [others, least] of [[[player(pos(0, -29), { id: 'uzak', hidden: 'dolap' })], 6], [[], 3.5]]) {
    const p = player(pos(0, -6), { yaw: Math.PI, flashlightOn: true });
    const g = game([p, ...others]);
    g.tick();
    assert.equal(g.state().mode, 'hunt');
    for (let i = 0; i < 10; i++) {
      p.z -= 0.1;
      g.tick();
    }
    Object.assign(p, pos(0, -29), { flashlightOn: false });
    const t = g.view.time;
    g.run(3);
    assert.ok(Math.abs(g.state().z + 10) < 0.3);
    const events = g.run(7, 'search');
    assert.deepEqual(events[0], { type: 'lost', playerId: p.id });
    assert.ok(g.view.time - t >= least && g.view.time - t <= least + 3.01);
    assert.equal(g.state().targetId, null);
  }
});

test('kapıyı oda açar, eşikte vizitte 0,7 sn, avda 0,35 sn bekler', () => {
  const start = { ...pos(0, -17), yaw: -Math.PI / 2 };
  const stop = { ...pos(5, -17), wait: 1 };
  for (const hunt of [false, true]) {
    const players = hunt ? [player(stop, { flashlightOn: true, yaw: Math.PI / 2 })] : [];
    const g = game(players, { start, stops: [stop] });
    if (hunt) {
      setDoor(g.world, 'muayene', true);
      assert.ok(has(g.tick(), 'spotted'));
      setDoor(g.world, 'muayene', false);
    }
    let event;
    for (let i = 0; i < 40 && !event; i++) event = g.tick().find((e) => e.type === 'door');
    assert.deepEqual(event, { type: 'door', id: 'muayene', open: true });
    const threshold = g.state();
    assert.ok(threshold.x > 0.7 && threshold.x < 1.35);
    assert.equal(g.world.doors.get(event.id).open, false);
    setDoor(g.world, event.id, true);
    g.run((hunt ? 0.35 : 0.7) - DT);
    assert.equal(distance(threshold, g.state()), 0);
    g.tick();
    assert.ok(g.state().x > threshold.x);
    g.run(3);
    assert.ok(g.state().x > 3);
  }
});

test('yol üzerindeki kapı kilitlenince yol geçersizleşir ve sonraki durağa gidilir', () => {
  const start = { ...pos(0, -17), yaw: -Math.PI / 2 };
  const stops = [{ ...pos(5, -17), wait: 1 }, { ...pos(0, -21), wait: 2 }];
  const g = game([], { start, stops });
  g.tick();
  assert.ok(g.state().x > 0);
  const door = g.view.doors.get('muayene');
  g.view.doors.set('muayene', { def: { ...door.def, lock: 'never' }, open: false });
  const events = g.run(5);
  assert.ok(!has(events, 'door'));
  assert.ok(distance(g.state(), stops[1]) < 0.1);
});

test('oda kapıyı açmadığında eşikte bekleyip durmaz', () => {
  const start = { ...pos(0, -17), yaw: -Math.PI / 2 };
  const stops = [{ ...pos(5, -17), wait: 1 }, { ...pos(0, -21), wait: 2 }];
  const g = game([], { start, stops });
  const events = g.run(6);
  assert.equal(events.filter((e) => e.type === 'door').length, 1);
  assert.ok(distance(g.state(), stops[1]) < 0.1);
});

test('kilit açıldığında bekleyen görev sesine döner', () => {
  const g = game([], { start: pos(0, -17) });
  g.view.doors.get('muayene').locked = true;
  g.entity.hear({ ...pos(5, -17), radius: 1, kind: 'generator' });
  assert.ok(!has(g.tick(), 'door'));
  g.view.doors.get('muayene').locked = false;
  assert.ok(has(g.run(1.5), 'door'));
  setDoor(g.world, 'muayene', true);
  g.run(5, 'search');
  assert.ok(distance(g.state(), pos(5, -17)) < 1);
});

test('yolu olmayan hedef aynı yerde yeniden av başlatmaz, yere inince izlenebilir', () => {
  const p = player(pos(0, -6, 1.3), { flashlightOn: true, yaw: Math.PI, pitch: -0.3 });
  const g = game([p]);
  assert.equal(nav.nearest(p.x, p.y, p.z), -1);
  const events = g.run(0.3);
  assert.equal(events.filter((e) => e.type === 'spotted').length, 1);
  assert.equal(g.state().mode, 'search');
  p.y = 0;
  p.pitch = 0;
  assert.ok(has(g.tick(), 'spotted'));
});

function windup() {
  const p = player(pos(0, -2.9), { yaw: Math.PI, flashlightOn: true });
  const g = game([p]);
  const events = g.run(1, 'attack');
  assert.equal(g.state().mode, 'attack');
  assert.ok(!has(events, 'attack'));
  return { ...g, p };
}

test('hazırlık 0,55 sn, tek vuruş, 2 sn toparlanma; yalnız oyuncuya 20–25 sn geri çekilme', () => {
  const g = windup();
  assert.deepEqual(g.run(0.5), []);
  assert.deepEqual(g.tick(), [{ type: 'attack', playerId: g.p.id }]);
  g.p.status = 'hurt';
  assert.deepEqual(g.run(1.95), []);
  assert.equal(g.state().mode, 'attack');
  g.tick();
  assert.equal(g.state().mode, 'retreat');
  const t = g.view.time;
  g.run(26, 'patrol');
  assert.ok(g.view.time - t >= 20 && g.view.time - t <= 25.01);
});

test('vuruş anında mesafe, kat, engel ve sağlık yeniden sınanır', () => {
  for (const change of [{ z: -3.11 }, { y: 0.7, z: -2.3 }, { status: 'down' }, { status: 'escaped' }]) {
    const g = windup();
    Object.assign(g.p, change);
    assert.ok(!has(g.run(0.55), 'attack'));
    if (change.status) assert.equal(g.state().targetId, null);
  }
  const g = windup();
  g.world.collision.add({ x0: -1, x1: 1, z0: -2.5, z1: -2.4, y0: 0, y1: 2 });
  assert.ok(!has(g.run(0.55), 'attack'));
});

test('jeneratör ve zincir sesleri vuruşta dahi kaybolmaz, menzil dışından sırayla araştırılır', () => {
  const g = windup();
  g.entity.hear({ ...pos(0, -23), radius: 1, kind: 'generator' });
  g.entity.hear({ ...pos(0, -8), radius: 1, kind: 'chain' });
  g.run(1);
  g.p.status = 'down';
  for (const z of [-23, -8]) {
    g.run(28, 'investigate');
    assert.equal(g.state().mode, 'investigate');
    g.run(25, 'search');
    assert.ok(distance(g.state(), pos(0, z)) < 1);
  }
});

test('yönetmen aynı oyuncuyu kayırmaz, sakinlikte yaklaşır, üst üste avlarda uzaklaşır', () => {
  const d = new Director(rounds, seeded(1));
  const a = player(pos(0, -24));
  const b = player(pos(0, -25), { id: 'b' });
  const e = { ...spawn, mode: 'patrol' };
  d.step(1, e, [a, b]);
  assert.equal(d.detour(e), null);
  d.step(50, e, [a, b]);
  assert.equal(d.detour(e), rounds[2]);
  d.pursue(a.id);
  assert.equal(d.choose(e, [a, b]), b);
  d.step(6, { ...e, mode: 'hunt' }, [a, b]);
  d.pursue(b.id);
  assert.ok(d.needsRest);
  assert.ok(distance(d.retreat(e)[0], a) > 15);
  d.step(1, e, [a]);
  assert.ok(d.hit() >= 20);
});

test('25 metrede koşan uzaklaşır, yürüyen yakalanır, saniyede en çok dört yol hesaplanır', () => {
  for (const gait of ['sprint', 'walk', 'dodge']) {
    const p = player(pos(0, -5), { yaw: Math.PI, flashlightOn: true });
    const calls = [];
    let frame = 0;
    const grid = {
      findPath(...args) {
        calls.push(frame);
        return nav.findPath(...args);
      },
    };
    const g = game([p], { grid });
    g.view.stage = gait === 'walk' ? 1 : 5;
    g.view.power = true;
    assert.ok(has(g.tick(), 'spotted'));
    const input = { ...createInput(), moveZ: 1, buttons: gait === 'sprint' ? BUTTON.SPRINT : 0 };
    const gap = distance(g.state(), p);
    let hit = false;
    let windup = 0;
    for (; frame < 240 && p.z > -30; frame++) {
      // Yatağın sağından, tekerlekli sandalyenin solundan geç.
      const aim = p.z > -17 ? pos(0.5, -18) : pos(-0.5, -31);
      input.yaw = Math.atan2(p.x - aim.x, p.z - aim.z);
      if (g.state().mode === 'attack') {
        windup++;
        if (gait === 'dodge') input.buttons = BUTTON.SPRINT;
      }
      for (let k = 0; k < 3; k++) stepPlayer(p, input, TICK_DT, g.world.collision);
      hit = has(g.tick(), 'attack');
      if (hit || windup === 11) break;
    }
    if (gait === 'sprint') {
      assert.ok(p.z <= -30);
      assert.ok(distance(g.state(), p) > gap);
      assert.equal(g.state().mode, 'hunt');
    } else if (gait === 'walk') {
      assert.ok(hit);
      assert.ok(distance(g.state(), p) <= 1.1);
    } else {
      assert.equal(windup, 11);
      assert.ok(!hit);
      assert.equal(g.state().mode, 'hunt');
    }
    for (let i = 1; i < calls.length; i++) assert.ok(calls[i] - calls[i - 1] >= 5);
  }
});

test('aynı tohum aynı olayları ve konumları üretir', () => {
  function trace(seed) {
    const g = game([], { seed, time: 0 });
    const result = [];
    for (let i = 0; i < 3600; i++) {
      if (i === 2250) g.entity.hear({ ...spot.enter, kind: 'chain', radius: 10 });
      const events = g.tick();
      if (events.length || i % 20 === 0) result.push([i, events, g.state()]);
      for (const e of events) if (e.type === 'door') setDoor(g.world, e.id, e.open);
    }
    return result;
  }
  assert.deepEqual(trace(33), trace(33));
  assert.notDeepEqual(trace(33), trace(34));
});

test('200 tohum × 20 dakika, yol ve merdivende adım sınırı, takılma ve süre', (t) => {
  const frames = 1200 / DT;
  let ms = 0;
  let hunts = 0;
  let hits = 0;
  let upstairs = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const random = seeded(seed + 1701);
    const p = player(spot.inside, { hidden: spot.id });
    const others = [player(rounds[3], { id: 'b' }), player(spot.inside, { id: 'c', hidden: spot.id }),
      player(rounds[1], { id: 'd', crouched: true })];
    const g = game([p], { seed, time: 0 });
    const { view, world, entity } = g;
    let last = g.state();
    let still = 0;
    let lastPath = -5;
    let direction = 1;
    let stride = 0;
    for (let i = 0; i < frames; i++) {
      view.time = (i + 1) * DT;
      view.stage = 1 + Math.floor(5 * i / frames);
      view.power = view.stage >= 4;
      if (i % 100 === 0) {
        p.flashlightOn = random() < 0.4;
        p.sprinting = random() < 0.2;
        p.speed = p.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
        if (random() < 0.2) setDoor(world, 'muayene', false, [last]);
      }
      // Önce saklanıp vizit düzenini izle, ardından koridorda ekiple karşılaş.
      if (i === 5400) {
        Object.assign(p, spot.enter, { hidden: null });
        view.players.push(...others.slice(0, seed % 4));
      }
      if (!p.hidden && p.status !== 'down') {
        if (p.z <= -24) direction = -1;
        if (p.z >= -5) direction = 1;
        p.yaw = direction > 0 ? 0 : Math.PI;
        p.x = Math.min(0.5, p.x + DT);
        p.z -= direction * p.speed * DT;
        stride += p.speed * DT;
      }
      if (stride >= 0.78) {
        stride -= 0.78;
        entity.hear({ x: p.x, y: p.y, z: p.z, kind: 'step', playerId: p.id, radius: p.sprinting ? 13 : 6 });
      }
      if (i === 13500 || i === 21000) {
        entity.hear({ ...p, kind: i === 13500 ? 'generator' : 'chain', radius: 30, playerId: p.id });
      }
      const searches = nav.search;
      const start = performance.now();
      const events = entity.step(DT, view);
      ms += performance.now() - start;
      const s = g.state();
      if (searches !== nav.search) {
        assert.ok(i - lastPath >= 5 && nav.search === searches + 1);
        lastPath = i;
      }
      for (const e of events) {
        if (e.type === 'door') setDoor(world, e.id, e.open);
        if (e.type === 'spotted') hunts++;
        if (e.type === 'drag-out') Object.assign(view.players.find((b) => b.id === e.playerId), spot.enter, { hidden: null });
        if (e.type === 'attack') {
          hits++;
          const b = view.players.find((b) => b.id === e.playerId);
          b.status = b.status === 'hurt' ? 'down' : 'hurt';
        }
      }
      if (i % 2100 === 0 && p.status === 'down') p.status = 'hurt';
      const step = distance(last, s);
      const max = 3.7 * (1 + 0.015 * (view.stage - 1));
      if (!(step <= s.speed * DT + 1e-7 && s.speed <= max + 1e-7 && Math.abs(s.yaw - last.yaw) <= 5.5 * DT + 1e-7)) {
        assert.fail(`tohum ${seed}, adım ${i}, hareket ${step}, hız ${s.speed}, yön ${s.yaw}`);
      }
      if (s.y >= 3.99 && last.y < 3.99) upstairs++;
      still = step < 1e-6 && s.mode !== 'dormant' && s.mode === last.mode ? still + DT : 0;
      if (still > (s.mode === 'retreat' ? 50 : 10)) assert.fail(`tohum ${seed}, adım ${i}, takıldı: ${JSON.stringify(s)}`);
      last = s;
    }
    assert.ok(last.round > 1, `tohum ${seed}, vizit yenilenmedi`);
  }
  const average = ms / (frames * 200);
  t.diagnostic(`${average.toFixed(5)} ms/adım, ${hunts} av, ${hits} isabet, ${upstairs} galeriye çıkış`);
  assert.ok(average < 0.3);
  assert.ok(hunts > 200 && hits > 200 && upstairs > 200);
});
