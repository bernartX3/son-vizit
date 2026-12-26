import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encodeBC1, encodeBC5, mipChain, prepareTexture } from '../client/src/world/textures/blocks.js';

function image(size, paint) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set([...paint(x, y), 255], (y * size + x) * 4);
  return { data, width: size, height: size };
}

const from565 = (c) => [(c >> 11) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31];

function decodeBC1({ data, width, height }) {
  const out = image(width, () => [0, 0, 0]);
  const columns = Math.max(1, Math.ceil(width / 4));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = ((y >> 2) * columns + (x >> 2)) * 8;
      const c0 = data[at] | (data[at + 1] << 8);
      const c1 = data[at + 2] | (data[at + 3] << 8);
      const a = from565(c0);
      const b = from565(c1);
      const code = (data[at + 4 + (y & 3)] >> ((x & 3) * 2)) & 3;
      const f = c0 > c1 ? [0, 1, 1 / 3, 2 / 3][code] : [0, 1, 0.5, 0][code];
      out.data.set(a.map((v, i) => Math.round(v + (b[i] - v) * f)), (y * width + x) * 4);
    }
  }
  return out;
}

function decodeChannel(data, at, x, y) {
  const [hi, lo] = [data[at], data[at + 1]];
  const bit = ((y & 3) * 4 + (x & 3)) * 3;
  const code = Number((data.subarray(at + 2, at + 8).reduceRight((sum, v) => (sum << 8n) | BigInt(v), 0n) >> BigInt(bit)) & 7n);
  if (code === 0) return hi;
  if (code === 1) return lo;
  assert.ok(hi > lo, 'sekiz basamaklı kip');
  return Math.round(((8 - code) * hi + (code - 1) * lo) / 7);
}

function psnr(a, b, channels) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) for (const c of channels) { sum += (a.data[i + c] - b.data[i + c]) ** 2; n += 1; }
  return sum === 0 ? Infinity : 10 * Math.log10(255 ** 2 / (sum / n));
}

let seed = 3;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('BC1: düz renk, geçiş ve gürültü', () => {
  const flat = image(8, () => [255, 0, 132]);
  assert.ok(psnr(flat, decodeBC1(encodeBC1(flat)), [0, 1, 2]) > 38);
  const ramp = image(64, (x, y) => [x * 3 + 20, 60 + y, 120 - x]);
  assert.ok(psnr(ramp, decodeBC1(encodeBC1(ramp)), [0, 1, 2]) > 36);
  const rough = image(64, () => { const v = 90 + random() * 60; return [v, v * 0.9, v * 0.7]; });
  assert.ok(psnr(rough, decodeBC1(encodeBC1(rough)), [0, 1, 2]) > 30);
  const grey = image(64, (x) => { const v = 40 + x * 2; return [v, v, v]; });
  assert.ok(psnr(grey, decodeBC1(encodeBC1(grey)), [1]) > 40, 'pürüzlülük yeşilden okunur');
});

test('BC5: normal haritasının XY bileşenleri', () => {
  const bumps = image(32, (x, y) => [128 + 60 * Math.sin(x * 0.4), 128 + 60 * Math.cos(y * 0.5), 230]);
  const { data } = encodeBC5(bumps);
  assert.equal(data.length, 32 * 32);
  const back = image(32, (x, y) => {
    const at = ((y >> 2) * 8 + (x >> 2)) * 16;
    return [decodeChannel(data, at, x, y), decodeChannel(data, at + 8, x, y), 0];
  });
  assert.ok(psnr(bumps, back, [0, 1]) > 42);
});

test('mip zinciri 1x1e iner, renk doğrusal ortalanır, normal birim kalır', () => {
  const checker = image(16, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0]));
  const levels = mipChain(checker.data, 16, 'color');
  assert.deepEqual(levels.map((l) => l.width), [16, 8, 4, 2, 1]);
  assert.ok(Math.abs(levels[1].data[0] - 188) <= 1, `${levels[1].data[0]}`);
  const normals = image(8, () => { const x = random() - 0.5; const y = random() - 0.5; const l = Math.hypot(x, y, 1); return [x / l, y / l, 1 / l].map((v) => v * 127.5 + 127.5); });
  for (const { data } of mipChain(normals.data, 8, 'normal').slice(1)) {
    for (let i = 0; i < data.length; i += 4) {
      assert.ok(Math.abs(Math.hypot(data[i] - 127.5, data[i + 1] - 127.5, data[i + 2] - 127.5) - 127.5) < 1.5);
    }
  }
});

test('sıkıştırılmış boylar ve hız', (t) => {
  const size = 1024;
  const source = image(size, (x, y) => [(x * y) & 255, (x + y) & 255, x & 255]);
  const start = performance.now();
  const color = prepareTexture({ pixels: source.data, size, kind: 'color', compress: true });
  const normal = prepareTexture({ pixels: source.data, size, kind: 'normal', compress: true });
  t.diagnostic(`1024: renk + normal ${(performance.now() - start).toFixed(0)} ms`);
  assert.equal(color[0].data.length, (size * size) / 2);
  assert.equal(normal[0].data.length, size * size);
  assert.deepEqual(color.slice(-3).map((l) => l.data.length), [8, 8, 8]);
  assert.equal(prepareTexture({ pixels: source.data, size, kind: 'grey', compress: false })[1].data.length, 512 * 512 * 4);
});
