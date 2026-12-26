import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';

import { startDesktop } from '../server/desktop.js';
import { DiscordPresence } from '../server/discord.js';
import { describe, readState } from '../server/presence.js';
import { buildMini } from './miniLevel.js';

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const until = async (check, ms = 2000) => {
  for (const end = performance.now() + ms; !check(); await sleep(5)) assert.ok(performance.now() < end, 'beklenen olmadı');
};
let count = 0;
const pipeName = () => {
  const name = `son-vizit-deneme-${process.pid}-${count += 1}`;
  return process.platform === 'win32' ? `\\\\?\\pipe\\${name}` : join(tmpdir(), `${name}.sock`);
};
const cleanup = [];
afterEach(async () => { for (const close of cleanup.splice(0).reverse()) await close(); });

/** Discord programının borusunu taklit eder. Yanıtı parçalı ve birleşik yollar. */
async function fakeDiscord(pipe, { refuse = null } = {}) {
  const frames = [];
  const sockets = new Set();
  const frame = (op, data) => {
    const body = Buffer.from(JSON.stringify(data));
    const head = Buffer.alloc(8);
    head.writeUInt32LE(op, 0);
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {}).on('close', () => sockets.delete(socket));
    let buffer = Buffer.alloc(0);
    socket.on('data', async (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8 && buffer.length >= 8 + buffer.readUInt32LE(4)) {
        const size = buffer.readUInt32LE(4);
        const [op, data] = [buffer.readUInt32LE(0), JSON.parse(buffer.subarray(8, 8 + size))];
        buffer = buffer.subarray(8 + size);
        frames.push({ op, data });
        if (op !== 0) continue;
        if (refuse) {
          socket.end(frame(2, refuse));
          continue;
        }
        const reply = Buffer.concat([frame(3, { yokla: 1 }), frame(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } })]);
        socket.write(reply.subarray(0, 11));
        await sleep(10);
        socket.write(reply.subarray(11));
      }
    });
  });
  await new Promise((resolve) => { server.listen(pipe, resolve); });
  const close = () => {
    for (const socket of sockets) socket.destroy();
    return new Promise((resolve) => { server.close(resolve); });
  };
  cleanup.push(close);
  return { frames, close, activities: () => frames.filter((f) => f.data.cmd === 'SET_ACTIVITY').map((f) => f.data.args.activity) };
}

function presence(options) {
  const discord = new DiscordPresence({ appId: '123', retry: 40, gap: 60, ...options });
  cleanup.push(() => discord.close());
  return discord;
}

test('ilk açık boruyu bulur, el sıkışır, bilgiyi yollar, yoklamaya yanıt verir', async () => {
  const pipe = pipeName();
  const fake = await fakeDiscord(pipe);
  presence({ pipes: [pipeName(), pipe] }).set({ details: 'Ana menüde' });
  await until(() => fake.activities().length === 1);
  assert.deepEqual(fake.frames[0], { op: 0, data: { v: 1, client_id: '123' } });
  assert.deepEqual(fake.frames.find((f) => f.op === 4).data, { yokla: 1 });
  assert.deepEqual(fake.activities(), [{ details: 'Ana menüde' }]);
  assert.equal(fake.frames.at(-1).data.args.pid, process.pid);
});

test('sık değişiklikte yalnız sonuncusu gider, null bilgiyi kaldırır', async () => {
  const pipe = pipeName();
  const fake = await fakeDiscord(pipe);
  const discord = presence({ pipes: [pipe] });
  discord.set({ details: 'a' });
  await until(() => fake.activities().length === 1);
  for (const details of ['b', 'c', 'd']) discord.set({ details });
  await until(() => fake.activities().length === 2);
  assert.deepEqual(fake.activities()[1], { details: 'd' });
  discord.set(null);
  await until(() => fake.activities().length === 3);
  assert.equal(fake.activities()[2], undefined);
});

