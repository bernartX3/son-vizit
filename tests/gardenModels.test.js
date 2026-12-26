import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Ray, Vector2, Vector3 } from 'three';

import { GARDEN_MODELS } from '../client/src/world/outside/gardenModels.js';

const limits = {
  havuz: [3, 0, 3.1, -3, 3, 9000],
  lamba: [.4, 0, 3.6, -.4, .4],
  bank: [.9, 0, .85, -.3, .3],
  vazo: [.4, 0, 1.5, -.4, .4],
  salincak: [1.6, 0, 2.4, -.6, .6],
  salincakOturak: [.5, -1.75, 0, -.3, .3],
  kamelya: [2.2, 0, 3.6, -2.2, 2.2],
  kuyu: [.85, 0, 2.3, -.85, .85],
  ambulans: [.95, 0, 2.25, -2.45, 2.45, 9000],
  camasirlik: [2.4, 0, 2, -.3, .3],
  revak: [3.4, 0, 5.2, 0, 3, 7000],
  saatKulesi: [2.2, 0, 9, -2.2, 2.2, 7000],
  catiPenceresi: [.8, 0, 1.9, -1.6, 0],
  baca: [.55, 0, 2.4, -.55, .55],
  balkon: [1.6, -.5, 1.1, 0, 1.3],
  oluk: [.09, 0, 8, 0, .18],
};
const materials = new Set(['plaster', 'concrete', 'screed', 'wood', 'metal']);
const eps = 1e-5;

function checkSolid({ material, tone, geometry }, label) {
  assert.ok(materials.has(material), label);
  const rgb = Array.isArray(tone) ? tone : [tone, tone, tone];
  assert.ok(rgb.length === 3 && rgb.every((x) => Number.isFinite(x) && x >= 0 && x <= 1), label);
  assert.ok(geometry instanceof BufferGeometry, label);
  const { position, normal, uv } = geometry.attributes;
  const { index } = geometry;
  assert.ok(index && index.count >= 12 && index.count % 3 === 0, label);
  for (const attr of [position, normal, uv]) {
    assert.equal(attr.itemSize, attr === uv ? 2 : 3, label);
    assert.equal(attr.count, position.count, label);
    assert.ok(attr.array.every(Number.isFinite), label);
  }
  const read = (attribute, Type) => Array.from({ length: attribute.count }, (_, i) => new Type().fromBufferAttribute(attribute, i));
  const points = read(position, Vector3), normals = read(normal, Vector3), texels = read(uv, Vector2);
  for (const n of normals) assert.ok(Math.abs(n.length() - 1) < eps, label + ' birim normal');

  // Pahlar ve UV dikişlerinde aynı konum için birden fazla dizin gerekir.
  const keys = points.map((p) => p.toArray().join(','));
  const edges = new Map();
  const adjacent = Array.from({ length: index.count / 3 }, () => []);
  const volumes = [];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    assert.ok(ids.every((a) => Number.isInteger(a) && points[a]), label);
    const [a, b, c] = ids.map((j) => points[j]);
    const cross = b.clone().sub(a).cross(c.clone().sub(a));
    assert.ok(cross.lengthSq() > 1e-20, label + ' sıfır alan ' + i / 3);
    volumes.push(cross.dot(a));
    cross.normalize();
    ids.forEach((j, k) => {
      assert.ok(cross.dot(normals[j]) > 0, label + ' ters normal ' + i / 3);
      const next = ids[(k + 1) % 3];
      const length = points[j].distanceTo(points[next]);
      assert.ok(Math.abs(texels[j].distanceTo(texels[next]) - length) < eps, label + ' UV ölçeği');
      const key = keys[j] + '/' + keys[next];
      assert.ok(!edges.has(key), label + ' yinelenen yönlü kenar ' + key);
      edges.set(key, i / 3);
    });
  }
  for (const [key, i] of edges) {
    const [a, b] = key.split('/');
    const j = edges.get(b + '/' + a);
    assert.ok(j !== undefined, label + ' açık kenar ' + key);
    adjacent[i].push(j);
  }
  // Bir parçanın pozitif hacmi içine ters sarılmış ikinci bir parçayı gizlememeli.
  const visited = new Set();
  for (let i = 0; i < volumes.length; i++) {
    if (visited.has(i)) continue;
    const stack = [i];
    let volume = 0;
    while (stack.length) {
      const face = stack.pop();
      if (visited.has(face)) continue;
      visited.add(face);
      volume += volumes[face];
      stack.push(...adjacent[face]);
    }
    assert.ok(volume > 0, label + ' içe sarım');
  }
}

