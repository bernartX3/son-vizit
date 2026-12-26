import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import { Howler } from 'howler';

import { AudioEngine, MAX_SPATIAL } from '../client/src/audio/AudioEngine.js';
import { ALL_NAMES, BEDS, FAR, LOOPS, ENTITY_STEPS, SCARES, SOUND, STEPS } from '../client/src/audio/names.js';
import { existsSync, readFileSync } from 'node:fs';
import { parseBank } from '../client/src/audio/load.js';
import { SoundDirector } from '../client/src/audio/SoundDirector.js';
import { distance, distanceGain, obstruction } from '../client/src/audio/spatial.js';
import { ROOMS } from '../client/src/audio/impulses.js';
import { buildHospital } from '../shared/level/hastane.js';
import { createWorld } from '../shared/world.js';
import { CollisionWorld } from '../shared/collision.js';

function param() {
  return {
    value: 0,
    setValueAtTime(value) { this.value = value; },
    setTargetAtTime(value, time, tau) { this.value = value; this.tau = tau; },
    cancelScheduledValues() {},
  };
}

function context() {
  const nodes = [];
  function node(keys = '') {
    const result = {
      outputs: new Set(),
      connect(target) { this.outputs.add(target); },
      disconnect() { this.outputs.clear(); },
    };
    for (const key of keys.split(' ')) result[key] = param();
    nodes.push(result);
    return result;
  }
  const position = 'positionX positionY positionZ';
  return {
    nodes, state: 'running', currentTime: 0, sampleRate: 48000,
    listener: node(position + ' forwardX forwardY forwardZ upX upY upZ'),
    async resume() { this.state = 'running'; },
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 2);
      return {
        duration: length / sampleRate, sampleRate,
        channels: [],
        copyToChannel(data, i) { this.channels[i] = data.slice(); },
      };
    },
    createBufferSource() {
      return Object.assign(node('playbackRate'), {
        start() { this.playing = true; },
        stop() { this.playing = false; },
      });
    },
    createGain: () => node('gain'),
    createPanner: () => node(position),
    createBiquadFilter: () => node('frequency Q'),
    createConvolver: () => node(),
    createDynamicsCompressor: () => node('threshold knee ratio attack release'),
    createWaveShaper: () => node(),
  };
}

const RATE = 48000;
// Ham sesler (49 MB) depoda durmaz, tools/ses/uret.py üretir. Yoksa bu dosya atlanır.
const at = (path) => new URL('../tools/ses/cikti/' + path, import.meta.url);
const file = (path) => readFileSync(at(path));
const missing = !existsSync(at('banka.json')) && 'tools/ses/cikti yok; önce tools/ses/uret.py çalıştırılır';
const manifest = missing ? {} : JSON.parse(file('banka.json'));
const savedFetch = globalThis.fetch;
let requests = 0, decoding = 0, highWater = 0;

function pack(header, content) {
  const json = Buffer.from(JSON.stringify(header));
  const prefix = Buffer.alloc(8);
  prefix.write('SVS1');
  prefix.writeUInt32LE(json.length, 4);
  return Uint8Array.from(Buffer.concat([prefix, json, ...content])).buffer;
}

function fixture() {
  const sesler = {}, content = [];
  let bas = 0;
  for (const [name, entry] of Object.entries(manifest)) {
    const part = file(name + '.wav');
    sesler[name] = { bas, boy: part.length, dongu: entry.dongu ? [entry.donguBas, entry.donguSon] : null };
    bas += part.length;
    content.push(part);
  }
  return pack({ sesler }, content);
}

const binary = fixture();
async function decode(bytes) {
  highWater = Math.max(highWater, ++decoding);
  await Promise.resolve();
  decoding--;
  const buf = Buffer.from(bytes);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.readUInt16LE(20), 1);
  assert.equal(buf.readUInt32LE(24), RATE);
  assert.equal(buf.readUInt16LE(34), 16);
  assert.equal(buf.readUInt32LE(40), buf.length - 44);
  const count = buf.readUInt16LE(22);
  const frames = (buf.length - 44) / (2 * count);
  const channels = Array.from({ length: count }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) channels[c][i] = buf.readInt16LE(44 + 2 * (i * count + c)) / 32768;
  }
  return { duration: frames / RATE, channels, data: channels[0] };
}

