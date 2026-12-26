// El feneri: gölgeli spot, elin gecikmesi, pil bitince titreme ve sekme ışığı.

import * as THREE from 'three';

import { FLASHLIGHT } from '../../../shared/constants.js';

const HAND = new THREE.Vector3(0.2, -0.2, -0.08);
const POWER = 210;
const HEADLIGHT = { power: 880, distance: 120, angle: 0.86, penumbra: 0.75, decay: 0.95 };
const TORCH = { distance: 30, angle: 0.5, penumbra: 0.6, decay: 1.2 };
const FULL_POWER_AT = 4.5; // bundan yakın yüzeyde göz uyumu taklidiyle kısılır

const goal = new THREE.Quaternion();

export class Flashlight {
  constructor(scene, shadowSize) {
    this.scene = scene;
    this.visible = true;
    this.dim = 0;
    const light = new THREE.SpotLight(0xffe2b4, 0, TORCH.distance, TORCH.angle, TORCH.penumbra, TORCH.decay);
    this.patterns = { torch: beamPattern(torchBeam), car: beamPattern(carBeams) };
    light.map = this.patterns.torch;
    light.castShadow = true;
    light.shadow.mapSize.set(shadowSize, shadowSize);
    light.shadow.camera.near = 0.12;
    light.shadow.bias = -0.0008;
    light.shadow.normalBias = 0.02;
    light.shadow.radius = 1.8;
    this.light = light;

    // Aydınlanan yüzeyden geri dönen ışığın ucuz taklidi.
    this.bounce = new THREE.PointLight(0xffd9a8, 0, 6.5, 1.8);
    scene.add(light, light.target, this.bounce);

    this.aim = new THREE.Quaternion();
    this.power = 0;
    this.glare = 1;
    this.direction = new THREE.Vector3(0, 0, -1);
  }

  setShadowSize(size) {
    this.light.shadow.mapSize.set(size, size);
  }

  setVisible(visible) {
    this.visible = !!visible;
    if (!this.visible) {
      this.light.intensity = this.bounce.intensity = 0;
      this.light.shadow.autoUpdate = false;
    }
  }

  forcedDim(amount) {
    this.dim = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
  }

  /** Arabada aynı ışık farların yerine geçer: sahnedeki ışık sayısı değişmez. */
  #fit(shape, map) {
    const { light } = this;
    if (light.map === map) return;
    light.map = map;
    Object.assign(light, { distance: shape.distance, angle: shape.angle, penumbra: shape.penumbra, decay: shape.decay });
    this.power = 0;
  }

  /** @param {{position:THREE.Vector3, direction:THREE.Vector3, power:number}} lamps */
  drive({ position, direction, power }) {
    const { light, bounce } = this;
    this.#fit(HEADLIGHT, this.patterns.car);
    this.direction.copy(direction);
    light.position.copy(position);
    light.target.position.copy(position).add(direction);
    light.target.updateMatrixWorld();
    const seen = this.visible ? power : 0;
    light.shadow.autoUpdate = seen > 0.01;
    light.intensity = HEADLIGHT.power * seen;
    // Yoldan kabine geri vuran ışık.
    bounce.position.copy(position).addScaledVector(direction, 2.6);
    bounce.position.y += 0.9;
    bounce.intensity = seen * 1.1;
  }

  update(dt, time, camera, player, collision) {
    this.#fit(TORCH, this.patterns.torch);
    // El, bakışın biraz gerisinden gelir.
    goal.copy(camera.quaternion);
    this.aim.slerp(goal, 1 - Math.exp(-16 * dt));
    this.light.position.copy(HAND).applyQuaternion(camera.quaternion).add(camera.position);
    this.direction.set(0.012, 0.035, -1).normalize().applyQuaternion(this.aim);
    this.light.target.position.copy(this.light.position).add(this.direction);
    this.light.target.updateMatrixWorld();

    const target = player.flashlightOn && player.battery > 0 ? this.#steadiness(time, player.battery) : 0;
    this.power += (target - this.power) * (1 - Math.exp(-(target > this.power ? 40 : 28) * dt));
    if (this.power < 0.004) this.power = 0;
    const dim = Math.max(this.dim, this.scene.userData.visionDim ?? 0);
    const power = this.visible ? this.power * (1 - dim) : 0;
    this.light.shadow.autoUpdate = power > 0;

    const p = this.light.position;
    const d = this.direction;
    const { distance } = collision.raycast(p.x, p.y, p.z, d.x, d.y, d.z, 14);
    const glare = Math.min(1, Math.max(0.035, (distance / FULL_POWER_AT) ** 1.35));
    this.glare += (glare - this.glare) * (1 - Math.exp(-7 * dt));
    this.light.intensity = POWER * power * this.glare;

    const back = Math.min(distance * 0.5, 0.7);
    this.bounce.position.copy(p).addScaledVector(d, distance - back);
    this.bounce.intensity = (power * this.glare * 7) / (1 + distance * distance * 0.05);
  }

  #steadiness(time, battery) {
    if (battery > FLASHLIGHT.lowAt) return 1;
    const left = battery / FLASHLIGHT.lowAt; // 1 -> 0
    const flutter = 0.5 + 0.5 * Math.sin(time * 5.1 + 0.45 * Math.sin(time * 1.76));
    const dip = THREE.MathUtils.smoothstep(flutter, 0.56 + 0.35 * left, 1);
    return (0.35 + 0.6 * left) * (1 - 0.85 * dip);
  }
}

/** Ucuz fenerin reflektör halkaları ve lekeli camı. */
function torchBeam(dx, dy) {
  const r = Math.hypot(dx, dy) * 2;
  const a = Math.atan2(dy, dx);
  let v = 0.34 + 0.66 * Math.exp(-((r / 0.34) ** 2));
  v += 0.10 * Math.exp(-(((r - 0.52) / 0.05) ** 2));
  v -= 0.09 * Math.exp(-(((r - 0.42) / 0.04) ** 2));
  return v * (1 + 0.035 * Math.sin(a * 3 + r * 7) * r); // hafif eğri reflektör
}

/** Yan yana iki far: ortada üst üste biner, yukarısı karanlık kalır. */
function carBeams(dx, dy) {
  const lobe = (x) => Math.exp(-(((dx - x) / 0.11) ** 2) - (((dy + 0.012) / 0.066) ** 2));
  const spread = 0.3 * Math.exp(-((dx / 0.4) ** 2) - (((dy + 0.03) / 0.15) ** 2)); // yol kenarına taşan
  const ribs = 1 + 0.07 * Math.sin(dx * 150); // oluklu far camı
  return (0.8 * (lobe(-0.066) + lobe(0.066)) * ribs + spread) * (dy > 0 ? 1 - Math.min(1, dy / 0.34) * 0.8 : 1);
}

/** @param {(dx:number, dy:number) => number} shine dy yukarı; ikisi de -0.5..0.5 */
function beamPattern(shine) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.hypot(dx, dy) * 2;
      const v = shine(dx, dy) * (1 - Math.min(1, Math.max(0, (r - 0.82) / 0.18)) ** 2);
      const c = Math.max(0, Math.min(1, v)) * 255;
      pixels.set([c, c * (0.985 - r * 0.02), c * (0.97 - r * 0.07), 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
