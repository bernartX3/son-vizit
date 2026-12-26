import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loudness, SpeechGate } from '../client/src/voice/gate.js';
import { StrainMeter } from '../client/src/voice/strain.js';
import { reach } from '../client/src/voice/Speaker.js';
import { JitterBuffer, Slicer } from '../client/src/voice/worklet.js';
import { Lobbies } from '../server/lobby.js';
import { NavGrid } from '../shared/nav.js';
import { EVENT } from '../shared/protocol.js';
import { isVoice, LOUD, packVoice, unpackVoice, VOICE, VOICE_END, voiceLevel } from '../shared/voice.js';
import { buildMini } from './miniLevel.js';

const tone = (from, count = VOICE.frame) => Float32Array.from({ length: count }, (_, i) => Math.sin((from + i) * 0.02) * 0.5);

test('paket biçimi: boş, büyük ve yabancı veri reddedilir', () => {
  const packet = packVoice(Uint8Array.of(7, 8, 9), 0.08);
  assert.deepEqual(unpackVoice(packet), { end: false, opus: Uint8Array.of(7, 8, 9) });
  assert.deepEqual(unpackVoice(packet.buffer.slice(0)).opus, Uint8Array.of(7, 8, 9));
  assert.equal(unpackVoice(VOICE_END).end, true);
  assert.ok(isVoice(Buffer.from(packet)));
  for (const bad of [null, 'ses', {}, new Uint8Array(0), Uint8Array.of(0), Uint8Array.of(0, 9), Uint8Array.of(2, 1, 1), Uint8Array.of(1, 1), new Uint8Array(VOICE.maxBytes + 1)]) {
    assert.equal(isVoice(bad), false);
    assert.equal(unpackVoice(bad), null);
  }
});

test('tampon düzensiz gelen sesi kesintisiz ve sırayla çalar', () => {
  const buffer = new JitterBuffer();
  const out = [];
  let sent = 0;
  const push = () => { buffer.push(tone(sent)); sent += VOICE.frame; };
  // Paketler 40 ms yerine 10-75 ms arayla gelir.
  const arrivals = [];
  for (let i = 0; i < 50; i++) arrivals.push(i * 40 + [0, 35, 5, 30][i % 4]);
  for (let ms = 0, next = 0; ms < 2000; ms += 128 / 48) {
    while (next < arrivals.length && arrivals[next] <= ms) { push(); next += 1; }
    const block = new Float32Array(128);
    buffer.pull(block);
    out.push(...block);
  }
  const start = out.findIndex((v) => v !== 0);
  assert.ok(start / 48 < 170, `ilk ses ${(start / 48).toFixed(0)} ms sonra`);
  let jump = 0;
  for (let i = start + 1; i < out.length; i++) jump = Math.max(jump, Math.abs(out[i] - out[i - 1]));
  assert.ok(jump < 0.02, `ses atladı: ${jump}`);
});

test('kısa söz bitince beklemeden çalınır, gecikme birikmez', () => {
  const buffer = new JitterBuffer();
  buffer.push(tone(0));
  const block = new Float32Array(128);
  buffer.pull(block);
  assert.ok(block.every((v) => v === 0), 'tampon dolmadan çalınmamalı');
  buffer.end();
  buffer.pull(block);
  assert.ok(block.some((v) => v !== 0));
  const { target } = buffer;
  for (let i = 0; i < 20; i++) buffer.pull(block);
  assert.equal(buffer.target, target, 'sözün bitmesi ağ kopması sayılmamalı');

  for (let i = 0; i < 12; i++) buffer.push(tone(i * VOICE.frame)); // 480 ms birden geldi
  for (let i = 0; i < 3000; i++) {
    if (i % 15 === 0) buffer.push(tone(0));
    buffer.pull(block);
  }
  assert.ok(buffer.waiting < buffer.target + 90 * 48, `gecikme ${(buffer.waiting / 48).toFixed(0)} ms kaldı`);
});

test('dilimleyici örnek kaybetmez', () => {
  const slices = [];
  const slicer = new Slicer(1920, (slice) => slices.push(slice));
  const input = tone(0, 1920 * 3);
  for (let i = 0; i < input.length; i += 128) slicer.push(input.subarray(i, i + 128));
  assert.deepEqual(Float32Array.from(slices.flatMap((s) => [...s])), input);
});

