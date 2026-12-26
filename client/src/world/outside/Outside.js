// Hastanenin dışı: cephe, bahçe, orman ve kasabanın ışıkları. Yalnız çatı ya da
// teras görülürken çizilir; gölgeyi binanın kendi ay gölgesinden alır.

import * as THREE from 'three';

import { occlude } from '../../render/occluder.js';
import { LAMPS, openAir, SKYLIGHT, WEATHER } from './air.js';
import { buildBuilding, buildLetters } from './building.js';
import { Entrance } from './entrance.js';
import { Forest } from './forest.js';
import { Garden } from './Garden.js';
import { Gate } from './gate.js';
import { GROUND, MASK, paintMask, terrainGeometry } from './ground.js';
import { buildGrounds } from './grounds.js';
import { ENTRANCE_LAMP, GATE_LAMP, PATH_LAMPS, groundHeight, plantTrees, seeded } from './plan.js';
import { buildWinterGarden } from './winterGarden.js';
import { bareGeometry, instances, paintNeedles, pineGeometry } from './trees.js';

const TINT = { plaster: 0x9a988e, concrete: 0x8f9290, screed: 0x6f7374, wood: 0x8a8378, metal: 0x7b8080 };

const BUILT = {
  head: LAMPS + SKYLIGHT,
  emissive: 'vec3 built = normalize(vNormal);\ntotalEmissiveRadiance += diffuseColor.rgb * (yardLamps(built) + yardSky(built));',
};

/** Dökülen sıva uzaktan kamuflaj gibi durmasın: lekelerin karşıtlığı kısılır. */
const STUCCO = { ...BUILT, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.146, 0.130) * vColor.rgb, 0.56);' };

const LOST = 1.9; // yardAir'deki uzaklık çarpanı bunu geçince hastane bütünüyle sisin içindedir

