import { MathUtils, Quaternion } from 'three';

const CYCLE = 1.55;

export class Gait {
  distance = 0;
  phase = 0;
  moving = 0;
  pace = 1; // adım sıklığı: çok hızlı koşuda bacak titremesin diye kısılır
  dx = 0;
  dz = -1;
  started = false;
  lastStride = 0;
  inverseHips = new Quaternion();

  advance(dt, state) {
    const { x, z, yaw, stride, speed = 0 } = state;
    const vx = x - this.x;
    const vz = z - this.z;
    const travel = Math.hypot(vx, vz);
    const reset = !this.started || travel > 1.5;
    if (reset) {
      this.dx = -Math.sin(yaw);
      this.dz = -Math.cos(yaw);
      this.distance = stride ?? 0;
    } else {
      if (travel > 0.00001) {
        this.dx = vx / travel;
        this.dz = vz / travel;
      }
      this.distance += stride == null ? travel * this.pace : Math.max(0, stride - this.lastStride);
    }
    this.lastStride = stride;
    this.x = x;
    this.z = z;
    this.phase = this.distance / CYCLE * Math.PI * 2;
    const goal = Math.min(1, speed * 1.5);
    this.moving += (goal - this.moving) * (reset ? 1 : 1 - Math.exp(-15 * dt));
    this.started = true;
    this.reset = reset;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    this.yaw = yaw;
  }

  pose(rig, crouch, run, down = 0) {
    const { hips, height, legs, length } = rig;
    const wave = Math.cos(this.phase * 2);
    hips.position.y = height - 0.515 * crouch - (0.055 + 0.038 * run + 0.026 * wave) * this.moving;
    hips.position.z = 0.19 * crouch;
    // Ağırlık basan ayağın üstüne geçer.
    const sway = (rig.sway ?? 0) * legs[0].side * Math.cos(this.phase) * this.moving * (1 - down);
    hips.position.x = sway;
    hips.rotation.x = down * Math.PI / 2;
    this.inverseHips.copy(hips.quaternion).invert();
    hips.position.y += ((rig.lie ?? 0.147) - hips.position.y) * down;
    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      const t = (this.distance / CYCLE + 0.25 + i * 0.5) % 1;
      this.#plant(leg, t, run);
      // Yerdeki oyuncunun bir dizi kırık durur.
      leg.z += (-(i ? 1.6 : 1.93) * length - leg.z) * down;
      leg.dx = (leg.dx - sway) * (1 - down);
      leg.y += (0.087 - leg.y) * down + 0.038 * Math.sin(Math.PI * down);
      const dz = leg.z - hips.position.z;
      const reach = Math.sqrt(Math.max(0, 4 * length * length - leg.dx ** 2 - dz ** 2));
      hips.position.y = Math.min(hips.position.y, reach + leg.y);
    }
    for (let i = 0; i < 2; i++) this.#bend(legs[i], hips, length, down);
  }

  #plant(leg, t, run) {
    const { moving, cos, sin } = this;
    const x = this.x + cos * leg.x;
    const z = this.z - sin * leg.x;
    const swing = Math.max(0, 2 * t - 1);
    // Topuğun dünya konumunu yere değdiği anda kilitle. Salınırken yeni basışa taşı.
    const planted = t < 0.5;
    if (this.reset || (planted && !leg.planted) || moving < 0.005) {
      const offset = (0.25 - Math.min(t, 0.5)) * CYCLE * moving;
      leg.anchorX = x + this.dx * offset;
      leg.anchorZ = z + this.dz * offset;
    }
    leg.planted = planted;
    const blend = swing * swing * (3 - 2 * swing);
    const lead = (1.25 - t) * CYCLE;
    const dx = ((leg.anchorX - x) * (1 - blend) + this.dx * lead * blend) * moving;
    const dz = ((leg.anchorZ - z) * (1 - blend) + this.dz * lead * blend) * moving;
    const scale = Math.min(1, 0.48 / (Math.sqrt(dx * dx + dz * dz) || 1));
    leg.dx = (cos * dx - sin * dz) * scale;
    leg.z = (sin * dx + cos * dz) * scale;
    leg.y = 0.085 + moving * (0.096 + run * 0.11) * Math.sin(Math.PI * swing) ** 2;
    if (this.reset || !planted || moving < 0.005) leg.yaw = this.yaw;
  }

  #bend(leg, hips, l, down) {
    const { thigh, knee, foot } = leg;
    const dy = hips.position.y - leg.y;
    const dz = leg.z - hips.position.z;
    const vertical = Math.sqrt(dy * dy + leg.dx * leg.dx);
    const bend = Math.acos(MathUtils.clamp(Math.sqrt(vertical * vertical + dz * dz) / (2 * l), 0, 1));
    thigh.rotation.set(Math.atan2(-dz, vertical) + bend,
      -leg.side * 0.16 * down, Math.atan2(leg.dx, dy), 'YZX');
    thigh.quaternion.premultiply(this.inverseHips);
    knee.rotation.x = -2 * bend;
    foot.quaternion.copy(thigh.quaternion).multiply(knee.quaternion).invert();
    foot.rotateY((leg.yaw - this.yaw) * (1 - down) - leg.side * (0.09 + 0.25 * down));
  }
}
