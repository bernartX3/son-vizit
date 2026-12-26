// Doku kodlamanın ortak parçaları: işçi havuzu, donanıma uygun biçim, three.js dokusu.

import * as THREE from 'three';

const MAX_WORKERS = 4;

/**
 * Pürüzlülük BC4 değil gri BC1: three.js onu yeşil kanaldan okur, BC4 kırmızıya yazar;
 * boyları aynı. Normal BC5'te Z'yi three.js gölgelendiricide yeniden kurar.
 */
export function pickFormats({ extensions }) {
  const color = extensions.has('WEBGL_compressed_texture_s3tc') && extensions.has('WEBGL_compressed_texture_s3tc_srgb');
  return {
    color: color ? THREE.RGB_S3TC_DXT1_Format : THREE.RGBAFormat,
    grey: color ? THREE.RGB_S3TC_DXT1_Format : THREE.RGBAFormat,
    normal: extensions.has('EXT_texture_compression_rgtc') ? THREE.RED_GREEN_RGTC2_Format : THREE.RGBAFormat,
  };
}

export function toTexture(levels, format) {
  const { width: size } = levels[0];
  const texture = format === THREE.RGBAFormat
    ? new THREE.DataTexture(levels[0].data, size, size)
    : new THREE.CompressedTexture(levels, size, size, format);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Kodlamayı çekirdeklere dağıtır; işçi açılamıyorsa burada yapar. */
export class BlockPool {
  constructor() {
    this.waiting = new Map();
    this.next = 0;
    this.workers = [];
    const count = Math.min(MAX_WORKERS, Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
    try {
      for (let i = 0; i < count; i++) {
        const worker = new Worker(new URL('./blockWorker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
          const { resolve, reject } = this.waiting.get(data.id);
          this.waiting.delete(data.id);
          if (data.error) reject(new Error(data.error));
          else resolve(data.levels);
        };
        worker.onerror = (event) => {
          const error = new Error(event.message || 'Doku işçisi açılamadı');
          for (const { reject } of this.waiting.values()) reject(error);
        };
        this.workers.push(worker);
      }
    } catch (error) {
      console.warn(error);
    }
  }

  async run(job) {
    if (this.workers.length === 0) {
      const { readPicture } = await import('./picture.js');
      const { prepareTexture } = await import('./blocks.js');
      return prepareTexture(job.url ? { ...job, ...await readPicture(job) } : job);
    }
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.workers[id % this.workers.length].postMessage({ id, ...job }, job.pixels ? [job.pixels.buffer] : []);
    });
  }

  close() {
    for (const worker of this.workers) worker.terminate();
  }
}
