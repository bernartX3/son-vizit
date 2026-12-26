import * as THREE from 'three';

import { body } from './body.js';

const RADIUS = 0.074;
const OFFSET = 1.035;
export const GRIP_Z = 0.32 - OFFSET;
export const GRIP_Y = 1.056;

export class Cart {
  wheels = [];
  anchor = new THREE.Vector3();
  angle = 0;
  parked = false;

  constructor(lamps) {
    const { mesh, joints } = body(lamps, 'cart');
    this.mesh = mesh;
    mesh.visible = false;
    this.wheels = [joints.caster, joints.wheel1, joints.wheel2, joints.wheel3];
  }

  update(root, pushing, distance) {
    const { mesh, anchor, wheels } = this;
    const yaw = root.rotation.y;
    if (pushing) {
      mesh.visible = true;
      this.parked = false;
      mesh.position.set(0, 0, -OFFSET);
      mesh.rotation.y = 0;
      anchor.copy(mesh.position).applyQuaternion(root.quaternion).add(root.position);
      this.yaw = yaw;
      this.angle = distance / RADIUS;
      for (let i = 0; i < 4; i++) wheels[i].rotation.x = -this.angle;
      wheels[0].rotation.set(-this.angle, 0.195 * Math.sin(this.angle), 0.09 * Math.cos(this.angle), 'YZX');
    } else if (mesh.visible) {
      this.parked = true;
      mesh.position.copy(anchor).sub(root.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw);
      mesh.rotation.y = this.yaw - yaw;
    }
  }
}
