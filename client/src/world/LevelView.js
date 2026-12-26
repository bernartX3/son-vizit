// Pişirilmiş bir haritanın görüntüsü: bölgeler, kapılar, camlar, lambalar,
// tabelalar. Hastane de orman evi de budur; malzemeleri ve lamba kanalları ortaktır.

import * as THREE from 'three';

import { occlude } from '../render/occluder.js';
import { doorPose } from './bakeZones.js';
import { unpack } from './geometryBatch.js';
import { CHANNELS } from './lampLight.js';
import { LightBaker } from './lightBaker.js';
import { buildSigns } from './signs.js';

const DOOR_SPEED = 3.4; // radyan/sn
const GLOW_SIZE = { tube: 2.4, bulb: 1.5, desk: 1.5 };

export class LevelView {
  /**
   * @param {object} level
   * @param {object[]} baked bakeWorld çıktısı
   * @param {{textures:object, lamps:object, materials:object, glass?:THREE.Material}} shared
   */
  constructor(level, baked, { textures, lamps, materials, glass }) {
    this.level = level;
    this.textures = textures;
    this.lamps = lamps;
    this.materials = materials;
    this.root = new THREE.Group();
    this.baker = new LightBaker(level);
    this.zones = new Map();
    this.doors = new Map();
    this.world = null;
    for (const { id, box } of level.zones) {
      const group = new THREE.Group();
      const detail = new THREE.Group();
      group.name = id;
      group.add(detail);
      this.root.add(group);
      this.zones.set(id, { group, detail, box });
    }
    this.#addBaked(baked);
    this.#buildWindows(glass ?? new THREE.MeshBasicMaterial({
      map: textures.glass.map, color: new THREE.Color(0.34, 0.42, 0.52), side: THREE.DoubleSide,
    }));
    this.#buildFixtures();
    for (const [zone, mesh] of buildSigns(level.signs, this.baker, this.lamps)) this.zones.get(zone).group.add(mesh);
  }

  #addBaked(baked) {
    for (const packed of baked) {
      const mesh = new THREE.Mesh(unpack(packed), this.materials[packed.material]);
      mesh.castShadow = packed.material !== 'water';
      mesh.receiveShadow = true;
      if (packed.material !== 'water') occlude(mesh);
      if (packed.door) {
        this.#addDoor(packed.door, mesh);
        continue;
      }
      mesh.name = `${packed.zone}:${packed.material}`;
      mesh.matrixAutoUpdate = false;
      const zone = this.zones.get(packed.zone);
      (packed.detail ? zone.detail : zone.group).add(mesh);
    }
  }

  #addDoor(id, mesh) {
    const def = this.level.doors.find((door) => door.id === id);
    const { closed, turn, pivot } = doorPose(def);
    mesh.name = `kapı:${id}`;
    mesh.position.set(...pivot);
    mesh.rotation.y = closed;
    this.root.add(mesh);
    const portal = this.level.portals.find((p) => p.door === id);
    this.doors.set(id, {
      mesh, closed, turn, amount: 0, zones: portal ? [portal.a, portal.b] : [def.zone], moonlit: false,
    });
  }

  #buildWindows(material) {
    const byZone = Map.groupBy(this.level.windows, (w) => w.zone);
    for (const [zone, windows] of byZone) {
      const position = [];
      const uv = [];
      const index = [];
      for (const w of windows) {
        const base = position.length / 3;
        for (const [a, h] of [[w.from, w.bottom], [w.to, w.bottom], [w.to, w.top], [w.from, w.top]]) {
          position.push(...(w.axis === 'x' ? [a, h, w.at] : [w.at, h, a]));
          uv.push((a + w.at) / 2, h / 2);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `${zone}:camlar`;
      this.zones.get(zone).group.add(mesh);
    }
  }

  /** Lambaların ışıyan yüzeyi ve çevresindeki parıltı. Malzemeler kanal başına ortaktır. */
  #buildFixtures() {
    const map = radialTexture();
    const cores = CHANNELS.map(() => new THREE.MeshBasicMaterial());
    const halos = CHANNELS.map(() => new THREE.SpriteMaterial({
      map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
    }));
    this.glows = CHANNELS.map((_, channel) => ({ core: cores[channel], halo: halos[channel], channel }));
    const shapes = {
      tube: new THREE.CylinderGeometry(0.017, 0.017, 1.16, 8).rotateX(Math.PI / 2).translate(0, 0.03, 0),
      bulb: new THREE.SphereGeometry(0.045, 12, 8),
      desk: new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8).rotateZ(Math.PI / 2).translate(0, 0.03, 0),
    };
    for (const lamp of this.level.lamps) {
      if (!lamp.channel || !lamp.fixture) continue;
      const channel = CHANNELS.indexOf(lamp.channel);
      const mesh = new THREE.Mesh(shapes[lamp.fixture], cores[channel]);
      mesh.position.set(lamp.x, lamp.y, lamp.z);
      const glow = new THREE.Sprite(halos[channel]);
      glow.scale.setScalar(GLOW_SIZE[lamp.fixture]);
      glow.position.copy(mesh.position);
      glow.userData.power = lamp.channel === 'power';
      this.zones.get(lamp.zone).group.add(mesh, glow);
    }
  }

  /** Kapı oynadı: alt sınıf ay gölgesini yeniler. */
  onSwing() {}

  #swing(view) {
    const eased = view.amount * view.amount * (3 - 2 * view.amount);
    view.mesh.rotation.y = view.closed + view.turn * eased;
    this.onSwing(view);
  }

  /** Kapıları bu dünyanın durumuna bağlar; o anki yerlerine geçerler. */
  bindDoors(world) {
    this.world = world;
    for (const [id, view] of this.doors) {
      view.amount = world.doors.get(id).open ? 1 : 0;
      this.#swing(view);
    }
  }

  /** Lamba parıltıları ve dönen kapılar. */
  animate(dt) {
    for (const { core, halo, channel } of this.glows) {
      const lit = this.lamps.uniform.value[channel];
      core.color.copy(lit).multiplyScalar(1.4);
      halo.color.copy(lit).multiplyScalar(0.045);
    }
    for (const [id, view] of this.doors) {
      const goal = this.world.doors.get(id).open ? 1 : 0;
      if (view.amount === goal) continue;
      const step = (DOOR_SPEED * dt) / Math.abs(view.turn);
      view.amount = goal > view.amount ? Math.min(goal, view.amount + step) : Math.max(goal, view.amount - step);
      this.#swing(view);
    }
  }
}

let radial = null;

/** Bütün parıltıların ortak yumuşak lekesi. */
export function radialTexture() {
  if (radial) return radial;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  radial = new THREE.CanvasTexture(canvas);
  return radial;
}
