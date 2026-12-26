// Hastanenin dıştan görünen girişi: basamak, çift kanatlı kapı, lamba ve levha.
// Açılışta kapının ardı karanlıktır, oyuncu o anda hole geçer; kaçışta aynı kapı
// gerçekten hole açılır.

import * as THREE from 'three';

import { ENTRANCE } from '../../../../shared/intro/roadLevel.js';
import { letteredTexture } from '../lettering.js';
import { drawEnamel } from '../signs.js';
import { YardBatch } from './mesh.js';
import { ENTRANCE_LAMP } from './plan.js';

const FACE = ENTRANCE.z + 0.06; // cephe sıvasının önü
const OPEN = 1.25; // rad
const SPEED = 1.1; // rad/sn
const WIDTH = 1.42;
const SIGN = { width: 1.15, height: 0.3 };

export class Entrance {
  /** @param {{plate:(map:THREE.Texture) => THREE.Material}} materials */
  constructor(materials, metres) {
    this.angle = 0;
    this.group = new THREE.Group();
    for (const [name, geometry] of frame(metres)) this.#add(new THREE.Mesh(geometry, materials[name]));
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, ENTRANCE.height), new THREE.MeshBasicMaterial({ color: 0, fog: false }));
    dark.position.set(0, ENTRANCE.height / 2, FACE + 0.01);
    this.dark = dark;
    this.#add(dark);
    this.leaves = [-1, 1].map((side) => {
      const [[, geometry]] = leaf(metres, side);
      const mesh = new THREE.Mesh(geometry, materials.wood);
      mesh.position.set((side * WIDTH) / 2, 0.02, FACE + 0.06);
      this.#add(mesh);
      return { mesh, side };
    });
    this.#add(this.#sign(materials.plate));
  }

  #add(mesh) {
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  #sign(plate) {
    const height = Math.round((512 * SIGN.height) / SIGN.width);
    const map = letteredTexture(512, height, (ctx) => drawEnamel(ctx, 'HASTA KABUL', 512, height));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.width, SIGN.height), plate(map));
    mesh.position.set(0, ENTRANCE.height + 0.17, FACE + 0.13);
    return mesh;
  }

  /** @param {{open:boolean, hollow:boolean}} state hollow: içi çiziliyor, karanlık perdeye gerek yok */
  update({ open, hollow }, dt) {
    this.dark.visible = !hollow;
    const goal = open ? OPEN : 0;
    if (this.angle === goal) return;
    this.angle = open ? Math.min(goal, this.angle + SPEED * dt) : 0;
    for (const { mesh, side } of this.leaves) mesh.rotation.y = side * this.angle;
  }
}

function frame(metres) {
  const batch = new YardBatch(metres);
  const box = (material, x0, y0, z0, x1, y1, z1, tone) => batch.box({ x0, y0, z0, x1, y1, z1, material }, () => tone);
  const half = WIDTH / 2;
  const { height } = ENTRANCE;
  for (const side of [-1, 1]) {
    const [a, b] = [side * half, side * (half + 0.2)];
    box('concrete', Math.min(a, b), 0, FACE - 0.04, Math.max(a, b), height + 0.36, FACE + 0.12, 0.85);
  }
  box('concrete', -half - 0.3, height + 0.36, FACE - 0.04, half + 0.3, height + 0.5, FACE + 0.22, 0.95);
  box('concrete', -half, height, FACE - 0.04, half, height + 0.36, FACE + 0.1, 0.7);
  box('concrete', -half - 0.35, -0.2, FACE - 0.04, half + 0.35, 0.02, FACE + 0.5, 0.75); // eşik taşı
  // Duvardan uzanan emaye siperli lamba.
  const { x, y, z } = ENTRANCE_LAMP;
  batch.shape('metal', new THREE.CylinderGeometry(0.014, 0.014, z - FACE, 6), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y + 0.2, (z + FACE) / 2), 0.4);
  batch.shape('metal', new THREE.CylinderGeometry(0.05, 0.2, 0.13, 16, 1, true), new THREE.Matrix4().setPosition(x, y + 0.12, z), 0.5);
  return batch.build();
}

/** Bir kanat: tablalı ahşap, pirinç kol yerine demir tutamak. Menteşe x=0'dadır. */
function leaf(metres, side) {
  const batch = new YardBatch(metres);
  const w = WIDTH / 2 - 0.006;
  const h = ENTRANCE.height - 0.03;
  const put = (x, y, z, sx, sy, sz, tone) => batch.shape('wood', new THREE.BoxGeometry(sx, sy, sz), new THREE.Matrix4().setPosition(-side * x, y, z), tone);
  put(w / 2, h / 2, 0, w, h, 0.045, 0.62);
  for (const y of [0.12, 1.02, h - 0.1]) put(w / 2, y, 0.03, w, 0.16, 0.025, 0.8);
  for (const x of [0.06, w - 0.06]) put(x, h / 2, 0.03, 0.11, h, 0.024, 0.8);
  put(w / 2, 1.72, 0.028, w - 0.24, 0.02, 0.02, 0.5);
  put(w - 0.07, 1.06, 0.07, 0.03, 0.24, 0.03, [0.12, 0.11, 0.1]);
  put(w - 0.07, 0.86, 0.045, 0.07, 0.1, 0.012, [0.16, 0.14, 0.12]);
  return batch.build();
}
