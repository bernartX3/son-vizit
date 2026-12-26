import * as THREE from 'three';

import { crewBody } from './crew.js';
import { Gait } from './gait.js';
import { clearSight } from './sight.js';
import { sampleLight } from './surfaces.js';

const { smoothstep, lerp } = THREE.MathUtils;
const RIGHT = new THREE.Vector3(1, 0, 0);
const DROPPED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -1.35);
const FAR = 8; // m; ötesinde seyrek ağ

function namePlate(lamps, name) {
  let map = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 88;
    const ctx = canvas.getContext('2d');
    ctx.font = '600 46px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.letterSpacing = '1px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#010609';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#d8dfd6';
    ctx.fillText(name, 256, 44, 486);
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = lamps.installActor(new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, opacity: 0.42,
  }));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.13), mat);
  mesh.name = 'name';
  mesh.visible = false;
  mesh.position.y = 0.2;
  return mesh;
}

export class AvatarView {
  root = new THREE.Group();
  gait = new Gait();
  time = 0;
  run = 0;
  down = 0;
  crouch = 0;
  aim = 0;
  lightIn = 0;
  #wrist = new THREE.Quaternion();
  #target = new THREE.Quaternion();

  constructor(lamps, { name, color }) {
    this.lamps = lamps;
    this.rig = crewBody(lamps, color);
    this.label = namePlate(lamps, name);
    this.root.add(this.rig.mesh, this.label);
    // Dört kişi aynı anda soluk almasın.
    this.time = (color ?? 0) * 1.7;
  }

  update(dt, state, camera) {
    const { x, y, z, yaw, speed = 0, pitch = 0, status } = state;
    const { root, gait, rig } = this;
    root.visible = !state.hidden && status !== 'escaped' && status !== 'dead';
    root.position.set(x, y, z);
    root.rotation.y = state.seated ? state.base : yaw;
    const gain = gait.started ? 1 - Math.exp(-14 * dt) : 1;
    gait.advance(dt, state);
    if (!root.visible) {
      this.label.visible = false;
      rig.lens.material.emissiveIntensity = 0;
      return;
    }
    this.time += dt;
    const down = status === 'down';
    const lit = state.flashlightOn && !down;
    this.down += ((down ? 1 : 0) - this.down) * gain;
    if (this.down > 0.999) this.down = 1;
    this.crouch += ((state.crouched && !down ? 1 : 0) - this.crouch) * gain;
    this.run += ((state.sprinting || speed > 2.8 ? 1 : 0) - this.run) * gain;
    this.aim += ((lit ? 1 : 0) - this.aim) * gain;
    if (state.seated) this.#sit(state, pitch);
    else {
      gait.pose(rig, this.crouch, this.run, this.down);
      this.#torso(pitch);
    }
    rig.lens.material.emissiveIntensity = lit ? 3.6 : 0;

    if (camera) {
      const d = Math.hypot(camera.position.x - x, camera.position.z - z);
      const far = d > FAR + (rig.mesh.geometry === rig.far ? -0.6 : 0.6);
      rig.mesh.geometry = far ? rig.far : rig.near;
    }
    if (state.seated) this.label.visible = false;
    else this.#label(camera, x, y, z);
    this.lightIn -= dt;
    if (this.lightIn <= 0) {
      this.lightIn = 0.125;
      sampleLight(this.lamps, rig.mesh.material, x, y + 1.17 - this.crouch * 0.61 - 0.96 * this.down, z);
      sampleLight(this.lamps, rig.lens.material, x, y + 1.04 - this.crouch * 0.59 - 0.9 * this.down, z);
    }
  }

  #torso(pitch) {
    const { rig, time, run, crouch } = this;
    const { moving, phase } = this.gait;
    const up = 1 - this.down;
    const rest = up * (1 - moving);
    const swing = Math.sin(phase) * moving;
    // Yaralının soluğu kısa ve düzensiz, ayaktakinin derin ve yavaş.
    const breath = Math.sin(time * lerp(1.9, 4.4, this.down) + this.down * Math.sin(time * 1.3)) * (1 + run * 0.7);
    const bend = (-0.03 - 0.79 * crouch - 0.16 * run) * up + 0.012 * breath + 0.1 * this.down;
    const twist = swing * (0.1 + 0.05 * run) * up;
    const lean = -0.03 * Math.cos(phase) * moving * up + 0.014 * Math.sin(time * 0.53) * rest;
    rig.spine.rotation.set(bend, -twist, lean);
    rig.head.rotation.set((pitch * 0.79 - bend * 0.94) * up + 0.1 * this.down,
      twist * 0.85 + 0.07 * Math.sin(time * 0.41) * rest + 0.62 * this.down, -lean * 0.8);

