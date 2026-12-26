import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AdaptiveScale } from '../client/src/render/AdaptiveScale.js';
import { typical } from '../client/src/render/refresh.js';

/** Sabit gideri ve piksel gideri olan, 60 Hz ekrana yuvarlanan ekran kartı. */
function play(scale, seconds, { fixed = 3, pixels, refresh = 1000 / 60 }) {
  let time = 0, debt = 0, changes = 0;
  const means = [];
  while (time < seconds * 1000) {
    debt += fixed + pixels * scale.value ** 2;
    const ticks = Math.max(1, Math.ceil(debt / refresh - 1e-9));
    const ms = ticks * refresh;
    debt = Math.max(0, debt - ms);
    time += ms;
    means.push(ms);
    if (scale.frame(ms)) changes++;
  }
  const tail = means.slice(-120);
  return { changes, mean: tail.reduce((a, b) => a + b) / tail.length };
}

test('yetişen kartta çözünürlüğe dokunulmaz', () => {
  const s = new AdaptiveScale();
  assert.equal(play(s, 60, { pixels: 8 }).changes, 0);
  assert.equal(s.value, 1);
});

test('yetişemeyen kart üç saniyede 60 kareye iner, tabanın altına düşmez', () => {
  const s = new AdaptiveScale();
  const { mean } = play(s, 3.5, { pixels: 20 });
  assert.ok(mean < 17.9, String(mean));
  assert.ok(s.value > 0.6 && s.value < 0.95, String(s.value));
  const weak = new AdaptiveScale();
  play(weak, 10, { pixels: 200 });
  assert.equal(weak.value, 0.55);
});

test('yük geçince çözünürlük döner, tutmayan denemeler seyrekleşir', () => {
  const s = new AdaptiveScale();
  play(s, 5, { pixels: 30 });
  assert.ok(s.value < 0.8);
  play(s, 120, { pixels: 6 });
  assert.equal(s.value, 1);
  const edge = new AdaptiveScale();
  play(edge, 5, { pixels: 17 });
  assert.ok(play(edge, 600, { pixels: 17 }).changes < 16);
});

test('takılma ve arka plan sekmesi yavaşlık sayılmaz', () => {
  const s = new AdaptiveScale();
  for (let i = 0; i < 600; i++) assert.equal(s.frame(i % 12 ? 16.7 : 400), false);
  assert.equal(s.value, 1);
});

test('oyuncunun koyduğu kare sınırı yavaşlık sayılmaz, gerçekten yetişemeyen yine kısılır', () => {
  const s = new AdaptiveScale();
  for (let i = 0; i < 300; i++) s.frame(1000 / 30, 1000 / 30);
  assert.equal(s.value, 1);
  for (let i = 0; i < 300; i++) s.frame(50, 1000 / 30);
  assert.ok(s.value < 0.8);
});

test('hızlı ekranda kart geride kalırsa çözünürlük az düşer, hız artar', () => {
  const refresh = 1000 / 144;
  const near = new AdaptiveScale(refresh);
  const { mean } = play(near, 6, { fixed: 1.5, pixels: 8, refresh });
  assert.ok(mean < 8.9, String(mean));
  assert.ok(near.value >= 0.8 && near.value < 1, String(near.value));
  const far = new AdaptiveScale(refresh);
  play(far, 12, { fixed: 1.5, pixels: 13, refresh });
  assert.equal(far.value, 0.8);
  const edge = new AdaptiveScale(refresh);
  play(edge, 6, { fixed: 1.5, pixels: 13, refresh });
  assert.ok(play(edge, 600, { fixed: 1.5, pixels: 13, refresh }).changes < 16);
});

test('ekranın adımı, meşgul açılışın uzattığı karelere aldanmaz', () => {
  const steps = Array.from({ length: 40 }, (_, i) => (i % 3 ? 6.94 : 41));
  assert.equal(typical(steps), 6.94);
  assert.equal(typical([6.9, 6.9]), undefined);
});
