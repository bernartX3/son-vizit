// Pişirilmiş lamba ışığı.
//
// Lambalar gerçek zamanlı ışık değildir: her köşenin her kanaldan ne kadar ışık
// aldığı (duvar gölgeleri dahil) açılışta hesaplanıp `aLamp` niteliğine yazılır.
// Çalışırken yalnız kanal renkleri değişir; bir lambayı titretmek ya da
// jeneratörle bütün katı aydınlatmak tek uniform güncellemesidir.

import * as THREE from 'three';

import '../render/leanLights.js'; // aşağıdaki parça yalınlaşmış metinden türetilir

export const CHANNELS = ['window', 'flicker', 'emergency', 'desk', 'power'];

const BASE_COLORS = {
  window: new THREE.Color(0.20, 0.33, 0.52).multiplyScalar(1.0),
  flicker: new THREE.Color(0.72, 0.95, 0.80).multiplyScalar(6.5),
  emergency: new THREE.Color(1.0, 0.07, 0.025).multiplyScalar(5.0),
  desk: new THREE.Color(1.0, 0.56, 0.20).multiplyScalar(5.5),
  power: new THREE.Color(1.0, 0.86, 0.62).multiplyScalar(5.0),
};

// Arsa modellenmediği için ay ışığı yandan bodruma sızardı: zemin altında kapatılır.
const MOON_INFO = 'getDirectionalLightInfo( directionalLight, directLight );';
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(MOON_INFO, `${MOON_INFO}
  directLight.visible = cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > -0.35;`);

const SAMPLE = [0, 0, 0, 0, 0];

export class LampChannels {
  constructor() {
    this.level = { window: 1, flicker: 1, emergency: 1, desk: 1, power: 0 };
    this.powered = false;
    this.uniform = { value: CHANNELS.map((name) => BASE_COLORS[name].clone()) };
    this.burst = { timer: 2, toggles: 0, on: true };
  }

  update(time, dt) {
    this.level.flicker = this.#fluorescent(dt);
    this.level.emergency = 0.82 + 0.18 * Math.sin(time * 1.9);
    // Jeneratör: ampuller kızararak, tekleyerek ısınır.
    const goal = this.powered ? 1 : 0;
    this.level.power += (goal - this.level.power) * (1 - Math.exp(-(this.powered ? 0.9 : 6) * dt));
    this.level.desk = 0.94 + 0.06 * Math.sin(time * 11.3) * Math.sin(time * 3.7);
    CHANNELS.forEach((name, i) => {
      const surge = name === 'power' ? 1 - 0.12 * Math.max(0, Math.sin(time * 7.3) * Math.sin(time * 1.7)) : 1;
      this.uniform.value[i].copy(BASE_COLORS[name]).multiplyScalar(this.level[name] * surge);
    });
  }

  /** Bozuk floresan: uzun süre yanar, sonra kısa bir seğirme dizisine girer. */
  #fluorescent(dt) {
    const b = this.burst;
    b.timer -= dt;
    if (b.timer <= 0) {
      if (b.toggles > 0) {
        b.toggles -= 1;
        b.on = !b.on;
        b.timer = 0.03 + Math.random() * (b.on ? 0.08 : 0.16);
      } else {
        b.on = Math.random() < 0.8;
        b.toggles = 4 + Math.floor(Math.random() * 8);
        b.timer = b.on ? 1.2 + Math.random() * 6 : 0.6 + Math.random() * 1.8;
      }
    }
    return b.on ? 0.92 + Math.random() * 0.08 : 0.03;
  }

  /** Pişirilmiş ışığı köşe niteliklerinden (`aLamp`, `aPower`) okuyan malzeme. */
  install(material) {
    return this.#patch(material, 'lamp', {
      vertexHead: 'attribute vec4 aLamp;\nattribute float aPower;\nvarying vec4 vLamp;\nvarying float vPower;',
      vertexBody: 'vLamp = aLamp;\nvPower = aPower;',
      fragmentHead: 'varying vec4 vLamp;\nvarying float vPower;',
      lamp: 'vLamp',
      power: 'vPower',
    });
  }

  /** Hareketli nesne malzemesi: ışık bütün gövde için tek uniform'dan gelir. */
  installActor(material) {
    material.userData.lamp = { value: new THREE.Vector4() };
    material.userData.power = { value: 0 };
    return this.#patch(material, 'lamp-actor', {
      fragmentHead: 'uniform vec4 uActorLamp;\nuniform float uActorPower;',
      lamp: 'uActorLamp',
      power: 'uActorPower',
    }, { uActorLamp: material.userData.lamp, uActorPower: material.userData.power });
  }

  /** Nesnenin bulunduğu yerdeki lamba ışığını günceller. Saniyede ~8 kez çağırmak yeter. */
  sampleActor(material, baker, x, y, z) {
    baker.ambient(x, y, z, SAMPLE);
    material.userData.lamp.value.set(SAMPLE[0], SAMPLE[1], SAMPLE[2], SAMPLE[3]);
    material.userData.power.value = SAMPLE[4];
  }

  #patch(material, key, { vertexHead = '', vertexBody = '', fragmentHead, lamp, power }, uniforms = {}) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uLamp: this.uniform });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${vertexHead}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexBody}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uLamp[${CHANNELS.length}];\n${fragmentHead}`)
        .replace('#include <lights_fragment_begin>', LIGHTS)
        .replace('#include <lights_fragment_end>', /* glsl */ `
          #include <lights_fragment_end>
          {
            vec3 lampLight = uLamp[0] * ${lamp}.x + uLamp[1] * ${lamp}.y + uLamp[2] * ${lamp}.z + uLamp[3] * ${lamp}.w + uLamp[4] * ${power};
            // Işık çoğunlukla yukarıdan gelir; kabartmayı buna göre belirginleştir.
            float relief = 1.0 + 0.9 * dot(normal - nonPerturbedNormal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            reflectedLight.indirectDiffuse += lampLight * max(relief, 0.0) * BRDF_Lambert(diffuseColor.rgb);
          }`);
    };
    material.customProgramCacheKey = () => key;
    return material;
  }
}
