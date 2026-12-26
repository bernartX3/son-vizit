import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { PLAYER, TICK_RATE } from '../shared/constants.js';
import { WORK_SECONDS } from '../shared/game/objectives.js';
import { LOUD } from '../shared/voice.js';
import { OWN_FIELDS, Room, ROOM_DT, speechRadius } from '../shared/game/room.js';
import { sanityRate } from '../shared/game/sanity.js';
import { NavGrid } from '../shared/nav.js';
import { BUTTON, STATUS } from '../shared/player.js';
import { buildMini, DOOR_X } from './miniLevel.js';

const level = buildMini();
const nav = new NavGrid(level);
const { INTERACT, SPRINT, PILL } = BUTTON;

let events;
let room;

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function open(count, { quiet = true } = {}) {
  events = [];
  room = new Room({ level, nav, random: seeded(7), emit: (to, type, data) => events.push({ ...data, to, type, data }) });
  room.start(Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Oyuncu ${i}`, color: i })));
  // Kural testlerinde yaratık uyusun; olaylarını kendimiz veririz.
  if (quiet) room.entity.step = () => [];
}

const body = (id = 'p0') => room.players.get(id).body;
const seen = (type) => events.filter((e) => e.type === type);

/** Oyuncu(lar) süre boyunca aynı girdiyi verir. */
function play(seconds, inputs = {}) {
  for (let t = 0; t < Math.round(seconds / ROOM_DT); t++) {
    for (const [id, { move = 0, buttons = 0 }] of Object.entries(inputs)) {
      const p = room.players.get(id);
      const seq = (p.queue.at(-1)?.seq ?? p.ack) + 1;
      room.input(id, { s: seq, i: Array(3).fill([0, move, p.body.yaw, p.body.pitch, buttons]) });
    }
    room.tick();
  }
}

/** Hedefin önüne koyup ona baktırır. */
function face(id, target, from) {
  const p = body(id);
  Object.assign(p, from, { vx: 0, vy: 0, vz: 0, y: 0 });
  const dx = target.x - p.x;
  const dy = target.y - (p.y + p.eye);
  const dz = target.z - p.z;
  p.yaw = Math.atan2(-dx, -dz);
  p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function press(id = 'p0', buttons = INTERACT) {
  play(ROOM_DT, { [id]: {} });
  play(ROOM_DT, { [id]: { buttons } });
  play(ROOM_DT, { [id]: {} });
}

function faceDoor(id, player = 'p0') {
  const x = DOOR_X[id] + 0.5;
  face(player, { x, y: 1.1, z: 0 }, { x, z: 1.2 });
}

function takeAll(kind) {
  for (const { def, taken } of [...room.world.items.values()]) {
    if (def.kind !== kind || taken) continue;
    face('p0', def, { x: def.x, z: def.z - 0.9 });
    press();
  }
}

function strike(id) {
  const real = room.entity.step;
  room.entity.step = () => [{ type: 'attack', playerId: id }];
  room.tick();
  room.entity.step = real;
}

describe('konuşma', () => {
  beforeEach(() => open(2));

  const heard = () => {
    const list = [];
    room.entity.hear = (noise) => list.push(noise);
    return list;
  };

  test('kısık ses hiç duyulmaz, sınırı geçen ses odalar ötesine, bağırış daha uzağa gider', () => {
    for (const quiet of [0, 0.2, LOUD - 0.01]) assert.equal(speechRadius(quiet), 0);
    assert.equal(speechRadius(LOUD), 16);
    assert.equal(speechRadius(1), 32);
    const list = heard();
    for (let t = 0; t < 2 / ROOM_DT; t++) {
      room.speak('p1', LOUD - 0.01);
      room.tick();
    }
    assert.equal(list.length, 0);
  });

  test('kesintisiz söz aralıklarla duyulur, susan mikrofon hiç duyulmaz', () => {
    const list = heard();
    for (let t = 0; t < 2 / ROOM_DT; t++) {
      room.speak('p1', 0);
      room.speak('yok', 0.5);
      room.tick();
    }
    assert.equal(list.length, 0);
    for (let t = 0; t < 2 / ROOM_DT; t++) {
      room.speak('p1', 0.2);
      room.speak('p1', LOUD);
      room.tick();
    }
    assert.ok(list.length >= 4 && list.length <= 6, `${list.length} kez duyuldu`);
    const { x, z } = body('p1');
    assert.deepEqual(list[0], { x, y: body('p1').y, z, radius: 16, kind: 'speech', playerId: 'p1' });
  });

  test('saklanırken söz dolabın ağzından, boğuk çıkar', () => {
    const list = heard();
    const { def } = room.world.hideSpots.get('dolap1');
    Object.assign(body('p1'), def.inside, { hidden: 'dolap1' });
    room.speak('p1', LOUD);
    room.tick();
    const [{ x, z, radius }] = list;
    assert.deepEqual([x, z], [def.enter.x, def.enter.z]);
    assert.ok(radius > 9 && radius < 11);
  });

  test('duyulduğunu yalnız konuşan öğrenir', () => {
    room.entity.step = () => [{ type: 'heard', playerId: 'p1' }, { type: 'voice', kind: 'mutter' }];
    room.tick();
    assert.deepEqual(seen('entity').map((e) => [e.to, e.data.type]), [['p1', 'heard'], [null, 'voice']]);
  });
});

describe('girdi', () => {
  beforeEach(() => open(1));

  test('kimse gerçek zamandan hızlı yürüyemez', () => {
    const start = body().z;
    let seq = 1;
    for (let t = 0; t < 2 / ROOM_DT; t++) {
      room.input('p0', { s: seq, i: Array(30).fill([0, 1, 0, 0, SPRINT]) });
      seq += 30;
      room.tick();
    }
    const grace = 40 / TICK_RATE;
    assert.ok(start - body().z <= PLAYER.sprintSpeed * (2 + grace) + 0.05);
  });

  test('tekrarlanan ve bozuk paketler etkisiz', () => {
    const packet = { s: 1, i: [[0, 1, 0, 0, 0], [0, 1, 0, 0, 0]] };
    room.input('p0', packet);
    room.input('p0', packet);
    assert.equal(room.players.get('p0').queue.length, 2);
    for (const bad of [null, 5, {}, { s: 'a', i: [] }, { s: 3, i: 'x' }, { s: 3, i: [null, 4] }, { s: 9, i: [['a', {}, NaN, null, 'q']] }]) {
      room.input('p0', bad);
    }
    room.input('yok', packet);
    room.tick();
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch']) assert.ok(Number.isFinite(body()[key]), key);
  });
});

describe('görev zinciri', () => {
  beforeEach(() => open(1));

  test('baştan sona: anahtar, sigorta, jeneratör, film, kasa, künye, zincir, kaçış', () => {
    assert.equal(room.objectives.stage, 1);
    faceDoor('kat1');
    press();
    assert.equal(room.world.doors.get('kat1').open, false);
    assert.match(seen('say').at(-1).text, /Kilitli/);
    assert.equal(seen('rattle').length, 1);

    takeAll('key:kat1');
    assert.equal(room.objectives.stage, 2);
    faceDoor('kat1');
    press();
    assert.equal(room.world.doors.get('kat1').open, true);
    faceDoor('bodrum');
    press();
    assert.equal(room.world.doors.get('bodrum').open, false, 'yanlış anahtar açmaz');

    const generator = level.stations.find((s) => s.type === 'generator');
    face('p0', generator, { x: -9.4, z: 8 });
    press();
    assert.equal(seen('crank-fail').length, 1);

    takeAll('key:bodrum');
    takeAll('fuse');
    assert.equal(room.objectives.stage, 3);
    face('p0', level.stations.find((s) => s.type === 'fusebox'), { x: -10.4, z: 4 });
    for (let i = 0; i < 4; i++) press();
    assert.equal(room.objectives.fusesIn, 3);

    faceDoor('jenerator');
    press();
    assert.equal(room.world.doors.get('jenerator').open, false);
    face('p0', generator, { x: -9.4, z: 8 });
    play(WORK_SECONDS.generator / 2, { p0: { buttons: INTERACT } });
    assert.ok(room.snapshotFor('p0').h[2] > 0.4);
    play(1, { p0: {} });
    assert.equal(room.snapshotFor('p0').h, null);
    assert.ok(room.objectives.generator > 0.4 && !room.objectives.power, 'bırakınca hemen sıfırlanmaz');
    play(WORK_SECONDS.generator / 2 + 0.5, { p0: { buttons: INTERACT } });
    assert.equal(room.objectives.power, true);
    assert.equal(room.objectives.stage, 4);
    faceDoor('jenerator');
    press();
    assert.equal(room.world.doors.get('jenerator').open, true);

    const at = (type) => level.stations.find((s) => s.type === type);
    face('p0', at('kasa'), { x: 5, z: 1.5 });
    press();
    assert.match(seen('say').at(-1).text, /şifre/);
    takeAll('film');
    assert.equal(room.objectives.stage, 5);
    assert.equal(room.objectives.serialize().code, '', 'şifre filmler takılmadan bilinmez');
    face('p0', at('pano'), { x: -10.4, z: 2 });
    for (let i = 0; i < 4; i++) press();
    assert.equal(room.objectives.filmsIn, 3);
    assert.equal(room.objectives.tasks()[0][1].sifre, room.objectives.code);
    face('p0', at('kasa'), { x: 5, z: 1.5 });
    play(WORK_SECONDS.kasa + 0.5, { p0: { buttons: INTERACT } });
    assert.ok(room.objectives.keys.has('key:bati'));
    assert.equal(room.objectives.stage, 6);
    takeAll('tag');
    room.objectives.take('tag');
    assert.equal(room.objectives.stage, 7);
    assert.equal(room.objectives.cutter, false);

    const chain = at('chain');
    face('p0', chain, { x: 10.5, z: 1.4 });
    press();
    assert.match(seen('say').at(-1).text, /makas/);
    face('p0', at('kunye'), { x: -10.4, z: 6 });
    for (let i = 0; i < 4; i++) press();
    assert.equal(room.objectives.cutter, true, 'makas son künyeyle çıkar');
    assert.equal(room.objectives.stage, 8);
    face('p0', chain, { x: 10.5, z: 1.4 });
    play(WORK_SECONDS.chain + 0.3, { p0: { buttons: INTERACT } });
    assert.equal(room.objectives.chainCut, true);
    assert.equal(room.world.doors.get('zincir').open, true);

    Object.assign(body(), { x: 8.8, z: -5.4, yaw: 0, pitch: 0 });
    press();
    assert.equal(body().hidden, 'koltuk-1');
    play(2.5);
    assert.equal(room.intro.chapter, 'kalkis', 'araba herkes binince kalkar');
    play(20 + 160);
    assert.equal(room.intro.chapter, 'gece', 'sürmese de eve varır');
    play(130);
    assert.equal(body().status, STATUS.ESCAPED);
    assert.equal(room.result, 'won');
    assert.equal(seen('end').length, 1);
  });

  test('taşıma sınırı ve ilaç', () => {
    body().spares = 3;
    const battery = [...room.world.items.values()].find((i) => i.def.kind === 'battery');
    face('p0', battery.def, { x: battery.def.x, z: battery.def.z - 0.9 });
    press();
    assert.equal(battery.taken, false);
    takeAll('pills');
    assert.ok(body().pills > 0);
    strike('p0');
    assert.equal(body().status, STATUS.HURT);
    const { sanity, pills } = body();
    press('p0', PILL);
    assert.equal(body().status, STATUS.OK);
    assert.equal(body().pills, pills - 1);
    assert.ok(body().sanity > sanity);
  });
});

describe('sağlık', () => {
  test('tek başına oynayan iki kez yatağına geri yatırılır, üçüncüsü ölümdür', () => {
    open(1);
    strike('p0');
    for (const left of [1, 0]) {
      Object.assign(body(), { x: 3, z: 3 });
      strike('p0');
      assert.equal(body().status, STATUS.HURT);
      assert.equal(room.returns, left);
      assert.equal(body().x, level.spawn.x);
    }
    assert.equal(room.result, null);
    strike('p0');
    assert.equal(body().status, STATUS.DEAD);
    assert.equal(room.result, 'lost');
  });

  test('yere serilen arkadaş kaldırılır, kaldırılmazsa ölür', () => {
    open(2);
    strike('p0');
    strike('p0');
    assert.equal(body().status, STATUS.DOWN);
    face('p1', { x: body().x, y: 0.3, z: body().z }, { x: body().x + 1, z: body().z });
    play(4.3, { p1: { buttons: INTERACT } });
    assert.equal(body().status, STATUS.HURT);

    strike('p0');
    assert.equal(body().status, STATUS.DOWN);
    play(76, {});
    assert.equal(body().status, STATUS.DEAD);
    assert.equal(room.result, null, 'ayakta biri varken maç sürer');
    strike('p1');
    strike('p1');
    assert.equal(body('p1').status, STATUS.DEAD, 'kaldıracak kimse yoksa yerde beklenmez');
    assert.equal(room.result, 'lost');
  });

  test('yara sakin kalınca kapanır', () => {
    open(1);
    strike('p0');
    play(40, {});
    assert.equal(body().status, STATUS.HURT);
    play(8, {});
    assert.equal(body().status, STATUS.OK);
  });

  test('büyük görev bitince ölen arkadaş holde uyanır', () => {
    open(2);
    strike('p1');
    strike('p1');
    play(76, {});
    assert.equal(body('p1').status, STATUS.DEAD);
    for (let i = 0; i < 4; i++) room.objectives.take('tag');
    face('p0', level.stations.find((s) => s.type === 'kunye'), { x: -10.4, z: 6 });
    for (let i = 0; i < 4; i++) press();
    assert.equal(body('p1').status, STATUS.HURT);
    assert.equal(body('p1').x, level.spawns[1].x);
    assert.equal(seen('wake').length, 1);
  });

  test('biri kaçar biri ölürse maç kazanılır', () => {
    open(2);
    strike('p0');
    strike('p0');
    room.objectives.chainCut = true;
    Object.assign(body('p1'), { x: 7.6, y: 0, z: -5.4, yaw: 0, pitch: 0 });
    press('p1');
    assert.equal(body('p1').hidden, 'koltuk-0');
    play(60);
    assert.equal(room.intro, null, 'yerdeki arkadaş beklenir');
    play(20);
    assert.equal(room.intro.chapter, 'kalkis');
    assert.deepEqual(room.intro.lost, ['p0']);
    play(330);
    assert.equal(room.result, 'won');
    assert.deepEqual(seen('end')[0].players.map((p) => p.status), [STATUS.DEAD, STATUS.ESCAPED]);
  });
});

describe('saklanma ve kapılar', () => {
  beforeEach(() => open(2));

  test('dolaba girer, içeride kıpırdamaz, çıkar; dolu dolaba giremez', () => {
    const spot = level.hideSpots[0];
    face('p0', { x: spot.inside.x, y: 1, z: spot.inside.z }, { x: 10.2, z: 6 });
    press();
    assert.equal(body().hidden, 'dolap1');
    play(0.5, { p0: { move: 1 } });
    assert.equal(body().x, spot.inside.x);
    face('p1', { x: spot.inside.x, y: 1, z: spot.inside.z }, { x: 10.2, z: 6 });
    press('p1');
    assert.equal(body('p1').hidden, null);
    press();
    assert.equal(body().hidden, null);
    assert.equal(body().x, spot.enter.x);
  });

  test('yaratık saklananı çekip vurur', () => {
    room.world.hideSpots.get('dolap1').user = 'p0';
    body().hidden = 'dolap1';
    room.entity.step = () => [{ type: 'drag-out', playerId: 'p0' }, { type: 'attack', playerId: 'p0' }];
    room.tick();
    assert.equal(body().hidden, null);
    assert.equal(body().status, STATUS.HURT);
    assert.equal(room.world.hideSpots.get('dolap1').user, null);
  });

  test('yaratık kilitli kapıyı açamaz, kapı eşikteki oyuncuya kapanmaz', () => {
    room.entity.step = () => [{ type: 'door', id: 'kat1', open: true }, { type: 'door', id: 'acik', open: true }];
    room.tick();
    room.entity.step = () => [];
    assert.equal(room.world.doors.get('kat1').open, false);
    assert.equal(room.world.doors.get('acik').open, true);
    Object.assign(body('p1'), { x: DOOR_X.acik + 0.5, y: 0, z: 0 });
    face('p0', { x: DOOR_X.acik + 0.1, y: 1, z: -0.5 }, { x: DOOR_X.acik + 0.7, z: 0.9 });
    press();
    assert.equal(room.world.doors.get('acik').open, true);
    assert.match(seen('say').at(-1).text, /biri var/);
  });
});

describe('akıl sağlığı', () => {
  const calm = { lit: false, flashlightOn: false, ambience: 'oda', friendNear: false, solo: true, hidden: false, menace: 0, status: 'ok' };

  test('karanlık yıpratır, ışık toparlar, yaratık en ağırıdır', () => {
    assert.ok(sanityRate(calm) < sanityRate({ ...calm, flashlightOn: true }));
    assert.ok(sanityRate({ ...calm, flashlightOn: true }) < 0);
    assert.ok(sanityRate({ ...calm, lit: true }) > 0);
    assert.ok(sanityRate({ ...calm, lit: true, menace: 1 }) < sanityRate(calm));
    assert.ok(sanityRate({ ...calm, menace: 1, hidden: true }) > sanityRate({ ...calm, menace: 1 }) - 1 / 200);
  });

  test('elektrikle yanan lamba altında artar', () => {
    open(1);
    body().sanity = 0.5;
    play(5, { p0: {} });
    assert.ok(body().sanity < 0.5);
    room.objectives.power = true;
    const before = body().sanity;
    play(5, { p0: {} });
    assert.ok(body().sanity > before);
  });
});

describe('bağlantı', () => {
  test('kopan oyuncuyu yaratık görmez; dönünce sıra baştan başlar; ayrılan silinir', () => {
    open(2);
    let view;
    room.entity.step = (dt, v) => { view = v; return []; };
    play(0.5, { p0: { move: 1 }, p1: {} });
    room.setAway('p0', true);
    room.tick();
    assert.deepEqual(view.players.map((p) => p.id), ['p1']);
    room.setAway('p0', false);
    room.input('p0', { s: 1, i: [[0, 1, 0, 0, 0]] });
    room.tick();
    assert.equal(room.snapshotFor('p0').a, 1);
    room.remove('p0');
    assert.equal(room.players.size, 1);
    assert.equal(seen('left').length, 1);
    assert.equal(room.snapshotFor('p1').p.length, 0);
  });

  test('görüntü ve tam durum JSON olarak taşınabilir', () => {
    open(4);
    play(0.2, { p0: { move: 1 } });
    const snapshot = room.snapshotFor('p0');
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
    assert.equal(snapshot.me.length, OWN_FIELDS.length);
    assert.equal(snapshot.p.length, 3);
    assert.ok(JSON.stringify(snapshot).length < 1100, String(JSON.stringify(snapshot).length));
    const full = room.fullState();
    assert.deepEqual(JSON.parse(JSON.stringify(full)), full);
  });
});

test('gerçek yaratıkla 5 dakikalık maç kural dışına çıkmaz', () => {
  open(3, { quiet: false });
  const random = seeded(99);
  const plan = {};
  for (let t = 0; t < 300 && !room.result; t++) {
    for (const id of ['p0', 'p1', 'p2']) {
      if (random() < 0.4) body(id).yaw = random() * 6.28;
      plan[id] = { move: random() < 0.8 ? 1 : 0, buttons: (random() < 0.3 ? INTERACT : 0) | (random() < 0.3 ? SPRINT : 0) };
    }
    play(1, plan);
    for (const b of room.bodies) {
      assert.ok(Number.isFinite(b.x + b.y + b.z + b.sanity));
      assert.ok(Math.abs(b.x) < 12 && Math.abs(b.z) < 12 && b.y > -0.01 && b.y < 3, `${b.id} ${b.x} ${b.y} ${b.z}`);
    }
  }
  const acts = new Set(seen('entity').map((e) => e.data.type));
  assert.ok(acts.has('bell') && acts.has('spotted'), `yaratık uyanıp birini görmeli: ${[...acts]}`);
});
