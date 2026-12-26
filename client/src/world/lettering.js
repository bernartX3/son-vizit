// Oyunun içindeki yazılı yüzeyler: tabelalar, levhalar, kâğıtlar. Oyuncunun
// dilinde çizilir, dil değişince aynı doku yeniden boyanır.

import * as THREE from 'three';

import { onLanguage } from '../core/language.js';

/** @param {(ctx:CanvasRenderingContext2D) => void} draw */
export function letteredTexture(width, height, draw, anisotropy = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const paint = () => {
    ctx.reset();
    draw(ctx);
    texture.needsUpdate = true;
  };
  paint();
  onLanguage(paint);
  return texture;
}

/** Yazı tipini, metin `room` genişliğine sığana kadar küçültür. @param {(size:number) => string} font */
export function fitFont(ctx, text, font, size, room) {
  do {
    ctx.font = font(size);
    size *= 0.95;
  } while (ctx.measureText(text).width > room && size > 4);
}
