// Çatıdan görünen gece göğü: ay, kayan bulutlar, ufukta sis. Kapalı mekânda çizilmez.

import * as THREE from 'three';

import { WEATHER } from './outside/air.js';

const OPEN_HAZE = 0.12; // açık havada ay ışığını tutan toz, kapalı mekâna göre

export class Sky {
  /** @param {{x:number,y:number,z:number}} moon ışığın gidiş yönü */
  constructor(moon) {
    this.air = { sky: false, haze: 1 };
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFlash: WEATHER.flash, uStrike: { value: new THREE.Vector3(0, 0.2, -1) }, uMoon: { value: new THREE.Vector3(-moon.x, -moon.y, -moon.z).normalize() } },
      vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
      fragmentShader: SKY_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), this.material);
    this.mesh.renderOrder = 1; // derinliği en uzakta: en son çizilince duvarın kapattığı gök hesaplanmaz
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Sıradaki şimşeğin çakacağı yön. */
  strike(angle) {
    this.material.uniforms.uStrike.value.set(Math.sin(angle), 0.16, Math.cos(angle)).normalize();
  }

  update(dt, time, camera, visible, outside) {
    this.air.sky = visible;
    this.air.haze += ((outside ? OPEN_HAZE : 1) - this.air.haze) * (1 - Math.exp(-4 * dt));
    this.mesh.visible = visible;
    this.mesh.position.copy(camera.position);
    this.material.uniforms.uTime.value = time;
  }
}

const SKY_SHADER = /* glsl */ `
varying vec3 vRay;
uniform float uTime;
uniform float uFlash;
uniform vec3 uMoon, uStrike;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.15 * noise(p * 4.1 + 3.7) + 0.1 * noise(p * 8.3);
}
void main() {
  vec3 ray = normalize(vRay);
  float up = max(ray.y, 0.0);
  float near = max(dot(ray, uMoon), 0.0);
  vec3 color = mix(vec3(0.010, 0.015, 0.022), vec3(0.0025, 0.0045, 0.010), smoothstep(0.0, 0.5, up));
  float disc = smoothstep(0.99952, 0.99964, near);
  float glow = 0.05 * pow(near, 14.0) + 0.24 * pow(near, 260.0);
  vec2 plane = ray.xz / (up + 0.16);
  float cover = smoothstep(0.42, 0.68, cloud(plane * 1.5 + uTime * vec2(0.012, 0.005))) * smoothstep(0.0, 0.12, up);
  color += vec3(0.62, 0.78, 1.0) * (disc * 1.5 * (1.0 - 0.85 * cover) + glow * (0.35 + 0.9 * cover));
  color += vec3(0.010, 0.014, 0.021) * cover;
  color *= 1.0 + 1.6 * uFlash; // ufuk, yardAir ile aynı oranda parlar
  float sheet = pow(max(dot(ray, uStrike), 0.0), 9.0) * smoothstep(-0.02, 0.1, up) * (0.25 + 1.1 * cover);
  color += vec3(0.16, 0.19, 0.27) * sheet * uFlash;
  gl_FragColor = vec4(color, 1.0);
}`;
