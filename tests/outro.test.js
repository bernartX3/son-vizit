import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TICK_DT } from '../shared/constants.js';
import { autopilot, createCar, stepCar } from '../shared/intro/car.js';
import { GATE, HOUSE, ROAD } from '../shared/intro/land.js';
import { BEDS } from '../shared/intro/roadLevel.js';
import { RETURN_D, ROUTES, SLEEP_SECONDS } from '../shared/intro/script.js';
import { BUTTON, STATUS } from '../shared/player.js';
import { level, Party, remote, walker } from './party.js';

const seats = level.hideSpots.filter((spot) => spot.type === 'koltuk');

/** Zinciri kesilmiş maç: herkes holde. */
function opened(count) {
  const party = new Party(count, { intro: false });
  cut(party.room);
  return party;
}

function cut(room) {
  room.objectives.chainCut = true;
  for (const door of room.world.doors.values()) {
    if (door.def.lock !== 'chain') continue;
    Object.assign(door, { open: true, locked: false });
    door.collider.enabled = false;
  }
}

/** Holden arabaya: havuzun doğusundan dolaşır, kapıdan geçer, kendi koltuğuna biner. */
const run = (party) => walker(party, (id) => {
  const i = party.ids.indexOf(id);
  const { enter, box } = seats[i];
  const lane = (i - 1.5) * 0.5;
  const round = i % 2 === 0 ? [[-0.6 + lane * 0.2, 48.6], [-1.7, 51.2]] : [];
  return [[0, -1], [0, 3.4], [4.6 + lane, 15], [4.6 + lane, 28], [lane, 40], [0, 47], ...round, [enter.x, enter.z], [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2, 1.3]];
}, (id, at) => at === (party.ids.indexOf(id) % 2 === 0 ? 9 : 7) && !party.body(id).hidden);

test('dört kişi baştan sona: bahçe, araba, dönüş yolu, yataklar, uyku', () => {
  const party = opened(4);
  const { room } = party;
  const seen = [];
  Object.assign(room.entity, { x: 0, y: 0, z: -9, mode: 'patrol', wakeAt: 0 });
  room.entity.step = () => [];
  const flee = run(party);
  party.until(() => room.intro, (id) => {
    const e = room.snapshotFor('p1').e;
    if (e[4] === 'still') seen.push(e);
    return { ...flee(id), ...(party.body(id).hidden ? { moveZ: 0, buttons: 0 } : {}) };
  }, 60);
  assert.ok(seen.length > 20 && seen.every(([, , z]) => z < 2), 'Başhekim kapının ağzında kalır, dışarı çıkmaz');
  assert.equal(room.intro.chapter, 'kalkis');
  assert.deepEqual(room.intro.seats, party.ids);
  assert.ok(party.ids.every((id) => party.body(id).hidden === null && party.body(id).status === STATUS.OK));

  party.until(() => party.intro.chapter === 'donus');
  let driven = 0;
  party.until(() => party.intro.chapter === 'gece', (id) => {
    if (id !== 'p1') return { moveZ: -1 };
    if (!party.intro.auto) driven += 1;
    const { gas, wheel } = autopilot(party.intro.car, 12);
    return { moveZ: Math.sign(gas), moveX: Math.abs(wheel) > 0.25 ? Math.sign(wheel) : 0 };
  }, 110);
  assert.ok(driven > 400, `sürülen: ${driven}`);

  const bed = walker(party, (id) => {
    const i = party.ids.indexOf(id);
    const { x, y, z } = BEDS[i];
    return [[3.6, HOUSE.door], [HOUSE.x0 - 0.85, HOUSE.door], [HOUSE.x0 - 0.7, HOUSE.door, 1.4], [HOUSE.x0 + 1.4, HOUSE.door], [[9.6, 8.4, 9.9, 7.9][i], 745.2], [x + 0.9, z, y]];
  }, (id, at) => (at === 2 && !party.intro.world.doors.get('ev-kapi').open) || at === 5);
  party.until(() => party.intro.chapter === 'uyku', bed, 60);
  assert.equal(new Set(party.intro.seats).size, 4);
  assert.deepEqual(party.intro.snapshot().r.away, []);
  party.until(() => room.result, undefined, SLEEP_SECONDS + 1);
  assert.equal(room.result, 'won');
  const end = party.events.find(([type]) => type === 'end')[1];
  assert.ok(end.players.every((p) => p.status === STATUS.ESCAPED));
  assert.equal(party.events.filter(([type, data]) => type === 'cue' && data.cue === 'radyo').length, ROUTES.donus.radio.length);
});