test('Discord sonradan açılırsa ve yeniden başlatılırsa kendiliğinden bağlanır', async () => {
  const pipe = pipeName();
  const discord = presence({ pipes: [pipe] });
  discord.set({ details: 'a' });
  await sleep(60);
  const first = await fakeDiscord(pipe);
  await until(() => first.activities().length === 1);
  await first.close();
  const second = await fakeDiscord(pipe);
  await until(() => second.activities().length === 1);
  assert.deepEqual(second.activities(), [{ details: 'a' }]);
});

test('tanınmayan uygulama numarasında yeniden denemez', async () => {
  const pipe = pipeName();
  const errors = [];
  const fake = await fakeDiscord(pipe, { refuse: { code: 4000, message: 'Invalid Client ID' } });
  presence({ pipes: [pipe], onError: (error) => errors.push(error.message) }).set({ details: 'a' });
  await until(() => errors.length === 1);
  await sleep(150);
  assert.equal(fake.frames.length, 1);
  assert.match(errors[0], /4000/);
});

test('metin: aşama, kişi sayısı ve süre; ad ya da oda kodu taşımaz', () => {
  for (const bad of [undefined, null, 5, {}, { place: 'ev' }, { place: 'match', players: 9 }, { place: 'match', players: 1.5 }, { place: 'solo', stage: 'x' }, { place: 'solo', color: 4 }]) {
    assert.equal(readState(bad), null);
  }
  const session = { party: 'p', since: 5_400 };
  const state = readState({ place: 'match', players: 3, stage: 3, color: 2, code: 'ABCD', name: 'Ayşe' });
  const activity = describe(state, session);
  assert.deepEqual(activity.party, { id: 'p', size: [3, 4] });
  assert.equal(activity.timestamps.start, 5);
  assert.equal(activity.assets.small_image, 'nobetci3');
  assert.ok(!/ABCD|Ayşe/.test(JSON.stringify(activity)));
  assert.equal(describe(readState({ place: 'menu' }), session).party, undefined);
});

test('sayfanın bildirdiği durum Discord’a ulaşır, başka site bildiremez', async () => {
  const pipe = pipeName();
  const fake = await fakeDiscord(pipe);
  const dist = await mkdtemp(join(tmpdir(), 'son-vizit-'));
  await writeFile(join(dist, 'index.html'), '<head></head>');
  const app = await startDesktop({
    dist, tunnel: { command: 'yok' }, ports: [0], level: buildMini(), discord: { appId: '123', pipes: [pipe], gap: 0 },
  });
  cleanup.push(() => rm(dist, { recursive: true, force: true }), () => app.close());
  const url = `http://localhost:${app.port}`;
  const post = (body, origin = url) => fetch(`${url}/yerel/durum`, { method: 'POST', body, headers: { origin } }).then((r) => r.status);
  assert.match(await fetch(url).then((r) => r.text()), /name="discord"/);
  assert.equal(await post('{"place":"solo"}', 'https://kotu.example'), 403);
  assert.equal(await post('{bozuk'), 400);
  assert.equal(await post(`"${'x'.repeat(5000)}"`), 400);
  assert.equal(await post('{"place":"solo","stage":2,"language":"xx"}'), 400);
  assert.equal(await post('{"place":"solo","stage":2,"language":"tr"}'), 200);
  await until(() => fake.activities().length === 1);
  assert.equal(fake.activities()[0].state, 'Tek başına nöbette');
  assert.equal(await post('{"place":"solo","stage":2,"language":"en"}'), 200);
  await until(() => fake.activities().length === 2);
  assert.equal(fake.activities()[1].state, 'On shift alone');
  assert.equal(await post('null'), 200);
  await until(() => fake.activities().length === 3);
  assert.equal(fake.activities()[2], undefined);
});

test('kartın her resmi uygulamaya yüklenecek dosyalar arasında', () => {
  const files = new Set(readdirSync(new URL('../tools/exe/discord/', import.meta.url)));
  for (let color = 0; color < 4; color++) {
    const { assets } = describe(readState({ place: 'menu', color }), { party: 'p', since: 0 });
    for (const name of [assets.large_image, assets.small_image]) assert.ok(files.has(`${name}.png`), name);
  }
});
