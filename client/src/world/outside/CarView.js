// Arabanın görüntüsü: yaylanan gövde, dönen tekerlekler, direksiyon ve göstergeler.

import * as THREE from 'three';

import { CAR } from '../../../../shared/intro/car.js';
import { occlude } from '../../render/occluder.js';
import { radialTexture } from '../LevelView.js';
import { NOISE, openAir } from './air.js';
import { buildBody, buildGlass, buildSteering, buildWheel, GAUGE, LAMPS, STEERING, WHEEL } from './carBody.js';

const HEAD = 0xffdca6;

export class CarView {
  /** @param {{metal:object}} textures  @param {{value:number}} time */
  constructor(textures, time) {
    this.root = new THREE.Group();
    this.root.name = 'araba';
    this.hull = new THREE.Group(); // yaylanan kısım
    this.root.add(this.hull);
    this.lit = { value: 0 }; // gösterge ışığı
    this.power = 0;
    this.motion = { pitch: 0, roll: 0, heave: 0, speed: 0, yaw: 0 };

    const { normalMap, roughnessMap } = textures.metal;
    const paint = this.#inside(new THREE.MeshStandardMaterial({ normalMap, roughnessMap, normalScale: new THREE.Vector2(0.35, 0.35), vertexColors: true, roughness: 0.75, metalness: 0.1 }), time, 'araba-boya');
    const matt = this.#inside(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), time, 'araba-mat');
    const body = buildBody();
    // Kabinden bakınca ekranın yarısı arabadır: arkasındaki orman hiç hesaplanmasın.
    occlude(this.#add(this.hull, body.paint, paint));
    occlude(this.#add(this.hull, body.matt, matt));
    this.glass = this.#add(this.hull, buildGlass(), glassMaterial(time));
    this.glass.castShadow = this.glass.receiveShadow = false;
    this.glass.renderOrder = 3;

    this.steering = new THREE.Group();
    this.steering.position.set(STEERING.x, STEERING.y, STEERING.z);
    this.steering.rotation.x = STEERING.tilt;
    this.rim = this.#add(this.steering, buildSteering(), matt);
    this.hull.add(this.steering);
    this.#addGauges(time);
    this.#addLamps();

    const wheel = buildWheel();
    this.wheels = [-1, 1].flatMap((end) => [-1, 1].map((side) => {
      const mesh = this.#add(this.root, wheel, matt);
      mesh.position.set(side * WHEEL.track, WHEEL.radius, end * WHEEL.base);
      mesh.rotation.order = 'YXZ';
      return { mesh, front: end < 0 };
    }));
  }

  #add(parent, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Alttan yukarı çamur; içeride göstergenin loş ışığı. */
  #inside(material, time, key) {
    return openAir(material, time, key, {
      uniforms: { uGauge: this.lit },
      vertexHead: 'varying vec3 vCar;\nvarying vec3 vCarNormal;',
      vertexBody: 'vCar = position;\nvCarNormal = normal;',
      head: `varying vec3 vCar;\nvarying vec3 vCarNormal;\nuniform float uGauge;\n${NOISE}`,
      color: /* glsl */ `
float grime = yardNoise(vCar.zy * 3.1 + vCar.x) * 0.6 + yardNoise(vCar.zy * 11.0) * 0.4;
float cabin = step(abs(vCar.x), 0.8) * step(-0.8, vCar.z) * step(0.5, vCar.y) * step(vCar.y, 1.89);
float mud = (1.0 - smoothstep(0.35, 1.05, vCar.y + (grime - 0.5) * 0.55)) * (1.0 - cabin);
float rust = smoothstep(0.66, 0.74, yardNoise(vCar.zy * 5.3 + vCar.x * 4.0) * 0.6 + yardNoise(vCar.zy * 23.0) * 0.4) * (1.0 - cabin);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.036, 0.018), rust * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb * (0.6 + 0.75 * grime), vec3(0.085, 0.064, 0.044), mud * 0.88);`,
      emissive: /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.95, mud);
{
  vec3 toGauge = vec3(${GAUGE.x.toFixed(3)}, ${GAUGE.y.toFixed(3)}, ${(GAUGE.z + 0.1).toFixed(3)}) - vCar;
  float away = dot(toGauge, toGauge);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.26) * uGauge * cabin * 0.05
    * max(0.0, 0.25 + dot(normalize(vCarNormal), toGauge * inversesqrt(away + 1e-4))) / (0.12 + away * 2.2);
}`,
    });
  }

  #addGauges(time) {
    const material = openAir(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveMap: gaugeTexture() }), time, 'gosterge');
    this.gauges = this.#add(this.hull, new THREE.PlaneGeometry(GAUGE.width, GAUGE.height), material);
    this.gauges.position.set(GAUGE.x, GAUGE.y, GAUGE.z);
    this.gauges.castShadow = false;
    this.needles = [-0.085, 0.085].map((x) => {
      const needle = new THREE.Mesh(new THREE.PlaneGeometry(0.003, 0.046).translate(0, 0.019, 0), new THREE.MeshBasicMaterial({ color: 0xff5a20 }));
      needle.position.set(GAUGE.x + x, GAUGE.y - 0.008, GAUGE.z + 0.003);
      this.hull.add(needle);
      return needle;
    });
  }

  /** Farların camı ve gece görülen parıltısı. */
  #addLamps() {
    this.lens = new THREE.MeshBasicMaterial({ color: HEAD, fog: false });
    this.halo = new THREE.SpriteMaterial({ map: radialTexture(), color: HEAD, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(LAMPS.radius, 16, 8, 0, Math.PI * 2, 0, 0.9).rotateX(-Math.PI / 2), this.lens);
      lens.position.set(side * LAMPS.x, LAMPS.y, LAMPS.z + 0.07);
      const halo = new THREE.Sprite(this.halo);
      halo.position.set(side * LAMPS.x, LAMPS.y, LAMPS.z - 0.12);
      halo.scale.setScalar(1.1);
      this.hull.add(lens, halo);
    }
  }

  /**
   * @param {{x,y,z,yaw,pitch,speed,steer}} pose
   * @param {number} power farlar ve göstergeler: 0 sönük, 1 yanık
   * @param {number} shake motorun titremesi (0-1)
   */
  update(dt, time, pose, power, shake) {
    const { root, hull, motion, steering } = this;
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');

    // Yaylar: gazda arkaya, frende öne, virajda dışa yatar; çukurlarda sallanır.
    const speed = Math.abs(pose.speed);
    const thrust = dt > 0 ? THREE.MathUtils.clamp((pose.speed - motion.speed) / dt, -9, 9) : 0;
    const swing = dt > 0 ? THREE.MathUtils.clamp((Math.atan2(Math.sin(pose.yaw - motion.yaw), Math.cos(pose.yaw - motion.yaw)) / dt) * pose.speed, -7, 7) : 0;
    const rough = Math.min(speed / 9, 1);
    const along = pose.z * 1.3;
    const bump = (Math.sin(along * 1.7) + 0.7 * Math.sin(along * 2.9 + 1) + 0.5 * Math.sin(along * 5.3)) * rough;
    const ease = 1 - Math.exp(-7 * dt);
    motion.pitch += (thrust * 0.006 + 0.007 * Math.sin(along * 1.1 + 2) * rough - motion.pitch) * ease;
    motion.roll += (swing * 0.009 + 0.012 * Math.sin(along * 0.83) * rough - motion.roll) * ease;
    motion.heave += (bump * 0.012 - motion.heave) * (1 - Math.exp(-16 * dt));
    motion.speed = pose.speed;
    motion.yaw = pose.yaw;
    const tremble = shake * 0.0012 * Math.sin(time * 71) * (1 - rough * 0.6);
    hull.position.y = motion.heave + tremble;
    hull.rotation.set(motion.pitch, 0, motion.roll + tremble * 0.6);

    this.rim.rotation.z = pose.steer * 6.5;
    steering.visible = true;
    const roll = (pose.speed * dt) / WHEEL.radius;
    for (const { mesh, front } of this.wheels) {
      mesh.rotation.x -= roll;
      mesh.rotation.y = front ? pose.steer : 0;
    }
    this.power += (power - this.power) * (1 - Math.exp(-(power > this.power ? 9 : 22) * dt));
    this.lit.value = this.power;
    this.gauges.material.emissiveIntensity = this.power * 0.55;
    this.lens.color.setHex(HEAD).multiplyScalar(0.03 + this.power * 2.4);
    this.halo.color.setHex(HEAD).multiplyScalar(this.power * 0.4);
    this.needles[0].rotation.z = 2.1 - (speed / CAR.topSpeed) * 2.6;
    this.needles[1].rotation.z = 0.4 + Math.sin(time * 1.3) * 0.02;
    for (const needle of this.needles) needle.material.color.setRGB(0.5 * this.power, 0.13 * this.power, 0.03 * this.power);
    root.updateMatrixWorld(true);
  }

  /** Gövdenin kendi eksenindeki noktayı, yaylanmasıyla birlikte dünyaya taşır. */
  toWorld(point) {
    return this.hull.localToWorld(point);
  }
}

/** Tozlu cam: silecek izinin dışı kirli, ay ve far ışığında belli belirsiz parlar. */
function glassMaterial(time) {
  const material = openAir(new THREE.MeshLambertMaterial({ color: 0x8f979c, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }), time, 'araba-cam', {
    vertexHead: 'varying vec3 vCar;',
    vertexBody: 'vCar = position;',
    head: `varying vec3 vCar;\n${NOISE}`,
    color: /* glsl */ `
float smear = yardNoise(vCar.xy * vec2(5.0, 9.0) + vCar.z * 3.0) * 0.6 + yardNoise(vCar.xy * 27.0 + vCar.z * 9.0) * 0.4;
float dirt = 0.05 + 0.10 * smear;
if (vCar.z < -0.55) {
  vec2 pivot = vec2(vCar.x < 0.0 ? -0.18 : 0.66, 1.2);
  vec2 arm = vCar.xy - pivot;
  float swept = (1.0 - smoothstep(0.44, 0.47, length(arm))) * step(0.0, arm.y);
  dirt = mix(0.09 + 0.22 * smear, 0.012 + 0.02 * smear, swept);
}
diffuseColor.a = dirt;`,
  });
  return material;
}

/** Hız ve yakıt kadranı. Kadranlar rakamlıdır, marka yoktur. */
function gaugeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 186;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#020302';
  ctx.fillRect(0, 0, 512, 186);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [x, labels] of [[135, ['0', '20', '40', '60', '80', '100']], [377, ['B', '', '½', '', 'D']]]) {
    const glow = ctx.createRadialGradient(x, 104, 10, x, 104, 84);
    glow.addColorStop(0, '#3a2a12');
    glow.addColorStop(1, '#120c05');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, 104, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a08050';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd28a';
    ctx.font = '500 21px "Barlow Condensed", sans-serif';
    labels.forEach((label, i) => {
      const a = 2.1 - (i / (labels.length - 1)) * 4.2;
      const [s, c] = [-Math.sin(a), -Math.cos(a)];
      ctx.fillText(label, x + s * 52, 104 + c * 52);
      ctx.beginPath();
      ctx.moveTo(x + s * 66, 104 + c * 66);
      ctx.lineTo(x + s * 75, 104 + c * 75);
      ctx.strokeStyle = '#ffd28a';
      ctx.lineWidth = 4;
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
