import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TICK_DT } from '../shared/constants.js';
import { autopilot, createCar, LOGS, stepCar } from '../shared/intro/car.js';
import { GATE, HOUSE, onRoad, ROAD, roadBend } from '../shared/intro/land.js';
import { LOCK_SECONDS, lockScene } from '../shared/intro/lock.js';
import { createRoadWorld } from '../shared/intro/roadLevel.js';
import { ROUTES, STORY, STORY_SECONDS } from '../shared/intro/script.js';
import { isBlocked } from '../shared/collision.js';
import { BUTTON } from '../shared/player.js';
import { createWorld } from '../shared/world.js';
import { level, Party, remote, seeded, walker } from './party.js';

const SECTIONS = ROUTES.yol.sections;

test('araba kütüklere sürtmeden kendi gider, yoldan çıkmaz, sıkışmaz', () => {
  const car = createCar();
  let time = 0;
  while (car.z - GATE.z > 9) {
    stepCar(car, autopilot(car, 11), TICK_DT);
    time += TICK_DT;
    assert.equal(car.scrape, 0, `${(car.z - GATE.z).toFixed(1)} m`);
    assert.ok(time < 100);
  }
  // Rastgele sürüş: ne yapılırsa yapılsın araba yolda kalır ve gaz verince ilerler.
  const random = seeded(3);
  for (let n = 0; n < 12; n++) {
    const wild = createCar(120 + random() * 500);
    let input = { gas: 1, wheel: 0 };
    for (let i = 0; i < 60 * 25; i++) {
      if (i % 40 === 0) input = { gas: random() < 0.8 ? 1 : -1, wheel: random() * 2 - 1 };
      stepCar(wild, input, TICK_DT);
      assert.ok(Math.abs(wild.x - roadBend(wild.z)) <= ROAD.edge + 1e-9);
      assert.ok(Number.isFinite(wild.yaw + wild.speed));
    }
    const from = wild.z;
    for (let i = 0; i < 60 * 6; i++) stepCar(wild, { gas: 1, wheel: 0 }, TICK_DT);
    assert.ok(from - wild.z > 8, `sıkıştı: ${wild.z - GATE.z}`);
  }
  for (const { d } of LOGS) assert.ok(SECTIONS.some(({ until, auto }, i) => !auto && d > until && d < (SECTIONS[i - 1]?.until ?? 700)), `${d}. metredeki kütük sürülen kesimde`);
});

test('dört kişi baştan sona: hikâye, ev, araba, bahçe, kilit, maç', () => {
  const party = new Party(4);
  assert.equal(party.intro.chapter, 'hikaye');
  party.until(() => party.intro.chapter === 'ev', undefined, STORY_SECONDS + 1);
  assert.ok(STORY.at(-1).at < STORY_SECONDS - 3);

  const door = HOUSE.door;
  const seatSide = (i) => (i % 2 === 0 ? -1 : 1);
  const car = party.intro.car;
  const board = walker(party, (id) => {
    const i = party.ids.indexOf(id);
    const side = car.x + seatSide(i) * 1.35;
    const row = car.z + (i < 2 ? 0 : 1.05);
    const round = seatSide(i) < 0 ? [[car.x + 1.6, car.z + 3.4], [side - 0.3, car.z + 3.4]] : [];
    return [[8, door], [HOUSE.x0 + 0.75, door, 1.4], [HOUSE.x0 - 1.2, door], ...round, [side, row], [car.x + seatSide(i) * 0.3, row, 1.35]];
  }, (id, at) => (at === 1 && !party.intro.world.doors.get('ev-kapi').open) || at >= 6 - (seatSide(party.ids.indexOf(id)) > 0 ? 2 : 0));
  party.until(() => party.intro.chapter === 'yol', board, 60);
  assert.equal(new Set(party.intro.seats).size, 4);
  assert.ok(party.events.filter(([type, data]) => type === 'cue' && data.cue === 'car-door').length === 4);

  // Sürülen kesimlerde direksiyondaki yola bakarak sürer; öteki üç kişinin tuşları işlemez.
  const driver = party.intro.seats[0];
  const drove = new Set();
  const figures = [];
  party.until(() => party.intro.chapter === 'bahce', (id) => {
    const { car: now, section, auto, figure } = party.intro;
    if (figure.mode === 'still') figures.push(figure);
    if (id !== driver) return { moveZ: -1, moveX: 1 };
    if (!auto) drove.add(SECTIONS[section].id);
    const { gas, wheel } = autopilot(now, 10);
    return { moveZ: Math.sign(gas), moveX: Math.abs(wheel) > 0.25 ? Math.sign(wheel) : 0 };
  }, 160);
  assert.deepEqual([...drove], ['orman', 'sis']);
  assert.ok(figures.length > 20, 'farların önünde bir adam durmalı');

  const enter = walker(party, (id) => {
    const lane = (party.ids.indexOf(id) - 1.5) * 0.9;
    return [[0, GATE.z + 0.9, 1.3], [lane, 40], [5, 28], [5, 16], [lane * 0.4, 5], [0, 2, 1.2]];
  }, (id, at) => (at === 0 && !party.intro.gate) || at === 5);
  party.until(() => party.intro.chapter === 'kilit', enter, 90);
  const doors = party.room.world.doors;
  assert.ok(party.ids.every((id) => party.body(id).z < -3 && party.body(id).y === 0), 'herkes holün ortasında');

  let opened = false;
  party.until(() => party.intro === null, () => {
    opened ||= doors.get('kogus-ust').open;
    return { moveZ: 1 };
  }, LOCK_SECONDS + 1);
  assert.ok(opened, 'koğuş kapısından geçmeli');
  assert.equal(doors.get('kogus-ust').open, false);
  assert.equal(doors.get('kogus-ust').locked, true);
  assert.equal(doors.get('giris-sol').open, false);
  assert.equal(party.room.time, 0, 'maçın süresi şimdi başlar');
  party.tick();
  assert.ok(party.room.time > 0);
  assert.ok(party.room.players.get('p1').body.battery === 1);
});

