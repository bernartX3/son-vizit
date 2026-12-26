import * as THREE from 'three';

import { findGround, isBlocked } from '../../../../shared/collision.js';
import { SOUND } from '../../audio/names.js';
import { apparitions } from './apparitions.js';
import { clearSight } from './sight.js';
import { sampleLight } from './surfaces.js';

const SILHOUETTE = 0, NOTE = 1, SHADOW = 2, CHAIR = 3, FACE = 4;
const DURATION = [4.8, 6, 0.9, 3.6, 0.62];
const SILENCE = Object.freeze([]);
const SOUNDS = [SOUND.MUTTER, SOUND.WHISPER, SOUND.AIR, SOUND.WHEEL, SOUND.SCARE_SHRIEK]
  .map((name) => Object.freeze([name]));

export class Hallucinations {
  direction = new THREE.Vector3();
  start = new THREE.Vector3();
  step = new THREE.Vector3();
  last = -1;
  active = -1;
  dim = 0;

  constructor(scene, lamps, collision, random = Math.random) {
    this.scene = scene;
    this.lamps = lamps;
    this.collision = collision;
    this.random = random;
    this.cooldown = 4 + random() * 4;
    this.objects = apparitions(lamps);
    for (const mesh of this.objects) {
      mesh.visible = false;
      mesh.castShadow = false;
      scene.add(mesh);
    }
  }

  update(dt, { camera, sanity }) {
    if (sanity >= 0.55) {
      if (this.active !== -1) this.#finish();
      return SILENCE;
    }
    this.direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const eye = camera.position;
    if (this.active !== -1) return this.#animate(dt, eye);
    this.cooldown -= dt * (1 - THREE.MathUtils.clamp(sanity / 0.55, 0, 1) * 0.83);
    if (this.cooldown > 0) return SILENCE;

    const first = Math.floor(this.random() * this.objects.length);
    for (let i = 0; i < this.objects.length; i++) {
      const id = (first + i) % this.objects.length;
      if (id === this.last) continue;
      const mesh = this.objects[id];
      if (!this.#place(id, mesh, eye)) continue;
      this.active = this.last = id;
      this.age = 0;
      mesh.visible = id !== FACE;
      const p = mesh.position;
      sampleLight(this.lamps, mesh.material, p.x, p.y + (id === NOTE || id === FACE ? 0 : 0.91), p.z);
      return id === FACE ? SILENCE : SOUNDS[id];
    }
    this.cooldown = 2;
    return SILENCE;
  }

  #finish() {
    this.objects[this.active].visible = false;
    this.active = -1;
    this.cooldown = 7 + 7 * this.random();
    this.dim = this.scene.userData.visionDim = 0;
  }

  #animate(dt, eye) {
    const id = this.active;
    const mesh = this.objects[id];
    const p = mesh.position;
    this.age += dt;
    const t = this.age / DURATION[id];
    if (id === FACE) {
      if (mesh.visible) this.#finish();
      else if (t >= 1) {
        this.dim = this.scene.userData.visionDim = 0;
        if (!this.#place(id, mesh, eye)) this.#finish();
        else {
          mesh.visible = true;
          return SOUNDS[id];
        }
      } else {
        this.dim = this.scene.userData.visionDim = 0.985 * Math.sin(Math.PI * t) ** 2;
      }
      return SILENCE;
    }

    if (id === SHADOW) p.copy(this.start).addScaledVector(this.step, t);
    if (id === SILHOUETTE) {
      this.step.copy(p).sub(eye);
      this.step.y += 1.43;
      if (this.age > 0.16 && this.step.normalize().dot(this.direction) > 0.991) {
        this.#finish();
        return SILENCE;
      }
    }
    const blocked = id !== NOTE && isBlocked(this.collision, p.x, p.y, p.z,
      id === CHAIR ? 0.58 : 0.36, id === CHAIR ? 1.1 : 1.94);
    if (t >= 1 || blocked || !clearSight(this.collision, eye, p.x, p.y + (id === NOTE ? 0 : 0.88), p.z)) {
      this.#finish();
    } else if (id === SHADOW || id === SILHOUETTE) {
      mesh.material.opacity = (id === SHADOW ? 0.69 : 0.96) * (1 - THREE.MathUtils.smoothstep(t, 0.73, 1));
    }
    return SILENCE;
  }

