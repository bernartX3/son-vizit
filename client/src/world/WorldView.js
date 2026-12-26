// Hastanenin görüntüsü. Durağan kısım bir kez kurulur; her maçta `setWorld` ile
// yeni kapı ve eşya durumuna bağlanır. İçeride yalnız görülen bölgeler, açılışta
// yalnız dışarısı çizilir.

import * as THREE from 'three';

import { CollisionWorld } from '@shared/collision.js';
import { zoneAt } from '@shared/game/sanity.js';
import { levelColliders } from '@shared/level/builder.js';

import { bakeWorld } from './bakeWorld.js';
import { FilmBoard, hookPlaces } from './Boards.js';
import { GeometryBatch, halfFloat } from './geometryBatch.js';
import { LampChannels } from './lampLight.js';
import { LevelView } from './LevelView.js';
import { createMaterials } from './materials.js';
import { Moonlight } from './Moonlight.js';
import { Outside } from './outside/Outside.js';
import { chainParts, itemParts, partGeometry } from './props.js';
import { Sky } from './Sky.js';
import { Storm } from './Storm.js';
import { Visibility } from './visibility.js';

const DETAIL_RANGE = 11; // kâğıt ve molozun çizildiği uzaklık
const OUTSIDE = new Set(['cati']);
const HANGING = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
export const NO_GOALS = Object.freeze({ power: false, chainCut: false, fusesIn: 0, tagsIn: 0, code: '' });

/** Dokuların kaç metrede bir tekrarladığı. */
export function textureMetres(textures) {
  return Object.fromEntries(Object.entries(textures).map(([name, t]) => [name, t.metres]));
}

export class WorldView extends LevelView {
  /** @param {{ivy:THREE.Texture, xray:THREE.Texture, dirt:THREE.Texture, moss:THREE.Texture}} pictures */
  static async create(level, textures, pictures) {
    return new WorldView(level, textures, pictures, await bakeWorld(level, textureMetres(textures)));
  }

  constructor(level, textures, pictures, baked) {
    const lamps = new LampChannels();
    super(level, baked, { textures, lamps, materials: createMaterials(textures, lamps) });
    lamps.baker = this.baker; // hareketli gövdeler ışığını buradan okur
    this.visibility = new Visibility(level);
    this.visible = new Set();
    this.items = new Map();
    this.itemGeometry = new Map();
    this.indoors = true;
    this.moonDirty = true;

    this.#buildStations(pictures.xray);
    this.moonlight = new Moonlight(level.moon);
    this.moon = this.moonlight.light;
    this.moonlight.frame(level.bounds);
    this.root.add(this.moon, this.moon.target);
    this.#findMoonlitDoors();
    this.sky = new Sky(level.moon);
    this.storm = new Storm({ moon: this.moon, sky: this.sky, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    this.outside = new Outside(level, textures, lamps, pictures);
    this.root.add(this.sky.mesh, this.outside.group);
    this.root.add(new THREE.HemisphereLight(0x3d5470, 0x1c1813, 0.42));
  }

  /** Görevle değişen parçalar: zincir, takılan sigortalar, asılan filmler ve künyeler. */
  #buildStations(xray) {
    const chain = this.level.stations.find((s) => s.type === 'chain');
    this.chain = this.#model(chainParts(), chain, 'metal');
    this.zones.get(chain.zone).group.add(this.chain);

    const box = this.level.stations.find((s) => s.type === 'fusebox');
    const facing = box.box.x1 - box.box.x0 > box.box.z1 - box.box.z0 ? 0 : Math.PI / 2;
    this.fuses = [-0.25, 0, 0.25].map((offset) => {
      const mesh = this.#model(itemParts('fuse'), box, 'item');
      mesh.rotation.set(0, facing, Math.PI / 2, 'YXZ');
      mesh.scale.setScalar(2.4);
      mesh.position.set(box.x + offset * Math.cos(facing), box.y, box.z - offset * Math.sin(facing));
      this.zones.get(box.zone).group.add(mesh);
      return mesh;
    });

    const board = (type) => this.level.props.find((prop) => prop.type === type);
    const lightbox = board('isikliPano');
    this.films = new FilmBoard(xray, lightbox);
    this.zones.get(lightbox.zone).group.add(this.films.group);
    const rack = board('kunyePanosu');
    this.tags = hookPlaces(rack).map((place, i) => {
      const mesh = this.#model(itemParts('tag'), place, 'item');
      // Masada yatan künye zincirinden asılır: uzun ekseni yukarı, yüzü odaya döner.
      mesh.rotation.setFromRotationMatrix(HANGING);
      mesh.rotateY(0.12 * Math.sin(i * 2.6));
      mesh.scale.setScalar(1.5);
      this.zones.get(rack.zone).group.add(mesh);
      return mesh;
    });
    this.setGoals(NO_GOALS);
  }

  /** Tek ışık değeriyle aydınlanan küçük nesne. */
  #model(parts, { x, y, z }, material) {
    const mesh = new THREE.Mesh(this.#lit(this.#partsGeometry(parts), x, y, z), this.materials[material]);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    return mesh;
  }

  #partsGeometry(parts) {
    let geometry = this.itemGeometry.get(parts);
    if (geometry) return geometry;
    const batch = new GeometryBatch({ lamps() {} }, () => 1);
    for (const part of parts) {
      const { geometry: shape, matrix } = partGeometry(part);
      batch.addPart({ zone: '', material: 'item', geometry: shape, matrix, tint: part.tint ?? 1, floorY: -1 });
    }
    [{ geometry }] = batch.build();
    this.itemGeometry.set(parts, geometry);
    return geometry;
  }

