// Açılışın ve eve dönüşün sahnesi: hangi mekân çizilir, kamera nerede durur, farlar yanar mı.
// Kuralları bilmez; oturumun açılış kopyasına bakıp görüntüyü ona uydurur.

import * as THREE from 'three';

import { SEAT_EYE, SEATS } from '../../../shared/intro/car.js';
import { HOUSE } from '../../../shared/intro/land.js';
import { BEDS } from '../../../shared/intro/roadLevel.js';
import { FACING } from '../../../shared/intro/script.js';
import { PARKED } from '../net/Session.js';

const PLACE = { hikaye: 'yol', ev: 'yol', yol: 'yol', bahce: 'bahce', kilit: 'iceri', kalkis: 'bahce', donus: 'yol', gece: 'yol', uyku: 'yol' };
const LOOK = { half: 2.3, reach: 0.95 }; // koltukta başın dönebildiği kadar
const REST = { x: 0, y: -0.05, z: 746, yaw: 0, pitch: 0, speed: 0, steer: 0 };
// Yan yatmış: baş yastıkta, göz masadaki lambada; dönülebildiği kadar.
const PILLOW = { yaw: -0.42, half: 1.15, pitch: 0.05, rise: 0.2, tilt: 0.3 };
const DRIVES = new Set(['kalkis', 'yol', 'donus']);
const LIT = { flashlightOn: true, battery: 1 };

const eye = new THREE.Vector3();
const lamp = new THREE.Vector3();
const forward = new THREE.Vector3();

export class Stage {
  constructor({ worldView, roadView, flashlight, input }) {
    Object.assign(this, { worldView, roadView, flashlight, input });
    this.session = null;
    this.chapter = null;
    this.head = { x: 0, roll: 0, speed: 0 }; // koltukta savrulan baş
  }

  /** Yeni ya da yeniden eşitlenen maç. */
  setSession(session) {
    this.session = session;
    this.chapter = undefined;
    this.world = null;
    this.follow();
  }

  get intro() { return this.session?.intro ?? null; }

  /** Bulunulan yerin yankısı ve uğultusu; bina içinde null, bölgeden okunur. */
  get ambience() {
    const { intro, chapter, session } = this;
    if (!intro?.outdoors) return null;
    if (chapter === 'hikaye' || intro.riding) return 'oda'; // araba da küçük bir odadır
    return (chapter === 'ev' || chapter === 'gece' || chapter === 'uyku') && session.player.x > HOUSE.x0 ? 'oda' : 'cati';
  }

  /** Bölüm değiştiyse mekânı değiştirir. @returns {boolean} değişti mi */
  follow() {
    const { intro } = this;
    const chapter = intro?.chapter ?? null;
    if (chapter === this.chapter) return false;
    if (intro && intro.world !== this.world) this.roadView.setWorld(intro.world);
    this.world = intro?.world ?? null;
    if (this.chapter === 'kilit') this.input.flashlight = true; // sahnede yanan fener elinde yanık kalır
    this.chapter = chapter;
    this.seated = false;
    this.inBed = false;
    const { worldView, roadView, input } = this;
    const place = chapter ? PLACE[chapter] : this.session ? 'iceri' : 'bahce'; // menü bahçeden bakar
    worldView.setPlace(place);
    worldView.lamps.baker = place === 'yol' ? roadView.baker : worldView.baker;
    input.confine(null);
    if (chapter) {
      input.yaw = FACING[chapter];
      input.pitch = 0;
    }
    return true;
  }

  /** Dışarıda herkes görülür: bölge kutuları yalnız bina içindir. */
  get open() { return this.intro?.outdoors ?? false; }

  /** Çizimden önce: araba ve ev. Kamera arabaya bağlı olduğu için sıra önemlidir. */
  update(dt, time) {
    const { intro, session, worldView } = this;
    const waiting = !session || (!intro && worldView.yardShown); // hastanenin kapısında duran araba
    const pose = waiting ? PARKED : intro?.pose ?? REST;
    const running = intro ? this.#running(intro.state) : false;
    this.roadView.update(dt, time, {
      chapter: waiting ? 'bekler' : this.chapter, pose, power: running && !intro.state.d ? 1 : 0, engine: running ? 1 : 0,
    });
    const escape = Boolean(session?.goals.chainCut) || Boolean(intro?.homeward);
    worldView.outside.entrance.update({ open: escape || Boolean(intro?.state.f), hollow: escape && !intro }, dt);
    this.worldView.outside.gate.update(!intro || intro.state.g, this.chapter === 'bahce' ? dt : 0);
  }

