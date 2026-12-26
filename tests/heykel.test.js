import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';

import { CollisionWorld } from '../shared/collision.js';
import { LampChannels } from '../client/src/world/lampLight.js';
import { EntityView, preloadEntity } from '../client/src/world/actors/EntityView.js';
import { setBodyData, loadBody } from '../client/src/world/actors/body.js';
import { Sculpt, oval, capsule, box, sheet, warp, relief } from '../tools/heykel/lib/sdf.mjs';
import { surface } from '../tools/heykel/lib/nets.mjs';

const base = new URL('../client/public/modeller/', import.meta.url);
const url = '/modeller/bashekim.bin';
const bytes = readFileSync(new URL('bashekim.bin', base));
const origin = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const position = obj => obj.getWorldPosition(new THREE.Vector3());

test('ön yükleme zorunlu, aynı URL aynı sözü ve ağı kullanır', async () => {
  assert.throws(() => new EntityView(new LampChannels()), /preloadEntity/);
  assert.throws(() => setBodyData(url, bytes.subarray(0, 7)));
  setBodyData(url, bytes);
  assert.equal(loadBody(url), loadBody(url));
  await preloadEntity();
  const a = new EntityView(new LampChannels());
  const b = new EntityView(new LampChannels());
  assert.equal(a.rig.mesh.geometry, b.rig.mesh.geometry);
  assert.notEqual(a.rig.jaw, b.rig.jaw);
});

test('sadeleştirilmiş yüzey, levha kalınlığı ve komşu kemik sınırı', () => {
  const s = new Sculpt();
  s.add('arm', 'skin', capsule([0,0,0], [0,0.06,0], 0.04, 0.02));
  s.add('hand', 'skin', oval([0,0.01,0], [0.04,0.04,0.04]), 0.01);
  s.add('leg', 'wool', box([0,0,0], [0.039,0.039,0.039], 0.005));
  s.add('arm', 'hole', oval([0,0,0], [0.01,0.01,0.01]), 0.002, true);
  assert.ok(s.distance(0,0,0) > 0);
  assert.deepEqual(s.weights([0,0,0], {arm:'spine',hand:'arm',leg:'hips'}).map(pair => pair[0]), ['arm','hand']);
  const panel = sheet(() => 0, 0.005, (x,y) => Math.max(Math.abs(x), Math.abs(y)) - 0.06);
  const field = warp(relief(panel, x => 0.001 * Math.sin(82*x)), (x,y,z) => [x,y,z+2*x*x]);
  const {points,triangles} = surface(field, [-0.1,-0.1,-0.04], [0.1,0.1,0.04], 0.003, 500);
  assert.ok(triangles.length > 0 && triangles.length <= 1500);
  assert.ok(points.every(p => Math.abs(field(...p)) < 0.004));
});

test('SV01, A duruşu, deri ağırlıkları ve indirme bütçesi', () => {
  setBodyData(url, bytes);
  const v = new EntityView(new LampChannels());
  let calls = 0, doctor = 0, cart = 0, size = bytes.length;
  v.root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const {geometry, material} = mesh;
    calls++;
    if (mesh === v.cart.mesh) cart += geometry.index.count/3;
    else doctor += geometry.index.count/3;
    assert.ok(mesh.castShadow && mesh.receiveShadow);
    assert.ok(material.isMeshStandardMaterial && material.userData.lamp && material.userData.power);
    const {position, skinIndex, skinWeight, tangent} = geometry.attributes;
    assert.ok(geometry.index.array.every(i => i < position.count));
    for (const attribute of Object.values(geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite));
      assert.equal(attribute.count, position.count);
    }
    if (!mesh.isSkinnedMesh) return;
    assert.equal(material.aoMap, material.roughnessMap);
    assert.equal(material.aoMap, material.metalnessMap);
    assert.equal(material.map.colorSpace, THREE.SRGBColorSpace);
    assert.ok(skinIndex.array.every(k => k < mesh.skeleton.bones.length));
    for (let i = 0; i < position.count; i++) {
      let weight = 0;
      for (let j = 0; j < 4; j++) weight += skinWeight.getComponent(i,j);
      assert.ok(Math.abs(weight-1) < 1e-6);
      assert.equal(Math.abs(tangent.getW(i)), 1);
    }
    for (const key of ['renk','normal','orm']) {
      const path = new URL('bashekim-'+mesh.name+'-'+key+'.webp', base);
      const image = readFileSync(path);
      size += statSync(path).size;
      assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8 ');
      const expected = mesh === v.cart.mesh ? 1024 : 2048;
      assert.equal(image.readUInt16LE(26), expected);
      assert.equal(image.readUInt16LE(28), expected);
    }
  });
  assert.ok(doctor > 0 && doctor <= 45000 && cart > 0 && cart <= 12000);
  assert.ok(calls <= 5 && size <= 3500000);
  const box = v.rig.mesh.geometry.boundingBox;
  assert.ok(box.max.x > 0.83 && box.min.x < -0.83);
  assert.ok(box.max.y > 2.1 && box.max.y < 2.28 && Math.abs(box.min.y) < 0.001);
  console.log({ doctor, cart, calls, size });
});