// Üreticideki FFT'den bağımsız doğrulama için K süzgeci zaman alanında.
function filter(signal, b0, b1, b2, a1, a2) {
  let s1 = 0, s2 = 0;
  for (let i = 0; i < signal.length; i++) {
    const x = signal[i];
    const y = x * b0 + s1;
    s1 = b1 * x - a1 * y + s2;
    s2 = b2 * x - a2 * y;
    signal[i] = y;
  }
}

function loudness(channels) {
  const energy = new Float64Array(channels[0].length);
  for (const channel of channels) {
    const x = Float64Array.from(channel);
    filter(x, 1.53512486, -2.69169619, 1.19839281, -1.69065929, 0.73248077);
    filter(x, 1, -2, 1, -1.99004745, 0.99007225);
    for (let i = 0; i < energy.length; i++) energy[i] += x[i] * x[i];
  }
  const size = Math.min(energy.length, 19200), blocks = [];
  for (let i = 0; i + size <= energy.length; i += 4800) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += energy[j];
    blocks.push(sum / size);
  }
  const mean = (values) => values.reduce((a, b) => a + b) / values.length;
  const gate = mean(blocks) * 0.1;
  return -0.691 + 10 * Math.log10(mean(blocks.filter((b) => b >= gate)));
}

const ctx = context();
const audio = new AudioEngine();
const progress = [];
const origin = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0 };
const state = { listener: origin, ambience: 'hol', threat: 0, sanity: 1 };
const point = { x: 0, y: 1.62, z: -5 };
const saved = { ctx: Howler.ctx, masterGain: Howler.masterGain, state: Howler.state, autoUnlock: Howler.autoUnlock };
const voice = (name) => [...audio.voices].find((v) => Array.isArray(name) ? name.includes(v.name) : v.name === name);
const data = (name) => audio.samples.buffers.get(name).data;

