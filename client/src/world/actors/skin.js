import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { bodyMaterial } from './surfaces.js';

export function lathe(profile, sides = 16) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides);
}

export class Skin {
  bones = [];
  parts = [];

  joint(parent, name, x = 0, y = 0, z = 0) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    bone.origin = bone.position.clone();
    if (parent) {
      parent.add(bone);
      bone.origin.add(parent.origin);
    }
    bone.slot = this.bones.push(bone) - 1;
    return bone;
  }

  add(bone, geometry, tint, { skin = false, blend, shade } = {}) {
    const { position, uv } = geometry.attributes;
    const indices = new Uint16Array(position.count * 4);
    const weights = new Float32Array(position.count * 4);
    const colors = new Float32Array(position.count * 3);
    const base = new THREE.Color(tint);
    const color = new THREE.Color();
    const local = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      local.fromBufferAttribute(position, i);
      color.copy(base);
      shade?.(color, local, i);
      color.toArray(colors, i * 3);
      uv.setY(i, (skin ? 0.515 : 0.015) + 0.47 * uv.getY(i));
      indices[i * 4] = bone.slot;
      const other = blend?.(local, i);
      const weight = other ? THREE.MathUtils.clamp(other[1], 0, 1) : 0;
      weights[i * 4] = 1 - weight;
      if (weight) {
        indices[i * 4 + 1] = other[0].slot;
        weights[i * 4 + 1] = weight;
      }
    }
    geometry.translate(bone.origin.x, bone.origin.y, bone.origin.z);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    this.parts.push(geometry);
  }

  build(lamps, name) {
    const geometry = mergeGeometries(this.parts);
    geometry.computeBoundingBox();
    const mesh = new THREE.SkinnedMesh(geometry, bodyMaterial(lamps, name));
    mesh.name = name;
    mesh.add(this.bones[0]);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.castShadow = mesh.receiveShadow = true;
    // Uzanan kol ya da yere yatan oyuncu kadraj kenarında kesilmesin.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.85);
    return mesh;
  }
}
