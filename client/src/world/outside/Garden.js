// Bahçenin canlı kısmı: havuzun suyu, sallanan salıncak, duvardaki sarmaşık,
// çalılar ve üst kattaki pencereden bakan.

import * as THREE from 'three';

import { SWINGS, YARD_THINGS } from '../../../../shared/intro/yard.js';
import { openAir } from './air.js';
import { WATCHER } from './facade.js';
import { GARDEN_MODELS } from './gardenModels.js';
import { YardBatch } from './mesh.js';
import { FOUNTAIN, GATE, seeded, YARD } from './plan.js';
import { instances, shrubGeometry } from './trees.js';
import { waterMaterial } from './water.js';

const WATER = { y: 0.42, radius: 2.32 };
const NEAR = 15; // m: yaklaşınca penceredeki çekilir

/** Sarmaşığın tırmandığı yüzler: [x, z, bakış açısı, üst kenar, genişlik]. */
const IVY = [
  [-6.7, 0.14, 0, 5.3, 3.4], [-3.9, 0.14, 0, 4.2, 2.8], [6.9, 0.14, 0, 7.4, 3.4], [6.4, 0.16, 0, 4.4, 2.8],
  [8.9, -1.34, 0, 7.9, 3], [13.2, -1.34, 0, 4.4, 2.6], [20.9, -1.34, 0, 8.4, 3.6], [22.5, -1.32, 0, 5, 3],
  [28.9, -1.34, 0, 10.9, 3.4], [29.4, -1.32, 0, 6.6, 3], [32, -3.84, 0, 4.9, 3],
  [-32, -1.84, 0, 7.2, 3.4], [-29.6, -1.82, 0, 4.6, 2.8], [-22.7, -1.84, 0, 6.4, 3], [-20.7, -1.82, 0, 3.9, 2.2],
  [2.7, 3.06, 0, 4.3, 1.5], [-2.7, 3.06, 0, 3.5, 1.4],
];

export class Garden {
  /** @param {{materials:object, pine:THREE.Material, ivy:THREE.Texture, time:{value:number}, metres:object}} world */
  constructor({ materials, pine, ivy, time, metres }) {
    this.group = new THREE.Group();
    this.group.name = 'bahçe';
    this.#add(new THREE.Mesh(new THREE.CircleGeometry(WATER.radius, 40).rotateX(-Math.PI / 2).translate(FOUNTAIN.x, WATER.y, FOUNTAIN.z), waterMaterial(time)));
    const leaves = openAir(new THREE.MeshLambertMaterial({
      map: ivy, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x8b958a,
    }), time, 'sarmasik', { emissive: 'normal = normalize(vNormal);' });
    this.#add(new THREE.Mesh(ivyGeometry(), leaves));
    this.#add(instances(shrubGeometry(), pine, shrubs())).receiveShadow = false;
    this.swings = this.#hangSwings(materials, metres);
    this.watcher = this.#addWatcher();
  }

  #add(mesh) {
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  #hangSwings(materials, metres) {
    const frame = YARD_THINGS.find(({ model }) => model === 'salincak');
    const root = new THREE.Group();
    root.position.set(frame.x, 0, frame.z);
    root.rotation.y = frame.yaw;
    this.group.add(root);
    return SWINGS.map(({ x, y }, i) => {
      const batch = new YardBatch(metres);
      for (const { material, geometry, tone } of GARDEN_MODELS.salincakOturak({ seed: 3 + i })) batch.shape(material, geometry, new THREE.Matrix4(), tone);
      const seat = new THREE.Group();
      for (const [name, geometry] of batch.build()) seat.add(new THREE.Mesh(geometry, materials[name]));
      seat.position.set(x, y, 0);
      root.add(seat);
      return seat;
    });
  }

  /** Mum ışığında duran karaltı. */
  #addWatcher() {
    const material = new THREE.MeshBasicMaterial({ map: silhouette(), transparent: true, opacity: 0, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WATCHER.width, WATCHER.height), material);
    mesh.position.set(WATCHER.x, WATCHER.y, WATCHER.z);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  /** @param {boolean} watched penceredeki görünebilir mi */
  update(time, dt, camera, watched) {
    // Bir oturak durmaya yüz tutmuş, öteki hâlâ birini taşır gibi sallanır.
    this.swings[0].rotation.x = 0.05 * Math.sin(time * 1.9);
    this.swings[1].rotation.x = (0.26 + 0.08 * Math.sin(time * 0.21)) * Math.sin(time * 2.05);
    const { x, y, z } = camera.position;
    const seen = watched && Math.hypot(x - WATCHER.x, y - WATCHER.y, z - WATCHER.z) > NEAR ? 1 : 0;
    const { material } = this.watcher;
    const goal = seen * (0.72 + 0.12 * Math.sin(time * 7.3) * Math.sin(time * 4.1) + 0.08 * Math.sin(time * 13.7));
    material.opacity += (goal - material.opacity) * (1 - Math.exp(-(seen ? 5 : 14) * dt));
    this.watcher.visible = material.opacity > 0.01;
  }
}

