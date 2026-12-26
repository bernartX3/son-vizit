// Simülasyon durumundan birinci şahıs kamerası: ara değerleme, basamak
// yumuşatma, çömelme, kafa sallanması, iniş çöküşü.

import { PLAYER } from '@shared/constants.js';

const STRIDE = 1.55; // iki adımın boyu

export class PlayerCamera {
  constructor(camera) {
    this.camera = camera;
    this.headBob = true;
    this.fov = 72;
    this.previous = { x: 0, y: 0, z: 0, stride: 0, eye: PLAYER.standEye };
    this.reset(this.previous);
  }

  reset(player) {
    this.#remember(player);
    this.stepOffset = 0;
    this.slide = { x: 0, y: 0, z: 0 }; // sunucu düzeltmesinin henüz gösterilmeyen kısmı
    this.fall = 0; // 0 ayakta, 1 yerde yatıyor
    this.jolt = 0;
    this.dip = 0;
    this.dipSpeed = 0;
    this.bobAmount = 0;
    this.lean = 0;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  #remember({ x, y, z, stride, eye }) {
    Object.assign(this.previous, { x, y, z, stride, eye });
  }

  beforeStep(player) {
    this.#remember(player);
    this.wasGrounded = player.grounded;
  }

  afterStep(player) {
    const rise = player.y - this.previous.y;
    if (this.wasGrounded && player.grounded && rise !== 0) {
      // Basamak: gövde anında çıkar, göz arkadan yetişir.
      this.stepOffset -= rise;
      this.previous.y = player.y;
    }
    if (player.impact > 2) this.dipSpeed -= Math.min(player.impact * 0.22, 2.4);
  }

  /** Sunucu oyuncuyu kaydırdı: gövde yerinde, göz yumuşakça yetişir. snap: ışınlanma. */
  correct(player, dx, dy, dz, snap) {
    const { previous, slide } = this;
    if (snap || Math.hypot(dx, dy, dz) > 1.5) {
      this.#remember(player);
      Object.assign(slide, { x: 0, y: 0, z: 0 });
      this.stepOffset = 0;
      return;
    }
    previous.x += dx;
    previous.y += dy;
    previous.z += dz;
    slide.x -= dx;
    slide.y -= dy;
    slide.z -= dz;
  }

  /** Darbe: kafa savrulur, dizler bükülür. */
  hit() {
    this.jolt = 1;
    this.dipSpeed -= 3.2;
  }

  update(dt, alpha, player, input) {
    const { camera, previous } = this;
    this.stepOffset *= Math.exp(-13 * dt);
    const settle = Math.exp(-12 * dt);
    for (const axis of ['x', 'y', 'z']) this.slide[axis] *= settle;
    this.jolt *= Math.exp(-4.5 * dt);
    const lying = player.status === 'dead' ? 1 : player.status === 'down' ? 0.45 : 0;
    this.fall += (lying - this.fall) * (1 - Math.exp(-4 * dt));

    // Sönümlü yay: düşünce dizler bükülür. Düşük FPS'te patlamasın diye küçük adımlarla.
    const slices = Math.max(1, Math.ceil(dt / 0.01));
    for (let i = 0; i < slices; i++) {
      this.dipSpeed += (-this.dip * 130 - this.dipSpeed * 17) * (dt / slices);
      this.dip += this.dipSpeed * (dt / slices);
    }

    const speed = Math.hypot(player.vx, player.vz);
    const bobGoal = this.headBob && player.grounded ? Math.min(speed / PLAYER.sprintSpeed, 1) : 0;
    this.bobAmount += (bobGoal - this.bobAmount) * (1 - Math.exp(-8 * dt));
    const stride = previous.stride + (player.stride - previous.stride) * alpha;
    const phase = (stride / STRIDE) * Math.PI * 2;
    const bobY = Math.sin(phase * 2) * 0.034 * this.bobAmount;
    const bobX = Math.cos(phase) * 0.026 * this.bobAmount;

    const cos = Math.cos(input.yaw);
    const sin = Math.sin(input.yaw);
    camera.position.set(
      previous.x + (player.x - previous.x) * alpha + bobX * cos + this.slide.x,
      previous.y + (player.y - previous.y) * alpha + this.slide.y + this.stepOffset
        + Math.max(0.2, (previous.eye + (player.eye - previous.eye) * alpha) * (1 - this.fall * 0.88)) + this.dip + bobY,
      previous.z + (player.z - previous.z) * alpha - bobX * sin + this.slide.z,
    );

    const side = this.headBob ? (player.vx * cos - player.vz * sin) / PLAYER.sprintSpeed : 0;
    this.lean += (side * -0.014 - this.lean) * (1 - Math.exp(-7 * dt));
    const jolt = this.jolt * Math.sin(this.jolt * 21);
    camera.rotation.set(
      input.pitch + jolt * 0.07,
      input.yaw + jolt * 0.05,
      this.lean + Math.cos(phase) * 0.0022 * this.bobAmount + this.fall * 0.95 + jolt * 0.16,
      'YXZ',
    );

    const fov = this.fov + (player.sprinting ? 6 : 0);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
}
