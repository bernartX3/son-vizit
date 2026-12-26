// Arazi ağı ve maskesi. Maske tuvalde çizilir: kırmızı ağaç gölgesi, yeşil
// çakıl yol, mavi binanın oturduğu yer (merdiven boşluğunda çimen görünmesin).

import * as THREE from 'three';

import { ease } from '../../../../shared/intro/land.js';

import { LAMPS, NOISE } from './air.js';
import { FOUNTAIN, GATE, GRAVES, groundHeight, ROAD, roadBend } from './plan.js';
import { BARE_HEIGHT, PINE_HEIGHT } from './trees.js';

const PIXELS = 1024;
export const MASK = Object.freeze({ x: 2, z: -16, size: 150 });
const REACH = 215;
export const ROAD_FROM = GATE.z + 24; // yolun ayrı zemini buradan başlar

export function terrainGeometry() {
  const spokes = 128;
  const rings = 58;
  const position = [];
  const index = [];
  for (let r = 0; r <= rings; r++) {
    const radius = REACH * (r / rings) ** 1.55;
    for (let s = 0; s < spokes; s++) {
      const angle = (s / spokes) * Math.PI * 2;
      const x = MASK.x + Math.sin(angle) * radius;
      const z = MASK.z + Math.cos(angle) * radius;
      position.push(x, groundHeight(x, z) - 0.05 - 1.4 * underRoad(x, z), z);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < spokes; s++) {
      const a = r * spokes + s;
      const b = r * spokes + ((s + 1) % spokes);
      index.push(a, a + spokes, b, b, a + spokes, b + spokes);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Kapının ötesinde yolun kendi, daha sık örülmüş zemini vardır: arazi orada altına iner. */
function underRoad(x, z) {
  return ease((z - ROAD_FROM - 2) / 3) * (1 - ease((Math.abs(x - roadBend(z)) - ROAD.forest + 7) / 5));
}

export function paintMask({ pines, bare }, posts, moon, zones) {
  const canvas = sheet();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PIXELS, PIXELS);
  ctx.globalCompositeOperation = 'lighter';
  // Bulanıklık katmana bir kez uygulanır; darbe başına uygulansa açılış donar.
  const layer = (color, blur, draw) => {
    const sharp = sheet();
    const pen = sharp.getContext('2d');
    const scale = PIXELS / MASK.size; // tuval birimi metre olsun
    pen.setTransform(scale, 0, 0, scale, PIXELS / 2 - MASK.x * scale, PIXELS / 2 - MASK.z * scale);
    pen.strokeStyle = pen.fillStyle = color;
    draw(pen);
    ctx.filter = blur ? `blur(${blur}px)` : 'none';
    ctx.drawImage(sharp, 0, 0);
  };
  const cast = shadowPlacer(moon);
  layer('#0f0', 2, drawPaths);
  layer('#f00', 1.6, (pen) => pines.forEach((tree) => drawPineShadow(pen, tree, cast)));
  layer('#f00', 0.8, (pen) => {
    for (const { x, z, scale, yaw } of bare) drawBranchShadow(pen, cast(x, z), 0, 0, 0, BARE_HEIGHT * 0.3 * scale, 0.34, yaw);
    for (const post of posts) drawPostShadow(pen, post, moon);
  });
  layer('#00f', 0, (pen) => {
    for (const { ambience, box: b } of zones) {
      if (ambience === 'cati' || b.y0 > 0 || b.y1 <= 0) continue;
      pen.fillRect(b.x0 + 0.1, b.z0 + 0.1, b.x1 - b.x0 - 0.2, b.z1 - b.z0 - 0.2);
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 4;
  return map;
}

function sheet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  return canvas;
}

function drawPaths(pen) {
  pen.lineWidth = 3.6;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, FOUNTAIN.z - 7);
  pen.moveTo(0, FOUNTAIN.z + 7);
  for (let z = FOUNTAIN.z + 7; z < GATE.z + 26; z += 1.5) pen.lineTo(roadBend(z), z);
  pen.stroke();
  pen.beginPath();
  pen.arc(FOUNTAIN.x, FOUNTAIN.z, 6.6, 0, Math.PI * 2);
  pen.lineWidth = 3.2;
  pen.stroke();
  pen.lineWidth = 1.5;
  // Kanatların önünden geçip binayı dolanan patika.
  pen.beginPath();
  for (const [x, z] of [[0, 5], [31, 5], [38, -2], [38, -18], [17.2, -18], [17.2, -43], [-11.2, -43], [-11.2, -19], [-36.5, -19], [-36.5, 4], [-30, 5], [0, 5]]) pen.lineTo(x, z);
  pen.stroke();
  // Bahçedeki yerlere ayrılan yollar.
  for (const [x0, z0, x1, z1] of [[-6, 24.5, -15.4, 28], [6, 24, 14, 27], [-5.5, 18, -14, 15.4], [9, 5, 11, 8]]) {
    pen.beginPath();
    pen.moveTo(x0, z0);
    pen.quadraticCurveTo((x0 + x1) / 2, z0, x1, z1);
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(17.2, -40);
  pen.quadraticCurveTo(18, -50, GRAVES.x, GRAVES.z + 7);
  pen.stroke();
}

/** Yerdeki (x, z) noktasında duran şeyin gölge düzlemi: up metre yukarısı, wide metre yanı. */
function shadowPlacer(moon) {
  const run = { x: moon.x / -moon.y, z: moon.z / -moon.y };
  const length = Math.hypot(run.x, run.z);
  return (x, z) => (up, wide) => [
    x + run.x * up - (run.z / length) * wide,
    z + run.z * up + (run.x / length) * wide,
  ];
}

function drawPineShadow(pen, { x, z, scale }, cast) {
  const at = cast(x, z);
  const h = PINE_HEIGHT * scale;
  const edge = (i, side) => at(h * (0.86 - i * 0.08), side * scale * (0.7 + i * 0.4) * (i % 2 === (side > 0 ? 1 : 0) ? 0.62 : 1));
  pen.beginPath();
  pen.moveTo(...at(h * 0.98, 0));
  for (let i = 0; i <= 8; i++) pen.lineTo(...edge(i, 1));
  for (let i = 8; i >= 0; i--) pen.lineTo(...edge(i, -1));
  pen.fill();
  pen.lineWidth = 0.3;
  pen.beginPath();
  pen.moveTo(x, z);
  pen.lineTo(...at(h * 0.4, 0));
  pen.stroke();
}

function drawBranchShadow(pen, at, up, side, angle, size, width, yaw) {
  const next = [up + Math.cos(angle) * size, side + Math.sin(angle) * size];
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(...at(up, side));
  pen.lineTo(...at(...next));
  pen.stroke();
  if (size < 0.5) return;
  drawBranchShadow(pen, at, ...next, angle - 0.42, size * 0.68, width * 0.66, yaw);
  drawBranchShadow(pen, at, ...next, angle + 0.38 + 0.1 * Math.sin(yaw), size * 0.72, width * 0.66, yaw);
}

function drawPostShadow(pen, { x0, x1, z0, z1, y1 }, moon) {
  const [w, d] = [(moon.x / -moon.y) * y1, (moon.z / -moon.y) * y1];
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  pen.beginPath();
  for (const [x, z] of hull(corners.flatMap(([x, z]) => [[x, z], [x + w, z + d]]))) pen.lineTo(x, z);
  pen.fill();
}

/** Dışbükey zarf (Andrew). */
function hull(points) {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && turn(out.at(-2), out.at(-1), p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const ring = [...half(sorted), ...half(sorted.toReversed())];
  return [...ring, ring[0]];
}

const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Çimen, çamur ve çakıl: dünya konumundan, tekrar etmeyen gürültüyle. */
export const GROUND = {
  head: /* glsl */ `
uniform sampler2D uMask;
uniform vec4 uMaskBox;
${NOISE}
${LAMPS}`,
  color: /* glsl */ `
vec2 spot = (vWorld.xz - uMaskBox.xy) / uMaskBox.z + 0.5;
vec3 mask = spot == clamp(spot, 0.0, 1.0) ? texture2D(uMask, spot).rgb : vec3(0.0);
if (mask.b > 0.5) discard;
float near = 1.0 - smoothstep(18.0, 60.0, distance(vWorld, cameraPosition));
float broad = yardNoise(vWorld.xz * 0.16) * 0.6 + yardNoise(vWorld.xz * 0.47) * 0.4;
float blades = mix(0.5, yardNoise(vWorld.xz * vec2(9.0, 5.0)) * 0.6 + yardNoise(vWorld.xz * vec2(23.0, 15.0)) * 0.4, near);
vec3 grass = mix(vec3(0.022, 0.028, 0.016), vec3(0.078, 0.074, 0.044), smoothstep(0.25, 0.75, broad)) * (0.35 + 1.3 * blades);
vec3 mud = vec3(0.036, 0.029, 0.022) * (0.7 + 0.6 * blades);
vec3 gravel = vec3(0.205, 0.198, 0.185) * mix(1.0, 0.6 + 0.8 * yardNoise(vWorld.xz * 14.0), near);
float worn = smoothstep(0.62, 0.8, yardNoise(vWorld.xz * 0.23 + 9.0));
vec3 soil = mix(grass, mud, worn * 0.8);
soil = mix(soil, gravel, smoothstep(0.25, 0.7, mask.g + (broad - 0.5) * 0.35));
soil *= mix(1.0, 0.42, smoothstep(0.4, 3.0, vWorld.y)); // orman altı
diffuseColor.rgb = soil;
yardShade = 1.0 - 0.9 * mask.r;`,
  shaded: true,
  emissive: /* glsl */ `
normal = yardBump(normal, (blades * 0.05 + broad * 0.12) * near);
totalEmissiveRadiance += diffuseColor.rgb * yardLamps(normal);`,
};
