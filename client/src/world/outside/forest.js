// Kasabaya inen orman yolu. Yol kırk metrelik parçalara bölünür: her parçanın
// kendi zemini ve ağaçları vardır, yalnız kameraya yakın olanlar çizilir.

import * as THREE from 'three';

import { CREEK, HOUSE, ROAD } from '../../../../shared/intro/land.js';
import { letteredTexture } from '../lettering.js';
import { drawEnamel } from '../signs.js';
import { NOISE, openAir } from './air.js';
import { ROAD_FROM } from './ground.js';
import { YardBatch } from './mesh.js';
import { GATE, groundHeight, roadBend, seeded } from './plan.js';
import { BOARD, furnish, isClear, signPlace, SIGNS } from './roadside.js';
import { bareGeometry, farPineGeometry, instances, pineGeometry, shrubGeometry, trunkGeometry } from './trees.js';
import { waterMaterial } from './water.js';

const CHUNK = 40;
const TREES_FROM = GATE.z + 6; // ağaçlar kapıya yaklaşır, zemin arabanın durduğu yerin arkasında başlar
const REACH = 150; // m: ötesi sisin içinde
const DETAIL = 44; // m: bundan uzaktaki öbeğin çamları sade biçimiyle çizilir
const END = GATE.z + ROAD.end + 34; // yolun bittiği yerde orman kapanır
const LANES = [0, 0.4, 0.8, 1.2, 1.8, 2.5, 3.2, 4, 5, 6.4, 8.5, 11, 14, 18, 23, 29, 36, ROAD.forest];
const ROW = 2;
/** Yolun parçalarına düşen ağaçlar. near: gövdesi ayrı çizilen, yoldan görünen sıra. */
export function plantRoad() {
  const random = seeded(2209);
  const chunks = [];
  for (let from = TREES_FROM; from < END; from += CHUNK) {
    const to = Math.min(from + CHUNK, END);
    const chunk = { from, to, near: [], far: [], bare: [], shrubs: [] };
    const taken = [];
    const put = (list, lane, z, gap, scale) => {
      const x = roadBend(z) + lane;
      if (Math.hypot((x - 5) / 14, (z - 746) / 15.5) < 1 || !isClear(z - GATE.z, lane)) return;
      if (taken.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < gap * gap)) return;
      const tree = { x, y: groundHeight(x, z) - 0.12, z, yaw: random() * Math.PI * 2, scale };
      taken.push(tree);
      list.push(tree);
    };
    const span = to - from;
    const closed = (z) => z > GATE.z + ROAD.end + 6; // yolun sonu
    for (let i = 0; i < span * 1.6; i++) {
      const z = from + random() * span;
      const side = random() < 0.5 ? -1 : 1;
      put(chunk.near, closed(z) ? (random() * 2 - 1) * 14 : side * (5.4 + random() ** 1.3 * 9), z, 2.5, 0.72 + random() * 0.6);
    }
    for (let i = 0; i < span * 3; i++) put(chunk.far, (random() < 0.5 ? -1 : 1) * (14 + random() * 31), from + random() * span, 3.4, 0.8 + random() * 0.55);
    for (let i = 0; i < span * 0.08; i++) put(chunk.bare, (random() < 0.5 ? -1 : 1) * (5.2 + random() * 6), from + random() * span, 3, 0.7 + random() * 0.4);
    for (let i = 0; i < span * 1.5; i++) {
      const z = from + random() * span;
      const lane = (random() < 0.5 ? -1 : 1) * (3.5 + random() ** 1.6 * 7);
      const x = roadBend(z) + lane;
      if (!isClear(z - GATE.z, lane)) continue;
      if (x > -0.5 && x < HOUSE.x1 + 1 && Math.abs(z - 745) < 6) continue;
      chunk.shrubs.push({ x, y: groundHeight(x, z) - 0.08, z, yaw: random() * 7, scale: 0.7 + random() * 0.9 });
    }
    // Araba hep azalan z'ye gider: önce yakındaki çizilirse arkadaki dalın ışığı hesaplanmaz.
    for (const list of [chunk.near, chunk.far]) list.sort((a, b) => b.z - a.z);
    chunks.push(chunk);
  }
  return chunks;
}