function ivyGeometry() {
  const random = seeded(77);
  const position = [];
  const normal = [];
  const uv = [];
  const index = [];
  const card = (cx, cy, cz, w, h, turn, flip) => {
    const base = position.length / 3;
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [a, up] = [(u - 0.5) * w, (v - 1) * h];
      const lift = 0.1 * v; // yapraklar üstte duvardan kabarır
      position.push(cx + a * c + lift * s, cy + up, cz - a * s + lift * c);
      normal.push(s * 0.8, 0.35, c * 0.8);
      uv.push(flip ? 1 - u : u, v);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const [x, z, turn, top, width] of IVY) {
    // Kökünden tepesine üst üste binen kartlar: yukarı çıktıkça daralır.
    const rows = Math.ceil(top / 1.5);
    for (let r = 0; r < rows; r++) {
      const y = top - r * 1.5;
      const w = width * (0.62 + 0.38 * (r / rows) + random() * 0.16);
      card(x + (random() - 0.5) * 0.7, y, z + 0.012 * r + random() * 0.03, w, w, turn, random() < 0.5);
      if (r % 2) card(x + (random() - 0.5) * width, y - 0.5, z + 0.02 + random() * 0.05, w * 0.62, w * 0.62, turn, random() < 0.5);
    }
  }
  // Çevre duvarının iç yüzünde.
  for (const [axis, at, from, to, turn] of [['x', YARD.z1 - 0.2, YARD.x0, -4, Math.PI], ['x', YARD.z1 - 0.2, 4, YARD.x1, Math.PI], ['z', YARD.x0 + 0.2, -10, GATE.z, Math.PI / 2], ['z', YARD.x1 - 0.2, -10, GATE.z, -Math.PI / 2]]) {
    for (let a = from; a < to; a += 2.2 + random() * 3.4) {
      const w = 2 + random() * 1.2;
      const [x, z] = axis === 'x' ? [a, at] : [at, a];
      card(x, 2.62 + random() * 0.15, z, w, w, turn, random() < 0.5);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Yolların kıyısını, duvar diplerini ve eşyaların çevresini saran çalılar. */
function shrubs() {
  const random = seeded(319);
  const list = [];
  const put = (x, z, scale) => list.push({ x, y: -0.12, z, yaw: random() * 7, scale: scale * (0.75 + random() * 0.6) });
  for (let z = 5; z < GATE.z; z += 0.7) {
    if (Math.abs(z - FOUNTAIN.z) < 8.6) continue;
    for (const side of [-1, 1]) if (random() < 0.72) put(side * (2.35 + random() * 0.8), z, 0.62);
  }
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.34 || Math.abs(Math.cos(a)) < 0.12) continue; // yolların ağzı ve banklar
    put(FOUNTAIN.x + Math.sin(a) * (8.7 + random()), FOUNTAIN.z + Math.cos(a) * (8.7 + random()), 0.8);
  }
  for (const [x0, x1, z] of [[8.6, 29.6, -0.9], [-32.6, -20.4, -1.4], [-7.8, -3.6, 0.6], [3.6, 7.8, 0.6], [-19.8, -8.4, -6.9]]) {
    for (let x = x0; x < x1; x += 0.75) if (random() < 0.8) put(x, z + random() * 0.7, 0.85);
  }
  for (const { x, z, model } of YARD_THINGS) {
    if (model === 'bank' || model === 'lamba') continue;
    for (let i = 0; i < 4; i++) {
      const a = random() * 7;
      put(x + Math.sin(a) * 2.2, z + Math.cos(a) * 2.2, 0.7);
    }
  }
  for (let i = 0; i < 90; i++) {
    const [x, z] = [-24 + random() * 48, 5 + random() * 40];
    if (Math.abs(x) < 9.5 || Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < 9) continue;
    put(x, z, 0.7);
  }
  return list;
}

function silhouette() {
  const canvas = document.createElement('canvas');
  canvas.width = 208;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(150, 210, 4, 130, 170, 210);
  glow.addColorStop(0, '#ffc36a');
  glow.addColorStop(0.3, '#b8692a');
  glow.addColorStop(1, '#1d0d05');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 208, 288);
  ctx.filter = 'blur(2.2px)';
  ctx.fillStyle = '#050302';
  ctx.beginPath();
  ctx.ellipse(92, 84, 21, 28, 0.08, 0, Math.PI * 2); // baş, hafif yana eğik
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(82, 100);
  ctx.quadraticCurveTo(80, 122, 42, 134);
  ctx.quadraticCurveTo(26, 160, 24, 288);
  ctx.lineTo(164, 288);
  ctx.quadraticCurveTo(160, 158, 142, 134);
  ctx.quadraticCurveTo(104, 122, 103, 100);
  ctx.fill();
  ctx.fillStyle = 'rgba(8,5,3,0.94)'; // pencerenin çıtaları
  ctx.filter = 'none';
  for (const x of [68, 137]) ctx.fillRect(x - 2.5, 0, 5, 288);
  ctx.fillRect(0, 141, 208, 6);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
