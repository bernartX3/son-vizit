import * as THREE from 'three';

export class RemoteFlashlights {
  lights = [];
  origins = new Float32Array(12);
  directions = new Float32Array(9);

  constructor(scene) {
    for (let i = 0; i < 3; i++) {
      const light = new THREE.SpotLight(0xffe2b4, 0, 18, 0.5, 0.6, 1.45);
      scene.add(light, light.target);
      this.lights.push(light);
    }
    scene.userData.remoteFlashlights = this;
  }

  update(players) {
    for (let i = 0; i < 3; i++) {
      const p = players[i];
      const light = this.lights[i];
      light.intensity = p?.on && p.visible && !p.hidden && p.status !== 'down' ? 82 : 0;
      this.origins[i*4+3] = light.intensity;
      if (!light.intensity) continue;

      const { yaw, pitch = 0 } = p;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const dx = -sin * Math.cos(pitch);
      const dy = Math.sin(pitch);
      const dz = -cos * Math.cos(pitch);
      const reach = p.crouched ? 0.92 : 0.49;
      const height = (p.crouched ? 0.47 : 1.04) + 0.42 * dy;
      light.position.set(p.x + 0.154 * cos - reach * sin, p.y + height, p.z - 0.154 * sin - reach * cos);
      if (p.lens) light.position.copy(p.lens);
      light.target.position.set(dx, dy, dz);
      light.position.toArray(this.origins, i * 4);
      light.target.position.toArray(this.directions, i * 3);
      light.target.position.add(light.position);
    }
  }
}