test('her kipte deforme köşeler, taban, çene, testere ve kavrama', () => {
  setBodyData(url, bytes);
  for (const [mode,speed] of Object.entries({ dormant:0, patrol:1.25, investigate:1.9, search:0.63, hunt:3.7, attack:0, retreat:1.48 })) {
    const v = new EntityView(new LampChannels());
    const s = {...origin,mode,speed};
    v.update(0,s);
    const jaw = v.rig.jaw.rotation.x;
    const finger = v.rig.arms[0].fingers[2].rotation.z;
    for (let i=1; i<=65; i++) {
      s.z -= speed/60;
      v.update(1/60,s);
      if (i !== 22 && i !== 33 && i !== 65) continue;
      v.root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(v.rig.mesh,true);
      assert.ok(bounds.min.y >= -0.002 && bounds.min.y < 0.002, mode+' '+bounds.min.y);
      assert.ok(bounds.max.y > 1.55 && bounds.max.y < 3.15, mode);
      assert.ok(bounds.min.z > s.z-2.15 && bounds.max.z < s.z+1.1, mode);
      assert.ok(bounds.max.x < 0.85 && bounds.min.x > -0.85, mode);
      if (i === 33 && mode === 'attack') {
        assert.ok(v.rig.jaw.rotation.x < jaw-0.25);
        const hands = v.rig.arms.map(a => position(a.hand));
        assert.ok(hands[0].distanceTo(hands[1]) < 0.2 && hands[1].z < -1);
      }
    }
    if (mode === 'dormant') assert.notEqual(v.rig.arms[0].fingers[2].rotation.z, finger);
    assert.equal(v.rig.saw.scale.x === 1, mode === 'attack' || mode === 'hunt');
  }
});

test('park edilen araba, yalpalayan teker, ışık örneği ve aynanın spot yanıtı', () => {
  setBodyData(url, bytes);
  const lamps = new LampChannels();
  let samples = 0;
  lamps.baker = { ambient() { samples++; } };
  const v = new EntityView(lamps);
  v.update(0,{...origin,mode:'patrol'});
  assert.equal(samples, 3);
  v.update(0.06,{...origin,mode:'patrol',z:-0.12});
  assert.ok(Math.abs(v.cart.wheels[0].rotation.y) > 0.1);
  const parked = position(v.cart.wheels[0]);
  v.resolveTarget = () => ({ x:4,y:1.65,z:-2 });
  v.update(0.36,{...origin,mode:'hunt',yaw:0.32,z:-1,targetId:'p'});
  assert.ok(v.rig.head.rotation.y < -0.6);
  assert.ok(v.cart.parked && parked.distanceTo(position(v.cart.wheels[0])) < 1e-6);
  const mirror = v.rig.mirror;
  assert.ok(mirror.geometry.attributes.normal.getZ(1) < -0.95);
  assert.equal(mirror.material.emissive.getHex(), 0);
  const shader = {...THREE.ShaderLib.standard,uniforms:{}};
  mirror.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/uActorLamp/);
  assert.match(shader.fragmentShader,/directLight.color \* 4.5/);
  assert.doesNotMatch(shader.vertexShader,/sampler2DShadow/);
});

test('duvar el ve testere erişimini kısaltır', () => {
  setBodyData(url, bytes);
  const lamps = new LampChannels();
  lamps.collision = new CollisionWorld([
    { x0:-2,y0:0,z0:-0.68,x1:2,y1:3,z1:-0.57 },
    { x0:0.36,y0:0,z0:-2,x1:2,y1:3,z1:2 },
  ]);
  const v = new EntityView(lamps), p = new THREE.Vector3();
  const { mesh } = v.rig;
  const skin = mesh.geometry.attributes.skinIndex;
  const ends = [];
  for (let i=0;i<skin.count;i++) {
    if (/hand|finger|tip|saw/.test(mesh.skeleton.bones[skin.getX(i)].name)) ends.push(i);
  }
  for (const mode of ['patrol','hunt','attack']) for (let i=0; i<70; i++) {
    v.update(1/60,{...origin,mode,speed:2,stride:i*0.045});
    if (i%3) continue;
    v.root.updateMatrixWorld(true);
    for (const id of ends) {
      mesh.getVertexPosition(id,p);
      assert.ok(p.y > 0 && p.z >= -0.57 && p.x <= 0.36, mode+' '+i+' '+p.toArray());
    }
  }
});
