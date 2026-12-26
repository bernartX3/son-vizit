import * as THREE from 'three';

import { rayBox } from '../../../../shared/collision.js';
import { loadBody } from './body.js';
import { Cart, GRIP_Y, GRIP_Z } from './cart.js';
import { doctorBody } from './doctor.js';
import { Gait } from './gait.js';
import { sampleLight } from './surfaces.js';

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const down = new THREE.Vector3(0, -1, 0);

export async function preloadEntity(pictures) {
  await loadBody('/modeller/bashekim.bin', pictures);
}

export class EntityView {
  root = new THREE.Group();
  gait = new Gait();
  time = 0;
  elapsed = 0;
  run = 0;
  push = 0;
  search = 0;
  strike = 0;
  windup = 0;
  work = 0; // elleri kapıda: zincir sarıyor
  lightIn = 0;
  #yaw = 0;
  #velocity = 0;
  #wrist = new THREE.Vector3();
  #origin = new THREE.Vector3();
  #pole = new THREE.Vector3();
  #direction = new THREE.Vector3();
  #rotation = new THREE.Quaternion();
  #inverse = new THREE.Quaternion();
  #boxes = [];
  #expanded = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };

  constructor(lamps) {
    this.lamps = lamps;
    this.rig = doctorBody(lamps);
    this.cart = new Cart(lamps);
    this.root.add(this.rig.mesh, this.cart.mesh);
    this.rig.spine.rotation.x = -0.2;
    this.rig.head.rotation.x = 0.1;
    this.rig.saw.scale.setScalar(0.0001);
    this.root.updateMatrixWorld(true);
  }

