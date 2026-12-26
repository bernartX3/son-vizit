// Bahçe kapısının iki demir kanadı. Açılışta oyuncular iterek açar, sonra öyle kalır.

import * as THREE from 'three';

import { YardBatch } from './mesh.js';
import { GATE } from './plan.js';

const OPEN = 1.42; // rad
const SPEED = 0.85; // rad/sn: paslı ve ağır

export class Gate {
  constructor(material, metres) {
    this.angle = OPEN;
    this.leaves = [-1, 1].map((side) => {
      const batch = new YardBatch(metres);
      const at = (x, y) => new THREE.Matrix4().makeTranslation(-side * x, y, 0);
      for (let i = 0; i <= 9; i++) {
        const height = 2.5 + 0.35 * Math.sin((i / 9) * Math.PI * 0.5);
        const x = 0.08 + i * 0.21;
        batch.shape('metal', new THREE.CylinderGeometry(0.022, 0.022, height, 5), at(x, 0.15 + height / 2), 0.3);
        batch.shape('metal', new THREE.ConeGeometry(0.04, 0.14, 5), at(x, 0.2 + height), 0.3);
      }
      for (const y of [0.3, 1.3, 2.45]) batch.shape('metal', new THREE.BoxGeometry(2, 0.05, 0.045), at(1.02, y), 0.3);
      batch.shape('metal', new THREE.BoxGeometry(0.12, 0.3, 0.09), at(1.9, 1.18), 0.22);
      const [[, geometry]] = batch.build();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(side * GATE.half, 0, GATE.z);
      mesh.receiveShadow = true;
      return { mesh, side };
    });
    this.group = new THREE.Group().add(...this.leaves.map(({ mesh }) => mesh));
    this.#turn();
  }

  /** @param {boolean} open  @param {number} dt 0: hemen yerine geç */
  update(open, dt) {
    const goal = open ? OPEN : 0;
    if (this.angle === goal) return;
    const step = dt === 0 ? OPEN : SPEED * dt;
    this.angle = goal > this.angle ? Math.min(goal, this.angle + step) : Math.max(goal, this.angle - step);
    this.#turn();
  }

  #turn() {
    for (const { mesh, side } of this.leaves) mesh.rotation.y = -side * this.angle;
  }
}