test('bahçe ve cephe kataloğu eksiksiz', () => {
  assert.deepEqual(Object.keys(GARDEN_MODELS).sort(), Object.keys(limits).sort());
});

for (const [name, [x, y0, y1, z0, z1, budget = 3500]] of Object.entries(limits)) {
  test(name + ' ölçü, bütçe, kapalı yüzey ve dışa sarım', () => {
    for (const seed of [0, 1961, 0xffffffff]) {
      const parts = GARDEN_MODELS[name]({ seed });
      const count = parts.reduce((n, p) => n + p.geometry.index.count / 3, 0);
      assert.ok(count > 0 && count <= budget, name + ' üçgen sayısı ' + count);
      let low = Infinity, high = -Infinity;
      parts.forEach((part, i) => {
        const label = name + ' #' + i + ' seed=' + seed;
        checkSolid(part, label);
        const p = part.geometry.attributes.position;
        for (let j = 0; j < p.count; j++) {
          const a = p.getX(j), b = p.getY(j), c = p.getZ(j);
          low = Math.min(low, b);
          high = Math.max(high, b);
          assert.ok(Math.abs(a) <= x + eps && c >= z0 - eps && c <= z1 + eps, label + ' sınır ' + [a, b, c]);
          if (name === 'havuz' || name === 'kamelya') assert.ok(Math.hypot(a, c) <= x + eps, label);
          if (name === 'revak' && b < 3.5) assert.ok(Math.abs(a) >= 1.7, label);
        }
      });
      assert.ok(Math.abs(low - y0) < eps && high <= y1 + eps && high >= y1 - .06, name + ' yükseklik ' + [low, high]);
    }
  });
}

test('aynı tohum aynı parçaları üretir', () => {
  for (const make of Object.values(GARDEN_MODELS)) {
    const a = make({ seed: 1934 }), b = make({ seed: 1934 });
    assert.equal(a.length, b.length);
    a.forEach(({ material, tone, geometry }, i) => {
      assert.equal(material, b[i].material);
      assert.deepEqual(tone, b[i].tone);
      assert.deepEqual(geometry.index.array, b[i].geometry.index.array);
      for (const key of ['position', 'normal', 'uv']) {
        assert.deepEqual(geometry.attributes[key].array, b[i].geometry.attributes[key].array);
      }
    });
  }
});

function firstHit(parts, origin, direction) {
  const ray = new Ray(new Vector3(...origin), new Vector3(...direction));
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  let distance = Infinity;
  for (const { geometry: { index, attributes: { position } } } of parts) {
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, true, hit)) distance = Math.min(distance, hit.distanceTo(ray.origin));
    }
  }
  return distance;
}

test('havuzun içi ve dışı tek yüzlü malzemeyle her yönden görünür, suyun yeri boştur', () => {
  const pool = GARDEN_MODELS.havuz();
  for (let i = 0; i < 48; i++) {
    const angle = (i + .37) * Math.PI / 24;
    const x = Math.sin(angle), z = Math.cos(angle);
    const down = firstHit(pool, [1.7 * x, .8, 1.7 * z], [0, -1, 0]);
    assert.ok(Math.abs(down - .7) < eps);
    const inner = firstHit(pool, [2 * x, .42, 2 * z], [x, 0, z]);
    const outer = firstHit(pool, [4 * x, .42, 4 * z], [-x, 0, -z]);
    assert.ok(inner > .3 && inner < .8 && outer >= 1 && outer < 1.35);
  }
});
