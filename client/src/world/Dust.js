// Havada asılı toz. Kameranın çevresinde sonsuz tekrar eden bir kutu; taneler
// yalnız fener huzmesinde ve ay ışığında görünür. Ay gölgesi piksel aşamasında
// örneklenir: Direct3D 11 köşe gölgelendiricisi gölge karşılaştırması yapamıyor.

import * as THREE from 'three';

const BOX = new THREE.Vector3(11, 5, 11);

export class Dust {
  constructor(count, volumeUniforms) {
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...volumeUniforms, // aynı nesneler: hacimsel ışıkla birlikte güncellenir
        uBox: { value: BOX },
        uPixels: { value: 900 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform vec3 uBox, uEye, uFlashPos, uFlashDir, uFlashColor;
        uniform mat4 uMoonMatrix;
        uniform float uTime, uPixels, uFlashInner, uFlashOuter;
        varying vec3 vFlash;
        varying vec3 vMoonCoord;
        varying float vGain;
        void main() {
          vec3 drift = vec3(sin(uTime * 0.13 + aSeed.w * 40.0), -uTime * 0.05 * (0.4 + aSeed.w), cos(uTime * 0.11 + aSeed.x * 40.0)) * vec3(0.35, 1.0, 0.35);
          vec3 p = aSeed.xyz * uBox + drift;
          p = mod(p - uEye + uBox * 0.5, uBox) - uBox * 0.5 + uEye;

          vMoonCoord = (uMoonMatrix * vec4(p, 1.0)).xyz; // paralel ışık: w = 1

          vec3 d = p - uFlashPos;
          float r = length(d);
          float cone = smoothstep(uFlashOuter, uFlashInner, dot(d / r, uFlashDir));
          float flash = cone / (1.0 + r * r * 0.35);

          float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed.w * 2.0) + aSeed.y * 50.0);
          vec4 view = viewMatrix * vec4(p, 1.0);
          float fade = smoothstep(0.25, 0.8, -view.z) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, r));
          vGain = twinkle * fade;
          vFlash = uFlashColor * (flash * 0.016);

          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp((0.0022 + 0.0035 * aSeed.w * aSeed.w) * uPixels / -view.z, 1.0, 9.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp sampler2DShadow;
        uniform sampler2DShadow uMoonShadow;
        uniform vec3 uMoonColor;
        varying vec3 vFlash;
        varying vec3 vMoonCoord;
        varying float vGain;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          vec3 light = vFlash + uMoonColor * (textureLod(uMoonShadow, vMoonCoord, 0.0) * 0.32);
          gl_FragColor = vec4(light * (vGain * (1.0 - smoothstep(0.2, 1.0, d))), 1.0);
        }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.name = 'toz';
    this.points.frustumCulled = false;
  }
}
