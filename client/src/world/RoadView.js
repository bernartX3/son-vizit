// Açılışın görüntüsü: orman evi ve araba. Yol ile orman dış dünyanın parçasıdır.

import * as THREE from 'three';

import { ease, GATE, ROAD } from '../../../shared/intro/land.js';
import { roadLevel } from '../../../shared/intro/roadLevel.js';
import { bakeWorld } from './bakeWorld.js';
import { LevelView } from './LevelView.js';
import { WEATHER } from './outside/air.js';
import { CarView } from './outside/CarView.js';
import { Wildlife } from './outside/Wildlife.js';
import { textureMetres } from './WorldView.js';

const HOME = new Set(['hikaye', 'ev', 'yol', 'donus', 'gece', 'uyku']); // evin ve ormanın çizildiği bölümler
const YARD = new Set(['bahce', 'kalkis', 'bekler']); // araba hastanenin kapısında
const HOUSE_SHADOW = 13; // m: evin çevresine serilen ay gölgesi
const CAR_SHADOW = 11;
const VALLEY_MIST = 0.75; // vadide sisin fazladan koyuluğu
const spot = new THREE.Vector3();

/** Yolun sisli kesimi: radyonun haber verdiği yerde başlar, kapıya varmadan açılır. */
const valley = (d) => ease((400 - d) / 110) * ease((d - 45) / 60);

export class RoadView {
  static async create(textures, worldView) {
    const level = roadLevel();
    return new RoadView(level, await bakeWorld(level, textureMetres(textures)), textures, worldView);
  }

  constructor(level, baked, textures, worldView) {
    const { lamps, materials, moonlight, outside } = worldView;
    this.moonlight = moonlight;
    this.root = new THREE.Group();
    this.root.name = 'açılış';
    const glass = new THREE.MeshBasicMaterial({ color: 0x1c252b, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    this.house = new LevelView(level, baked, { textures, lamps, materials, glass });
    this.car = new CarView(textures, outside.time);
    this.wildlife = new Wildlife(outside.materials, textureMetres(textures));
    this.root.add(this.house.root, this.car.root, this.wildlife.group);
    this.root.visible = false;
    this.settled = null;
  }

  get baker() { return this.house.baker; }

  /** @param {object} world açılışın dünyası: evin kapısı ona bağlanır */
  setWorld(world) {
    this.house.bindDoors(world);
  }

  /**
   * @param {object} state
   * @param {string|null} state.chapter
   * @param {object} state.pose arabanın duruşu
   * @param {number} state.power farlar
   * @param {number} state.engine motorun titremesi
   */
  update(dt, time, { chapter, pose, power, engine }) {
    const inYard = YARD.has(chapter);
    const route = chapter === 'yol' || chapter === 'donus' ? chapter : null;
    this.root.visible = inYard || HOME.has(chapter);
    WEATHER.mist.value = route ? 1 + VALLEY_MIST * valley(pose.z - GATE.z) : 1;
    this.wildlife.update(dt, route, pose);
    if (!this.root.visible) return;
    const atHome = !inYard && pose.z > ROAD.parked - 60;
    this.house.root.visible = atHome;
    if (atHome) this.house.animate(dt);
    this.car.update(dt, time, pose, power, engine);
    if (inYard) return; // ayın gölgesi bahçede binaya serilidir
    if (route) {
      spot.set(pose.x - Math.sin(pose.yaw) * 4, pose.y, pose.z - Math.cos(pose.yaw) * 4);
      this.moonlight.follow(spot, CAR_SHADOW);
    } else this.moonlight.follow(spot.set(3.5, 0, 746), HOUSE_SHADOW);
  }
}