  #place(id, mesh, eye) {
    const p = mesh.position;
    const d = this.direction;
    if (id === FACE) {
      p.copy(eye).addScaledVector(d, 0.54);
      if (!clearSight(this.collision, eye, p.x, p.y, p.z) ||
          isBlocked(this.collision, p.x, p.y - 0.24, p.z, 0.24, 0.48)) return false;
      mesh.lookAt(eye);
      return true;
    }
    if (Math.abs(d.y) > 0.76) return false;
    const side = this.random() < 0.5 ? 1 : -1;
    const angle = Math.atan2(d.x, d.z) + side * (id === SHADOW ? 0 : id === NOTE ? 0.48 : 0.195);
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    if (id === NOTE) return this.#note(mesh, eye, dx, dz);
    const floor = findGround(this.collision, eye.x, eye.z, 0.06, eye.y - 2.2, eye.y - 0.28);
    if (floor == null) return false;
    if (id === SHADOW) {
      this.start.set(eye.x + dx*1.68 + side*dz*0.81, floor, eye.z + dz*1.68 - side*dx*0.81);
      this.step.set(-dx*2.5, 0, -dz*2.5);
      for (let j = 0; j <= 12; j++) {
        p.copy(this.start).addScaledVector(this.step, j/12);
        if (!this.#free(p, 0.38, 1.94)) return false;
      }
      p.copy(this.start);
      mesh.material.opacity = 0.69;
      mesh.rotation.y = angle + Math.PI;
      return clearSight(this.collision, eye, p.x, floor + 1.22, p.z);
    }

    const radius = id === CHAIR ? 0.58 : 0.36;
    const far = id === CHAIR ? 5.8 : 14;
    for (let reach = far; reach > far * 0.38; reach -= 0.52) {
      p.set(eye.x + dx * reach, floor, eye.z + dz * reach);
      if (!this.#free(p, radius, id === CHAIR ? 1.1 : 1.94)) continue;
      if (!clearSight(this.collision, eye, p.x, floor + (id === CHAIR ? 0.67 : 1.44), p.z)) continue;
      mesh.rotation.y = angle + Math.PI + (id === CHAIR ? side * 0.66 : 0);
      mesh.material.opacity = 1;
      return true;
    }
    return false;
  }

  #free(p, r, h) {
    if (isBlocked(this.collision, p.x, p.y, p.z, r, h)) return false;
    for (let i = 0; i < 5; i++) {
      const x = p.x + (i === 4 ? 0 : i & 1 ? 0.67 : -0.67) * r;
      const z = p.z + (i === 4 ? 0 : i & 2 ? 0.67 : -0.67) * r;
      if (findGround(this.collision, x, z, 0.015, p.y - 0.012, p.y + 0.012) == null) return false;
    }
    return true;
  }

  #note(mesh, eye, dx, dz) {
    const { box, distance } = this.collision.raycast(eye.x, eye.y, eye.z, dx, 0, dz, 6.5);
    if (!box || distance < 0.8 || box.y1 - box.y0 < 1.35) return false;
    const x = eye.x + dx * distance;
    const z = eye.z + dz * distance;
    const onX = Math.min(Math.abs(x - box.x0), Math.abs(x - box.x1)) < 0.001;
    const nx = onX ? -Math.sign(dx) : 0;
    const nz = onX ? 0 : -Math.sign(dz);
    if (eye.y - box.y0 < 0.25 || box.y1 - eye.y < 0.25 ||
        (onX ? Math.min(z - box.z0, box.z1 - z) : Math.min(x - box.x0, box.x1 - x)) < 0.19) return false;
    mesh.rotation.y = Math.atan2(nx, nz);
    mesh.position.set(x + nx*0.012, eye.y, z + nz*0.012);
    for (let i = -2; i <= 2; i++) {
      if (isBlocked(this.collision, x + nx*0.06 + nz*i*0.09, eye.y - 0.24,
        z + nz*0.06 + nx*i*0.09, 0.059, 0.48)) return false;
    }
    return true;
  }
}