test('atlamak için yarıdan fazlası gerekir; atlayan doğru yerde başlar', () => {
  const party = new Party(4);
  party.vote('p1', 'p2');
  assert.equal(party.intro.chapter, 'hikaye');
  assert.deepEqual([party.intro.snapshot().v, party.intro.snapshot().n], [2, 3]);
  party.vote('p1');
  assert.equal(party.intro.chapter, 'hikaye', 'bir kişi iki oy veremez');
  party.room.setAway('p4', true);
  party.vote('p3');
  assert.equal(party.intro.chapter, 'ev', 'kopan oyuncu sayılmaz');
  party.vote('p1', 'p2');
  assert.equal(party.intro.chapter, 'kilit');
  party.vote('p1', 'p2');
  assert.equal(party.intro, null);
  const world = createWorld(level);
  for (const { x, y, z } of party.room.bodies) {
    assert.ok(!isBlocked(world.collision, x, y + 0.05, z, 0.3, 1.7));
  }
});

test('ev ve bahçe yürünebilir, oyuncu dışarı taşamaz', () => {
  for (const chapter of ['ev', 'bahce']) {
    const party = new Party(4);
    party.toChapter('ev');
    if (chapter === 'bahce') {
      // Yolculuğu bekletmeden bahçeye: herkes oturur, araba kendi gider.
      party.intro.seats = [...party.ids];
      party.until(() => party.intro.chapter === 'bahce', undefined, 240);
      party.intro.gate = true;
    }
    const random = seeded(17);
    const plans = {};
    for (let i = 0; i < 20 * 25; i++) {
      party.tick((id) => {
        if (i % 25 === 0) plans[id] = { moveX: 0, moveZ: 1, yaw: random() * 7, buttons: random() < 0.6 ? BUTTON.SPRINT : 0 };
        return plans[id];
      });
      for (const { x, y, z } of party.room.bodies) {
        assert.ok(y > -0.3 && y < 2.2, `${chapter}: ${x} ${y} ${z}`);
        assert.ok(chapter === 'ev' ? z > 730 && z < 762 : z > 0 && z < GATE.z + 19, `${chapter}: ${x} ${y} ${z}`);
      }
    }
  }
});

test('sürücü bırakırsa araba kendi gider, sürücü çıkarsa yanındaki geçer', () => {
  const party = new Party(3);
  party.toChapter('ev');
  party.intro.seats = ['p2', 'p1', 'p3', null];
  party.until(() => party.intro.chapter === 'yol' && party.intro.section === 1, undefined, 40);
  assert.equal(party.intro.auto, false);
  party.tick();
  party.until(() => party.intro.auto, undefined, 20);
  party.tick((id) => (id === 'p2' ? { moveZ: 1 } : {}));
  assert.equal(party.intro.auto, false, 'gaza basınca direksiyon geri gelir');
  party.room.remove('p2');
  party.tick();
  assert.equal(party.intro.seats[0], 'p1');
  party.room.setAway('p1', true);
  party.tick();
  assert.equal(party.intro.seats[0], 'p3');
  party.until(() => party.intro.chapter === 'bahce', undefined, 200);
});

test('binmeyen arkadaş sonsuza kadar beklenmez', () => {
  const party = new Party(2);
  party.toChapter('ev');
  party.intro.seats[0] = 'p1';
  party.intro.firstSeat = party.intro.t;
  party.until(() => party.intro.chapter === 'yol', undefined, 45);
  assert.deepEqual(party.intro.seats.slice(0, 2), ['p1', 'p2']);
});

