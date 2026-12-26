// Oyunun kalbi: sabit adımlı simülasyon + değişken hızlı çizim, menü sahnesi ve maç.

import * as THREE from 'three';

import { TICK_DT } from '@shared/constants.js';
import { zoneAt } from '@shared/game/sanity.js';
import { buildHospital } from '@shared/level/hastane.js';
import { createInput } from '@shared/player.js';
import { createWorld } from '@shared/world.js';

import { SoundDirector } from '../audio/SoundDirector.js';
import { keyName } from './keys.js';
import { SOUND } from '../audio/names.js';
import { prepareLocal } from '../net/links.js';
import { Session } from '../net/Session.js';
import { Stage } from '../intro/Stage.js';
import { Flashlight } from '../player/Flashlight.js';
import { PlayerCamera } from '../player/PlayerCamera.js';
import { preloadCrew } from '../world/actors/crew.js';
import { preloadEntity } from '../world/actors/EntityView.js';
import { Dust } from '../world/Dust.js';
import { forgeTextures } from '../world/textureForge.js';
import { loadPhotoTextures, loadPictures } from '../world/textures/photo.js';
import { PictureLoader } from '../world/textures/PictureLoader.js';
import { RoadView } from '../world/RoadView.js';
import { NO_GOALS, WorldView } from '../world/WorldView.js';
import { Cast } from './Cast.js';

const MENU_FOV = 72; // menü kareleri buna göre seçildi, ayar yalnız maçta geçer
const MAX_FRAME = 0.1; // uzun takılmada simülasyon yetişmeye çalışıp kilitlenmesin
const DEATH_VIEW = 3; // sn: ölünce izlemeye geçmeden önce yerde geçen süre
// Menü arkası: her pano hastanenin başka bir köşesini gösterir. Konu hep sağda
// kalır, solu levhalar kapatır. [x, y, z, yaw, pitch]
const VIEWS = {
  home: [1.4, 1.5, 15.5, 0.3, 0.16],
  play: [-1.1, 1.45, 40.5, 0.24, 0.12],
  settings: [6.5, 1.5, 24.5, -0.12, 0.2],
  keys: [6.5, 1.5, 24.5, -0.12, 0.2],
  exit: [0.6, 1.6, 36, 3.9, 0.03],
};
const IDLE = { flashlightOn: false, battery: 0 };
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const REHEARSAL = { flashlightOn: true, battery: 1 };

