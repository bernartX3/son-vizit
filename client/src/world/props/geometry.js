import * as THREE from 'three';
import { bevelBox, lathe, sweep, Surface } from './mesh.js';
import { cloth, cushion } from './fabric.js';

// Kapak başına tek merkez. Üçgen başına merkez kopyalamak ışık pişirme maliyetini artırır.
function cylinder({ r, length, n = 8, open }) {
  const mesh = new Surface();
  const caps = open ? [] : [-1,1];
  for (const side of [-1,1]) {
    const y = side*length/2;
    for (let i=0; i<=n; i++) {
      const a = 2*Math.PI*i/n;
      const x = Math.sin(a), z = Math.cos(a);
      const k = mesh.vertex([r*x,y,r*z],[i/n,side*.5+.5],[2*Math.PI*i*r/n,y],[x,0,z]);
      if (i && side>0) mesh.quad(k-n-2,k-n-1,k,k-1);
    }
  }
  for (const side of caps) {
    const y = side*length/2;
    const normal = [0,side,0];
    const center = mesh.vertex([0,y,0],[.5,.5],[0,0],normal);
    for (let i=0;i<n;i++) {
      const a = 2*Math.PI*i/n*side;
      const x = Math.sin(a), z = Math.cos(a);
      const k = mesh.vertex([r*x,y,r*z],[x*.5+.5,.5-z*.5*side],[x*r,z*r],normal);
      mesh.indices.push(center,k,i===n-1?center+1:k+1);
    }
  }
  return mesh.build();
}

const shapes = {
  box: p => p.bevel === 0 ? new THREE.BoxGeometry(...p.size) : bevelBox(p),
  rod: cylinder,
  ring: p => new THREE.TorusGeometry(p.r, p.tube, p.radial ?? 5, p.n ?? 16),
  disc: p => new THREE.CircleGeometry(p.r, p.n),
  panel: p => new THREE.PlaneGeometry(...p.size),
  lathe, tube: sweep, extrude: sweep, cushion, cloth, ribbed: cloth,
};

export function partGeometry(part) {
  const geometry = shapes[part.shape](part);
  // Pişirici ve atölye parçadan yalnız geometriyi aktarır.
  geometry.userData.uv = part.uv;
  geometry.userData.offset = part.offset;
  if (!part.uv && part.shape === 'ring') {
    const uv = geometry.attributes.uv.clone();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 2 * Math.PI * part.r, uv.getY(i) * 2 * Math.PI * part.tube);
    }
    geometry.setAttribute('metric', uv);
  }
  if (part.m === 'item' || part.shape === 'cloth' || part.shape === 'box' && part.bevel !== 0) {
    const { position, normal, uv } = geometry.attributes;
    const tone = new Float32Array(position.count);
    for (let i = 0; i < tone.length; i++) {
      const edge = Math.abs(normal.getX(i)) + Math.abs(normal.getY(i)) + Math.abs(normal.getZ(i)) - 1;
      if (part.m === 'item') {
        const grain = position.getX(i)*791 + position.getY(i)*397 + position.getZ(i)*107;
        tone[i] = .818 + .167*Math.sin(grain) + edge*.165;
      } else if (part.shape === 'cloth') {
        // Kat içlerinde biriken kir uzaktaki mip düzeylerinde de kalsın.
        const depth = Math.sin(uv.getX(i)*(part.folds ?? 5)*2*Math.PI + (part.phase ?? 0));
        tone[i] = .87 + .105*depth - .125*(1-uv.getY(i))**4;
      } else tone[i] = .98 + .235*edge;
    }
    geometry.setAttribute('tone',new THREE.BufferAttribute(tone,1));
  }
  const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(part.rot ?? [0,0,0])));
  matrix.setPosition(...part.at);
  return { geometry, matrix };
}
