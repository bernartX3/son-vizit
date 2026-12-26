import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Vector3 } from 'three';

import { GeometryBatch } from '../client/src/world/geometryBatch.js';
import { chainParts, doorParts, itemParts, MODEL_TYPES, modelParts, partGeometry } from '../client/src/world/props.js';
import { CollisionWorld } from '../shared/collision.js';
import { levelColliders } from '../shared/level/builder.js';
import { buildHospital } from '../shared/level/hastane.js';
import { PROP_BOXES } from '../shared/level/props.js';

const level = buildHospital();
const limits = {
  bed: 3000, wheelchair: 5000, boiler: 5000, generator: 5000,
  rontgen: 3500, isikliPano: 3500, kasa: 3500, kunyePanosu: 3500, labTezgah: 3500,
  eczaneDolabi: 3500, piyano: 3500, besik: 3500, ocak: 3500, saksi: 3500, ciceklik: 3500,
  sira: 3500, kursu: 3500, iskelet: 4500, dosek: 3500, disciKoltugu: 3500,
};
const kinds = ['key:kat1', 'key:bodrum', 'fuse', 'cutter', 'pills', 'battery', 'film', 'tag'];

function measure(type, parts, check = false) {
  const bounds = new Box3();
  const materials = new Set();
  let triangles = 0;
  for (const p of parts) {
    const { geometry, matrix } = partGeometry(p);
    const { position, normal, uv } = geometry.attributes;
    if (check) {
      assert.ok(matrix.elements.every(Number.isFinite), type);
      for (const attr of Object.values(geometry.attributes)) {
        assert.ok(attr.array.every(Number.isFinite), type + '/' + p.shape);
        assert.equal(attr.count, position.count);
      }
      assert.ok(geometry.index.array.every(i => i < position.count));
      for (let i = 0; i < normal.count; i++) {
        assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1) < .001, type + '/' + p.shape);
      }
      if (p.m === 'sheet') {
        assert.equal(p.uv.length, 4);
        assert.ok(p.uv.every(v => v >= 0 && v <= 1));
        assert.ok(p.uv[0] < p.uv[2] && p.uv[1] < p.uv[3]);
        assert.ok(uv.array.every(v => v >= 0 && v <= 1), type);
      }
      geometry.applyMatrix4(matrix);
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
    }
    triangles += geometry.index.count / 3;
    materials.add(p.m);
    geometry.dispose();
  }
  assert.ok(triangles > 0 && triangles <= (limits[type] ?? 2500), type + ' ' + triangles);
  assert.ok(materials.size <= 5, type);
  return { bounds, triangles, materials };
}

test('54 tür, seçenekler, köşeler, normaller ve UV sınırları', () => {
  assert.equal(MODEL_TYPES.length, 54);
  assert.deepEqual(new Set(MODEL_TYPES), new Set([...Object.keys(PROP_BOXES),'tubeBody','deskBody','bulbBody']));
  for (const type of MODEL_TYPES) {
    const opts = { seed: 37, shroud: true, sheet: true, meal: true, dead: 'hanging' };
    const parts = modelParts(type, opts);
    assert.deepEqual(parts, modelParts(type, opts));
    assert.notDeepEqual(parts, modelParts(type, { ...opts, seed: 38 }), type);
    measure(type, parts, true);
    measure(type, modelParts(type), true);
  }
  for (const kind of kinds) assert.deepEqual([...measure(kind, itemParts(kind), true).materials], ['item']);
  measure('chain', chainParts(), true);
  const { bounds } = measure('door', doorParts(level.doors[0]), true);
  assert.ok(bounds.min.x > -.025 && bounds.max.x <= level.doors[0].width+.001);
});

