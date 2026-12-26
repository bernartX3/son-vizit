import * as THREE from 'three';

const ready = new Map();
const requests = new Map();

function triangles(view, start, count) {
  const index = new Uint16Array(count);
  for (let i = 0; i < count; i++) index[i] = view.getUint16(start + 2 * i, true);
  return new THREE.BufferAttribute(index, 1);
}

function geometry(view, start, { count, indices }) {
  const g = new THREE.BufferGeometry();
  let offset = 0;
  const attribute = (name, size, Type, scale = 1) => {
    const bytes = Type === Uint8Array ? 1 : 2;
    const data = new Type(count * size);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < size; j++) {
        const at = start + i * 32 + offset + j * bytes;
        const value = bytes === 1 ? view.getUint8(at) :
          Type === Uint16Array ? view.getUint16(at, true) : view.getInt16(at, true);
        data[i * size + j] = value / scale;
      }
    }
    offset += size * bytes;
    g.setAttribute(name, new THREE.BufferAttribute(data, size, Type !== Float32Array && name !== 'skinIndex'));
  };
  attribute('position', 3, Float32Array, 10000);
  attribute('normal', 3, Int16Array);
  attribute('tangent', 4, Int16Array);
  attribute('uv', 2, Uint16Array);
  attribute('skinIndex', 4, Uint8Array);
  attribute('skinWeight', 4, Uint8Array);
  g.setIndex(triangles(view, start + count * 32, indices));
  g.computeBoundingBox();
  return g;
}

function thin(full, index) {
  const g = new THREE.BufferGeometry().setIndex(index);
  for (const [name, attribute] of Object.entries(full.attributes)) g.setAttribute(name, attribute);
  g.boundingBox = full.boundingBox;
  return g;
}

function decode(bytes) {
  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0) !== 0x53563031) throw Error('Geçersiz heykel dosyası');
  let offset = 8 + view.getUint32(4, true);
  const items = JSON.parse(new TextDecoder().decode(data.subarray(8, offset)));
  for (const item of items) {
    const { count, indices, far = 0 } = item;
    item.geometry = geometry(view, offset, item);
    offset += count * 32 + indices * 2;
    // Uzak görünüş aynı köşeleri paylaşır, yalnız daha seyrek bir üçgen listesidir.
    if (far) item.distant = thin(item.geometry, triangles(view, offset, far));
    offset += far * 2;
  }
  if (offset !== data.length) throw Error('Heykel uzunluğu uyuşmuyor');
  return items;
}

function install(items) {
  for (const item of items) ready.set(item.name, item);
  return items;
}

export function setBodyData(name, bytes) {
  const items = decode(bytes);
  const maps = Array.from({ length: 3 }, () => new THREE.DataTexture());
  maps[0].colorSpace = THREE.SRGBColorSpace;
  for (const item of items) item.maps = maps;
  requests.set(name, Promise.resolve(install(items)));
}

const MAPS = { renk: 'color', normal: 'normal', orm: 'color' };

async function download(url, pictures) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Heykel yüklenemedi '+response.status+' '+url);
  const items = decode(await response.arrayBuffer());
  // Aynı doku sayfasını paylaşan bedenler (dört oyuncu) resmi bir kez indirir.
  const sheets = new Map();
  await Promise.all(items.map(async item => {
    const sheet = item.sheet ?? item.name;
    if (!sheets.has(sheet)) sheets.set(sheet, loadSheet(url.replace(/\.bin$/, sheet && '-' + sheet), pictures));
    item.maps = await sheets.get(sheet);
  }));
  return install(items);
}

function loadSheet(base, pictures) {
  return Promise.all(Object.entries(MAPS).map(async ([key, kind]) => {
    const texture = await pictures.load(base + '-' + key + '.webp', { kind, flip: false });
    // Pürüzlülük, metal ve kuytu ayrı kanallarda: renk gibi sıkışır ama sayı olarak okunur.
    if (key === 'orm') texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }));
}

/** @param {import('../textures/PictureLoader.js').PictureLoader} [pictures] veri önceden verildiyse gerekmez */
export function loadBody(url, pictures) {
  if (!requests.has(url)) {
    requests.set(url, download(url, pictures).catch(error => {
      requests.delete(url);
      throw error;
    }));
  }
  return requests.get(url);
}

export function body(lamps, name) {
  const item = ready.get(name);
  if (!item) throw Error(name + ' yüklenmedi. Önce await preloadEntity() ya da preloadCrew() çağırın.');
  const [map, normalMap, orm] = item.maps;
  const material = lamps.installActor(new THREE.MeshStandardMaterial({
    name, map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm,
    metalness: 1, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide,
  }));
  const mesh = new THREE.SkinnedMesh(item.geometry, material);
  mesh.name = name;
  const joints = {};
  const bones = item.bones.map(({ name, parent, position, z }) => {
    const bone = joints[name] = new THREE.Bone();
    bone.name = name;
    bone.position.fromArray(position);
    bone.rotation.z = bone.userData.spread = z;
    (parent ? joints[parent] : mesh).add(bone);
    return bone;
  });
  mesh.bind(new THREE.Skeleton(bones));
  // Ters bağ matrisleri açık kolu içerir. Oyun açıları sarkık koldan başlar.
  for (const bone of bones) bone.rotation.z = 0;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
  return { mesh, joints, item };
}
