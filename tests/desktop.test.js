import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';

import { startDesktop } from '../server/desktop.js';
import { Directory } from '../server/directory.js';
import { Tunnel } from '../server/tunnel.js';
import { makeInvite, readCode, readInvite } from '../shared/invite.js';
import { EVENT, PROTOCOL_VERSION } from '../shared/protocol.js';
import { buildMini } from './miniLevel.js';

const ADDRESS = 'https://kirik-ayna-uzun-gece.trycloudflare.com';
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** ntfy.sh'ın kullanılan iki ucu: konuya yaz, konuyu oku. */
const board = new Map();
let boardDown = false;
async function fakeBoard(url, { method = 'GET', body } = {}) {
  if (boardDown) throw new Error('ağ yok');
  const [topic] = new URL(url).pathname.slice(1).split('/');
  if (method === 'POST') board.set(topic, [...board.get(topic) ?? [], body]);
  const lines = (board.get(topic) ?? []).map((message) => JSON.stringify({ event: 'message', topic, message }));
  return new Response(lines.join('\n'));
}
const rehber = () => new Directory({ service: 'http://rehber', fetch: fakeBoard });

let folder;
let fake;
let app;
const asked = [];

/** Tünel aracının yazdıklarını taklit eden küçük program. */
async function impostor(name, body) {
  const path = join(folder, name);
  await writeFile(path, `const say = (t) => process.stderr.write(t + '\\n');\n${body}`);
  return { command: process.execPath, args: [path] };
}

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'son-vizit-'));
  await writeFile(join(folder, 'index.html'), '<!doctype html><html><head><title>Son Vizit</title></head></html>');
  fake = await impostor('tunel.cjs', `
    say('INF Requesting new quick Tunnel on https://api.trycloudflare.com');
    setTimeout(() => say('INF | ${ADDRESS} |'), 40);
    setTimeout(() => say('INF Registered tunnel connection connIndex=0'), 120);
    setInterval(() => {}, 1000);`);
  fake.known = async (host) => { asked.push(host); await sleep(60); };
  app = await startDesktop({
    dist: folder, tunnel: fake, ports: [0], level: buildMini(), directory: rehber(),
  });
});

after(async () => {
  await app.close();
  await rm(folder, { recursive: true, force: true });
});

function ask(path, { method = 'GET', headers = {}, port = app.port, data } = {}) {
  return new Promise((resolve, reject) => {
    const call = request({ host: '127.0.0.1', port, path, method, headers: { host: `localhost:${port}`, ...headers } }, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body }));
    });
    call.on('error', reject).end(data && JSON.stringify(data));
  });
}

test('davet, sohbet metninin içinden okunur; yalnız tünel adresi kabul edilir', () => {
  const invite = makeInvite(ADDRESS, 'KRMZ');
  assert.deepEqual(readInvite(invite), { url: ADDRESS, code: 'KRMZ' });
  assert.deepEqual(readInvite(`gel oynayalım ${invite.toLowerCase()} çabuk`), { url: ADDRESS, code: 'KRMZ' });
  for (const bad of ['KRMZ', '', null, ADDRESS, `${ADDRESS}/?oda=KRMZA`, 'https://kotu.com/?oda=KRMZ',
    'https://a.trycloudflare.com.kotu.com/?oda=KRMZ', 'http://a-b.trycloudflare.com/?oda=KRMZ']) assert.equal(readInvite(bad), null);
});

test('sayfaya oda sunucusunun adresi yazılır, dışarı açılan kapıda yazmaz', async () => {
  assert.match((await ask('/')).body, new RegExp(`content="http://localhost:${app.rooms.port}"`));
  const outside = await ask('/', { port: app.rooms.port });
  assert.equal(outside.status, 200);
  assert.doesNotMatch(outside.body, /oda-sunucusu/);
  assert.equal((await ask('/yerel/davet', { port: app.rooms.port, method: 'POST' })).status, 405);
});

test('başka site ya da başka ad tünel açtıramaz', async () => {
  const origin = `http://localhost:${app.port}`;
  const post = { method: 'POST' };
  assert.equal((await ask('/yerel/davet', { headers: { origin } })).status, 403);
  assert.equal((await ask('/yerel/davet', post)).status, 403);
  assert.equal((await ask('/yerel/davet', { ...post, headers: { origin: 'https://kotu.com' } })).status, 403);
  assert.equal((await ask('/', { headers: { host: 'kotu.com' } })).status, 403);
});

