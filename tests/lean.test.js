import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ShaderChunk } from 'three';

const plain = { lights: ShaderChunk.lights_fragment_begin, shadow: ShaderChunk.shadowmap_pars_fragment };
const { leanLights, leanShadow } = await import('../client/src/render/leanLights.js');

// three.js güncellenip metin değişirse yama sessizce boşa düşerdi: burada görülür.
test('ışık döngülerinin üçü de katkısız ışığı atlar ve parantezler kapanır', () => {
  const out = leanLights(plain.lights);
  assert.equal(out.match(/if \( directLight\.visible && dot\(/g).length, 3);
  assert.equal(out.match(/if \( spotLight\.color\.r > 0\.0 \)/g).length, 1);
  assert.ok(!out.includes('texture2D( spotLightMap'));
  const count = (text, c) => text.split(c).length;
  assert.equal(count(out, '{'), count(out, '}'));
  assert.equal(count(out, '{') - count(plain.lights, '{'), 3);
});

test('gölge örnekleri three.js ile aynı noktalara düşer', () => {
  const out = leanShadow(plain.shadow);
  const spots = [...out.matchAll(/spin \* vec2\( ([-\d.]+), ([-\d.]+) \)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.equal(spots.length, 5);
  const phi = 1.234;
  const radius = [0.7, 1.3];
  spots.forEach(([x, y], i) => {
    const r = Math.sqrt((i + 0.5) / 5);
    const theta = i * 2.399963229728653 + phi;
    const [c, s] = [Math.cos(phi), Math.sin(phi)];
    assert.ok(Math.abs((c * x - s * y) * radius[0] - Math.cos(theta) * r * radius[0]) < 1e-5);
    assert.ok(Math.abs((s * x + c * y) * radius[1] - Math.sin(theta) * r * radius[1]) < 1e-5);
  });
});
