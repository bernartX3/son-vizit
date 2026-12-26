import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';

import { AvatarView } from '../client/src/world/actors/AvatarView.js';
import { apparitions } from '../client/src/world/actors/apparitions.js';
import { setBodyData } from '../client/src/world/actors/body.js';
import { CREW, preloadCrew } from '../client/src/world/actors/crew.js';
import { LampChannels } from '../client/src/world/lampLight.js';

const folder = new URL('../client/public/modeller/', import.meta.url);
const crew = readFileSync(new URL('oyuncu.bin', folder));
const load = () => setBodyData('/modeller/oyuncu.bin', crew);
const origin = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const box = (v) => {
  v.root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(v.rig.mesh, true);
};
const make = (color) => new AvatarView(new LampChannels(), { name: 'Öykü', color });
const at = (o) => o.getWorldPosition(new THREE.Vector3());

test('bedenler yüklenmeden oyuncu kurulmaz', async () => {
  assert.throws(() => make(0), /preloadCrew/);
  load();
  await preloadCrew();
  assert.ok(make(0).rig.mesh.isSkinnedMesh);
});

test('dört kişi tek doku sayfasını paylaşır, üçgen ve indirme bütçesine sığar', () => {
  load();
  const people = CREW.map((_, i) => make(i).rig);
  assert.equal(new Set(people.map((r) => r.mesh.material.map)).size, 1);
  assert.equal(new Set(people.map((r) => r.near)).size, 4);
  for (const { near, far, mesh } of people) {
    assert.ok(near.index.count / 3 < 24000);
    assert.ok(far.index.count / 3 <= 4800);
    assert.equal(far.attributes.position, near.attributes.position);
    const n = near.attributes.position.count;
    for (const g of [near, far]) assert.ok(g.index.array.every((i) => i < n));
    for (const a of Object.values(near.attributes)) assert.ok(a.array.every(Number.isFinite));
    const { skinIndex, skinWeight } = near.attributes;
    assert.ok(skinIndex.array.every((k) => k < mesh.skeleton.bones.length));
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) sum += skinWeight.getComponent(i, j);
      assert.ok(Math.abs(sum - 1) < 1e-6);
    }
  }
  let size = crew.length;
  for (const key of ['renk', 'normal', 'orm']) {
    const image = readFileSync(new URL(`oyuncu-${key}.webp`, folder));
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8 ');
    assert.deepEqual([image.readUInt16LE(26), image.readUInt16LE(28)], [2048, 2048]);
    size += image.length;
  }
  assert.ok(size < 5_500_000, String(size));
});

test('ayakta, çömelirken, koşarken ve yerde kimse zemine gömülmez', () => {
  load();
  for (let color = 0; color < 4; color++) {
    const v = make(color);
    v.update(0, origin);
    const stand = box(v);
    assert.ok(Math.abs(stand.min.y) < 0.004, CREW[color] + ' ' + stand.min.y);
    assert.ok(stand.max.y > 1.68 && stand.max.y < 1.84, String(stand.max.y));
    v.update(1, { ...origin, crouched: true });
    const low = box(v).max.y;
    assert.ok(low > 0.95 && low < 1.24, CREW[color] + ' ' + low);
    const state = { ...origin, speed: 4.4, sprinting: true, flashlightOn: true };
    for (let i = 0; i < 40; i++) {
      state.z -= state.speed / 60;
      v.update(1 / 60, state);
      const { min } = box(v);
      assert.ok(min.y > -0.03, CREW[color] + ' koşu ' + min.y);
    }
    for (let i = 0; i < 60; i++) v.update(1 / 60, { ...origin, status: 'down' });
    const down = box(v);
    assert.ok(down.min.y > -0.032 && down.max.y < 0.68, CREW[color] + ' yerde ' + down.min.y + ' ' + down.max.y);
    assert.ok(down.max.z - down.min.z > 1.5);
    v.update(0, { ...origin, hidden: 'dolap' });
    assert.equal(v.root.visible, false);
  }
});

test('basan ayak yerinde kalır, fener kol savrulurken bakışı izler', () => {
  load();
  const v = make(2);
  const state = { ...origin, speed: 2.3, pitch: 0.31, flashlightOn: true };
  let anchor = null, contacts = 0;
  for (let i = 0; i < 120; i++) {
    state.z -= state.speed / 60;
    v.update(1 / 60, state);
    v.root.updateMatrixWorld(true);
    const leg = v.rig.legs[0], foot = at(leg.foot);
    if (leg.planted) {
      if (anchor) assert.ok(foot.distanceTo(anchor) < 0.004, String(foot.distanceTo(anchor)));
      else contacts++;
      anchor = foot;
    } else anchor = null;
    if (i < 40) continue;
    const beam = new THREE.Vector3(0, 0, -1).applyQuaternion(v.rig.lens.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(Math.abs(beam.y - Math.sin(state.pitch)) < 0.01 && Math.abs(beam.x) < 0.02, beam.toArray().join());
  }
  assert.ok(contacts >= 2);
});

test('uzaktaki oyuncu seyrek ağla çizilir, sınırda titreşmez', () => {
  load();
  const v = make(1), camera = new THREE.PerspectiveCamera();
  const see = (z) => {
    camera.position.set(0, 1.6, z);
    v.update(1 / 60, origin, camera);
    return v.rig.mesh.geometry === v.rig.far;
  };
  assert.deepEqual([3, 8.3, 9, 8.3, 7.7, 7].map(see), [false, false, true, true, true, false]);
});

test('algı bozulmaları gerçek bedenlerden türer, yüz bakanın önünde ortalanır', () => {
  load();
  setBodyData('/modeller/bashekim.bin', readFileSync(new URL('bashekim.bin', folder)));
  const [figure, , shadow, , face] = apparitions(new LampChannels());
  assert.notEqual(figure.geometry, shadow.geometry);
  assert.ok(figure.material.transparent && !figure.material.depthWrite);
  face.updateMatrixWorld(true);
  const head = face.skeleton.bones.find((b) => b.name === 'head');
  assert.ok(at(head).length() < 0.2, String(at(head).length()));
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(forward.z > 0.85);
});