test('haritadaki her gövde çarpışma kutusuna oturur', () => {
  for (const p of level.props) {
    const boxes = PROP_BOXES[p.type];
    if (!boxes.length) continue;
    const { bounds } = measure(p.type, modelParts(p.type,p), true);
    const target = new Box3();
    for (const box of boxes) {
      target.expandByPoint(new Vector3().fromArray(box));
      target.expandByPoint(new Vector3().fromArray(box,3));
    }
    // Kulplar, kancalar, tezgâh üstündeki araçlar ve yapraklar çarpışmaya girmez.
    const front = { cabinet:.104, locker:.101, fusebox:.107, drawers:.055,
      kasa:.144, kunyePanosu:.075, eczaneDolabi:.101, ocak:.079 };
    const top = { cart:.216, stretcher:.34, dining:.106, reception:.249, tub:.083,
      labTezgah:.381, ocak:.459, saksi:1.451, ciceklik:.73 };
    for (const axis of ['x','y','z']) {
      const tolerance = axis === 'z' ? front[p.type] : axis === 'y' ? top[p.type] : null;
      const label = p.type + '/' + p.seed + '/' + axis;
      assert.ok(Math.abs(bounds.min[axis]-target.min[axis]) <= .055, label + ' alt');
      assert.ok(Math.abs(bounds.max[axis]-target.max[axis]) <= (tolerance ?? .055), label + ' üst');
    }
  }
});

test('atlas pişiricide metreye bölünmez, açık dikdörtgen ve geometri yolu eşdeğer', () => {
  const p = modelParts('shelf').find(p => p.m === 'sheet');
  const batch = new GeometryBatch({ lamps() {} }, () => 11);
  batch.addPart({ zone: 'a', material: p.m, ...partGeometry(p) });
  batch.addPart({ zone: 'b', material: p.m, ...partGeometry({ ...p, uv: undefined }), uv: p.uv });
  const [a,b] = batch.pack();
  assert.deepEqual(a.uv,b.uv);
  assert.ok(a.uv.every((v,i) => v >= p.uv[i%2]-1e-6 && v <= p.uv[i%2+2]+1e-6));
});

test('dokuz adet 1024 WebP toplam 2,5 MB içinde', () => {
  let bytes = 0;
  for (const type of ['enamel','bedding','sheet']) for (const suffix of ['','-n','-r']) {
    const data = readFileSync(new URL('../client/public/dokular/'+type+suffix+'.webp',import.meta.url));
    assert.equal(data.toString('ascii',8,16),'WEBPVP8 ');
    assert.equal(data.readUInt16LE(26),1024);
    assert.equal(data.readUInt16LE(28),1024);
    bytes += data.length;
  }
  assert.ok(bytes <= 2500000);
});

test('bina bütçesi gerçek kapılar, armatürler ve tüm eşya adaylarıyla korunur', t => {
  const structure = new CollisionWorld(levelColliders(level, { props: false }));
  const batch = new GeometryBatch({ structure, lamps(){}, occlusion: () => 1 }, () => 1);
  const counts = new Map(level.zones.map(z => [z.id,0]));
  const add = (zone,n) => counts.set(zone,counts.get(zone)+n);
  for (const solid of level.solids) if (solid.render) batch.addSolid(solid);
  for (const group of batch.buckets.values()) add(group.zone,group.index.length/3);
  for (const p of level.props) add(p.zone,measure(p.type,modelParts(p.type,p)).triangles);
  for (const d of level.doors) add(d.zone,measure('door',doorParts(d)).triangles);
  level.lamps.forEach((lamp,i) => {
    if (!lamp.fixture) return;
    const type = lamp.fixture+'Body';
    const dead = lamp.channel ? null : i%2 ? 'hanging' : 'dark';
    add(lamp.zone,measure(type,modelParts(type,{...lamp,dead})).triangles);
    if (!dead) add(lamp.zone,lamp.fixture==='bulb'?170:34);
  });
  for (const quad of [...level.windows,...level.signs]) add(quad.zone,2);
  const items = new Map(kinds.map(k => [k,measure(k,itemParts(k)).triangles]));
  for (const spot of level.itemSpots) add(spot.zone,Math.max(...spot.kinds.map(k => items.get(k))));
  for (const s of level.stations) {
    if (s.type === 'chain') add(s.zone,measure('chain',chainParts()).triangles);
    if (s.type === 'fusebox') add(s.zone,items.get('fuse')*3);
  }
  const total = [...counts.values()].reduce((a,b) => a+b);
  const [zone,peak] = [...counts].sort((a,b) => b[1]-a[1])[0];
  t.diagnostic(total+' üçgen, '+zone+' '+peak);
  assert.ok(total<=900000 && peak<=110000);
});
