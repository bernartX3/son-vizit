// Sahnedeki hareketli herkes: yaratık, arkadaşlar, fenerleri ve akıl oyunları.

import { Vector3 } from 'three';

import { AvatarView } from '../world/actors/AvatarView.js';
import { EntityView } from '../world/actors/EntityView.js';
import { Hallucinations } from '../world/actors/Hallucinations.js';
import { RemoteFlashlights } from '../world/actors/RemoteFlashlights.js';

const ENTITY_STRIDE = { hunt: 1.15, other: 0.74 }; // iki ayak sesi arasındaki yol

export class Cast {
  constructor(scene, worldView) {
    this.scene = scene;
    this.worldView = worldView;
    this.beams = new RemoteFlashlights(scene);
    this.entity = new EntityView(worldView.lamps);
    this.entity.root.traverse((o) => { o.castShadow = true; });
    this.entity.root.visible = false;
    scene.add(this.entity.root);
    this.avatars = new Map();
    this.visions = null;
    this.travel = 0;
    this.last = null;
  }

  /**
   * Herkesi bir kez kameranın önüne dizer: gölgelendiriciler ve dokular yükleme
   * sırasında hazırlanır, yaratık ilk göründüğü anda oyun takılmaz.
   * @returns {() => void} sahneyi boşaltır; yedek beden kalır ki programlar silinmesin
   */
  rehearse(camera) {
    const { lamps } = this.worldView;
    this.understudy = new AvatarView(lamps, { name: 'Prova', color: 0 });
    this.understudy.root.traverse((o) => { o.castShadow = o !== this.understudy.label; });
    this.visions = new Hallucinations(this.scene, lamps, null);
    const cast = [this.entity.root, this.understudy.root, ...this.visions.objects];
    const ahead = camera.getWorldDirection(new Vector3()).multiplyScalar(4).add(camera.position);
    const before = cast.map((o) => ({ o, visible: o.visible, parent: o.parent, position: o.position.clone() }));
    for (const o of cast) {
      o.visible = true;
      o.position.set(ahead.x, ahead.y - 1.6, ahead.z);
      this.scene.add(o);
    }
    return () => {
      for (const { o, visible, parent, position } of before) {
        o.visible = visible;
        o.position.copy(position);
        if (!parent) o.removeFromParent();
      }
    };
  }

  setSession(session) {
    for (const avatar of this.avatars.values()) avatar.dispose();
    this.avatars.clear();
    this.session = session;
    const { lamps } = this.worldView;
    this.entity.resolveTarget = (id) => (id === session.you ? null : session.players.get(id)?.pose);
    if (this.visions) for (const mesh of this.visions.objects) mesh.removeFromParent();
    this.visions = new Hallucinations(this.scene, lamps, session.world.collision);
    for (const { id, name, color } of session.others) {
      const avatar = new AvatarView(lamps, { name, color });
      avatar.root.traverse((o) => { o.castShadow = o !== avatar.label; });
      this.scene.add(avatar.root);
      this.avatars.set(id, avatar);
    }
    this.setPlace(session.place.collision, session.intro?.outdoors ?? false);
    this.last = null;
  }

  /** @param {object} collision bulunulan dünya  @param {boolean} open açık hava: bölge kutusuna bakılmaz */
  setPlace(collision, open) {
    this.worldView.lamps.collision = collision;
    this.open = open;
  }

  /** Menüye dönüldü. */
  hide() {
    this.entity.root.visible = false;
    for (const avatar of this.avatars.values()) avatar.dispose();
    this.avatars.clear();
    this.beams.update([]);
    if (this.visions) for (const mesh of this.visions.objects) mesh.removeFromParent();
    this.visions = null;
    this.scene.userData.visionDim = 0;
  }

  /** @returns {{steps:object[], visions:string[]}} bu karede duyulacaklar */
  update(dt, camera, { sanity, watching }) {
    const { session, worldView } = this;
    const entity = session.entity;
    const awake = entity.mode !== 'dormant';
    if (awake) this.entity.update(dt, entity, camera);
    this.entity.root.visible = awake && this.#seen(entity);

    const lights = [];
    for (const [id, avatar] of this.avatars) {
      const member = session.players.get(id);
      if (!member) {
        avatar.dispose();
        this.avatars.delete(id);
        continue;
      }
      if (!member.pose) {
        avatar.root.visible = false;
        continue;
      }
      const { pose } = member;
      // Yatakta uyuyan, yere serilen gibi uzanır.
      const state = { ...pose, status: pose.lying ? 'down' : member.status, hidden: Boolean(member.hidden) && !pose.seated };
      avatar.update(dt, state, camera);
      const seen = this.#seen(state);
      if (id === watching || !seen) avatar.root.visible = false;
      lights.push({ ...state, on: state.flashlightOn, visible: seen });
    }
    this.beams.update(lights);

    const visions = watching ? [] : this.visions.update(dt, { camera, sanity, level: worldView.level });
    return { steps: awake ? this.#entitySteps(entity) : [], visions };
  }

  #seen({ x, y, z }) {
    if (this.open) return true;
    const { level, visible } = this.worldView;
    // Kapı eşiğindeki gövde iki bölgeye taşar: ayak bastığı ve hemen çevresindeki bölgeler yeter.
    return level.zones.some(({ id, box }) => visible.has(id)
      && x > box.x0 - 0.7 && x < box.x1 + 0.7 && z > box.z0 - 0.7 && z < box.z1 + 0.7 && y > box.y0 - 0.5 && y < box.y1);
  }

  #entitySteps({ x, y, z, mode }) {
    const last = this.last;
    this.last = { x, y, z };
    if (!last) return [];
    const moved = Math.hypot(x - last.x, z - last.z);
    if (moved > 2) return [];
    this.travel += moved;
    const stride = ENTITY_STRIDE[mode] ?? ENTITY_STRIDE.other;
    if (this.travel < stride) return [];
    this.travel %= stride;
    return [{ x, y, z }];
  }
}