describe('ses sistemi', { skip: missing }, () => {
  before(async () => {
    Object.assign(Howler, { ctx, state: 'running', autoUnlock: false, masterGain: ctx.createGain() });
    globalThis.fetch = async (url) => {
      assert.equal(url, '/sesler/banka.bin');
      requests++;
      return { ok: true, arrayBuffer: async () => binary };
    };
    ctx.decodeAudioData = decode;
    await Promise.all([audio.load((text) => progress.push(text)), audio.load()]);
    assert.equal(audio.failed, false);
  });

  afterEach(() => {
    audio.stopAll();
    audio.setCollision(null);
    ctx.state = 'running';
    assert.equal(Howler._howls.length, 0);
    assert.ok(ctx.nodes.every((n) => !n.playing && !n.outputs.size));
  });

  after(() => {
    globalThis.fetch = savedFetch;
    Object.assign(Howler, saved);
  });

  function stats(samples) {
    let sum = 0;
    let peak = 0;
    let energy = 0;
    let change = 0;
    let prev = 0;
    for (const x of samples) {
      peak = Math.max(peak, Math.abs(x));
      sum += x;
      energy += x * x;
      change += (x - prev) ** 2;
      prev = x;
    }
    return { peak, dc: sum / samples.length, rms: Math.sqrt(energy / samples.length), brightness: change / energy };
  }

  test('tek SVS1 isteği, altı çözücü ve banka ile birebir ad eşlemesi', () => {
    assert.equal(requests, 1);
    assert.equal(highWater, 6);
    assert.ok(progress.length >= 4);
    assert.equal(progress.at(-1)[1].yuzde, '%100');
    assert.deepEqual(new Set(Object.keys(manifest)), ALL_NAMES);
    assert.deepEqual(new Set(audio.samples.buffers.keys()), ALL_NAMES);
    const entry = { bas: 0, boy: 2, dongu: null };
    const small = (overrides) => pack({ sesler: { ç: { ...entry, ...overrides } } }, [Buffer.alloc(2)]);
    assert.equal(parseBank(small()).entries[0][0], 'ç');
    for (const bad of [{ bas: -1 }, { bas: 1 }, { boy: 0 }, { boy: 3 }, { dongu: [1, 1] }]) {
      assert.throws(() => parseBank(small(bad)));
    }
    assert.throws(() => parseBank(binary.slice(1)));
    assert.throws(() => parseBank(binary.slice(0, 20)));
  });

  test('eksik banka ve bozuk parça sessiz kalır, kısmi yükleme yayınlanmaz', async () => {
    const fetch = globalThis.fetch;
    try {
      for (const mode of ['missing', 'decode']) {
        if (mode === 'missing') globalThis.fetch = async () => ({ ok: false });
        else {
          globalThis.fetch = fetch;
          ctx.decodeAudioData = async () => { throw Error('Opus'); };
        }
        const engine = new AudioEngine();
        await engine.load();
        assert.equal(engine.failed, true);
        engine.play(SOUND.BELL);
        engine.update(1, state);
        assert.equal(engine.voices.size, 0);
        assert.ok(!engine.bank && !engine.samples);
      }
    } finally {
      globalThis.fetch = fetch;
      ctx.decodeAudioData = decode;
    }
  });

  test('48 kHz PCM, DC, uçlar, tepe, kanal bütçesi ve sınıf başına 1 LU', () => {
    let seconds = 0;
    const groups = new Map();
    for (const [name, buffer] of audio.samples.buffers) {
      const { channels, duration } = buffer;
      const entry = manifest[name];
      assert.equal(channels.length, entry.kanal, name);
      assert.equal(channels.length, name.startsWith('bed_') || ['drone','bow','pulse'].includes(name) ? 2 : 1);
      seconds += duration * channels.length;
      assert.ok(duration >= 0.1 && duration <= 14, name);
      for (const samples of channels) {
        const { peak, dc, rms } = stats(samples);
        assert.ok(peak <= 10 ** (-1/20) && rms > 0.003, name);
        assert.ok(Math.abs(dc) < 0.000002, name);
        assert.equal(samples[0], 0, name);
        assert.equal(samples.at(-1), 0, name);
      }
      const key = name.startsWith('step_') ? name.split('_')[2] : name.replace(/_\d+$/, '').replace(/^(far|bed)_.+$/, '$1');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(loudness(channels));
    }
    assert.ok(seconds <= 530);
    for (const [key, values] of groups) assert.ok(Math.max(...values) - Math.min(...values) <= 1, key);
  });

  test('döngü uçları ve Opus payından bağımsız oynatma noktaları', () => {
    assert.deepEqual(new Set(audio.samples.loops.keys()), LOOPS);
    for (const name of LOOPS) {
      const { donguBas, donguSon } = manifest[name];
      assert.ok(donguSon - donguBas >= 6 - 1e-8 && donguSon - donguBas <= 14);
      const a = Math.round(donguBas * RATE), b = Math.round(donguSon * RATE);
      for (const x of audio.samples.buffers.get(name).channels) {
        assert.ok(a > 0 && b < x.length && Math.abs(x[a]-x[b-1]) < 0.005, name);
        assert.ok(stats(x.subarray(a, a + 2400)).rms > stats(x).rms * 0.12, name);
      }
      audio.loop(name, name, null);
      const source = ctx.nodes.find((n) => n.buffer === audio.samples.buffers.get(name) && n.playing);
      assert.ok(source.loop);
      assert.equal(source.loopStart, donguBas);
      assert.equal(source.loopEnd, donguSon);
    }
  });

  test('beş stereo odada ilk yansımalar ve geç kuyruğun tiz kaybı', () => {
    assert.equal(audio.samples.impulses.length, 5);
    audio.update(0.1, state);
    for (const [i, ir] of audio.samples.impulses.entries()) {
      assert.equal(ir.sampleRate, ctx.sampleRate);
      assert.equal(ir.duration, ROOMS[i][0]);
      assert.equal(audio.mix.rooms[i].reverb.buffer, ir);
      assert.notDeepEqual(ir.channels[0], ir.channels[1]);
      for (const x of ir.channels) {
        const early = stats(x.slice(0, x.length / 2));
        const late = stats(x.slice(x.length / 2));
        assert.ok(early.peak > 0.3 && early.rms > 6 * late.rms);
        assert.ok(late.brightness < early.brightness);
      }
    }
  });

  test('sekiz ayrı yüzeyde altı yürüyüş, dört koşu ve dört sürtünme', () => {
    assert.equal(Object.keys(STEPS).length, 8);
    const timbres = new Set();
    for (const variants of Object.values(STEPS)) {
      const rms = [];
      for (const gait of ['crouch', 'walk', 'sprint']) {
        const names = variants[gait];
        assert.ok(names.length >= (gait === 'walk' ? 6 : 4));
        const values = names.map((name) => stats(data(name)));
        assert.equal(new Set(values.map((v) => v.brightness.toFixed(6))).size, names.length);
        rms.push(values.reduce((s,v) => s+v.rms,0) / values.length);
        if (gait === 'walk') timbres.add(values.reduce((s,v) => s+v.brightness,0).toFixed(4));
      }
      assert.ok(rms[0] < rms[1] && rms[1] < rms[2]);
    }
    assert.equal(timbres.size, 8);
    assert.ok(ENTITY_STEPS.length >= 6);
    for (const name of ENTITY_STEPS) assert.ok(data(name).length > RATE * 0.64);
  });

  test('aksak tekerde çift darbe ardından gıcırtı', () => {
    for (const name of SOUND.WHEEL) {
      const wheel = data(name);
      const peak = (from, to) => stats(wheel.slice(from * RATE, to * RATE)).peak;
      assert.ok(peak(0, 0.03) > 0.35);
      assert.ok(peak(0.063, 0.088) > 1.6 * peak(0.042, 0.061));
      assert.ok(peak(0.114, 0.19) > 0.09);
    }
  });

  test('ani efektler sert ataklı, kuyruğu sönen ve sınırlayıcıya bağlı', () => {
    assert.ok(SCARES.length >= 5);
    for (const name of SCARES) {
      const samples = data(name);
      assert.ok(samples.length >= 0.4 * RATE && samples.length <= 3.2 * RATE);
      assert.ok(stats(samples.slice(0, RATE * 0.025)).peak > 0.57);
      assert.ok(stats(samples.slice(RATE * 1.6)).peak < 0.34);
      audio.play(name);
    }
    assert.ok(audio.mix.world.outputs.has(audio.mix.limit));
    assert.ok(audio.mix.limit.outputs.has(audio.mix.clip));
    assert.ok(stats(audio.mix.clip.curve).peak < 1);
    assert.ok(audio.mix.clip.outputs.has(Howler.masterGain));
  });

  test('koridorda mesafe, kapalı kapı ve kat farkı birbirinden bağımsız sönüm getirir', () => {
    const world = new CollisionWorld();
    const door = world.add({ x0: -1, x1: 1, y0: 0, y1: 3, z0: -3, z1: -2 });
    assert.equal(distance(origin, point), 5);
    assert.equal(distanceGain(0), 1);
    assert.ok(distanceGain(3) > distanceGain(10) && distanceGain(10) > distanceGain(20));
    const blocked = obstruction(origin, point, world);
    door.door = 'closed';
    const closed = obstruction(origin, point, world);
    assert.ok(closed.frequency < blocked.frequency && closed.gain < blocked.gain);
    door.door = null;
    const upstairs = obstruction(origin, { ...point, y: 4.1 }, world);
    door.enabled = false;
    const open = obstruction(origin, point, world);
    assert.deepEqual(open, obstruction(origin, origin, world));
    assert.ok(open.frequency > blocked.frequency && blocked.frequency > upstairs.frequency);
    assert.ok(open.gain > blocked.gain && blocked.gain > upstairs.gain);
    assert.ok(obstruction(origin, { ...point, y: 4.1 }, world).gain < open.gain);
  });

  test('dinleyici -Z yönünde, HRTF kaynağın engeli saniyede en çok sekiz kez sınanır', () => {
    let rays = 0;
    let blocked = true;
    audio.setCollision({
      raycast(x, y, z, dx, dy, dz, max) {
        assert.deepEqual([x, y, z], [0, 1.62, 0]);
        assert.equal(Math.hypot(dx, dy, dz), 1);
        assert.ok(dz < 0 && max < 5);
        rays++;
        return { box: blocked ? {} : null };
      },
    });
    audio.update(0.1, state);
    assert.equal(ctx.listener.forwardZ.value, -1);
    audio.loop('motor', SOUND.GENERATOR_RUN, point);
    const { space } = voice(SOUND.GENERATOR_RUN);
    assert.equal(space.input.panningModel, 'HRTF');
    assert.equal(space.input.distanceModel, 'inverse');
    const muffled = space.filter.frequency.value;
    blocked = false;
    for (let i = 0; i < 60; i++) {
      audio.update(1 / 60, state);
      ctx.currentTime += 1 / 60;
    }
    assert.ok(rays > 1 && rays <= 8);
    assert.ok(space.filter.frequency.value > muffled && space.filter.frequency.tau > 0);
    assert.equal(space.level.gain.value, 1);
    audio.update(0.1, { ...state, listener: { ...origin, yaw: Math.PI / 2, pitch: Math.PI / 6 } });
    assert.ok(ctx.listener.forwardX.value < -0.86 && ctx.listener.forwardY.value > 0.49);
  });

  test('ortam ve korkutma sesleri ayrı kısılır, ötekiler etkilenmez', () => {
    audio.setTrims({ ambience: 0.5, scares: 0 });
    for (const [id, name, gain] of [['ortam', BEDS.hol, 0.5], ['motor', SOUND.GENERATOR_RUN, 1]]) {
      audio.loop(id, name, null);
      assert.equal(audio.loops.get(id).gain, gain, name);
    }
    assert.equal(audio.play(SCARES[0]).gain, 0);
    assert.equal(audio.play(SOUND.BELL).gain, 1);
    audio.setTrims({ ambience: 1, scares: 1 });
    audio.loop('ortam', BEDS.hol, null);
    assert.equal(audio.loops.get('ortam').gain, 1, 'çalan ses de değişmeli');
  });

  test('Howler ses düzeyi, askıda kuyruksuz oynatma, bitiş, tekrar kullanım ve temizlik', async () => {
    audio.setVolume(0.42);
    assert.equal(Howler.volume(), 0.42);
    assert.equal(Howler.masterGain.gain.value, 0.42);
    audio.setVolume(1);
    ctx.state = 'suspended';
    for (let i = 0; i < 30; i++) {
      audio.play(SOUND.BELL, point);
      audio.loop('a', SOUND.GENERATOR_RUN, point);
      audio.footstep('wood', point);
      audio.update(0.1, state);
    }
    await audio.unlock();
    assert.equal(audio.voices.size, 0);
    audio.play(SOUND.BELL, point, { rate: 1.2, gain: 0.75 });
    const source = ctx.nodes.find((n) => n.playing);
    assert.equal(source.buffer, audio.samples.buffers.get(SOUND.BELL));
    assert.equal(source.playbackRate.value, 1.2);
    assert.equal(audio.bank.playing(), true);
    source.onended();
    assert.equal(audio.voices.size, 0);
    assert.equal(audio.bank.playing(), false);
    assert.equal(source.outputs.size, 0);
    audio.loop('a', SOUND.GENERATOR_RUN, point);
    audio.loop('a', SOUND.GENERATOR_RUN, origin, { gain: 0.3 });
    assert.equal(audio.voices.size, 1);
    assert.equal(audio.loops.get('a').space.input.positionZ.value, 0);
    assert.equal(audio.loops.get('a').sound.gain.value, 0.3);
    audio.stopLoop('a');
    assert.equal(audio.spatial, 0);
    audio.play(SOUND.BELL);
    ctx.state = 'suspended';
    audio.stopAll();
    audio.stopAll();
    await audio.unlock();
    audio.play(SOUND.ENTITY.ATTACK);
    assert.equal(audio.voices.size, 1);
  });

  test('24 uzamsal seste önce en uzak düşük öncelikli ses çalınır', () => {
    audio.update(0.1, state);
    audio.play('far_drop', { ...point, z: -29 });
    audio.play('far_rattle', point);
    for (let i = 2; i < MAX_SPATIAL; i++) audio.play(SOUND.DOORS.wood.open, point);
    assert.equal(audio.spatial, 24);
    audio.play(SOUND.WHEEL, point);
    assert.equal(voice('far_drop'), undefined);
    assert.ok(voice('far_rattle'));
    audio.play(SOUND.ENTITY.ATTACK, point);
    audio.play('far_metal', point);
    assert.ok(!voice('far_metal') && !voice('far_rattle'));
    assert.ok(voice(SOUND.WHEEL) && voice(SOUND.ENTITY.ATTACK));
    assert.equal(ctx.nodes.filter((n) => n.panningModel && n.outputs.size).length, MAX_SPATIAL);
    audio.footstep('wood', point, { self: true, gait: 'sprint' });
    assert.ok([...audio.voices].some((v) => STEPS.wood.sprint.includes(v.name) && !v.space));
    assert.equal(audio.spatial, MAX_SPATIAL);
  });

  test('yatak ve elektrik iki saniyede karışır, av aniden yükselir ve kaybedince yavaş çözülür', () => {
    audio.update(2, state);
    const initial = voice(BEDS.hol).gain;
    const room = { ...state, ambience: 'islak', power: true, threat: 0.46 };
    audio.update(1, room);
    assert.equal(voice(BEDS.hol).gain, initial / 2);
    const hum = audio.loops.get('mains').gain;
    const slow = voice(SOUND.DRONE).rate;
    audio.update(1, room);
    assert.equal(voice(BEDS.hol), undefined);
    assert.equal(audio.loops.get('mains').gain, 2 * hum);
    assert.ok(voice(BEDS.islak));
    audio.update(0.016, { ...room, entity: { ...point, mode: 'hunt' } });
    assert.ok(voice(SOUND.DRONE).rate > slow);
    for (const name of [SOUND.DRONE, SOUND.BOW, SOUND.PULSE]) assert.ok(voice(name).gain > 0.09);
    assert.ok(voice(BEDS.islak).gain < initial);
    assert.ok(voice(SOUND.ENTITY.CHASE).space);
    const high = voice(SOUND.DRONE).gain;
    audio.update(1, { ...state, entity: { ...point, mode: 'search' } });
    assert.ok(voice(SOUND.DRONE).gain < high && voice(SOUND.DRONE).gain > high * 0.7);
  });

  test('saklanma ve düşük akıl sağlığı dünyayı boğar, fısıltılar ve sahte adımlar arkadan gelir', () => {
    audio.update(1, { ...state, sanity: 0.5 });
    const clear = audio.mix.world.frequency.value;
    audio.loop('motor', SOUND.GENERATOR_RUN, point);
    for (let i = 0; i < 6; i++) audio.update(1, { ...state, sanity: 0.09, hurt: true, hidden: true });
    assert.ok(audio.mix.world.frequency.value < clear / 5);
    assert.ok(voice(SOUND.GENERATOR_RUN).sound.rate.value < 1);
    assert.equal(voice(SOUND.HEART).sound.rate.value, voice(SOUND.HEART).rate);
    assert.ok(voice(SOUND.HELD));
    assert.ok(voice(SOUND.WHISPER).point.z > 0);
    assert.ok([...audio.voices].some((v) => v.name.startsWith('step_') && v.point.z > 0));
    audio.update(1, state);
    assert.ok(!audio.scene.hidden);
    assert.equal(voice(SOUND.GENERATOR_RUN).sound.rate.value, 1);
  });

  test('aksak teker yalnız hareketle döner ve yaratığın adımından bağımsızdır', () => {
    for (const x of [0, 0.1, 0.1, 0.1, 0.31, 0.46, 0.47]) {
      audio.update(0.1, { ...state, entity: { ...point, mode: 'patrol', x } });
    }
    for (const x of [0.74, 1.1, 1.48]) audio.update(0.1, { ...state, entity: { ...point, mode: 'hunt', x } });
    assert.ok(voice(SOUND.WHEEL).point.x > 1.3);
    audio.footstep('wood', point, { entity: true });
    assert.equal([...audio.voices].filter((v) => SOUND.WHEEL.includes(v.name)).length, 2);
    assert.ok(ENTITY_STEPS.some(voice));
  });

  test('her ortamın yatak karışımı farklı, uzak olay konumlu ve aralıklı', () => {
    const mixes = new Set();
    for (const ambience of ['hol', 'koridor', 'oda', 'islak', 'bodrum', 'tunel', 'cati']) {
      audio.update(2, { ...state, ambience });
      const levels = Object.values(BEDS).map((name) => voice(name)?.gain ?? 0);
      assert.ok(levels.filter((level) => level > 0).length === 1);
      mixes.add(levels.join(','));
      audio.stopAll();
    }
    assert.equal(mixes.size, 7);
    audio.update(5, state);
    assert.equal(audio.spatial, 0);
    audio.update(10, state);
    const far = [...audio.voices].filter((v) => v.space);
    assert.equal(far.length, 1);
    const metres = distance(origin, far[0].point);
    assert.ok(metres >= 8 && metres <= 21);
    audio.update(8, state);
    assert.equal(audio.spatial, 1);
  });

  test('bütün çeşitlerde tekrar engeli, perde ve gürlük payı', () => {
    const sets = [
      SOUND.WHEEL, SCARES, SOUND.CRANK, SOUND.CHAIN_CUT, SOUND.HEART, SOUND.TIRED, SOUND.WHISPER,
      ...Object.values(SOUND.ENTITY), ...Object.values(SOUND.DOORS.wood), ...Object.values(SOUND.DOORS.metal),
    ];
    for (const set of sets) {
      if (!Array.isArray(set)) continue;
      let previous;
      for (let i = 0; i < 10; i++) {
        const v = audio.play(set);
        assert.ok(set.includes(v.name));
        assert.notEqual(v.name, previous);
        assert.ok(v.rate >= 0.96 && v.rate <= 1.04);
        assert.ok(Math.abs(20 * Math.log10(v.gain)) <= 1.5);
        previous = v.name;
      }
    }
    assert.ok(FAR.length >= 14);
  });

  test('fısıltı kulak değiştirir, tek adım arkada ve üst kat kaynağı yukarıda', () => {
    audio.update(2, { ...state, sanity: 0 });
    const whisper = voice(SOUND.WHISPER);
    const first = whisper.point.x;
    audio.update(0.27, { ...state, sanity: 0 });
    audio.update(0.4, { ...state, sanity: 0 });
    assert.ok(first * whisper.point.x < 0);
    audio.update(0.65, { ...state, sanity: 0 });
    assert.equal([...audio.voices].filter((v) => v.name.startsWith('step_')).length, 1);
    audio.footstep('tile', { x: 0, y: 4, z: -1 });
    assert.ok([...audio.voices].at(-1).space.input.positionY.value > origin.y);
  });

  test('maçtan gelen kip, iş, kapı ve darbe olayları doğru kümeyi seçer', () => {
    const director = new SoundDirector(audio);
    const world = createWorld(buildHospital());
    const player = { battery: 1, sanity: 1, flashlightOn: false, status: 'ok' };
    const session = { world, place: world, holding: () => world, player, you: 'me', goals: {}, entity: { ...point, mode: 'patrol' } };
    const frame = { player, steps: [], visions: [], camera: { position: origin, rotation: { x: 0, y: 0 } } };
    director.setSession(session);
    director.update(2, frame);
    assert.ok(voice(SOUND.ENTITY.PATROL));
    session.entity.mode = 'investigate';
    director.update(1.6, frame);
    assert.ok(voice(SOUND.ENTITY.SUSPECT));
    for (const [type, set] of [['voice', 'ROAR'], ['attack', 'ATTACK'], ['lost', 'LOST']]) {
      director.event(['entity', { type, kind: 'roar' }]);
      assert.ok(voice(SOUND.ENTITY[set]));
    }
    director.event(['strike', { id: 'me' }]);
    assert.ok(voice(SOUND.HURT));
    const doors = [...world.doors.values()];
    director.event(['door', { id: doors.find((d) => d.def.lock === 'chain').def.id, open: true }]);
    director.event(['rattle', { id: doors.find((d) => !d.def.lock).def.id }]);
    assert.ok(voice(SOUND.DOORS.metal.open) && voice(SOUND.DOORS.wood.locked));
    director.event(['work', { type: 'generator', on: true }]);
    director.update(0.1, frame);
    assert.ok(voice(SOUND.CRANK) && !voice(SOUND.GENERATOR_RUN));
    director.event(['power', {}]);
    assert.ok(voice(SOUND.IGNITION) && voice(SOUND.GENERATOR_RUN).loop);
    director.event(['work', { type: 'chain', on: true }]);
    director.update(0.1, frame);
    assert.ok(voice(SOUND.CHAIN_CUT));
    director.event(['chain-cut', {}]);
    assert.ok(voice(SOUND.CHAIN_BREAK));
  });

  test('hastanede 24 konumlu sesin güncelleme bütçesi', (t) => {
    const level = buildHospital();
    audio.setCollision(createWorld(level).collision);
    const frame = { ...state, listener: { ...origin, z: -12 }, threat: 0.25 };
    audio.update(2, frame);
    for (let i = 0; i < MAX_SPATIAL; i++) audio.loop(i, SOUND.GENERATOR_RUN, level.rounds[i % level.rounds.length]);
    const frames = 2400;
    const costs = new Float64Array(frames);
    for (let i = -180; i < frames; i++) {
      ctx.currentTime += 1/60;
      frame.listener.x = Math.sin(i / 36);
      frame.listener.yaw += 0.01;
      audio.scene.far = 100;
      const start = performance.now();
      audio.update(1/60, frame);
      if (i >= 0) costs[i] = performance.now() - start;
    }
    // Bilgisayar meşgulken ölçüm şişer: aynı iş 12 bölümde tartılır, en sakin bölüm sayılır.
    const part = frames / 12;
    const p95 = Math.min(...Array.from({ length: 12 }, (_, i) => costs.slice(i * part, (i + 1) * part).sort()[Math.floor(part * 0.95)]));
    t.diagnostic('Web Audio taklidi, p95 ' + p95.toFixed(4) + ' ms');
    assert.equal(audio.spatial, MAX_SPATIAL);
    assert.ok(p95 < 0.4);
  });

  test('geçersiz oynatma ses ayırmaz, aynı adım üst üste seçilmez', () => {
    audio.play(SOUND.ENTITY.ATTACK, point, { rate: 0 });
    audio.play(SOUND.ENTITY.ATTACK, point, { gain: NaN });
    audio.play('missing', point);
    assert.equal(audio.voices.size, 0);
    let previous;
    for (let i = 0; i < 12; i++) {
      audio.footstep('tile', point);
      const current = [...audio.voices].at(-1);
      assert.notEqual(current.name, previous);
      previous = current.name;
    }
  });
});
