import * as THREE from 'three';

// Fotoğraf dokulu malzemeler: tekrar aralığı metre cinsinden.
const METRES = { bedding: 1.08, enamel: 0.87, sheet: 1 };

/** @param {import('./PictureLoader.js').PictureLoader} pictures */
export async function loadPhotoTextures(pictures) {
  return Object.fromEntries(await Promise.all(Object.entries(METRES).map(async ([name, metres]) => {
    const [map, normalMap, roughnessMap] = await Promise.all([
      pictures.load(`/dokular/${name}.webp`),
      pictures.load(`/dokular/${name}-n.webp`, { kind: 'normal' }),
      pictures.load(`/dokular/${name}-r.webp`, { kind: 'grey' }),
    ]);
    return [name, { metres, map, normalMap, roughnessMap }];
  })));
}

/** Döşenmeyen resimler: sarmaşık, röntgen filmleri, yosunlu taş. */
export async function loadPictures(pictures) {
  const loader = new THREE.TextureLoader();
  const sheet = async (name) => {
    const map = await loader.loadAsync(`/dokular/${name}.webp`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  };
  const [ivy, xray, dirt, moss] = await Promise.all([sheet('sarmasik'), sheet('rontgen'), sheet('kirli-cam'), pictures.load('/dokular/yosunlu-tas.webp')]);
  dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping;
  return { ivy, xray, dirt, moss };
}