export class Outside {
  constructor(level, textures, lamps, pictures) {
    this.group = new THREE.Group();
    this.group.name = 'dışarı';
    this.lamps = lamps;
    this.time = { value: 0 };
    this.shown = false;
    this.anisotropy = textures.concrete.map.anisotropy;
    const metres = Object.fromEntries(Object.entries(textures).map(([name, t]) => [name, t.metres]));

    this.materials = Object.fromEntries(Object.entries(TINT).map(([name, color]) => {
      const { map, normalMap, roughnessMap } = textures[name];
      return [name, openAir(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, color, vertexColors: true }), this.time, name === 'plaster' ? 'siva' : 'yapi', name === 'plaster' ? STUCCO : BUILT)];
    }));
    const { normalMap, roughnessMap } = textures.concrete;
    this.materials.stone = openAir(new THREE.MeshStandardMaterial({
      map: pictures.moss, normalMap, roughnessMap, color: 0x868a80, vertexColors: true,
    }), this.time, 'yapi', BUILT);
    metres.stone = 1.7;
    const building = buildBuilding(level, metres);
    const grounds = buildGrounds(metres);
    for (const [name, geometry] of building.parts) occlude(this.#add(new THREE.Mesh(geometry, this.materials[name])));
    for (const [name, geometry] of grounds.parts) this.#add(new THREE.Mesh(geometry, this.materials[name]));
    this.court = building.court.map(([name, geometry]) => this.#add(new THREE.Mesh(geometry, this.materials[name])));
    for (const mesh of buildWinterGarden(this.materials, metres, pictures.dirt, this.time)) this.#add(mesh);
    this.#addWindows(level, building.windows);
    this.#addLetters();
    this.built = this.group.children.length;
    this.#addNature(level, grounds.posts);
    this.#addLights();
    this.gate = new Gate(this.materials.metal, metres);
    this.forest = new Forest({ ...this.materials, pine: this.pine, bark: this.bark, sign: (map) => this.#plate(map) }, metres, this.time);
    this.entrance = new Entrance({ ...this.materials, plate: (map) => this.#plate(map) }, metres);
    this.garden = new Garden({ materials: this.materials, pine: this.pine, ivy: pictures.ivy, time: this.time, metres });
    this.hospital = [...this.group.children.slice(0, this.built), this.garden.group, this.entrance.group, this.gate.group];
    this.watched = true; // üst kattaki pencerede biri görünebilir
    this.group.add(this.garden.group, this.entrance.group, this.gate.group, this.forest.group);
    this.group.traverse((o) => { o.frustumCulled = false; }); // ilk kare hepsini ekran kartına yükler
  }

  #add(mesh) {
    mesh.receiveShadow = mesh.isMesh === true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  /** Camlar gece karanlık, jeneratör çalışınca lambalı odalar sarı yanar. */
  #addWindows(level, windows) {
    const lit = new Set(level.lamps.filter((lamp) => lamp.channel === 'power').map((lamp) => lamp.zone));
    this.panes = [false, true].map((glows) => {
      const material = openAir(new THREE.MeshStandardMaterial({
        color: 0x0a1016, roughness: 0.16, metalness: 0.1, emissive: glows ? 0xffb066 : 0x0b1219,
      }), this.time, 'yapi-duz');
      const position = [];
      const normal = [];
      const index = [];
      for (const { zone, glass: g } of windows) {
        if (lit.has(zone) !== glows) continue;
        const base = position.length / 3;
        for (const [u, v] of [[g.u0, g.v0], [g.u1, g.v0], [g.u1, g.v1], [g.u0, g.v1]]) {
          position.push(...(g.axis === 'x' ? [g.at, v, u] : [u, v, g.at]));
          normal.push(g.axis === 'x' ? g.side : 0, 0, g.axis === 'z' ? g.side : 0);
        }
        if ((g.axis === 'z' ? 1 : -1) * g.side > 0) index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else index.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setIndex(index);
      this.#add(new THREE.Mesh(geometry, material));
      return material;
    });
  }

  #addLetters() {
    const { geometry, map } = buildLetters(this.anisotropy);
    this.#add(new THREE.Mesh(geometry, this.#plate(map)));
  }

  /** Harfler ve tabelalar. */
  #plate(map) {
    return openAir(new THREE.MeshStandardMaterial({
      map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.2,
    }), this.time, 'harf');
  }

  #addNature(level, posts) {
    const trees = plantTrees();
    const ground = new THREE.MeshStandardMaterial({ roughness: 0.97 });
    openAir(ground, this.time, 'zemin', {
      ...GROUND,
      uniforms: {
        uMask: { value: paintMask(trees, posts, level.moon, level.zones) },
        uMaskBox: { value: new THREE.Vector4(MASK.x, MASK.z, MASK.size, 0) },
      },
    });
    this.#add(new THREE.Mesh(terrainGeometry(), ground));

    const sway = {
      vertexBody: `#ifdef USE_INSTANCING
        float gust = sin(uYardTime * 0.9 + instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.13) + 0.4 * sin(uYardTime * 2.3 + instanceMatrix[3].x);
        transformed.x += gust * 0.0011 * position.y * position.y;
      #endif`,
    };
    // İğnede parlama görünmez: yalnız yayılan ışık, pikselin işini yarıya indirir.
    const pine = openAir(new THREE.MeshLambertMaterial({
      map: paintNeedles(this.anisotropy), alphaTest: 0.32, alphaToCoverage: true, side: THREE.DoubleSide, color: 0xb9c4bb,
    }), this.time, 'cam', {
      ...sway,
      color: 'diffuseColor.rgb *= 0.45 + 0.55 * smoothstep(0.0, 0.8, vMapUv.y);',
      emissive: 'normal = normalize(vNormal);', // çift yüzlü kartta arka yüzün normali çevrilmesin, tacın ışığı bütün kalsın
    });
    pine.forceSinglePass = true;
    this.pine = pine;
    this.#add(instances(pineGeometry(), pine, trees.pines)).receiveShadow = false;
    const bark = openAir(new THREE.MeshLambertMaterial({ color: 0x4a4640 }), this.time, 'dal', sway);
    this.bark = bark;
    this.#add(instances(bareGeometry(), bark, trees.bare));
  }

  /** Bahçe kapısında tek lamba, vadinin ucunda kasaba. */
  #addLights() {
    const random = seeded(41);
    const position = [];
    const color = [];
    const size = [];
    const put = (x, y, z, scale, r, g, b) => {
      position.push(x, y, z);
      color.push(r, g, b);
      size.push(scale);
    };
    for (const { x, y, z } of [GATE_LAMP, ENTRANCE_LAMP, ...PATH_LAMPS]) put(x, y - 0.02, z, 1.5, 1.1, 0.62, 0.26);
    for (let i = 0; i < 46; i++) {
      const angle = 0.12 + (random() + random() - 1) * 0.2;
      const distance = 150 + random() * 55;
      const [x, z] = [Math.sin(angle) * distance, Math.cos(angle) * distance];
      const dim = 0.16 + random() * 0.2;
      put(x, groundHeight(x, z) + 1 + random() * 4, z, 0.9 + random() * 0.9, dim, dim * (0.6 + random() * 0.2), dim * 0.36);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { uYardTime: this.time, uPixels: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uYardTime, uPixels;
        varying vec3 vColor;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = max(3.0, aSize * uPixels / -view.z);
          vColor = aColor * (0.88 + 0.12 * sin(uYardTime * (2.0 + fract(position.x * 7.3) * 5.0) + position.z));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float glow = max(0.0, 1.0 - r);
          gl_FragColor = vec4(vColor * (glow * glow * 0.45 + smoothstep(0.2, 0.05, r) * 2.2), 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.lights = material;
    this.#add(new THREE.Points(geometry, material));
  }

  /** @param {{visible:boolean, court:boolean}} shown court: kış bahçesinin içi çizilmiyor, duvarlarını kabuk gösterir */
  update(time, dt, camera, { visible, court }) {
    this.group.visible = visible || !this.shown;
    if (this.shown && !visible) return;
    if (this.shown) this.forest.update(camera);
    if (this.shown && !this.settled) {
      this.settled = true;
      this.group.traverse((o) => { o.frustumCulled = o.isInstancedMesh !== true || o.parent !== this.group; });
    }
    let near = true;
    if (this.shown) {
      near = camera.position.z * 0.008 * WEATHER.mist.value < LOST;
      for (const part of this.hospital) part.visible = near;
    }
    for (const mesh of this.court) mesh.visible = (court && near) || !this.shown;
    this.garden.update(time, dt, camera, this.watched);
    this.shown = true;
    this.time.value = time;
    this.lights.uniforms.uPixels.value = 360 * camera.projectionMatrix.elements[5];
    this.panes[1].emissiveIntensity = 0.004 + 0.5 * this.lamps.level.power;
  }
}