test('araba dönüşte de kütüklere sürtmeden kendi gider', () => {
  const car = createCar(RETURN_D, true);
  let time = 0;
  while (car.z - GATE.z < ROAD.parked - 12) {
    stepCar(car, autopilot(car, 11), TICK_DT);
    time += TICK_DT;
    assert.equal(car.scrape, 0, `${(car.z - GATE.z).toFixed(1)} m`);
    assert.ok(time < 100);
  }
});

test('gelmeyen beklenir ama sonsuza kadar değil; geride kalan yalnız izler', () => {
  const party = opened(2);
  const { room } = party;
  room.entity.step = () => [];
  const p1 = party.body('p1');
  Object.assign(p1, { ...seats[2].enter, yaw: 0 });
  const face = () => {
    const { box } = seats[2];
    const [dx, dy, dz] = [(box.x0 + box.x1) / 2 - p1.x, 1.3 - p1.y - p1.eye, (box.z0 + box.z1) / 2 - p1.z];
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  };
  party.tick((id) => (id === 'p1' ? face() : {}));
  party.tick((id) => (id === 'p1' ? { ...face(), buttons: BUTTON.INTERACT } : {}));
  assert.equal(p1.hidden, 'koltuk-2');
  for (let i = 0; i < 20 * 81; i++) party.tick();
  assert.equal(room.intro, null);
  assert.deepEqual(party.events.filter(([type, , to]) => type === 'say' && to === 'p2').map(([, data]) => data.text[1].n), [60, 30, 10]);
  party.until(() => room.intro, undefined, 15);
  assert.deepEqual(room.intro.lost, ['p2']);
  assert.equal(room.intro.seats[0], 'p1', 'direksiyon boş kalmaz');
  party.vote('p1', 'p2');
  assert.equal(room.intro.chapter, 'gece');
  const { x, z } = party.body('p2');
  for (let i = 0; i < 40; i++) party.tick(() => ({ moveZ: 1 }));
  assert.deepEqual([party.body('p2').x, party.body('p2').z], [x, z]);
  assert.ok(party.body('p1').x > 1.75);
  party.vote('p1', 'p2');
  party.vote('p1', 'p2');
  assert.equal(room.result, 'won');
});

test('iki ekran: araba kalkınca yolculuğa geçilir, herkes doğru yerde görünür', () => {
  const { room, sessions, frame } = remote(2, 0.05, 0.1, { intro: false });
  room.entity.step = () => [];
  cut(room);
  const chapters = [];
  const until = (done, limit, input) => {
    for (let i = 0; !done(); i++) {
      assert.ok(i < limit * 60, `${limit} sn içinde olmadı: ${room.intro?.chapter}`);
      frame(TICK_DT, input);
      for (const [type, data] of sessions[1].drain()) if (type === 'chapter') chapters.push(data.chapter);
    }
  };
  room.bodies.forEach((body, i) => {
    const { inside, eye, id } = seats[i];
    Object.assign(body, inside, { eye, hidden: id });
    room.world.hideSpots.get(id).user = body.id;
    room.emit(null, 'hide', { id: body.id, spot: id });
  });
  until(() => sessions[1].others[0].pose?.seated, 2);
  assert.ok(sessions[1].aboard);
  until(() => sessions[1].intro?.chapter === 'donus', 12);
  assert.equal(sessions[1].player.hidden, null);
  assert.ok(sessions[1].others[0].pose.seated);
  let jump = 0;
  let last = null;
  until(() => sessions[1].intro.chapter === 'gece', 110, (session) => {
    if (session !== sessions[0]) return {};
    const { pose } = sessions[1].intro;
    if (last && sessions[1].intro.chapter === 'donus') jump = Math.max(jump, Math.hypot(pose.x - last.x, pose.z - last.z));
    last = sessions[1].intro.chapter === 'donus' ? pose : null;
    if (!session.intro.driving) return {};
    const { gas, wheel } = autopilot(session.intro.car, 12);
    return { moveZ: Math.sign(gas), moveX: Math.abs(wheel) > 0.25 ? Math.sign(wheel) : 0 };
  });
  assert.ok(jump < 0.6, `bir karede sıçrama: ${jump.toFixed(2)} m`);
  until(() => sessions[1].player.x > 3, 5, () => ({ moveZ: 1, yaw: -Math.PI / 2 }));
  assert.deepEqual(chapters, ['kalkis', 'donus', 'gece']);
});
