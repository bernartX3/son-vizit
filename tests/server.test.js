import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';

import { startServer } from '../server/rooms.js';
import { EVENT, PROTOCOL_VERSION } from '../shared/protocol.js';
import { buildMini } from './miniLevel.js';

let server;
let folder;

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'son-vizit-'));
  await mkdir(join(folder, 'dist', 'assets'), { recursive: true });
  await writeFile(join(folder, 'dist', 'index.html'), '<title>Son Vizit</title>');
  await writeFile(join(folder, 'dist', 'assets', 'a.js'), 'export {}');
  await writeFile(join(folder, 'gizli.txt'), 'gizli');
  server = await startServer({ port: 0, dist: join(folder, 'dist'), level: buildMini() });
});

after(async () => {
  await server.close();
  await rm(folder, { recursive: true, force: true });
});

/** fetch yolu kendisi düzelttiği için ham istek. */
function get(path) {
  return new Promise((resolve, reject) => {
    request({ port: server.port, path }, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    }).on('error', reject).end();
  });
}

function client(protocol) {
  return io(`http://localhost:${server.port}`, { auth: { protocol }, transports: ['websocket'], reconnection: false });
}

test('sağlık ucu', async () => {
  const { status, body } = await get('/saglik');
  assert.equal(status, 200);
  assert.equal(JSON.parse(body).ok, true);
});

test('istemciyi sunar, klasör dışına çıkmaz', async () => {
  assert.match((await get('/')).body, /Son Vizit/);
  assert.match((await get('/assets/a.js')).headers['cache-control'], /immutable/);
  assert.equal((await get('/yok.js')).status, 404);
  for (const path of ['/../gizli.txt', '/%2e%2e/gizli.txt', '/..%5cgizli.txt', '/assets/..%2f..%2fgizli.txt', '/%zz']) {
    const response = await get(path);
    assert.notEqual(response.status, 200, path);
    assert.ok(!response.body.includes('gizli'), path);
  }
});

test('bağlanır ve gecikme yanıtı verir', async () => {
  const socket = client(PROTOCOL_VERSION);
  await new Promise((resolve, reject) => socket.once('connect', resolve).once('connect_error', reject));
  await socket.timeout(1000).emitWithAck(EVENT.PING);
  socket.emit(EVENT.PING, 'yanıt fonksiyonu değil');
  await socket.timeout(1000).emitWithAck(EVENT.PING);
  socket.close();
});

test('farklı sürümü reddeder', async () => {
  const socket = client(PROTOCOL_VERSION + 1);
  const error = await new Promise((resolve) => socket.once('connect_error', resolve));
  assert.match(error.message, /Sürüm/);
  socket.close();
});

test('bağlantı gelip giderken yolda kalan eski tuşlar oyuncuyu dondurmaz', async () => {
  const sockets = [];
  const connect = async () => {
    const socket = client(PROTOCOL_VERSION);
    sockets.push(socket);
    await new Promise((resolve, reject) => socket.once('connect', resolve).once('connect_error', reject));
    return socket;
  };
  const ask = async (socket, event, data) => {
    const reply = await socket.timeout(2000).emitWithAck(event, data);
    assert.ok(reply.ok, reply.error);
    return reply;
  };
  const row = [0, 0, 0, 0, 0];
  const host = await connect();
  const { code } = await ask(host, EVENT.CREATE, { name: 'A' });
  const old = await connect();
  const seat = await ask(old, EVENT.JOIN, { code, name: 'B' });
  await ask(old, EVENT.READY, { ready: true });
  await ask(host, EVENT.START, {});
  old.emit(EVENT.INPUT, { s: 1, i: [row] });

  const back = await connect();
  const resumed = ask(back, EVENT.RESUME, { code, token: seat.token });
  back.emit(EVENT.INPUT, { s: 5000, i: [row, row, row] }); // onay gelmeden: eski sayaçla
  await resumed;
  back.emit(EVENT.INPUT, { s: 1, i: [row, row, row] });
  const acks = [];
  await new Promise((resolve) => {
    back.on(EVENT.SNAPSHOT, (snap) => { if (acks.push(snap.a) >= 5) resolve(); });
  });
  assert.equal(acks.at(-1), 3, 'yeni tuşlar işlenir');
  for (const socket of sockets) socket.close();
});

test('kapanan sunucu oyunculara haber verir', async () => {
  const other = await startServer({ port: 0, dist: folder, level: buildMini() });
  const reasons = await Promise.all(['websocket', 'polling'].map(async (transport) => {
    const socket = io(`http://localhost:${other.port}`, { auth: { protocol: PROTOCOL_VERSION }, transports: [transport], forceNew: true });
    await new Promise((resolve) => { socket.once('connect', resolve); });
    return new Promise((resolve) => { socket.once('disconnect', resolve); });
  }).concat(new Promise((resolve) => { setTimeout(resolve, 150); }).then(() => other.close())));
  assert.deepEqual(reasons.slice(0, 2), ['io server disconnect', 'io server disconnect']);
});
