import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BufferGeometry, Matrix4, Ray, Vector2, Vector3 } from 'three';

import { YardBatch } from '../client/src/world/outside/mesh.js';
import { ROAD_MODELS } from '../client/src/world/outside/roadModels.js';

const limits = {
  direk: { height: 7.5 },
  kilometreTasi: { height: 0.95 },
  cesme: { x: 1.3, z: 0.7, height: 2.6 },
  otobus: { x: 1.2, z: 4.2, height: 2.9, budget: 8000 },
  kopru: { x: 4.2, z: 6, bottom: -3, height: 1.1, budget: 6000 },
  geyik: { height: [1.84, 1.9], budget: 5000 },
  geyikKosan: { height: [1.84, 1.9] },
  karga: { x: 0.45, height: [0.14, 0.21] },
  kargaTuneyen: { height: [0.25, 0.33] },
  traktor: { x: 0.95, z: 1.6, height: 1.9 },
  bisiklet: { height: [0.22, 0.55] },
  tabelaDirek: { x: 0.8, height: 2.4 },
  kutukYigini: { x: 2.2, z: 0.9, height: 1.5 },
  bariyer: { x: 1.4, height: 1.05 },
};
const materials = new Set(['plaster', 'concrete', 'screed', 'wood', 'metal']);
const eps = 1e-5;

function checkPart({ material, geometry, tone }, label, bounds) {
  assert.ok(materials.has(material), label);
  const channels = Array.isArray(tone) ? tone : [tone, tone, tone];
  assert.ok(channels.length === 3 && channels.every((c) => Number.isFinite(c) && c >= 0 && c <= 1), label);
  assert.ok(geometry instanceof BufferGeometry, label);
  const { index, attributes: { position, normal, uv } } = geometry;
  assert.ok(index && index.itemSize === 1 && index.count >= 12 && index.count % 3 === 0, label);
  for (const attr of [position, normal, uv]) {
    assert.equal(attr.itemSize, attr === uv ? 2 : 3, label);
    assert.equal(attr.count, position.count, label);
    assert.ok(attr.array.every(Number.isFinite), label);
  }
  const read = (attr, Type) => Array.from({ length: attr.count }, (_, i) => new Type().fromBufferAttribute(attr, i));
  const points = read(position, Vector3), normals = read(normal, Vector3), coords = read(uv, Vector2);
  for (const p of points) bounds.expandByPoint(p);
  for (const n of normals) assert.ok(Math.abs(n.length() - 1) < eps, label + ' birim normal');

  // UV dikişi ve keskin köşeler konumları çoğalttığı için kenarları konuma göre eşleştiriyoruz.
  const positions = new Map();
  const keys = points.map((p) => {
    const key = p.toArray().join(',');
    if (!positions.has(key)) positions.set(key, positions.size);
    return positions.get(key);
  });
  const edges = new Map(), neighbors = [], volumes = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = i / 3;
    const id = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    assert.ok(id.every((v) => Number.isInteger(v) && v >= 0 && v < points.length), label);
    const [a, b, c] = id.map((v) => points[v]);
    const cross = b.clone().sub(a).cross(c.clone().sub(a));
    assert.ok(cross.lengthSq() > 1e-20, label + ' sıfır alan ' + face);
    volumes.push(cross.dot(a.clone().sub(points[0])));
    neighbors.push([]);
    cross.normalize();
    for (let j = 0; j < 3; j++) {
      const u = id[j], v = id[(j + 1) % 3];
      assert.ok(cross.dot(normals[u]) > 0, label + ' ters normal ' + face);
      const length = points[u].distanceTo(points[v]);
      assert.ok(Math.abs(length - coords[u].distanceTo(coords[v])) < eps, label + ' UV ölçeği ' + face);
      const key = keys[u] * positions.size + keys[v];
      assert.ok(!edges.has(key), label + ' tekrarlanan kenar ' + face);
      edges.set(key, face);
      const opposite = edges.get(keys[v] * positions.size + keys[u]);
      if (opposite !== undefined) {
        neighbors[face].push(opposite);
        neighbors[opposite].push(face);
      }
    }
  }
  // Kenar yönleri tutarlı olsa bile bir kabuğun tamamı ters sarılmış olabilir.
  const visited = new Set();
  for (let i = 0; i < volumes.length; i++) {
    assert.equal(neighbors[i].length, 3, label + ' açık kenar ' + i);
    if (visited.has(i)) continue;
    const stack = [i];
    let volume = 0;
    while (stack.length) {
      const face = stack.pop();
      if (visited.has(face)) continue;
      visited.add(face);
      volume += volumes[face];
      stack.push(...neighbors[face]);
    }
    assert.ok(volume > 0, label + ' içe sarım');
  }
}

test('orman yolu kataloğu eksiksiz', () => {
  assert.deepEqual(Object.keys(ROAD_MODELS).sort(), Object.keys(limits).sort());
});

for (const [name, { x, z, bottom = 0, height, budget = 2500 }] of Object.entries(limits)) {
  test(name + ' ölçü, üçgen bütçesi, normaller, UV, kapalı yüzey ve dışa sarım', () => {
    for (const seed of [0, 24, 1934, 1961, 0xffffffff]) {
      const parts = ROAD_MODELS[name]({ seed });
      const bounds = new Box3();
      const label = name + ' seed=' + seed;
      parts.forEach((part, i) => checkPart(part, label + ' #' + i, bounds));
      const triangles = parts.reduce((sum, p) => sum + p.geometry.index.count / 3, 0);
      assert.ok(triangles > 0 && triangles <= budget, label + ' üçgen ' + triangles);
      const { min, max } = bounds;
      const [low, high] = Array.isArray(height) ? height : [height - 0.001, height];
      assert.ok(Math.abs(min.y - bottom) < eps && max.y >= low - eps && max.y <= high + eps,
        label + ' yükseklik ' + [min.y, max.y]);
      for (const [axis, extent] of Object.entries({ x, z })) {
        if (extent === undefined) continue;
        assert.ok(Math.abs(min[axis] + extent) < eps && Math.abs(max[axis] - extent) < eps,
          label + ' ' + axis + ' ' + [min[axis], max[axis]]);
      }
    }
  });
}