test('tünel adresi bağlantı kurulup ad yayılınca verilir, ikinci istek yenisini açmaz', async () => {
  const call = { method: 'POST', headers: { origin: `http://localhost:${app.port}` }, data: { code: 'KRMZ' } };
  const start = performance.now();
  const [a, b] = await Promise.all([ask('/yerel/davet', call), ask('/yerel/davet', call)]);
  assert.ok(performance.now() - start > 150);
  assert.deepEqual(asked, [new URL(ADDRESS).host]);
  assert.deepEqual([JSON.parse(a.body), JSON.parse(b.body)], [{ url: ADDRESS, listed: true }, { url: ADDRESS, listed: true }]);
});

test('kod yazım biçiminden bağımsız okunur', () => {
  for (const text of ['TGVU', ' tgvu ', 'T G V U', 'kod: tgvu', 'TG-VU']) assert.equal(readCode(text), 'TGVU', text);
  for (const text of ['', 'TGV', 'TGVUA', 'T1VU', 'OIOI', null]) assert.equal(readCode(text), null, String(text));
});

test('arkadaş yalnız kodla odanın adresini bulur; rehberde kod da adres de açık yazmaz', async () => {
  const call = (code) => ({ method: 'POST', headers: { origin: `http://localhost:${app.port}` }, data: { code } });
  await ask('/yerel/davet', call('TGVU'));
  const found = await ask('/yerel/bul', call('TGVU'));
  assert.deepEqual([found.status, JSON.parse(found.body)], [200, { url: ADDRESS }]);
  assert.equal((await ask('/yerel/bul', call('ZZZZ'))).status, 404);
  assert.equal((await ask('/yerel/bul', call('T1'))).status, 400);
  assert.equal((await ask('/yerel/bul', { ...call('TGVU'), headers: {} })).status, 403);
  const written = JSON.stringify([...board]);
  assert.doesNotMatch(written, /TGVU|trycloudflare|kirik/i);
});

test('rehber: oda değişince eski kod kapanır, yabancı ileti yok sayılır, ağ yoksa bağlantı kalır', async () => {
  const book = rehber();
  await book.list('AAAA', ADDRESS);
  await book.list('BBBB', ADDRESS);
  await sleep(150);
  assert.equal(await book.find('AAAA'), null);
  assert.equal(await book.find('BBBB'), ADDRESS);
  for (const messages of board.values()) messages.push('c2FodGUgaWxldGk', '{"url":"https://kotu.com"}');
  assert.equal(await book.find('BBBB'), ADDRESS);
  await book.close();
  assert.equal(await book.find('BBBB'), null);
  boardDown = true;
  const reply = await ask('/yerel/davet', { method: 'POST', headers: { origin: `http://localhost:${app.port}` }, data: { code: 'CCCC' } });
  boardDown = false;
  assert.deepEqual(JSON.parse(reply.body), { url: ADDRESS, listed: false });
});

test('kapanan ya da susan tünel anlaşılır hata verir, sonra yeniden denenir', async () => {
  const dead = new Tunnel({ ...await impostor('olu.cjs', "say('ERR 429 Too Many Requests'); process.exitCode = 1;"), port: 1 });
  await assert.rejects(dead.open(), (error) => /yeniden dene/.test(error.message) && /429/.test(error.reason));
  const mute = new Tunnel({ ...await impostor('sessiz.cjs', 'setInterval(() => {}, 1000);'), port: 1, within: 250 });
  const opening = mute.open();
  const { child } = mute;
  await assert.rejects(opening, /yeniden dene/);
  assert.equal(child.killed, true);
  mute.args = fake.args;
  mute.known = fake.known;
  mute.within = 5000;
  assert.equal(await mute.open(), ADDRESS);
  mute.close();
});

test('sayfa başka kapıdaki odaya bağlanır', async () => {
  const socket = io(`http://localhost:${app.rooms.port}`, { auth: { protocol: PROTOCOL_VERSION }, extraHeaders: { origin: `http://localhost:${app.port}` } });
  const seat = await socket.timeout(2000).emitWithAck(EVENT.CREATE, { name: 'Kuran' });
  assert.equal(seat.ok, true);
  socket.disconnect();
});