export class Forest {
  /** @param {{wood:object, concrete:object, metal:object, pine:object, bark:object, sign:object}} materials Outside'ın malzemeleri */
  constructor(materials, metres, time) {
    this.group = new THREE.Group();
    this.group.name = 'orman yolu';
    const shapes = { near: pineGeometry(), far: farPineGeometry(), trunk: trunkGeometry(), bare: bareGeometry(), shrub: shrubGeometry() };
    const ground = roadMaterial(time);
    const trunk = trunkMaterial(time);
    this.chunks = plantRoad().map((plan) => {
      const group = new THREE.Group();
      const add = (mesh, casts) => {
        mesh.castShadow = casts;
        mesh.receiveShadow = !casts;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        return mesh;
      };
      add(new THREE.Mesh(roadGeometry(Math.max(plan.from, ROAD_FROM), plan.to), ground), false);
      const full = add(instances(shapes.near, materials.pine, plan.near), true);
      const plain = add(instances(shapes.far, materials.pine, plan.near), false);
      plain.receiveShadow = false;
      add(instances(shapes.trunk, trunk, plan.near), true);
      const deep = add(instances(shapes.far, materials.pine, plan.far), false);
      deep.receiveShadow = false;
      if (plan.bare.length > 0) add(instances(shapes.bare, materials.bark, plan.bare), true);
      add(instances(shapes.shrub, materials.pine, plan.shrubs), false);
      const batch = new YardBatch(metres);
      furnish(batch, plan.from - GATE.z, plan.to - GATE.z);
      for (const [name, geometry] of batch.build()) add(new THREE.Mesh(geometry, materials[name]), true);
      if (Math.abs((plan.from + plan.to) / 2 - GATE.z - CREEK.d) <= CHUNK / 2) add(new THREE.Mesh(creekGeometry(), waterMaterial(time)), false);
      this.group.add(group);
      return { group, full, plain, deep, from: plan.from, to: plan.to };
    });
    this.#addSigns(materials.sign);
  }