test('Başhekim holde duvardan geçmez, merdiveni çıkar', () => {
  const world = createWorld(level);
  for (const door of world.doors.values()) if (door.def.id === 'kogus-ust') door.collider.enabled = false;
  let top = 0;
  for (let t = 0; t < LOCK_SECONDS; t += 0.05) {
    const e = lockScene(t);
    if (!e) break;
    top = Math.max(top, e.y);
    assert.ok(!isBlocked(world.collision, e.x, e.y + 0.5, e.z, 0.2, 1.4), `${t.toFixed(2)}: ${e.x.toFixed(2)} ${e.y.toFixed(2)} ${e.z.toFixed(2)}`);
  }
  assert.equal(top, 4);
});

test('evin kapısı, koltuklar ve bahçe kapısı bölüme göre açılır', () => {
  const world = createRoadWorld();
  world.arrange({ chapter: 'ev', seats: [null, 'p1', null, null], gate: false });
  assert.deepEqual([...world.stations.keys()], ['koltuk-0', 'koltuk-2', 'koltuk-3']);
  world.arrange({ chapter: 'bahce', seats: [], gate: true });
  assert.deepEqual([...world.stations.keys()], ['giris']);
  assert.ok(onRoad(9).z > GATE.z);
});

test('gecikmeli ağda araba iki ekranda da akıcı, sürücününki anında döner', () => {
  const { room, sessions, frame } = remote(2, 0.07, 0.15);
  room.intro.seats = ['p1', 'p2', null, null];
  room.intro.chapter = 'ev';
  room.intro.firstSeat = 0;
  let jump = 0;
  const last = [];
  let driven = 0;
  let apart = 0;
  for (let i = 0; i < 60 * 60 && room.intro?.chapter !== 'bahce'; i++) {
    frame(TICK_DT, (session, n) => {
      if (n !== 0 || !session.intro?.driving) return {};
      driven += 1;
      const { gas, wheel } = autopilot(session.intro.car, 9);
      return { moveZ: Math.sign(gas), moveX: Math.abs(wheel) > 0.25 ? Math.sign(wheel) : 0 };
    });
    sessions.forEach(({ intro }, n) => {
      const { pose } = intro;
      if (!pose || intro.chapter !== 'yol') return;
      if (last[n]) jump = Math.max(jump, Math.hypot(pose.x - last[n].x, pose.z - last[n].z));
      last[n] = pose;
    });
    if (sessions[0].intro.pose && sessions[1].intro.pose) apart = Math.max(apart, Math.abs(sessions[0].intro.pose.z - sessions[1].intro.pose.z));
  }
  assert.ok(driven > 60 * 10, `sürülen kare: ${driven}`);
  assert.ok(jump < 0.42, `bir karede sıçrama: ${jump.toFixed(2)} m`);
  assert.ok(apart < 6, `ekranlar arası fark: ${apart.toFixed(1)} m`);
  const seat = sessions[1].player;
  assert.ok(seat.seated && Math.hypot(seat.x - sessions[1].intro.pose.x, seat.z - sessions[1].intro.pose.z) < 1);
  assert.ok(sessions[0].others[0].pose.seated, 'yanındaki koltukta görünür');
});

test('bölüm değişince oyuncu ışınlanır, maça dönülünce hastane gelir', () => {
  const { room, sessions, frame, cut } = remote(2, 0.05);
  const chapters = [];
  const run = (seconds, buttons = 0) => {
    for (let i = 0; i < seconds * 60; i++) {
      frame(TICK_DT, () => ({ buttons: i < 6 ? buttons : 0, yaw: 1 }));
      for (const [type, data] of sessions[0].drain()) if (type === 'chapter') chapters.push(data.chapter);
    }
  };
  run(0.5);
  run(0.5, BUTTON.SKIP);
  assert.ok(sessions[0].place.doors.has('ev-kapi'));
  assert.ok(sessions[0].player.z > 740);
  run(0.5, BUTTON.SKIP);
  assert.ok(sessions[0].place.doors.has('kogus-ust'));
  assert.ok(sessions[0].player.z < 0);
  // Ortada bağlanan da aynı sahneyi görür.
  cut();
  room.setAway('p2', false);
  sessions[1].resync(JSON.parse(JSON.stringify({ you: 'p2', state: room.fullState() })));
  assert.equal(sessions[1].intro.chapter, 'kilit');
  run(0.5, BUTTON.SKIP);
  assert.equal(sessions[0].intro, null);
  assert.deepEqual(chapters, ['ev', 'kilit', null]);
  assert.equal(sessions[0].target(), null);
});
