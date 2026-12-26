// İndirilen dokuları ekran kartının blok biçimine çevirir: 2048'lik bir atlas
// 22 MB yerine 3-6 MB tutar, çözme ve kodlama ana iş parçacığını durdurmaz.

import * as THREE from 'three';

import { BlockPool, pickFormats, toTexture } from './pool.js';

export class PictureLoader {
  constructor(renderer, pool = new BlockPool()) {
    this.formats = pickFormats(renderer);
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.pool = pool;
  }

  /**
   * @param {string} url kare WebP
   * @param {{kind?: 'color'|'grey'|'normal', flip?: boolean}} options
   *   flip: UV'si alt sol köşeden başlayan ağlar için satırları çevirir
   */
  async load(url, { kind = 'color', flip = true } = {}) {
    const format = this.formats[kind];
    const levels = await this.pool.run({ url: new URL(url, location.href).href, flip, kind, compress: format !== THREE.RGBAFormat });
    const texture = toTexture(levels, format);
    texture.name = url;
    texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = this.anisotropy;
    return texture;
  }

  close() {
    this.pool.close();
  }
}