  #addSigns(material) {
    const atlas = { width: 1168, height: 888 };
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    const { width, height } = BOARD;
    const [w, h] = [width * 400, height * 400];
    const corner = (i) => [(i % 2) * w, Math.floor(i / 2) * h];
    SIGNS.forEach((sign, i) => {
      const [left, top] = corner(i);
      const { x, y, z, yaw } = signPlace(sign);
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const base = position.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const along = (u - 0.5) * width;
        position.push(x + along * cos + BOARD.z * sin, y + BOARD.y + (v - 0.5) * height, z - along * sin + BOARD.z * cos);
        normal.push(sin, 0, cos);
        uv.push((left + u * w) / atlas.width, 1 - (top + (1 - v) * h) / atlas.height);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const map = letteredTexture(atlas.width, atlas.height, (ctx) => SIGNS.forEach((sign, i) => {
      ctx.save();
      ctx.translate(...corner(i));
      drawEnamel(ctx, sign.text, w, h);
      ctx.restore();
    }));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.group.add(new THREE.Mesh(geometry, material(map)));
  }

  update({ position }) {
    const x = Math.abs(position.x) > ROAD.forest ? REACH : 0; // arsanın yanından yola bakılmaz
    for (const { group, full, plain, deep, from, to } of this.chunks) {
      const away = Math.max(from - position.z, position.z - to, x);
      // Yakındaki dallar önce: arkada kalanın ışığı hiç hesaplanmaz. Gök (1) yine en sondadır.
      full.renderOrder = plain.renderOrder = 0.1 + Math.max(0, away) * 0.001;
      deep.renderOrder = full.renderOrder + 0.02;
      group.visible = away < REACH;
      full.visible = away < DETAIL;
      plain.visible = !full.visible;
    }
  }
}

function roadGeometry(from, to) {
  const lanes = [...LANES.slice(1).toReversed().map((v) => -v), ...LANES];
  const rows = Math.ceil((to - from) / ROW);
  const position = [];
  const lane = [];
  const index = [];
  for (let r = 0; r <= rows; r++) {
    const z = from + ((to - from) * r) / rows;
    const centre = roadBend(z);
    for (const l of lanes) {
      const x = centre + l;
      const deck = Math.abs(l) < 3.2 && Math.abs(z - GATE.z - CREEK.d) < 6 ? 0.14 : 0; // köprünün döşemesinden taşmasın
      position.push(x, groundHeight(x, z) - 0.035 - deck, z);
      lane.push(l > 0 && Math.abs(z - HOUSE.door) < 2.4 ? Math.max(0, l - HOUSE.x0 + 1) : l); // evin kapısına giden patika
    }
  }
  const n = lanes.length;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < n - 1; i++) {
      const a = r * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aLane', new THREE.Float32BufferAttribute(lane, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Dere yatağını izleyen su şeridi. */
function creekGeometry() {
  const z = GATE.z + CREEK.d;
  const position = [];
  const index = [];
  for (let lane = -44; lane <= 44; lane += 4) {
    const x = roadBend(z) + lane;
    const y = groundHeight(roadBend(z) + Math.sign(lane || 1) * Math.max(6, Math.abs(lane)), z) + 0.45;
    if (lane > -44) index.push(position.length / 3 - 2, position.length / 3 - 1, position.length / 3, position.length / 3, position.length / 3 - 1, position.length / 3 + 1);
    position.push(x, y, z - 4, x, y, z + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function trunkMaterial(time) {
  return openAir(new THREE.MeshLambertMaterial({ color: 0x5a4c40 }), time, 'govde', {
    vertexHead: 'varying vec2 vBark;',
    vertexBody: 'vBark = vec2(atan(normal.z, normal.x) * 4.0, position.y);',
    head: `varying vec2 vBark;\n${NOISE}`,
    color: `float plate = yardNoise(vBark * vec2(2.6, 1.9)) * 0.65 + yardNoise(vBark * vec2(7.0, 6.0)) * 0.35;
      diffuseColor.rgb *= mix(vec3(0.34, 0.33, 0.33), vec3(1.35, 1.1, 0.9), smoothstep(0.34, 0.62, plate));`,
    emissive: 'normal = yardBump(normal, smoothstep(0.34, 0.62, plate) * 0.02);',
  });
}

function roadMaterial(time) {
  return openAir(new THREE.MeshStandardMaterial({ roughness: 0.97 }), time, 'yol', {
    vertexHead: 'attribute float aLane;\nvarying float vLane;',
    vertexBody: 'vLane = aLane;',
    head: `varying float vLane;\n${NOISE}`,
    shaded: true,
    color: /* glsl */ `
float near = 1.0 - smoothstep(14.0, 55.0, distance(vWorld, cameraPosition));
vec2 at = vWorld.xz;
float lane = abs(vLane);
float broad = yardNoise(at * 0.16) * 0.6 + yardNoise(at * 0.47) * 0.4;
float fine = mix(0.5, yardNoise(at * 9.0) * 0.6 + yardNoise(at * 21.0) * 0.4, near);
float close = 1.0 - smoothstep(3.0, 15.0, distance(vWorld, cameraPosition));
float stones = mix(0.5, smoothstep(0.3, 0.9, yardNoise(at * 34.0) * 0.7 + yardNoise(at * 71.0) * 0.3), close);
vec3 litter = mix(vec3(0.050, 0.034, 0.021), vec3(0.092, 0.060, 0.034), broad) * (0.4 + 1.2 * fine);
vec3 grass = mix(vec3(0.024, 0.032, 0.016), vec3(0.070, 0.074, 0.038), broad) * (0.35 + 1.3 * fine);
vec3 gravel = vec3(0.162, 0.146, 0.124) * (0.5 + 0.35 * stones + 0.3 * fine + 0.3 * broad);
vec3 mud = vec3(0.052, 0.040, 0.029) * (0.75 + 0.5 * fine);
float edge = lane + (broad - 0.5) * 2.2;
float road = 1.0 - smoothstep(2.1, 3.3, edge);
float rut = exp(-pow((lane - 0.78) / 0.33, 2.0)) * smoothstep(0.1, 0.5, broad + 0.15);
float crown = (1.0 - smoothstep(0.12, 0.42, lane + (fine - 0.5) * 0.3)) * smoothstep(0.35, 0.6, broad);
vec3 soil = mix(litter, grass, (1.0 - smoothstep(4.0, 8.0, edge)) * smoothstep(0.3, 0.55, fine * 0.5 + broad * 0.5));
soil = mix(soil, gravel, road);
soil = mix(soil, grass, crown * road * 0.7);
soil = mix(soil, mud, rut * road * 0.8);
float puddle = smoothstep(0.6, 0.74, yardNoise(at * vec2(1.1, 0.42) + 4.0) * 0.7 + yardNoise(at * vec2(3.1, 1.7)) * 0.3) * smoothstep(0.4, 0.95, rut * road);
soil = mix(soil, vec3(0.03, 0.028, 0.025), puddle);
diffuseColor.rgb = soil;
float inWoods = smoothstep(${(ROAD_FROM + 2).toFixed(1)}, ${(ROAD_FROM + 14).toFixed(1)}, vWorld.z); // kapının önü açıklıktır
float canopy = smoothstep(1.5, 7.0, lane) * inWoods;
float leaves = yardNoise(at * vec2(0.42, 0.75)) * 0.62 + yardNoise(at * vec2(1.3, 2.1)) * 0.38;
yardShade = 1.0 - mix(0.55 * inWoods, 0.94, canopy) * smoothstep(0.62 - 0.32 * canopy, 0.78 - 0.32 * canopy, leaves + 0.12);`,
    emissive: /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.13, puddle);
totalEmissiveRadiance += puddle * vec3(0.016, 0.023, 0.034) * (0.25 + pow(1.0 - abs(normalize(cameraPosition - vWorld).y), 4.0)); // su göğü yansıtır
normal = yardBump(normal, (mix(fine * 0.035, fine * 0.012 + stones * close * 0.006, road) - rut * road * 0.05) * near * (1.0 - puddle));`,
  });
}