  #running({ s, u, d, t }) {
    if (this.chapter === 'kalkis') return !d && t > 1;
    return DRIVES.has(this.chapter) && !(this.chapter === 'yol' && s === 0 && u < 1.9);
  }

  /** Kamerayı bu karede sahne mi yönetiyor? */
  camera(dt, camera, view) {
    const { intro, session } = this;
    if (!intro) return false;
    if (intro.riding && intro.seat >= 0) {
      this.#ride(dt, camera, view, SEATS[intro.seat], intro.pose);
      return true;
    }
    if (this.seated) {
      this.seated = false;
      this.input.confine(null);
    }
    if (intro.lying) {
      this.#lie(dt, camera, BEDS[intro.seat]);
      return true;
    }
    if (this.chapter === 'kilit') this.#watch(dt, session.entity, session.player);
    return false;
  }

  /** Göz yastığa ayaktaki yerinden iner. */
  #lie(dt, camera, bed) {
    const { input } = this;
    if (!this.inBed) {
      this.inBed = true;
      input.confine({ yaw: PILLOW.yaw, half: PILLOW.half });
      input.yaw = PILLOW.yaw;
      input.pitch = PILLOW.pitch;
      this.roll = 0.5;
    }
    this.roll *= Math.exp(-1.6 * dt);
    const breath = Math.sin(performance.now() / 1000 * 1.25) * 0.006;
    camera.position.set(bed.x, bed.y + PILLOW.rise + breath + this.roll * 0.9, bed.z);
    camera.rotation.set(input.pitch - this.roll * 0.8, input.yaw, PILLOW.tilt * (1 - this.roll * 2), 'YXZ');
    camera.updateMatrixWorld();
  }

  #ride(dt, camera, view, seat, pose) {
    const { input, head } = this;
    if (!this.seated) {
      this.seated = true;
      input.confine({ yaw: pose.yaw, ...LOOK });
      head.speed = pose.speed;
      this.onSeat?.();
    }
    input.turnWith(pose.yaw);
    const { hull, motion } = this.roadView.car;
    const swing = 1 - Math.exp(-5 * dt);
    head.x += (motion.roll * -1.1 - head.x) * swing; // baş virajda gövdeden geri kalır
    head.roll += (motion.roll * 1.5 - head.roll) * swing;
    const turn = input.yaw - pose.yaw;
    const sway = view.headBob ? 1 : 0;
    this.roadView.car.toWorld(eye.set(seat.x + head.x * sway - Math.sin(turn) * 0.06, seat.y + SEAT_EYE, seat.z - 0.06 * Math.cos(turn)));
    camera.position.copy(eye);
    const [along, across] = [Math.cos(turn), Math.sin(turn)];
    const pitch = pose.pitch + hull.rotation.x * sway;
    const roll = head.roll * sway;
    camera.rotation.set(input.pitch + pitch * along - roll * across, input.yaw, roll * along + pitch * across, 'YXZ');
    if (Math.abs(camera.fov - view.fov) > 0.01) {
      camera.fov += (view.fov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  /** Holde herkesin gözü Başhekim'dedir: bakış ona yumuşakça döner. */
  #watch(dt, entity, player) {
    const { input } = this;
    const there = entity.mode !== 'dormant';
    if (!there && this.chaseFrom === undefined) return;
    if (there) this.chaseFrom = { x: entity.x, y: entity.y + 1.5, z: entity.z };
    const { x, y, z } = this.chaseFrom;
    const [dx, dy, dz] = [x - player.x, y - player.y - 1.62, z - player.z];
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    const pull = 1 - Math.exp(-5.5 * dt);
    input.yaw += Math.atan2(Math.sin(yaw - input.yaw), Math.cos(yaw - input.yaw)) * pull;
    input.pitch += (pitch - input.pitch) * pull;
  }

  /** Elde fener mi var, arabanın farı mı yanıyor? @returns {object} fenerin gösterileceği durum */
  light(player) {
    if (this.chapter === 'kilit') return LIT;
    return player;
  }

  /** Farların yeri ve yönü; araba yoksa null. */
  get headlight() {
    if (!DRIVES.has(this.chapter)) return null;
    const { car } = this.roadView;
    car.toWorld(lamp.set(0, 0.88, -2.22));
    forward.set(0, -0.045, -1).normalize().transformDirection(car.hull.matrixWorld);
    return { position: lamp, direction: forward, power: car.power };
  }
}
