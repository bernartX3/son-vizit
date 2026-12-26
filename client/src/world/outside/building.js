// Dış kabuğun ağı: sıva cephe, saçaklar, pencereler, ön damın üstündeki tabela.

import * as THREE from 'three';

import { signFont, t } from '../../core/language.js';
import { letteredTexture } from '../lettering.js';
import { buildFacade } from './facade.js';
import { GARDEN_MODELS } from './gardenModels.js';
import { YardBatch } from './mesh.js';
import { buildShell, shellWindows } from './shell.js';

const FRONT = 8; // m: ön kütlenin dam yüksekliği
const LETTERS = 'KARAÇAM ASABİYE HASTANESİ';

export function buildBuilding(level, metres) {
  const batch = new YardBatch(metres);
  const { faces, inner, boxes } = buildShell(level);
  const plaster = (into, face) => {
    into.face(face, face.axis === 'y'
      ? (x, y, z) => 0.62 + 0.2 * Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.7)
      : (x, y) => (0.5 + 0.5 * step(y, 0.1, 2.2)) * (1 - 0.42 * step(face.v1 - y, 1.6, 0.2)) * (0.92 + 0.1 * Math.sin(x * 1.3 + y)));
  };
  for (const face of faces) plaster(batch, face);
  const court = new YardBatch(metres);
  for (const face of inner) plaster(court, face);
  for (const { zone, render, material, tint, ...box } of level.solids) {
    if (zone === 'limonluk' && render && textured(material)) court.box({ ...box, material }, () => tint * 0.6);
  }
  for (const box of boxes) batch.box(box, () => 0.72);
  const windows = shellWindows(level);
  for (const { frame, sill } of windows) {
    for (const box of frame) batch.box({ ...box, material: 'wood' }, () => 0.5);
    batch.box({ ...sill, material: 'concrete' }, () => 0.8);
  }
  buildFacade(batch, GARDEN_MODELS);
  addSignFrame(batch);
  return { parts: batch.build(), court: court.build(), windows };
}

const textured = (material) => ['plaster', 'concrete', 'metal', 'wood'].includes(material);

/** Damın önündeki harflerin iskelesi. */
function addSignFrame(batch) {
  const metal = (x0, y0, z0, x1, y1, z1) => batch.box({ x0, y0, z0, x1, y1, z1, material: 'metal' }, () => 0.42);
  for (let x = -7; x <= 7.01; x += 2) {
    metal(x - 0.03, FRONT, -0.63, x + 0.03, FRONT + 1.96, -0.57);
    batch.shape('metal', new THREE.BoxGeometry(0.05, 2.1, 0.05), new THREE.Matrix4().makeRotationX(0.55).setPosition(x, FRONT + 0.86, -1.13), 0.4);
  }
  for (const y of [0.62, 1.86]) metal(-7.2, FRONT + y, -0.63, 7.2, FRONT + y + 0.05, -0.58);
}

/** Damın üstündeki harfler: arkadan bakılınca ters okunur. */
export function buildLetters(anisotropy) {
  const map = letteredTexture(2048, 160, drawLetters, anisotropy);
  const geometry = new THREE.PlaneGeometry(14.4, 1.125).translate(0, FRONT + 1.27, -0.52);
  return { geometry, map };
}

function step(v, a, b) {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

function drawLetters(ctx) {
  const words = t(LETTERS);
  ctx.font = signFont(176);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const wide = Math.min(1.5, 1980 / ctx.measureText(words).width);
  ctx.setTransform(wide, 0, 0, 1, 1024, 88);
  ctx.fillStyle = '#b9bdb2';
  ctx.fillText(words, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 90; i++) {
    const x = (i * 397) % 2048;
    const run = 30 + ((i * 53) % 90);
    const rust = ctx.createLinearGradient(0, 0, 0, run);
    rust.addColorStop(0, 'rgba(74,38,20,0.75)');
    rust.addColorStop(1, 'rgba(74,38,20,0)');
    ctx.fillStyle = rust;
    ctx.fillRect(x, 0, 3 + (i % 7), run);
  }
}
