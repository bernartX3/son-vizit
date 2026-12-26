import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';

import { CollisionWorld, isBlocked } from '../shared/collision.js';
import { Flashlight } from '../client/src/player/Flashlight.js';
import { RenderPipeline, moodUniforms } from '../client/src/render/RenderPipeline.js';
import { LampChannels } from '../client/src/world/lampLight.js';
import { AvatarView } from '../client/src/world/actors/AvatarView.js';
import { setBodyData } from '../client/src/world/actors/body.js';
import { EntityView } from '../client/src/world/actors/EntityView.js';
import { RemoteFlashlights } from '../client/src/world/actors/RemoteFlashlights.js';
import { Hallucinations } from '../client/src/world/actors/Hallucinations.js';
import { previewActors } from '../client/src/world/actors/preview.js';

for (const name of ['bashekim', 'oyuncu']) {
  setBodyData(`/modeller/${name}.bin`, readFileSync(new URL(`../client/public/modeller/${name}.bin`, import.meta.url)));
}

const origin = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const position = (obj) => obj.getWorldPosition(new THREE.Vector3());
const near = (a, b, tolerance = 1e-5) => assert.ok(Math.abs(a - b) < tolerance, a + ' ≈ ' + b);

function cameraAt(z = 0) {
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 70);
  camera.position.set(0, 1.62, z);
  return camera;
}

function corridor() {
  return new CollisionWorld([
    { x0: -2, y0: -0.2, z0: -20, x1: 2, y1: 0, z1: 4 },
    { x0: -2, y0: 0, z0: -20, x1: -1.9, y1: 3, z1: 4 },
    { x0: 1.9, y0: 0, z0: -20, x1: 2, y1: 3, z1: 4 },
  ]);
}

function bounds(obj) {
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj, true);
}

function geometry(root, triangles, draws) {
  let count = 0;
  let calls = 0;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const { material, geometry } = obj;
    assert.ok(material.userData.lamp);
    assert.ok(material.userData.power);
    assert.ok(!Array.isArray(material));
    calls++;
    count += geometry.index.count / 3;
    const n = geometry.attributes.position.count;
    for (const a of Object.values(geometry.attributes)) {
      assert.equal(a.count, n);
      assert.ok(a.array.every(Number.isFinite), obj.name);
    }
    assert.ok(geometry.index.array.every((i) => i < n));
    if (!obj.isSkinnedMesh) return;
    const { skinWeight, skinIndex } = geometry.attributes;
    assert.ok(skinIndex.array.every((i) => i < obj.skeleton.bones.length));
    for (let i = 0; i < n; i++) {
      near(skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i), 1);
    }
    assert.ok(material.map && material.normalMap && material.roughnessMap === material.aoMap);
  });
  assert.ok(count > 0 && count <= triangles, String(count));
  assert.ok(calls > 0 && calls <= draws, String(calls));
}

test('Başhekim, ayna ve araba geometri ve çizim bütçesine sığar', () => {
  const v = new EntityView(new LampChannels());
  v.update(0, { ...origin, mode: 'patrol' });
  geometry(v.root, 57000, 5);
  const box = bounds(v.root);
  near(box.min.y, 0, 0.002);
  assert.ok(box.max.y > 1.95 && box.max.y < 2.25, String(box.max.y));
  const { mirror } = v.rig;
  assert.ok(mirror.geometry.attributes.normal.getZ(1) < -0.95);
  assert.equal(mirror.material.emissive.getHex(), 0);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  mirror.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /uActorLamp/);
  assert.match(shader.fragmentShader, /directLight.color \* 4.5/);
  assert.doesNotMatch(shader.vertexShader, /sampler2DShadow/);
});

test('adım fazı süreden bağımsızdır, taban basış boyunca sabit kalır', () => {
  const lamps = new LampChannels();
  const phases = [];
  for (const fps of [30, 60, 120]) {
    const v = new EntityView(lamps);
    const s = { ...origin, mode: 'hunt', speed: 3.7 };
    const leg = v.rig.legs[0];
    let anchor;
    let contacts = 0;
    for (let frame = 0; frame <= fps; frame++) {
      s.z = -s.speed * frame / fps;
      v.update(1/fps, s);
      const foot = position(leg.foot);
      if (leg.planted) {
        near(foot.y, 0.085);
        if (anchor) near(foot.distanceTo(anchor), 0);
        else contacts++;
        anchor = foot;
      } else anchor = null;
    }
    assert.ok(contacts >= 3);
    phases.push(v.gait.phase);
    v.update(2, s);
    near(v.gait.phase, phases.at(-1));
  }
  phases.forEach((phase) => near(phase, 3.7 * Math.PI * 2 / 1.55));
  const v = new AvatarView(lamps, { name: 'Can' });
  v.update(0, { ...origin, stride: 0.775 });
  near(v.gait.phase, Math.PI);
});

