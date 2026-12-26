import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io } from 'socket.io-client';

import { startServer } from '../server/rooms.js';
import { CODE_LETTERS, EVENT, PROTOCOL_VERSION } from '../shared/protocol.js';
import { buildMini } from './miniLevel.js';

let server;
let sockets = [];

before(async () => {
  server = await startServer({ port: 0, level: buildMini(), intro: false, seatKept: { lobby: 150, playing: 1200 } });
});
after(() => server.close());
afterEach(async () => {
  for (const socket of sockets) socket.disconnect();
  sockets = [];
  await sleep(500); // boşalan odalar silinsin
});

/** Gelen her şeyi biriktiren oyuncu. */
async function player() {
  const socket = io(`http://localhost:${server.port}`, {
    auth: { protocol: PROTOCOL_VERSION }, transports: ['websocket'], reconnection: false, forceNew: true,
  });
  sockets.push(socket);
  const p = { socket, lobby: null, match: null, snaps: [], game: [] };
  socket.on(EVENT.LOBBY, (lobby) => { p.lobby = lobby; });
  socket.on(EVENT.MATCH, (match) => { p.match = match; });
  socket.on(EVENT.SNAPSHOT, (snap) => p.snaps.push(snap));
  socket.on(EVENT.GAME, (type, data) => p.game.push([type, data]));
  p.ask = (event, data = {}) => socket.timeout(2000).emitWithAck(event, data);
  await once(socket, 'connect');
  return p;
}

/** Sabit süre yerine olayı bekler; meşgul bilgisayarda da aynı sonucu verir. */
async function until(happened) {
  for (const end = Date.now() + 5000; !happened() && Date.now() < end;) await sleep(10);
  assert.ok(happened(), String(happened));
}

async function party(count) {
  const host = await player();
  const seat = await host.ask(EVENT.CREATE, { name: 'Ayşe' });
  const others = [];
  for (let i = 1; i < count; i++) {
    const p = await player();
    p.seat = await p.ask(EVENT.JOIN, { code: seat.code.toLowerCase(), name: 'Ayşe' });
    assert.equal(p.seat.ok, true);
    await p.ask(EVENT.READY, { ready: true });
    others.push(p);
  }
  host.seat = seat;
  return [host, ...others];
}

test('oda kurulur, dört kişi katılır, beşinci giremez', async () => {
  const players = await party(4);
  const [host] = players;
  assert.equal(host.seat.code.length, 4);
  assert.ok([...host.seat.code].every((c) => CODE_LETTERS.includes(c)));
  assert.deepEqual(host.lobby.members.map((m) => m.name), ['Ayşe', 'Ayşe 2', 'Ayşe 3', 'Ayşe 4']);
  assert.equal(new Set(host.lobby.members.map((m) => m.color)).size, 4);
  assert.ok(!JSON.stringify(host.lobby).includes(host.seat.token), 'jeton başkalarına sızmamalı');

  const fifth = await player();
  assert.match((await fifth.ask(EVENT.JOIN, { code: host.seat.code, name: 'Veli' })).error, /dolu/);
  assert.match((await fifth.ask(EVENT.JOIN, { code: 'YOKK', name: 'Veli' })).error, /yok/);
});

test('yalnız oda sahibi ve herkes hazırken başlatır; hareket herkese ulaşır', async () => {
  const [host, guest] = await party(2);
  assert.match((await guest.ask(EVENT.START)).error, /sahibi/);
  await guest.ask(EVENT.READY, { ready: false });
  assert.match((await host.ask(EVENT.START)).error, /hazır/);
  await guest.ask(EVENT.READY, { ready: true });
  assert.equal((await host.ask(EVENT.START)).ok, true);
  await sleep(120);
  assert.equal(host.match.you, host.seat.you);
  assert.equal(host.match.state.players.length, 2);
  assert.ok(host.match.state.items.length > 5);

  for (let i = 0; i < 30; i++) {
    host.socket.emit(EVENT.INPUT, { s: 1 + i * 2, i: [[0, 1, 0, 0, 0], [0, 1, 0, 0, 0]] });
    await sleep(16);
  }
  await sleep(200);
  assert.equal(host.snaps.at(-1).a, 60, 'bütün girdiler işlenmeli');
  const moved = guest.snaps.at(-1).p[0];
  assert.equal(moved[0], host.seat.you);
  assert.ok(guest.snaps[0].p[0][3] - moved[3] > 1.2, 'ileri yürümeli');
  const rate = guest.snaps.length;
  assert.ok(rate > 8, `anlık görüntü sayısı: ${rate}`);

  const late = await player();
  assert.match((await late.ask(EVENT.JOIN, { code: host.seat.code, name: 'Geç' })).error, /başladı/);
});

test('kopan oyuncu yerine döner, dönmezse maçtan düşer', async () => {
  const [host, guest] = await party(2);
  await host.ask(EVENT.START);
  await until(() => host.snaps.length > 0);
  guest.socket.disconnect();
  await until(() => host.lobby.members[1].away && host.snaps.at(-1).p[0][8] & 16);

  const back = await player();
  const { code, token, you } = guest.seat;
  assert.equal((await back.ask(EVENT.RESUME, { code, token: 'yanlis' })).ok, false);
  const seat = await back.ask(EVENT.RESUME, { code, token });
  assert.equal(seat.you, you);
  assert.equal(seat.match.state.players.length, 2);
  await until(() => back.snaps.length > 0 && !host.lobby.members[1].away);

  back.socket.disconnect();
  await until(() => host.lobby.members.length === 1);
  assert.ok(host.game.some(([type, data]) => type === 'left' && data.id === you));
});

test('oda sahibi ayrılınca oda başkasına geçer, son kişi çıkınca oda kapanır', async () => {
  const [host, guest] = await party(2);
  await host.ask(EVENT.LEAVE);
  await sleep(50);
  assert.equal(guest.lobby.host, guest.seat.you);
  assert.equal(guest.lobby.members.length, 1);
  await guest.ask(EVENT.LEAVE);
  assert.match((await host.ask(EVENT.JOIN, { code: guest.seat.code, name: 'x' })).error, /yok/);
});

test('bozuk istekler sunucuyu düşürmez', async () => {
  const p = await player();
  p.socket.emit(EVENT.CREATE);
  p.socket.emit(EVENT.JOIN, null, 'fonksiyon değil');
  p.socket.emit(EVENT.INPUT, { s: 1, i: [[0, 1, 0, 0, 0]] });
  assert.equal((await p.ask(EVENT.JOIN, { code: { a: 1 }, name: ['x'] })).ok, false);
  assert.equal((await p.ask(EVENT.START)).ok, false);
  const seat = await p.ask(EVENT.CREATE, { name: '\u0000 \u202e  çok uzun bir isim yazdım ben ' });
  assert.equal(seat.ok, true);
  assert.ok(p.lobby.members[0].name.length <= 14);
  let refused = 0;
  for (let i = 0; i < 20; i++) if (!(await p.ask(EVENT.READY, { ready: true })).ok) refused += 1;
  assert.ok(refused > 0, 'işlem sınırı çalışmalı');
});