export class Game {
  constructor({ pipeline, input, hud, prologue, audio, voice }) {
    this.pipeline = pipeline;
    this.input = input;
    this.hud = hud;
    this.prologue = prologue;
    this.audio = audio;
    this.voice = voice;
    this.sound = new SoundDirector(audio);
    this.onEnd = () => {}; // maç sonucu gösterilmeye hazır olunca
    this.onProgress = () => {}; // görev aşaması ya da oyuncu sayısı değişmiş olabilir

    this.session = null;
    this.paused = false; // duraklatma tabelası açık; çok oyunculuda dünya yine akar
    this.time = 0;
    this.accumulator = 0;
    this.lastFrame = 0;
    this.frameTime = 0; // ms: kare sınırı, 0 ise yok
    this.nextFrame = 0;
    this.goneTime = 0;
    this.watchIndex = 0;
    this.shock = 0;
    this.tickInput = createInput();
    this.menuView = VIEWS.home;
    this.menuPose = [...VIEWS.home];
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x030506, 0.028);
    this.camera = new THREE.PerspectiveCamera(MENU_FOV, 1, 0.05, 420);
    this.view = new PlayerCamera(this.camera);
    pipeline.onResize = () => this.#sizeDust();
    input.onClick = () => { this.watchIndex += 1; };
  }

  /** Dünyayı kurar. progress(metin) her aşamada çağrılır. */
  async load(progress) {
    const { renderer } = this.pipeline;
    this.level = buildHospital();
    await progress('Duvarlar boyanıyor');
    const sounds = this.audio.load();
    const pictures = new PictureLoader(renderer);
    const bodies = Promise.all([preloadEntity(pictures), preloadCrew(pictures)]);
    const surfaces = Promise.all([forgeTextures(renderer, pictures.pool), loadPhotoTextures(pictures), loadPictures(pictures)]);
    prepareLocal(this.level); // ana iş parçacığı zaten işçileri bekliyor
    const [forged, photos, drawings] = await surfaces;
    const textures = { ...forged, ...photos };
    await progress('Lambalar yakılıyor');
    this.worldView = await WorldView.create(this.level, textures, drawings);
    this.roadView = await RoadView.create(textures, this.worldView);
    this.scene.add(this.worldView.root, this.roadView.root);
    this.idleWorld = createWorld(this.level);
    this.worldView.setWorld(this.idleWorld);
    await bodies;
    pictures.close();
    this.cast = new Cast(this.scene, this.worldView);
    this.flashlight = new Flashlight(this.scene, this.pipeline.quality.flashShadow);
    this.stage = new Stage(this);
    this.stage.onSeat = () => this.hud.blink();
    this.worldView.storm.onThunder = () => this.audio.play('far_thunder', null, { gain: 0.9 });
    this.#buildDust();

    await progress('Kapılar kilitleniyor');
    this.resize();
    this.#menuCamera();
    const clear = this.cast.rehearse(this.camera);
    this.roadView.root.visible = true; // boyaları da şimdi hazırlansın
    await this.pipeline.compile(this.scene, this.camera);
    this.#draw(1, REHEARSAL, this.idleWorld.collision);
    clear();
    this.stage.setSession(null);
    this.stage.update(0, 0);
    this.#draw(1, IDLE, this.idleWorld.collision);
    await progress('Sesler hazırlanıyor');
    await sounds;
  }

  #buildDust() {
    if (this.dust) {
      this.scene.remove(this.dust.points);
      this.dust.points.geometry.dispose();
      this.dust.material.dispose();
    }
    this.dust = new Dust(this.pipeline.quality.dust, this.pipeline.volumeUniforms);
    this.scene.add(this.dust.points);
  }

  #sizeDust() {
    if (!this.dust) return;
    this.dust.material.uniforms.uPixels.value = this.pipeline.internalSize[1] / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  applySettings(settings) {
    this.view.headBob = settings.headBob;
    this.view.fov = settings.fov;
    this.frameTime = Number(settings.frameLimit) > 0 ? 1000 / Number(settings.frameLimit) : 0;
    this.pipeline.setMotion(settings.effects);
    this.pipeline.setBrightness(settings.brightness);
    this.audio.setVolume(settings.volume);
    this.audio.setTrims(settings);
    this.hud.applySettings(settings);
    if (this.quality === settings.quality) return;
    this.quality = settings.quality;
    this.pipeline.setQuality(settings.quality);
    if (this.flashlight) {
      this.flashlight.setShadowSize(this.pipeline.quality.flashShadow);
      this.#buildDust();
      this.resize();
    }
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.pipeline.resize();
  }

  startLoop() {
    this.lastFrame = performance.now();
    this.pipeline.renderer.setAnimationLoop((now) => this.#frame(now));
  }

  // ---------- Maç ----------

  start(link, match, solo) {
    this.leave();
    this.audio.stopLoop('menu');
    this.session = new Session({ level: this.level, link, match, solo });
    this.session.onCorrection = (dx, dy, dz, snap) => this.view.correct(this.session.player, dx, dy, dz, snap);
    this.#bindSession();
    this.hud.show(true);
    if (!this.session.intro) this.#brief();
  }

  #brief() {
    const { fener, comel, kos } = this.input.settings.keys;
    this.hud.message(['{fener} fener, {comel} çömel, {kos} koş. Zil çalarsa saklan.', { fener: keyName(fener), comel: keyName(comel), kos: keyName(kos) }], 7);
  }

  /** Yeni ya da yeniden eşitlenen maç: görüntü, ses ve girdi baştan bağlanır. */
  #bindSession() {
    const { session } = this;
    session.drain();
    this.worldView.setWorld(session.world);
    this.worldView.setGoals(session.goals);
    this.cast.setSession(session);
    this.sound.setSession(session);
    this.input.reset(session.player.yaw);
    this.stage.setSession(session);
    this.view.reset(session.player);
    this.accumulator = 0;
    this.goneTime = 0;
    this.shock = 0;
  }

  /** Bağlantı geri geldi: aynı maç, taze durum. */
  resync(match) {
    this.session.resync(match);
    this.#bindSession();
  }

  leave() {
    if (!this.session) return;
    this.session.close();
    this.session = null;
    this.audio.stopAll();
    this.voice.gather();
    this.cast.hide();
    this.stage.setSession(null);
    this.worldView.setWorld(this.idleWorld);
    this.worldView.setGoals(NO_GOALS);
    this.pipeline.setMood();
    this.prologue.hide();
    this.hud.show(false);
  }

  setPaused(paused) {
    this.paused = paused;
    if (this.session) this.hud.show(!paused);
  }

  // ---------- Kare ----------

  #frame(now) {
    if (this.frameTime) {
      if (now < this.nextFrame - 1) return;
      this.nextFrame = Math.max(this.nextFrame + this.frameTime, now); // ekranın adımına yuvarlanan süre birikmesin
    }
    const elapsed = Math.max(0, now - this.lastFrame);
    this.lastFrame = now;
    const dt = Math.min(elapsed / 1000, MAX_FRAME);
    this.time += dt;
    this.pipeline.adapt(elapsed, this.frameTime);
    this.hud.frame(elapsed);

    if (this.session) this.#match(this.paused && this.session.solo ? 0 : dt);
    else {
      this.#menuCamera(dt);
      this.stage.update(dt, this.time);
      this.audio.loop('menu', SOUND.BEDS.cati, null, { gain: 0.5 });
      this.#draw(dt, IDLE, this.idleWorld.collision);
    }
    this.hud.debug({ pipeline: this.pipeline, session: this.session, time: this.time, zones: this.worldView.visible });
  }

  #match(dt) {
    const { session, input } = this;
    this.accumulator += dt;
    while (this.accumulator >= TICK_DT) {
      this.accumulator -= TICK_DT;
      this.view.beforeStep(session.player);
      session.tick(input.sample(this.tickInput));
      this.view.afterStep(session.player);
    }
    if (dt > 0) session.update(dt, this.accumulator / TICK_DT);
    for (const event of session.drain()) this.#event(event);
    this.stage.update(dt, this.time);
    this.prologue.update(dt, session.intro, session.solo);
    this.#handWheel(session.intro);

    const { player } = session;
    const watching = this.#watch(dt);
    if (watching) this.#watchCamera(watching.pose);
    else if (!this.stage.camera(dt, this.camera, this.view)) this.view.update(dt, this.accumulator / TICK_DT, session.intro ? { ...player, status: 'ok' } : player, input);

    const { steps, visions } = this.cast.update(dt, this.camera, { sanity: player.sanity, watching: watching?.id });
    this.shock = Math.max(0, this.shock - dt * 2.4);
    const threat = watching ? 0 : this.#threat();
    const calm = watching || session.intro;
    this.pipeline.setMood({
      sanity: calm ? 1 : player.sanity,
      threat,
      hurt: calm ? 0 : { hurt: 0.5, down: 1, dead: 1 }[player.status] ?? 0,
      hidden: Boolean(player.hidden) && !session.aboard,
      flash: this.shock,
    });
    const { x, y, z } = this.camera.position;
    this.sound.update(dt, {
      player: watching ? { ...player, sanity: 1, status: 'dead', hidden: null } : session.intro || session.aboard ? { ...player, status: 'ok', hidden: null } : player,
      steps,
      visions,
      camera: this.camera,
      ambience: this.stage.ambience ?? zoneAt(this.level, x, y, z)?.ambience,
      threat,
      power: session.goals.power,
    });
    this.#hearFriends(x, y, z);
    this.hud.update(session, dt, watching?.name ?? null, this.voice);
    this.#draw(dt, watching ? IDLE : this.stage.light(player), session.place.collision);
  }

  #hearFriends(x, y, z) {
    const { session, camera } = this;
    if (session.solo) return;
    const { status } = session.player;
    this.voice.update({
      listener: { x, y, z, yaw: camera.rotation.y, pitch: camera.rotation.x },
      ambience: this.stage.ambience ?? zoneAt(this.level, x, y, z)?.ambience,
      collision: session.place.collision,
      players: session.others,
      alone: !session.intro && (status === 'dead' || status === 'escaped'),
    });
  }

  #event(event) {
    const [type, data] = event;
    const { session, hud } = this;
    if (type === 'sync') return;
    if (type === 'chapter') {
      this.#turnPage();
      return;
    }
    this.sound.event(event);
    if (type === 'say') hud.message(data.text);
    else if (type === 'cue') this.#cue(data);
    else if (type === 'wake') this.#wake(data);
    else if (type === 'goals') {
      this.worldView.setGoals(data);
      this.onProgress();
    }
    else if (type === 'power') hud.message('Elektrik geldi. Arka merdivenin kilitleri açıldı.', 5);
    else if (type === 'item') this.#announceItem(data);
    else if (type === 'hide' && data.id === session.you) {
      hud.blink();
      const spot = data.spot && session.world.hideSpots.get(data.spot).def;
      this.input.confine(spot ? { yaw: spot.yaw, half: spot.type === 'koltuk' ? 2.3 : 1.15 } : null);
      if (!spot) this.input.crouch = false;
    } else if (type === 'strike' && data.id === session.you) {
      this.view.hit();
      this.shock = 0.7;
    } else if (type === 'entity' && data.type === 'bell') hud.message('Vizit zili. Başhekim turuna çıktı.', 5);
    else if (type === 'entity' && data.type === 'heard' && data.playerId === session.you) hud.heard();
    else if (type === 'status') this.#announceStatus(data);
    else if (type === 'left') {
      hud.message('Bir arkadaşın maçtan ayrıldı.');
      this.onProgress();
    }
    else if (type === 'end') this.onEnd(data);
  }

  /** Açılışın bölümü değişti: mekân, kamera ve sahnedekiler yeni yerine geçer. */
  #turnPage() {
    const { session, stage } = this;
    stage.follow();
    this.cast.setPlace(session.place.collision, stage.open);
    this.sound.setPlace();
    this.view.reset(session.player);
    const { ileri, geri, sol, sag, etkiles } = this.input.settings.keys;
    if (stage.chapter === null) this.#brief();
    else if (stage.chapter === 'ev') this.hud.message(['{yuru} ile yürü, {ac} ile kapıyı aç.', { yuru: [ileri, sol, geri, sag].map(keyName).join(' '), ac: keyName(etkiles) }], 6);
    this.onProgress();
  }

  /** Direksiyon oyuncuya geçince tuşlar söylenir. */
  #handWheel(intro) {
    const driving = intro?.driving ?? false;
    if (driving === this.driving) return;
    this.driving = driving;
    if (!driving) return;
    const { ileri, geri, sol, sag } = this.input.settings.keys;
    this.hud.message(['Direksiyon sende: {gaz} gaz, {fren} fren, {sol} ve {sag} dönüş.', { gaz: keyName(ileri), fren: keyName(geri), sol: keyName(sol), sag: keyName(sag) }], 6);
  }

  #cue({ cue, text }) {
    if (cue === 'kacis') this.hud.message('Arabaya koş! Kapının önünde bekliyor.', 5);
    else if (cue === 'radyo') this.hud.radio(text);
  }

  /** Yere serilen ya da ölen, yeniden ayakta: kararıp başka yerde açılır. */
  #wake({ id, bed }) {
    const { session, hud } = this;
    if (id !== session.you) {
      if (!bed) hud.message(['{ad} holde uyandı.', { ad: session.players.get(id)?.name }], 4);
      return;
    }
    hud.wake();
    this.goneTime = 0;
    this.watchIndex = 0;
    this.input.crouch = false;
    this.view.reset(session.player);
    if (!bed) hud.message('Holde uyandın. Nasıl geldiğini hatırlamıyorsun.', 5);
  }

  #announceItem({ by, kind, name }) {
    const mine = by === this.session.you;
    if (!mine && (kind === 'battery' || kind === 'pills')) return; // kişisel eşya
    this.hud.message(mine ? name : ['{ad}: {esya}', { ad: this.session.players.get(by)?.name, esya: [name] }]);
  }

  #announceStatus({ id, status }) {
    const { session, hud } = this;
    const name = session.players.get(id)?.name;
    if (id === session.you) {
      if (status === 'hurt') hud.message('Yaralandın. Hap iç ya da bir süre saklan, yaran kapanır.', 5);
      return;
    }
    const text = { down: '{ad} yere düştü. Yanına gidip kaldır.', dead: '{ad} öldü.', escaped: '{ad} dışarı çıktı.' }[status];
    if (text) hud.message([text, { ad: name }], 4);
  }

  /** Öldükten ya da kaçtıktan sonra izlenen arkadaş. */
  #watch(dt) {
    const { session } = this;
    const { status } = session.player;
    if (session.intro || (status !== 'dead' && status !== 'escaped')) return null;
    this.goneTime += dt;
    if (status === 'dead' && this.goneTime < DEATH_VIEW) return null;
    const alive = session.others.filter((p) => p.pose && p.status !== 'dead' && p.status !== 'escaped');
    return alive.length > 0 ? alive[this.watchIndex % alive.length] : null;
  }

  #watchCamera({ x, y, z, yaw, pitch, crouched }) {
    this.camera.position.set(x, y + (crouched ? 0.86 : 1.62), z);
    this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  /** Müziğin ve görüntünün gerginliği: 0 sakin, 1 kovalanıyorsun. */
  #threat() {
    const { entity, player, you } = this.session;
    if (entity.mode === 'dormant') return 0;
    if (entity.targetId === you && (entity.mode === 'hunt' || entity.mode === 'attack')) return 1;
    const storeys = Math.abs(entity.y - player.y) / 4;
    const distance = Math.hypot(entity.x - player.x, entity.z - player.z) + storeys * 9;
    return Math.max(0, 1 - distance / 16) * (entity.mode === 'hunt' ? 0.85 : 0.6);
  }

  /** @param {string} name açılan pano */
  lookAt(name) {
    this.menuView = VIEWS[name] ?? VIEWS.play;
    if (REDUCED.matches) this.menuPose = [...this.menuView];
  }

  /** Hedef köşeye süzülür, orada ağır ağır salınır. */
  #menuCamera(dt = 0) {
    const t = this.time;
    const ease = 1 - Math.exp(-dt * 2.6);
    this.menuPose.forEach((value, i) => { this.menuPose[i] += (this.menuView[i] - value) * ease; });
    const [x, y, z, yaw, pitch] = this.menuPose;
    this.camera.position.set(x + Math.sin(t * 0.07) * 0.12, y + Math.sin(t * 0.11) * 0.04, z);
    this.camera.rotation.set(pitch + Math.sin(t * 0.09) * 0.012, yaw + Math.sin(t * 0.06) * 0.035, 0, 'YXZ');
    if (this.camera.fov !== MENU_FOV) {
      this.camera.fov = MENU_FOV;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  #draw(dt, player, collision) {
    this.worldView.refreshMoon(this.pipeline.renderer, this.scene);
    this.worldView.update(this.time, dt, this.camera);
    const headlight = this.stage.headlight;
    if (headlight) this.flashlight.drive(headlight);
    else this.flashlight.update(dt, this.time, this.camera, player, collision);
    this.pipeline.render(this.scene, this.camera, {
      time: this.time, moon: this.worldView.moon, flashlight: this.flashlight, air: this.worldView.sky.air,
    });
  }
}