test('avda araba yerinde kalır, baş hedefe döner, darbe 0,55 saniyede iner', () => {
  const v = new EntityView(new LampChannels());
  const state = { ...origin, mode: 'investigate', speed: 1.9 };
  v.update(0, state);
  const wheel = v.cart.wheels[0];
  state.z = -0.12;
  v.update(0.06, state);
  assert.ok(Math.abs(wheel.rotation.y) > 0.1);
  const parked = position(wheel);
  v.update(0.14, { ...state, mode: 'hunt', yaw: 0.88, z: -1.25, x: 0.21 });
  near(parked.distanceTo(position(wheel)), 0);
  const attack = { ...origin, mode: 'attack', targetId: 'p', target: { x: 3, y: 1.6, z: -2 } };
  v.update(0, attack);
  v.update(0.38, attack);
  assert.ok(v.rig.head.rotation.y < -0.5);
  const hand = v.rig.arms[1].hand;
  const raised = position(hand);
  assert.ok(raised.y > 2);
  v.update(0.17, attack);
  assert.ok(position(hand).z < raised.z - 0.5);
  near(parked.distanceTo(position(wheel)), 0);
});

test('baş ve fener bakışa uyar, etiket yalnız yakında ve duvar yoksa görünür', () => {
  const v = new AvatarView(new LampChannels(), { name: 'Ela', color: 0 });
  const camera = cameraAt(6);
  const state = { ...origin, flashlightOn: true, pitch: 0.38 };
  v.collision = corridor();
  v.update(0, state, camera);
  assert.ok(v.rig.head.rotation.x > 0);
  assert.ok(v.rig.lens.material.emissiveIntensity > 0);
  const q = v.rig.lens.getWorldQuaternion(new THREE.Quaternion());
  near(new THREE.Vector3(0, 0, -1).applyQuaternion(q).y, Math.sin(state.pitch));
  assert.ok(v.label.visible);
  camera.position.z = 8.1;
  v.update(0, state, camera);
  assert.ok(!v.label.visible);
  camera.position.z = 3;
  v.collision.add({ x0: -1, x1: 1, y0: 0, y1: 3, z0: 1, z1: 1.2 });
  v.update(0, state, camera);
  assert.ok(!v.label.visible);
});

test('uzak spot sayısı ve görünürlüğü sabit, sönünce hacim katkısı da sıfır', () => {
  const scene = new THREE.Scene();
  const beams = new RemoteFlashlights(scene);
  const p = { ...origin, pitch: 0.25, on: true, visible: true };
  beams.update([p, { ...p, visible: false }, p]);
  const lights = scene.children.filter((o) => o.isSpotLight);
  assert.equal(lights.length, 3);
  assert.equal(lights[1].intensity, 0);
  assert.ok(beams.origins[3] > 0 && beams.origins[11] > 0);
  near(beams.directions[1], Math.sin(0.25));
  beams.update([]);
  assert.ok(lights.every((l) => l.visible && !l.castShadow && l.intensity === 0));
  assert.equal(beams.origins[3] + beams.origins[7] + beams.origins[11], 0);
});

test('beş algı bozulması zeminde veya duvar yüzünde, yüz tam bir kare', () => {
  const names = new Set();
  for (let i = 0; i < 5; i++) {
    const scene = new THREE.Scene();
    const camera = cameraAt();
    const collision = corridor();
    const v = new Hallucinations(scene, new LampChannels(), collision, () => (i+0.5)/5);
    const input = { camera, sanity: 0 };
    let frames = 0;
    let dim = 0;
    for (let j = 0; j < 600; j++) {
      const events = v.update(1/60, input);
      dim = Math.max(dim, v.dim);
      if (events.length) {
        assert.equal(v.active, i);
        names.add(events[0]);
      }
      const mesh = v.objects[i];
      if (!mesh.visible) continue;
      frames++;
      const p = mesh.position;
      if (i === 1) near(Math.abs(p.x), 1.888);
      else if (i !== 4) {
        near(p.y, 0);
        assert.equal(isBlocked(collision, p.x, p.y, p.z, i === 3 ? 0.58 : 0.36, i === 3 ? 1.1 : 1.94), false);
      }
      if (i === 0) camera.lookAt(p.x, 1.43, p.z);
    }
    assert.ok(frames > 0);
    if (i === 0) assert.ok(frames < 15);
    if (i === 4) {
      assert.equal(frames, 1);
      assert.ok(dim > 0.97);
      assert.equal(v.dim, 0);
    }
  }
  assert.equal(names.size, 5);
});