test('kapı konuşmada açılır, sabit gürültüde kapanır', () => {
  const gate = new SpeechGate();
  for (let i = 0; i < 100; i++) assert.equal(gate.feed(0.003), false);
  assert.equal(gate.feed(0.08), true);
  for (let i = 0; i < 9; i++) assert.equal(gate.feed(0.003), true, 'kelime arası kesilmemeli');
  gate.feed(0.003);
  assert.equal(gate.feed(0.003), false);
  let open = 0;
  for (let i = 0; i < 1000; i++) open += gate.feed(0.02) ? 1 : 0; // vantilatör
  assert.equal(gate.feed(0.02), false, `${open} dilim açık kaldı`);
  assert.ok(Math.abs(loudness(new Float32Array(100).fill(0.5)) - 0.5) < 1e-6);
});

test('ses yakında tam, uzakta susar', () => {
  assert.equal(reach(3), 1);
  assert.ok(reach(15) > 0.3 && reach(15) < 0.6);
  assert.equal(reach(30), 0);
});

test('sunucu sesi yalnız odaya, ölünün sesini yalnız ölülere iletir', () => {
  const level = buildMini();
  const lobbies = new Lobbies({ io: { to: () => ({ emit() {} }) }, level, nav: new NavGrid(level) });
  const seat = (name, code) => {
    const heard = [];
    const socket = {
      data: {}, heard, conn: { writeBuffer: [] }, join() {}, leave() {},
      emit: (event, id, packet) => event === EVENT.VOICE && heard.push([id, packet]),
    };
    if (code) lobbies.join(socket, code, name);
    else lobbies.create(socket, name);
    return socket;
  };
  const a = seat('A');
  const { lobby } = a.data.seat;
  const [b, c] = [seat('B', lobby.code), seat('C', lobby.code)];
  const outsider = seat('D');
  const talk = (from) => {
    for (const s of [a, b, c, outsider]) s.heard.length = 0;
    lobby.relayVoice(from.data.seat.member, VOICE_END);
    return [a, b, c, outsider].map((s) => s.heard.length);
  };
  assert.deepEqual(talk(a), [0, 1, 1, 0]);
  assert.equal(b.heard[0][0], a.data.seat.member.id);

  for (const s of [b, c]) lobby.setReady(s.data.seat.member, true);
  lobby.start(a.data.seat.member);
  const body = (s) => lobby.match.players.get(s.data.seat.member.id).body;
  body(b).status = 'dead';
  body(c).status = 'escaped';
  assert.deepEqual(talk(a), [0, 1, 1, 0], 'ölen, oynayanı duyar');
  assert.deepEqual(talk(b), [0, 0, 1, 0], 'oynayan, öleni duymaz');
  c.conn.writeBuffer.length = 100;
  assert.deepEqual(talk(a), [0, 1, 0, 0], 'hattı tıkalı oyuncuya ses yığılmaz');
  lobbies.close();
});

test('ses düzeyi paketle taşınır, susan mikrofon sıfır der', () => {
  for (const level of [0.01, 0.08, 0.3]) assert.ok(Math.abs(voiceLevel(packVoice(Uint8Array.of(1), level)) - level) < 0.005);
  assert.equal(voiceLevel(packVoice(Uint8Array.of(1), 0)), 0);
  assert.equal(voiceLevel(packVoice(Uint8Array.of(1), 7)), 1);
  assert.equal(voiceLevel(VOICE_END), 0);
});

test('duyarlık azaldıkça aynı fısıltı konuşma sayılmaz, yüksek ses hep sayılır', () => {
  const opens = (sense, level) => {
    const gate = new SpeechGate();
    gate.setSense(sense);
    return gate.feed(level);
  };
  assert.deepEqual([1, 0.5, 0].map((sense) => opens(sense, 0.013)), [true, false, false]);
  assert.deepEqual([1, 0.5, 0].map((sense) => opens(sense, 0.2)), [true, true, true]);
});

test('gürlük oyuncunun kendi sesine göredir: alçak sesli de gür sesli de aynı sınıra varır', () => {
  for (const usual of [0.012, 0.03, 0.06]) {
    const meter = new StrainMeter();
    for (let i = 0; i < 25 * 20; i++) meter.feed(usual * (0.8 + 0.4 * (i % 2)), true);
    assert.ok(meter.feed(usual, true) < LOUD, `olağan ses ${usual}`);
    assert.ok(meter.feed(usual / 3, true) < LOUD / 2, `fısıltı ${usual}`);
    assert.ok(meter.feed(usual * 3.2, true) >= LOUD, `bağırış ${usual}`);
  }
});

test('sürekli bağırmak sınırı yükseltmez, sınır ayarı kulağı ağırlaştırır', () => {
  const meter = new StrainMeter();
  for (let i = 0; i < 25 * 10; i++) meter.feed(0.03, true);
  for (let i = 0; i < 25 * 30; i++) meter.feed(0.15, true);
  assert.ok(meter.feed(0.15, true) >= LOUD);
  meter.setLimit(15);
  assert.ok(meter.feed(0.1, true) < LOUD);
});
