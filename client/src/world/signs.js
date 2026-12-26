// Emaye tabelalar ve vizit tahtası: hepsi tek atlasta, her bölgeye tek ağ.

import * as THREE from 'three';

import { signFont, t } from '../core/language.js';
import { pushLamp } from './geometryBatch.js';
import { fitFont, letteredTexture } from './lettering.js';

const WIDTH = 2048;
const HEIGHT = 1024;
const PIXELS_PER_METRE = 400;
const FACING = { '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI };

/** @returns {Map<string, THREE.Mesh>} bölge -> ağ; odası çizilmeyen tabela havada kalmasın */
export function buildSigns(signs, baker, lampChannels) {
  const places = [];
  const zones = new Map();
  const lamp = [0, 0, 0, 0, 0];
  let cx = 0;
  let cy = 0;
  let row = 0;

  for (const sign of signs) {
    const w = Math.round(sign.width * PIXELS_PER_METRE);
    const h = Math.round(sign.height * PIXELS_PER_METRE);
    if (cx + w > WIDTH) {
      cx = 0;
      cy += row + 4;
      row = 0;
    }
    if (cy + h > HEIGHT) throw new Error('Tabela atlası doldu');
    places.push({ sign, x: cx, y: cy, w, h });

    if (!zones.has(sign.zone)) zones.set(sign.zone, { position: [], normal: [], uv: [], color: [], lamp: [], power: [], index: [] });
    const data = zones.get(sign.zone);
    const angle = FACING[sign.facing];
    const nx = Math.sin(angle);
    const nz = Math.cos(angle);
    const base = data.position.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const along = (u - 0.5) * sign.width;
      const x = sign.x + along * Math.cos(angle) + nx * 0.008;
      const y = sign.y + (v - 0.5) * sign.height;
      const z = sign.z - along * Math.sin(angle) + nz * 0.008;
      data.position.push(x, y, z);
      data.normal.push(nx, 0, nz);
      data.uv.push((cx + u * w) / WIDTH, 1 - (cy + (1 - v) * h) / HEIGHT);
      data.color.push(0.85, 0.85, 0.85);
      baker.lamps(x, y, z, nx, 0, nz, lamp, { ignoreProps: true });
      pushLamp(data, lamp);
    }
    data.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    cx += w + 4;
    row = Math.max(row, h);
  }

  const texture = letteredTexture(WIDTH, HEIGHT, (ctx) => {
    for (const { sign, x, y, w, h } of places) {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      if (sign.style === 'board') drawBoard(ctx, sign.text, w, h);
      else drawEnamel(ctx, sign.text, w, h);
      ctx.restore();
    }
  });
  const material = lampChannels.install(new THREE.MeshStandardMaterial({ map: texture, roughness: 0.32, vertexColors: true }));
  return new Map([...zones].map(([zone, data]) => {
    const mesh = new THREE.Mesh(signGeometry(data), material);
    mesh.name = `${zone}:tabelalar`;
    mesh.receiveShadow = true;
    return [zone, mesh];
  }));
}

function signGeometry(data) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.color, 3));
  geometry.setAttribute('aLamp', new THREE.Float32BufferAttribute(data.lamp, 4));
  geometry.setAttribute('aPower', new THREE.Float32BufferAttribute(data.power, 1));
  geometry.setIndex(data.index);
  return geometry;
}

export function drawEnamel(ctx, text, w, h) {
  ctx.fillStyle = '#17376e';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#dfe2d8';
  ctx.lineWidth = h * 0.045;
  const m = h * 0.09;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  ctx.fillStyle = '#dfe2d8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = t(text);
  fitFont(ctx, words, signFont, h * 0.68, w - m * 5);
  ctx.fillText(words, w / 2, h * 0.53);
  chips(ctx, text, w, h);
}

function drawBoard(ctx, text, w, h) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(0, 0, w, h);
  const m = h * 0.045;
  ctx.fillStyle = '#1c2722';
  ctx.fillRect(m, m, w - m * 2, h - m * 2);
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) ctx.fillRect(m + ((i * 137) % (w - m * 4)), m + ((i * 71) % (h - m * 4)), w * 0.3, h * 0.02);
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = '#cfd3c6';
  ctx.textBaseline = 'middle';
  const lines = t(text).split('|');
  lines.forEach((line, i) => {
    fitFont(ctx, line, signFont, h * (i === 0 ? 0.2 : 0.17), w - m * 6);
    ctx.fillText(line, m * 3, h * (0.17 + i * 0.215));
  });
  ctx.globalAlpha = 1;
}

/** Emayenin attığı yerlerden pas: kenarlar ve vida delikleri. */
function chips(ctx, text, w, h) {
  let s = [...text].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) % 2147483647;
  const random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const spot = (x, y, r) => {
    for (const [scale, color] of [[1.35, '#7a4a2a'], [1, '#2a1a12']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i <= 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const d = r * scale * (0.7 + random() * 0.5);
        ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      }
      ctx.fill();
    }
  };
  for (const [x, y] of [[0.035, 0.5], [0.965, 0.5]]) spot(w * x, h * y, h * 0.045);
  const count = 3 + Math.floor(random() * 4);
  for (let i = 0; i < count; i++) {
    const horizontal = random() < 0.6;
    spot(horizontal ? random() * w : Math.round(random()) * w, horizontal ? Math.round(random()) * h : random() * h, h * (0.04 + random() * 0.12));
  }
}