test('duvar içinde olay yok, düşük akılda olaylar sıklaşır ve üst üste binmez', () => {
  function count(sanity, blocked) {
    const collision = corridor();
    if (blocked) collision.add({ x0: -2, x1: 2, y0: 0, y1: 3, z0: -20, z1: 4 });
    const v = new Hallucinations(new THREE.Scene(), new LampChannels(), collision, () => 0.32);
    const input = { camera: cameraAt(), sanity };
    let last = -100, previous, n = 0;
    for (let j = 0; j < 9000; j++) {
      const events = v.update(1/30, input);
      if (events.length) {
        assert.ok(j/30 - last >= 7);
        assert.notEqual(events[0], previous);
        previous = events[0];
        last = j/30;
        n++;
      }
    }
    return n;
  }
  assert.equal(count(0, true), 0);
  assert.equal(count(0.55), 0);
  assert.ok(count(0) > 2 * count(0.5));
});

function pipeline() {
  // WebGL bağlamı olmadan çizim hattının kendi uniform'larını ve zamanlamasını sınar.
  return Object.assign(Object.create(RenderPipeline.prototype), {
    finalMaterial: { uniforms: moodUniforms() }, motion: true, flashAt: -Infinity, flashPeak: 0, flashInput: 0,
  });
}

test('nötr görüntü ve hareket azaltmada kalan bilgiler', () => {
  const p = pipeline();
  const u = p.finalMaterial.uniforms;
  p.setMood({});
  p.updateMood(0);
  assert.deepEqual(u.uMood.value.toArray(), [0, 0, 0, 0]);
  assert.equal(u.uBurst.value, 0);
  p.setMood({ sanity: 0, hurt: true, hidden: 'perde', threat: 2 });
  p.setMotion(false);
  p.updateMood(0.5);
  assert.equal(u.uMotion.value, 0);
  assert.deepEqual(u.uMood.value.toArray(), [1, 1, 1, 1]);
  p.setMotion(true);
  p.reducedMotion = { matches: true };
  p.updateMood(1.4);
  assert.equal(u.uMotion.value, 0);
  assert.equal(u.uPulse.value, 0.5);
  p.setMood({ sanity: 1 });
  assert.deepEqual(u.uMood.value.toArray(), [0, 0, 0, 0]);
});

function transitions(values, threshold, fps) {
  const changes = [];
  for (let i = 1; i < values.length; i++) {
    if ((values[i] > threshold) !== (values[i-1] > threshold)) changes.push(i);
  }
  assert.ok(changes.length > 3);
  for (let i = 3; i < changes.length; i++) assert.ok(changes[i] - changes[i-3] >= fps);
}

test('ısrarlı parlama istekleri ve nabız saniyede üç geçişi aşmaz', () => {
  for (const fps of [15, 60, 144]) {
    const p = pipeline();
    const burst = [], pulse = [];
    for (let frame = 0; frame < fps*10; frame++) {
      p.setMood({ flash: frame % 2, threat: 1, hurt: 1 });
      p.updateMood(frame/fps);
      burst.push(p.finalMaterial.uniforms.uBurst.value);
      pulse.push(p.finalMaterial.uniforms.uPulse.value);
    }
    transitions(burst, 0.15, fps);
    transitions(pulse, 0.5, fps);
  }
});

test('kısma pil durumunu değiştirmez, iki ışığı da etkiler, zayıf pil hızla yanıp sönmez', () => {
  const scene = new THREE.Scene();
  const f = new Flashlight(scene, 512);
  const camera = cameraAt();
  const world = new CollisionWorld();
  const player = { battery: 0.8, flashlightOn: true };
  const update = (time, dt = 1) => f.update(dt, time, camera, player, world);
  update(0);
  const full = f.light.intensity, bounce = f.bounce.intensity;
  assert.ok(full > 0 && bounce > 0);
  f.forcedDim(0.75);
  update(1);
  near(f.light.intensity, full/4);
  near(f.bounce.intensity, bounce/4);
  f.forcedDim(1);
  update(2);
  assert.equal(f.light.intensity, 0);
  f.setVisible(false);
  f.forcedDim(0);
  update(3);
  assert.equal(f.light.intensity, 0);
  assert.ok(f.light.visible && f.bounce.visible);
  f.setVisible(true);
  update(4);
  near(f.light.intensity, full);
  assert.equal(player.battery, 0.8);
  player.battery = 0.08;
  const powers = [];
  for (let i = 0; i < 600; i++) {
    update(4 + i/60, 1/60);
    powers.push(f.light.intensity);
  }
  transitions(powers, full*0.4, 60);
  player.battery = 0;
  update(15);
  assert.equal(f.light.intensity, 0);
});

test('önizleme her kipi ve duruşu sabit sırada canlandırır', () => {
  const { group, update } = previewActors(new LampChannels());
  assert.ok(group.isGroup);
  assert.equal(group.children.length, 13);
  update(1/60);
  for (const slot of group.children) near(position(slot.children[0]).z, 0);
  assert.equal(group.getObjectByName('hidden').children[0].visible, false);
});