  /** Aynı ağ, kendi yerinin ışığıyla. */
  #lit(source, x, y, z) {
    const light = this.baker.ambient(x, y + 0.06, z, [0, 0, 0, 0, 0]).map(THREE.DataUtils.toHalfFloat);
    const count = source.attributes.position.count;
    const lamp = new Uint16Array(count * 4);
    const power = new Uint16Array(count * 2);
    for (let i = 0; i < count; i++) {
      lamp.set(light.slice(0, 4), i * 4);
      power[i * 2] = light[4];
    }
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) geometry.setAttribute(name, source.attributes[name]);
    geometry.setAttribute('aLamp', halfFloat(lamp, 4));
    geometry.setAttribute('aPower', halfFloat(power, 2));
    geometry.setIndex(source.index);
    geometry.boundingSphere = source.boundingSphere;
    geometry.boundingBox = source.boundingBox;
    return geometry;
  }

  // ---------- Ay ----------

  /** Gölge bir kez çizilir; yalnız ay ışığına giren bir kapı oynayınca yenilenir. */
  #findMoonlitDoors() {
    const { direction } = this.moonlight;
    const open = new CollisionWorld(levelColliders(this.level).filter((box) => box.material !== 'none'));
    for (const view of this.doors.values()) view.moonlit = this.#reachesMoon(view, open, direction);
  }

  #reachesMoon({ closed, turn, mesh }, open, direction) {
    const { width, height } = this.level.doors.find((d) => mesh.name === `kapı:${d.id}`);
    for (const angle of [closed, closed + turn / 2, closed + turn]) {
      for (const along of [0.1, 0.5, 0.9]) {
        for (const up of [0.1, 0.5, 0.9]) {
          const x = mesh.position.x + Math.cos(angle) * width * along;
          const y = mesh.position.y + height * up;
          const z = mesh.position.z - Math.sin(angle) * width * along;
          if (!open.raycast(x, y, z, -direction.x, -direction.y, -direction.z, 60).box) return true;
        }
      }
    }
    return false;
  }

  /** Ay gölgesini bütün bölgelerle çizer. Kamera hiçbir şey görmez, yalnız gölge geçişi çalışır. */
  refreshMoon(renderer, scene) {
    if (!this.moonDirty || this.moonlight.following) return;
    this.moonDirty = false;
    this.blind ??= new THREE.PerspectiveCamera(1, 1, 0.01, 0.02);
    this.blind.position.set(0, 500, 0);
    this.blind.updateMatrixWorld();
    this.speck ??= new THREE.WebGLRenderTarget(1, 1);
    for (const { group } of this.zones.values()) group.visible = true;
    for (const { mesh } of this.doors.values()) mesh.visible = true;
    this.moon.shadow.needsUpdate = true; // çizilince three.js kendisi söndürür
    renderer.setRenderTarget(this.speck);
    renderer.render(scene, this.blind);
    renderer.setRenderTarget(null);
  }

  // ---------- Maç ----------

  /** @param {'iceri'|'bahce'|'yol'} place yolda ayın gölgesini RoadView taşır, ötekilerde binaya serilir */
  setPlace(place) {
    this.indoors = place === 'iceri';
    if (place === 'yol' || !this.moonlight.following) return;
    this.moonlight.frame(this.level.bounds);
    this.moonDirty = true;
  }

  setWorld(world) {
    for (const mesh of this.items.values()) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.items.clear();
    for (const [id, { def }] of world.items) {
      const mesh = this.#model(itemParts(def.kind), def, 'item');
      mesh.name = `eşya:${id}`;
      mesh.rotation.y = def.yaw || def.x * 7;
      this.zones.get(def.zone).group.add(mesh);
      this.items.set(id, mesh);
    }
    this.bindDoors(world);
    this.moonDirty = true;
  }

  setGoals({ power, chainCut, fusesIn, tagsIn, code }) {
    this.lamps.powered = power;
    this.chain.visible = !chainCut;
    this.fuses.forEach((mesh, i) => { mesh.visible = i < fusesIn; });
    this.tags.forEach((mesh, i) => { mesh.visible = i < tagsIn; });
    this.films.show(code, power);
  }

  onSwing(view) {
    if (view.moonlit) this.moonDirty = true;
  }

  #isDoorOpen = (id) => this.doors.get(id).amount > 0;

  /** @param {THREE.Camera} camera dünya matrisi güncel olmalı */
  update(time, dt, camera) {
    this.lamps.update(time, dt);
    this.animate(dt);
    for (const [id, mesh] of this.items) mesh.visible = !this.world.items.get(id).taken;
    if (this.indoors) this.#cull(camera);
    else this.#hideRooms();
    const open = !this.indoors || this.#seesOutside();
    this.yardShown = this.indoors && open;
    this.storm.update(dt, open);
    this.sky.update(dt, time, camera, open, !this.indoors || this.#isOutside(camera.position));
    this.outside.update(time, dt, camera, { visible: open, court: !this.visible.has('limonluk') });
  }

  #seesOutside() {
    return this.level.zones.some((zone) => OUTSIDE.has(zone.ambience) && this.visible.has(zone.id));
  }

  #isOutside({ x, y, z }) {
    return OUTSIDE.has(zoneAt(this.level, x, y, z)?.ambience);
  }

  #hideRooms() {
    this.visible.clear();
    for (const { group } of this.zones.values()) group.visible = false;
    for (const { mesh } of this.doors.values()) mesh.visible = false;
  }

  #cull(camera) {
    this.visible = this.visibility.update(camera, this.#isDoorOpen);
    const { x, y, z } = camera.position;
    for (const [id, { group, detail, box }] of this.zones) {
      group.visible = this.visible.has(id);
      if (!group.visible) continue;
      const dx = Math.max(box.x0 - x, 0, x - box.x1);
      const dy = Math.max(box.y0 - y, 0, y - box.y1);
      const dz = Math.max(box.z0 - z, 0, z - box.z1);
      detail.visible = dx * dx + dy * dy + dz * dz < DETAIL_RANGE * DETAIL_RANGE;
    }
    for (const { mesh, zones } of this.doors.values()) mesh.visible = this.visible.has(zones[0]) || this.visible.has(zones[1]);
  }
}