  update(dt, state, camera) {
    const { root, rig, gait } = this;
    const { x, y, z, yaw, mode } = state;
    const gain = this.mode ? 1 - Math.exp(-9 * dt) : 1;
    this.elapsed = this.mode === mode ? this.elapsed + dt : 0;
    this.mode = mode;
    this.time += dt;
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    const pushing = mode === 'patrol' || mode === 'investigate';
    const fleeing = mode === 'flee';
    this.run += ((mode === 'hunt' || fleeing ? 1 : 0) - this.run) * gain;
    this.work += ((mode === 'lock' ? 1 : 0) - this.work) * gain;
    gait.pace = fleeing ? 0.62 : 1;
    this.push += ((pushing ? 1 : 0) - this.push) * gain;
    this.search += ((mode === 'search' || mode === 'investigate' ? 1 : 0) - this.search) * gain;
    if (mode === 'attack') {
      this.windup = smoothstep(this.elapsed, 0, 0.36) * (1 - smoothstep(this.elapsed, 0.43, 0.55));
      this.strike = smoothstep(this.elapsed, 0.43, 0.55) * (1 - smoothstep(this.elapsed, 0.68, 1.65));
    } else {
      this.windup *= 1 - gain;
      this.strike *= 1 - gain;
    }
    gait.advance(dt, state);
    gait.pose(rig, 0, this.run);
    this.cart.update(root, pushing, gait.distance);
    const swing = Math.sin(gait.phase);
    const jerk = Math.max(0, Math.sin(gait.phase + 0.6)) ** 4;
    const breath = Math.sin(this.time * 2.7);
    const hitch = smoothstep(Math.sin(this.time * 3.3 + 1.4 * Math.sin(this.time * 1.82)), 0.38, 0.93);
    const bend = -0.204 + breath * 0.013 - this.run * (0.22 + jerk * 0.093)
      + 0.122 * this.windup - 0.38 * this.strike - this.search * 0.054 - this.work * 0.1 - this.push * hitch * 0.064;
    rig.spine.rotation.set(bend, -0.17 * this.windup + 0.12 * this.strike,
      (1 - this.push) * (0.049 * swing * gait.moving + 0.078 * this.run * jerk));
    this.#look(dt, state, camera, gain, bend, hitch);
    rig.jaw.rotation.x = -0.073 - 0.036 * Math.sin(this.time * 7) - 0.22 * this.run
      - 0.39 * this.strike - 0.104 * hitch;
    rig.saw.scale.setScalar(mode === 'hunt' || mode === 'attack' ? 1 : 0.0001);

    rig.saw.rotation.y = -Math.PI / 2;
    const collision = this.lamps.collision;
    if (collision) collision.query(x - 1.9, z - 1.9, x + 1.9, z + 1.9, this.#boxes);
    for (let i = 0; i < 2; i++) {
      this.#arm(rig.arms[i], swing, jerk);
      const leg = rig.legs[i];
      rig.hems[i].quaternion.copy(leg.thigh.quaternion);
      rig.tails[i].rotation.x = leg.knee.rotation.x * 0.83 + 0.062 * Math.sin(gait.phase - 0.6) * gait.moving;
      rig.tails[i].rotation.z = 0.039 * swing * gait.moving + leg.side * breath * 0.009;
    }
    this.lightIn -= dt;
    if (this.lightIn <= 0) {
      this.lightIn = 0.125;
      sampleLight(this.lamps, rig.mesh.material, x, y + 1.34, z);
      sampleLight(this.lamps, rig.mirror.material, x, y + 1.91, z);
      if (this.cart.mesh.visible) {
        const p = this.cart.anchor;
        sampleLight(this.lamps, this.cart.mesh.material, p.x, p.y + 0.8, p.z);
      }
    }
  }

  #look(dt, state, camera, gain, bend, hitch) {
    const { head } = this.rig;
    const target = state.targetId == null ? null : state.target ?? this.resolveTarget?.(state.targetId) ?? camera?.position;
    let yaw = (0.09 + 0.76 * this.search) * Math.sin(this.time * 1.51 + 0.61 * hitch);
    let pitch = -0.14 - 0.18 * this.search - 0.084 * hitch;
    if (target) {
      const dx = target.x - state.x;
      const dz = target.z - state.z;
      const angle = Math.atan2(-dx, -dz) - state.yaw;
      yaw = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1.12, 1.12);
      pitch = clamp(Math.atan2(target.y + (target.eye ?? 0) - state.y - 1.9, Math.hypot(dx, dz)), -0.74, 0.5);
    }
    // Az sönümlü yay, ani hedef değişiminden sonra boynu bir kez geri sektirir.
    const t = Math.min(dt, 0.5), c = Math.cos(9*t), s = Math.sin(9*t), decay = Math.exp(-5*t);
    const old = this.#yaw - yaw;
    this.#yaw = yaw + decay * (old*c + (this.#velocity + 5*old)*s/9);
    this.#velocity = decay * (this.#velocity*c - (5*this.#velocity + 106*old)*s/9);
    head.rotation.set(lerp(head.rotation.x, pitch - bend, gain), clamp(this.#yaw, -1.31, 1.31),
      0.042 + 0.13 * hitch + this.windup * 0.22, 'YXZ');
  }

