// Geliştirme aracı: modelleri oyundan bağımsız, nötr ışıkta gösterir. Yayına girmez.
// /atolye.html?sahne=oyuncular&secim=hunt,walk   /atolye.html?sahne=esya&secim=bed,desk
// isik=fener oyundaki gibi yalnız el feneriyle aydınlatır; aci derece, yakin yakınlaştırma katıdır.
// zemin=yok arka planı saydam bırakır (Discord ve tanıtım resimleri için).

import * as THREE from 'three';

import { preloadCrew } from '../world/actors/crew.js';
import { preloadEntity } from '../world/actors/EntityView.js';
import { previewActors } from '../world/actors/preview.js';
import { GeometryBatch } from '../world/geometryBatch.js';
import { LampChannels } from '../world/lampLight.js';
import { itemParts, MODEL_TYPES, modelParts, partGeometry } from '../world/props.js';
import { forgeTextures } from '../world/textureForge.js';
import { loadPhotoTextures } from '../world/textures/photo.js';
import { PictureLoader } from '../world/textures/PictureLoader.js';

const query = new URLSearchParams(location.search);
const wanted = query.get('secim')?.split(',');
const dark = query.get('isik') === 'fener';
const angle = (Number(query.get('aci') ?? 25) * Math.PI) / 180;
const zoom = Number(query.get('yakin') ?? 1);
const bare = query.get('zemin') === 'yok';
const aim = Number(query.get('bak') ?? 0.5); // 0 ayak, 1 baş

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: bare, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
if (!bare) scene.background = new THREE.Color(dark ? 0x010203 : 0x23282c);
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
const lamps = new LampChannels();
const pictures = new PictureLoader(renderer);
let animate = () => {};

if (query.get('sahne') === 'esya') await showProps();
else await showActors();
pictures.close();
light();
frame();
window.atolye = { ready: true, types: MODEL_TYPES };

async function showActors() {
  await Promise.all([preloadEntity(pictures), preloadCrew(pictures)]);
  const actors = previewActors(lamps);
  if (wanted) {
    const slots = wanted.map((name) => actors.group.getObjectByName(name));
    actors.group.children.filter((slot) => !slots.includes(slot)).forEach((slot) => slot.removeFromParent());
    slots.forEach((slot, i) => { slot.position.x = (i - (slots.length - 1) / 2) * 1.5; });
  }
  scene.add(actors.group);
  const seconds = Number(query.get('an') ?? 1.3);
  for (let t = 0; t < seconds; t += 1 / 60) actors.update(1 / 60);
  if (query.get('oynat')) animate = actors.update;
}

async function showProps() {
  const textures = { ...await forgeTextures(renderer, pictures.pool), ...await loadPhotoTextures(pictures) };
  const baker = { lamps(x, y, z, nx, ny, nz, out) { out.fill(0); }, ambient: () => [0, 0, 0, 0, 0] };
  const metres = (name) => textures[name]?.metres ?? 1;
  let x = 0;
  for (const type of wanted ?? MODEL_TYPES) {
    const batch = new GeometryBatch(baker, metres);
    const [name, ...rest] = type.split(':');
    const parts = name === 'item' ? itemParts(rest.join(':')) : modelParts(name, { seed: 3 });
    for (const part of parts) {
      const { geometry, matrix } = partGeometry(part);
      batch.addPart({ zone: '', material: part.m, geometry, matrix, tint: part.tint ?? 1, longAxis: part.size ? part.size.indexOf(Math.max(...part.size)) : null });
    }
    const group = new THREE.Group();
    for (const { geometry, material } of batch.build()) {
      const { map, normalMap, roughnessMap } = textures[material] ?? {};
      const mesh = new THREE.Mesh(geometry, lamps.install(new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap, roughnessMap })));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    const box = new THREE.Box3().setFromObject(group);
    group.position.set(x - box.min.x, -box.min.y, -(box.min.z + box.max.z) / 2);
    x += box.max.x - box.min.x + 0.45;
    scene.add(group);
  }
}

function light() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4a46, roughness: 0.95 }));
  floor.name = 'floor';
  floor.receiveShadow = true;
  if (!bare) scene.add(floor);
  if (dark) return;
  scene.add(new THREE.HemisphereLight(0xaebcd0, 0x453a2c, 1.5));
  const key = new THREE.DirectionalLight(0xfff0d8, 3.2);
  key.position.set(-3, 5, -5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6 });
  scene.add(key);
}

function frame() {
  const box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  for (const child of scene.children) if (child.name !== 'floor' && !child.isLight) box.expandByObject(child);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  centre.y = box.min.y + size.y * aim;
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const distance = Math.max(size.y / 2 / half, (size.x * Math.abs(Math.cos(angle)) + size.z * Math.abs(Math.sin(angle))) / 2 / half / camera.aspect) * 1.12 / zoom + size.z / 2;
  // Modeller -Z'ye bakar: kamera önde durur.
  camera.position.set(centre.x - Math.sin(angle) * distance, centre.y + distance * (dark ? 0.03 : 0.14), centre.z - Math.cos(angle) * distance);
  camera.lookAt(centre);
  if (dark) {
    const beam = new THREE.SpotLight(0xffd9a6, 130, 30, 0.42, 0.6, 1.7);
    beam.position.copy(camera.position).add(new THREE.Vector3(0.2, -0.25, 0));
    beam.target.position.copy(centre);
    beam.castShadow = true;
    beam.shadow.mapSize.set(1024, 1024);
    scene.add(beam, beam.target, new THREE.HemisphereLight(0x3d5470, 0x1c1813, 0.42));
  }
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    animate(Math.min(0.05, (now - last) / 1000));
    last = now;
    renderer.render(scene, camera);
  });
}