test('aynı tohum modelin bütün parçalarını yeniden üretir', () => {
  for (const make of Object.values(ROAD_MODELS)) {
    const a = make(), b = make({ seed: 1934 });
    assert.equal(a.length, b.length);
    a.forEach(({ material, tone, geometry }, i) => {
      assert.equal(material, b[i].material);
      assert.deepEqual(tone, b[i].tone);
      assert.deepEqual(geometry.index.array, b[i].geometry.index.array);
      for (const attr of ['position', 'normal', 'uv']) {
        assert.deepEqual(geometry.attributes[attr].array, b[i].geometry.attributes[attr].array);
      }
    });
  }
});

test('YardBatch dönüşüm ve birleştirme sırasında üçgenleri ve köşe renklerini korur', () => {
  const batch = new YardBatch({});
  const matrix = new Matrix4().makeRotationY(0.51).setPosition(-8, 1.3, 60);
  const counts = new Map();
  for (const make of Object.values(ROAD_MODELS)) {
    for (const { material, geometry, tone } of make({ seed: 1961 })) {
      batch.shape(material, geometry, matrix, tone);
      counts.set(material, (counts.get(material) ?? 0) + geometry.index.count);
    }
  }
  const merged = batch.build();
  assert.equal(merged.length, counts.size);
  for (const [material, { index, attributes }] of merged) {
    assert.equal(index.count, counts.get(material));
    assert.ok(index.array.every((i) => i < attributes.position.count));
    assert.equal(attributes.color.count, attributes.position.count);
    assert.ok(attributes.color.array.every((x) => Number.isFinite(x) && x >= 0 && x <= 1));
  }
});

function firstHit(parts, origin, direction) {
  const ray = new Ray(new Vector3(...origin), new Vector3(...direction));
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  let distance = Infinity;
  for (const { geometry } of parts) {
    const { attributes: { position }, index } = geometry;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, true, hit)) distance = Math.min(distance, hit.distanceTo(ray.origin));
    }
  }
  return distance;
}

test('dört tel yuvası ve levhanın yazı alanı önden erişilebilir', () => {
  const pole = ROAD_MODELS.direk();
  const cups = pole.filter((p) => p.material === 'plaster');
  for (const x of [-0.75, -0.35, 0.35, 0.75]) {
    const d = firstHit(cups, [x, 7, 1], [0, 0, -1]);
    assert.ok(d > 0.95 && d < 0.97);
  }
  const sign = ROAD_MODELS.tabelaDirek();
  for (const x of [-0.749, -0.57, 0, 0.57, 0.749]) {
    for (const y of [1.351, 1.75, 2.149]) {
      assert.ok(Math.abs(firstHit(sign, [x, y, 1], [0, 0, -1]) - 0.95) < eps);
    }
  }
});

test('köprüde tek tek tahtalar yol kotunun altında kalır, korkuluklar geçişi kesmez', () => {
  const bridge = ROAD_MODELS.kopru();
  const boxes = bridge.map(({ geometry }) => new Box3().setFromBufferAttribute(geometry.attributes.position));
  const boards = boxes.filter(({ min, max }) => min.x < -4.1 && max.x > 4.1 && max.z - min.z < 0.3);
  assert.equal(boards.length, 48);
  for (const { min, max } of boxes) {
    if (max.y > -0.02 + eps) assert.ok(min.x > 3.5 || max.x < -3.5);
    if (min.z <= -5.99 && max.z >= 5.99) assert.ok(Math.abs(min.y + 0.35) < eps);
  }
  for (let i = 0; i < boards.length; i++) {
    const d = firstHit(bridge, [0, 0, -5.875 + 0.25 * i], [0, -1, 0]);
    assert.ok(d >= 0.02 - eps && d < 0.04);
  }
});

test('geyiğin omzu 1,15 m, dörtnala koşarken yalnız bir arka ayak zeminde', () => {
  for (const name of ['geyik', 'geyikKosan']) {
    const boxes = ROAD_MODELS[name]().map(({ geometry }) => new Box3().setFromBufferAttribute(geometry.attributes.position));
    const body = boxes.find(({ min, max }) => max.z - min.z > 1.2);
    assert.ok(Math.abs(body.max.y - 1.15) < 0.003);
    const feet = boxes.filter((b) => b.min.y < eps).map((b) => b.getCenter(new Vector3()));
    const front = feet.filter((p) => p.z > 0);
    const rear = feet.filter((p) => p.z < 0);
    const sides = (points) => new Set(points.map((p) => Math.sign(p.x))).size;
    assert.equal(sides(front), name === 'geyik' ? 2 : 0);
    assert.equal(sides(rear), name === 'geyik' ? 2 : 1);
  }
});

test('otobüsün açık kapısından eşik ve karşı duvar görülür', () => {
  const parts = ROAD_MODELS.otobus();
  for (const z of [3.28, 3.45]) {
    const step = firstHit(parts, [-2, 0.6, z], [1, 0, 0]);
    const inside = firstHit(parts, [-2, 1.2, z], [1, 0, 0]);
    assert.ok(step > 1.3 && step < 1.7 && inside > 2.5 && inside < 3.2);
  }
});