  #arm({ arm, elbow, hand, side, fingers, tips }, swing, jerk) {
    const { hips, spine, upper, lower, saw } = this.rig;
    const { push, run, strike, windup } = this;
    const pump = (swing + 0.32 * run * jerk) * side * this.gait.moving;
    const grip = Math.min(1, windup + strike);
    const armed = side > 0 && saw.scale.x > 0.5;
    const curl = Math.max(armed ? 1 : 0, push, grip, this.work * 0.8);
    for (let j = 0; j < fingers.length; j++) {
      const tick = Math.max(0, Math.sin(this.time * (3.1 + j) + j + side)) ** 6;
      fingers[j].rotation.z = side * (j === 4 ? 0.21 * curl : -0.65 * curl - (1 - curl) * 0.32 * tick);
      if (j < 4) tips[j].rotation.z = -side * (1.08 * curl + 0.21 * tick);
    }
    const origin = this.#origin.copy(arm.position).applyQuaternion(spine.quaternion).add(hips.position);
    const wrist = this.#wrist;
    const lift = 0.05 + run * 0.27 + pump * (0.26 + 0.74 * run);
    wrist.set(side * (0.292 + 0.026 * run), origin.y - 0.846 * Math.cos(lift) + run * 0.073,
      origin.z - 0.81 * Math.sin(lift));
    wrist.x = lerp(wrist.x, side * 0.188, push);
    wrist.y = lerp(wrist.y, GRIP_Y + 0.097, push);
    wrist.z = lerp(wrist.z, GRIP_Z + 0.092, push);
    if (this.work > 0.01) { // bir el tutar, öteki çeker
      const tug = Math.sin(this.time * 7.4 + side * 1.1) * Math.max(0, Math.sin(this.time * 2.3 + side));
      wrist.x = lerp(wrist.x, side * (0.1 + 0.05 * tug), this.work);
      wrist.y = lerp(wrist.y, 1.16 + 0.07 * tug, this.work);
      wrist.z = lerp(wrist.z, -0.5 + 0.09 * tug * side, this.work);
    }
    wrist.x = lerp(wrist.x, side * 0.067, grip);
    wrist.y = wrist.y * (1 - grip) + 2.305 * windup + 1.254 * strike;
    wrist.z = wrist.z * (1 - grip) - 0.397 * windup - 1.164 * strike;
    const angle = lerp(lerp(lift + 0.17, 0.94, push), 1.5, this.work) * (1 - grip) + 2.64 * windup + 1.32 * strike;
    this.#limit(angle, armed ? 0.66 : 0.27);
    const dir = this.#direction.subVectors(wrist, origin);
    const dist = clamp(dir.length(), 0.12, upper + lower - 0.001);
    dir.normalize();
    const along = (upper*upper - lower*lower + dist*dist) / (2 * dist);
    const pole = this.#pole.set(0.32 * side, -0.5, 0.91);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    pole.multiplyScalar(Math.sqrt(Math.max(0, upper*upper - along*along))).addScaledVector(dir, along);
    dir.multiplyScalar(dist).sub(pole).normalize();
    const inv = this.#inverse.copy(spine.quaternion).invert();
    const q = this.#rotation.setFromUnitVectors(down, pole.normalize());
    arm.quaternion.multiplyQuaternions(inv, q);
    inv.copy(q).invert();
    q.setFromUnitVectors(down, dir);
    elbow.quaternion.multiplyQuaternions(inv, q);
    const roll = 1.571 * side * curl - (armed ? 0.74 * (1 - grip) : 0);
    hand.rotation.set(angle, roll, 0);
    hand.quaternion.premultiply(q.invert());
  }

  #limit(angle, length) {
    const p = this.#wrist, base = this.root.position;
    const extY = -length * Math.cos(angle), extZ = -length * Math.sin(angle);
    p.y = Math.max(p.y, 0.075 - extY);
    if (!this.#boxes.length) return;
    const { sin, cos } = this.gait;
    const box = this.#expanded;
    for (let j = 0; j < 3; j++) {
      const dz = p.z + extZ * j * 0.5;
      const dx = p.x*cos + dz*sin, dy = p.y - 1.42 + extY * j * 0.5, z = -p.x*sin + dz*cos;
      let t = 1;
      for (let i = 0; i < this.#boxes.length; i++) {
        const b = this.#boxes[i];
        if (b.y1 < base.y + 0.01) continue;
        box.x0 = b.x0 - 0.095; box.x1 = b.x1 + 0.095;
        box.z0 = b.z0 - 0.095; box.z1 = b.z1 + 0.095;
        box.y0 = b.y0 - 0.068; box.y1 = b.y1 + 0.068;
        t = Math.min(t, rayBox(base.x, base.y + 1.42, base.z, dx, dy, z, box, t));
      }
      p.x *= t;
      p.y -= dy * (1 - t);
      p.z -= dz * (1 - t);
    }
  }
}
