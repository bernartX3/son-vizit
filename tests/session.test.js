import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LocalLink } from '../client/src/net/links.js';
import { INTERP_DELAY, Session } from '../client/src/net/Session.js';
import { TICK_DT, TICK_RATE } from '../shared/constants.js';
import { Room, ROOM_DT } from '../shared/game/room.js';
import { NavGrid } from '../shared/nav.js';
import { BUTTON, createInput } from '../shared/player.js';
import { buildMini } from './miniLevel.js';

const level = buildMini();
const nav = new NavGrid(level);
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

function solo() {
  const link = new LocalLink(level, 'Ayşe', { random: seeded(5) });
  link.room.entity.step = () => [];
  const session = new Session({ level, link, match: link.match, solo: true });
  return { link, session, input: createInput() };
}

function run({ session, input }, seconds, change = {}) {
  Object.assign(input, { moveX: 0, moveZ: 0, buttons: 0 }, change);
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
    session.tick(input);
    session.update(TICK_DT);
  }
}

test('tek başına oyunda tahmin ile oda aynı yerde', () => {
  const game = solo();
  let corrected = 0;
  game.session.onCorrection = (dx, dy, dz) => { corrected = Math.max(corrected, Math.hypot(dx, dy, dz)); };
  run(game, 0.2);
  corrected = 0;
  run(game, 1.5, { moveZ: 1, buttons: BUTTON.SPRINT });
  run(game, 1, { moveZ: -1, moveX: 1, yaw: 0.7 });
  run(game, 0.3);
  assert.ok(corrected < 1e-6, `düzeltme: ${corrected}`);
  assert.ok(Math.abs(game.session.player.x - game.link.room.players.get('p1').body.x) < 1e-6);
  assert.ok(game.session.drain().filter(([type]) => type === 'step').length >= 5);
});

test('kapı ve eşya olayları kopyaya işlenir', () => {
  const game = solo();
  const { room } = game.link;
  const body = room.players.get('p1').body;
  Object.assign(body, { x: -7.5, z: 1.2 });
  run(game, 0.2);
  assert.equal(game.session.target()?.id, 'acik');
  run(game, 0.1, { buttons: BUTTON.INTERACT });
  run(game, 0.2);
  assert.equal(game.session.world.doors.get('acik').open, true);
  const item = [...room.world.items.values()].find((i) => i.def.kind === 'battery');
  Object.assign(body, { x: item.def.x, z: item.def.z - 0.9 });
  const pitch = Math.atan2(item.def.y - body.eye, 0.9);
  run(game, 0.2, { yaw: Math.PI, pitch });
  assert.equal(game.session.target()?.kind, 'item');
  run(game, 0.1, { yaw: Math.PI, pitch, buttons: BUTTON.INTERACT });
  run(game, 0.2, { yaw: Math.PI, pitch });
  assert.equal(game.session.world.items.get(item.def.id).taken, true);
  assert.equal(game.session.player.spares, 2);
});

test('gecikmeli ağda tahmin sunucuya yakınsar, uzak oyuncu akıcıdır', () => {
  // İki istemci, tek oda; her yön 80 ms gecikir, anlık görüntülerin beşte biri kaybolur.
  const random = seeded(11);
  const weather = seeded(5); // ağın kaybı odanın rastgeleliğine bağlı olmasın
  const links = {};
  const wire = [];
  let now = 0;
  const later = (run) => wire.push({ at: now + 0.08, run });
  const room = new Room({
    level, nav, random,
    emit: (to, type, data) => {
      const text = JSON.stringify(data);
      for (const [id, link] of Object.entries(links)) if (to === null || to === id) later(() => link.onGame(type, JSON.parse(text)));
    },
  });
  room.entity.step = () => [];
  room.start([{ id: 'a', name: 'A', color: 0 }, { id: 'b', name: 'B', color: 1 }]);
  const sessions = {};
  for (const id of ['a', 'b']) {
    links[id] = { send: (packet) => { const text = JSON.stringify(packet); later(() => room.input(id, JSON.parse(text))); }, update() {}, close() {} };
    sessions[id] = new Session({ level, link: links[id], match: JSON.parse(JSON.stringify({ you: id, state: room.fullState() })) });
  }
  let worst = 0;
  sessions.a.onCorrection = (dx, dy, dz) => { if (now > 0.5) worst = Math.max(worst, Math.hypot(dx, dy, dz)); };
  const input = createInput();
  let roomWait = 0;
  let last = null;
  let jump = 0;
  for (let i = 0; i < 6 * TICK_RATE; i++) {
    now += TICK_DT;
    if (i % 40 === 0) Object.assign(input, { moveZ: random() < 0.8 ? 1 : 0, yaw: random() * 6, buttons: random() < 0.5 ? BUTTON.SPRINT : 0 });
    sessions.a.tick(input);
    sessions.b.tick(createInput());
    roomWait += TICK_DT;
    if (roomWait >= ROOM_DT) {
      roomWait -= ROOM_DT;
      room.tick();
      for (const id of ['a', 'b']) {
        const text = JSON.stringify(room.snapshotFor(id));
        if (weather() > 0.2) later(() => links[id].onSnapshot(JSON.parse(text)));
      }
    }
    while (wire.length > 0 && wire[0].at <= now) wire.shift().run();
    for (const session of Object.values(sessions)) session.update(TICK_DT);
    const seen = sessions.b.players.get('a').pose;
    if (now > 1 && last) jump = Math.max(jump, Math.hypot(seen.x - last.x, seen.z - last.z));
    last = seen && { ...seen };
  }
  assert.ok(worst < 0.02, `en büyük düzeltme ${worst.toFixed(3)} m`);
  assert.ok(jump < (4.4 * TICK_DT) * 2.5, `uzak oyuncu bir karede ${jump.toFixed(3)} m sıçradı`);
  assert.ok(INTERP_DELAY >= ROOM_DT * 2);
});
