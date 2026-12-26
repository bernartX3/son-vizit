// Ay: tek yönlü ışık. Gölgesi ya binanın bütününe serilir ve bir kez çizilir ya
// da açık yolda küçük bir alanla oyuncuyu izler.

import * as THREE from 'three';

const MAP = 3072;
const FOLLOW_MAP = 1024; // her karede yeniden çizilir; küçük alanda bu kadarı yeter
const BIAS = 0.03; // m: yüzeyin kendi gölgesine düşmemesi için derinlik payı
const BACK = 34; // m: izleyen gölgenin ışığı yüksek çamların da arkasında dursun

export class Moonlight {
  /** @param {{x:number,y:number,z:number}} direction ışığın gidiş yönü */
  constructor(direction) {
    this.direction = new THREE.Vector3(direction.x, direction.y, direction.z).normalize();
    const light = new THREE.DirectionalLight(0x9fc4ff, 2.1);
    light.castShadow = true;
    light.shadow.mapSize.set(MAP, MAP);
    light.shadow.radius = 1.6;
    light.shadow.normalBias = 0.025;
    light.shadow.autoUpdate = false;
    this.light = light;
    this.following = false;
    // Işığın kendi eksenleri: gölge kamerası lookAt ile aynı tabanı kurar.
    const basis = new THREE.Matrix4().lookAt(new THREE.Vector3(), this.direction, light.up);
    this.right = new THREE.Vector3().setFromMatrixColumn(basis, 0);
    this.up = new THREE.Vector3().setFromMatrixColumn(basis, 1);
  }

  /** Gölge haritasını binanın bütününe serer. */
  frame(bounds) {
    const { light, direction } = this;
    this.following = false;
    this.#resize(MAP);
    const centre = new THREE.Vector3((bounds.x0 + bounds.x1) / 2, (Math.max(bounds.y0, 0) + bounds.y1) / 2, (bounds.z0 + bounds.z1) / 2);
    light.target.position.copy(centre);
    light.position.copy(centre).addScaledVector(direction, -60);
    const { camera } = light.shadow;
    camera.position.copy(light.position);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    const toLight = camera.matrixWorld.clone().invert();
    const extent = new THREE.Box3();
    const corner = new THREE.Vector3();
    for (const x of [bounds.x0, bounds.x1]) {
      for (const y of [-0.3, bounds.y1]) {
        for (const z of [bounds.z0, bounds.z1]) extent.expandByPoint(corner.set(x, y, z).applyMatrix4(toLight));
      }
    }
    const near = -extent.max.z - 1;
    const depth = -extent.min.z + 1 - near;
    const fall = bounds.y1 / -direction.y; // binanın bahçeye düşen gölgesi de derinliğe sığsın
    Object.assign(camera, {
      left: extent.min.x, right: extent.max.x, bottom: extent.min.y, top: extent.max.y, near, far: near + depth + fall,
    });
    light.shadow.bias = (-0.0006 * depth) / (depth + fall);
    this.#place();
  }

  /** Gölgeyi verilen noktanın çevresine toplar. Kayarken titremesin diye doku adımına oturur. */
  follow(point, half) {
    const { light, right, up, direction } = this;
    this.following = true;
    this.#resize(FOLLOW_MAP);
    const texel = (half * 2) / FOLLOW_MAP;
    const snap = (axis) => {
      const along = point.dot(axis);
      return Math.round(along / texel) * texel - along;
    };
    light.target.position.copy(point).addScaledVector(right, snap(right)).addScaledVector(up, snap(up));
    light.position.copy(light.target.position).addScaledVector(direction, -BACK);
    Object.assign(light.shadow.camera, { left: -half, right: half, bottom: -half, top: half, near: 1, far: BACK + half * 1.6 });
    light.shadow.bias = -BIAS / (BACK + half * 1.6 - 1);
    light.shadow.needsUpdate = true;
    this.#place();
  }

  #resize(size) {
    const { shadow } = this.light;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.depthTexture?.dispose();
    shadow.map?.dispose();
    shadow.map = null; // three.js bir sonraki çizimde yenisini açar
  }

  #place() {
    this.light.shadow.camera.updateProjectionMatrix();
    this.light.updateMatrixWorld();
    this.light.target.updateMatrixWorld();
  }
}