    // Elle karnı tutar.
    const left = rig.arms[0];
    const pump = swing * (0.36 + 0.42 * run);
    left.arm.rotation.set((-0.06 - pump - bend) * up + 0.04 * this.down, -1.3 * this.down,
      left.spread * lerp(0.86, 0.72, run) + 0.02 * breath);
    left.elbow.rotation.x = (0.2 + 0.86 * run + 0.35 * crouch + Math.max(0, -pump) * 0.45) * up + 1.56 * this.down;

    // Fener kolu gövdeden bağımsız: ışık yürürken savrulmaz, bakışı izler.
    const right = rig.arms[1];
    const raise = 0.1 + pitch * 0.32 * this.aim + run * 0.14 + crouch * 0.42 + swing * 0.07;
    right.arm.rotation.set((raise - bend) * up - 0.04 * this.down, 0, right.spread * (0.86 + 0.75 * this.down));
    right.elbow.rotation.x = lerp(0.42 + 0.5 * run, 1.02 + 0.2 * pitch, this.aim) * up + 0.05 * this.down;
    const height = lerp(-0.92, pitch, this.aim);
    this.#target.setFromAxisAngle(RIGHT, Math.PI / 2 + height - rig.torch);
    this.#wrist.copy(rig.spine.quaternion).multiply(right.arm.quaternion).multiply(right.elbow.quaternion).invert();
    right.hand.quaternion.multiplyQuaternions(this.#wrist, this.#target).slerp(DROPPED, this.down);
  }

  /** Arabada: kök minderin üstündedir. Direksiyondaki simidi tutar, ötekilerin eli dizinde durur. */
  #sit({ yaw, base, seat, steer = 0 }, pitch) {
    const { rig, time } = this;
    const { hips, legs, spine, head, arms } = rig;
    const breath = Math.sin(time * 1.9);
    hips.position.set(0, 0.1, 0.1);
    hips.quaternion.identity();
    for (const { thigh, knee, foot, side } of legs) {
      thigh.rotation.set(1.42, 0, side * 0.12);
      knee.rotation.x = -1.12;
      foot.rotation.set(-0.18, 0, 0);
    }
    const lean = 0.08 + 0.012 * breath;
    const turn = Math.atan2(Math.sin(yaw - base), Math.cos(yaw - base));
    spine.rotation.set(lean, turn * 0.16, 0);
    head.rotation.set(pitch * 0.8 - lean, THREE.MathUtils.clamp(turn * 0.8, -1.25, 1.25), 0, 'YXZ');
    for (const { arm, elbow, hand, spread, side } of arms) {
      const wheel = seat === 0 ? 1 : 0;
      arm.rotation.set(lerp(0.42, 1.02, wheel) - lean + side * steer * 0.5 * wheel, 0, spread * lerp(0.7, 0.3, wheel));
      elbow.rotation.x = lerp(0.78, 0.52, wheel);
      hand.rotation.set(lerp(-0.1, 0.35, wheel), 0, 0);
    }
  }

  #label(camera, x, y, z) {
    const { label } = this;
    if (!camera) {
      label.visible = false;
      label.position.y = 0.2;
      return;
    }
    const height = this.rig.tall + 0.14 - 0.72 * this.crouch - 1.28 * this.down;
    const eye = camera.position;
    const d = Math.hypot(eye.x - x, eye.y - y - height, eye.z - z);
    // Derinlik sınaması harita dışındaki hareketli engelleri de örter.
    const collision = this.collision ?? this.lamps.collision;
    label.visible = d < 8 && d > 1.3 && (!collision || clearSight(collision, eye, x, y + height, z));
    if (label.visible) {
      label.position.y = height;
      label.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
      label.material.opacity = 0.4 * (1 - smoothstep(d, 5, 8)) * smoothstep(d, 1.3, 1.9);
    }
  }

  /** Bedenin ağı ve dokusu herkesle ortak: yalnız bu oyuncuya ait olanlar bırakılır. */
  dispose() {
    this.root.removeFromParent();
    this.label.geometry.dispose();
    this.label.material.map?.dispose();
    this.label.material.dispose();
  }
}
