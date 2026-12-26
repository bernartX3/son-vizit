// Bir maçın otoritesi. Çok oyunculuda sunucuda, tek başına oynarken tarayıcıda
// çalışır: zamanlayıcısı ve ağı yoktur, dışarıdan `tick` ile sürülür.

import { FLASHLIGHT, MAX_PILLS, PLAYER, TICK_DT } from '../constants.js';
import { Intro } from '../intro/Intro.js';
import { NOBODY } from '../intro/Journey.js';
import { Outro } from '../intro/Outro.js';
import { BUTTON, createPlayer, STATUS, stepPlayer } from '../player.js';
import { LOUD } from '../voice.js';
import { addItem, createWorld, findTarget, setDoor, settleDoors } from '../world.js';
import { Entity } from './entity.js';
import { ITEM_NAMES, Objectives, placeItems, SLOTS, WORK_SECONDS } from './objectives.js';
import { groupLamps, isLit, sanityRate, zoneAt } from './sanity.js';

export const ROOM_DT = 1 / 20;
export const MAX_PLAYERS = 4;

const TICKS_PER_STEP = Math.round(ROOM_DT / TICK_DT);
const MAX_QUEUE = 40; // istemci en fazla bu kadar tik biriktirebilir
const BLEED_SECONDS = 75;
const REVIVE_SECONDS = 4;
const RETURNS = 2; // tek başına oynayanı Başhekim bu kadar kez öldürmez, yatağına geri yatırır
const MEND = { solo: 45, team: 80 }; // sn: yara bu kadar süre kovalanmadan durulunca kapanır
const BOARDING = { settle: 1.6, wait: 90, calls: [60, 30, 10] }; // sn: ilk binenden sonra ötekiler bu kadar beklenir
const FAREWELL = Object.freeze({ x: 0, y: 0, z: 1.25, yaw: Math.PI, mode: 'still', speed: 0, targetId: null }); // kapının ağzında durup bakar
const GENERATOR_FADE = 45; // bırakılan jeneratörün tamamen soğuma süresi
const WORK_NOISE = { generator: 26, kasa: 9, chain: 30 }; // m: çalışırken çıkan gürültü
// Takılacak parça kalmayınca ve cepte parça yokken söylenen.
const SLOT_TALK = {
  fusebox: ['Bütün sigortalar takılı.', 'Sigorta yok. Panodaki boş yuva: {n}'],
  pano: ['Üç film de ışığın önünde.', 'Film yok. Panodaki boş yer: {n}'],
  kunye: ['Vizit eksiksiz.', 'Künye yok. Boş duran kanca: {n}'],
};
const STRIDE = 0.78;
const STEP_NOISE = { crouch: 1.8, walk: 6, sprint: 13 };
const SPEECH_EVERY = 0.4; // kesintisiz konuşma bu aralıkla duyulur
const SPEECH = { near: 16, far: 32 }; // m: sınırı yeni geçen ses ve var gücüyle bağırış
const MUFFLED = 0.62; // dolabın kapağı, kapalı kapı kadar boğar

/** Kendi oyuncusunu düzeltmesi için istemciye tam duyarlıkla giden alanlar. */
export const OWN_FIELDS = [
  'x', 'y', 'z', 'vx', 'vy', 'vz', 'grounded', 'crouched', 'sprinting', 'eye', 'status', 'hidden',
  'stamina', 'exhausted', 'staminaRest', 'flashlightOn', 'battery', 'spares', 'stride', 'sanity', 'pills',
];

export class Room {
  /**
   * @param {object} options
   * @param {object} options.level
   * @param {import('../nav.js').NavGrid} options.nav
   * @param {() => number} options.random
   * @param {(target: string|null, type: string, data: object) => void} options.emit  target null: herkes
   */
  constructor({ level, nav, random, emit }) {
    this.level = level;
    this.random = random;
    this.emit = emit;
    this.world = createWorld(level);
    this.objectives = new Objectives(random);
    this.entity = new Entity({ level, collision: this.world.collision, nav, random });
    this.lamps = groupLamps(level);
    this.players = new Map();
    this.time = 0; // maçın süresi: açılış sayılmaz
    this.clock = 0; // yayının saati: açılışta da işler
    this.intro = null; // açılış ya da eve dönüş
    this.riders = null; // arabayla kurtulanlar
    this.boarding = null; // ilk binişin saati
    this.fled = false; // biri bahçeye çıktı
    this.outdoors = new Set(level.zones.filter((zone) => zone.outdoors).map((zone) => zone.id));
    this.result = null; // null | 'won' | 'lost'
    this.noiseLoop = 0;
    this.working = new Set(); // o an çevrilen/kesilen durakların türü
  }

  /**
   * Oyuncuları yerleştirir, eşyaları dağıtır.
   * @param {{intro?:boolean}} options intro: maçtan önce hikâyeli açılış oynanır
   */
  start(members, { intro = false } = {}) {
    this.solo = members.length === 1;
    this.returns = this.solo ? RETURNS : 0;
    members.forEach(({ id, name, color }, i) => {
      const spawn = this.level.spawns?.[i] ?? this.level.spawn;
      const body = Object.assign(createPlayer(spawn), { id, name, color, sanity: 1, pills: 0, zone: null });
      this.players.set(id, {
        body, queue: [], ack: 0, budget: MAX_QUEUE, buttons: 0, hold: null, bleed: 0, mend: 0, away: false, returning: false, lastStride: 0, speech: 0, speechWait: 0,
      });
    });
    for (const item of placeItems(this.level, this.random, members.length)) addItem(this.world, item);
    if (!intro) return;
    this.intro = new Intro({
      players: this.players, emit: this.emit, moveDoor: (id, open) => this.#moveDoor(id, open),
    });
  }

  get bodies() {
    return [...this.players.values()].map((p) => p.body);
  }

  // ---------- Oyuncu girdisi ----------

  /** @param {{s:number, i:number[][]}} packet s: ilk tikin sıra numarası, i: [moveX, moveZ, yaw, pitch, buttons] */
  input(id, packet) {
    const p = this.players.get(id);
    if (!p || !packet || !Number.isSafeInteger(packet.s) || !Array.isArray(packet.i)) return;
    if (p.returning && packet.s !== 1) return;
    p.returning = false;
    packet.i.slice(0, MAX_QUEUE).forEach((tick, k) => {
      const seq = packet.s + k;
      const last = p.queue.length > 0 ? p.queue.at(-1).seq : p.ack;
      if (seq <= last || !Array.isArray(tick)) return;
      const [moveX, moveZ, yaw, pitch, buttons] = tick;
      p.queue.push({ seq, moveX, moveZ, yaw, pitch, buttons: buttons & 0xff });
    });
    if (p.queue.length > MAX_QUEUE) p.queue.splice(0, p.queue.length - MAX_QUEUE);
  }

  /** @param {number} level konuşmanın gürlüğü (0-1); kısık ses hiç gürültü sayılmaz */
  speak(id, level) {
    const p = this.players.get(id);
    if (p && level >= LOUD) p.speech = Math.max(p.speech, level);
  }

  setAway(id, away) {
    const p = this.players.get(id);
    if (!p) return;
    p.away = away;
    p.queue.length = 0;
    p.hold = null;
    if (away) return;
    // Yeni bağlantı sıra numarasını 1'den sayar. Dönüş onayı yoldayken gelen eski, büyük
    // numaralar kabul edilirse yenilerin hepsi "eski" sayılır ve oyuncu donar.
    p.ack = 0;
    p.returning = true;
  }

  remove(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.body.hidden) this.#leaveHide(p.body);
    this.players.delete(id);
    this.intro?.remove(id);
    this.emit(null, 'left', { id });
  }

  // ---------- Zaman ----------

  /** ROOM_DT ilerletir. */
  tick() {
    if (this.result) return;
    this.clock += ROOM_DT;
    for (const p of this.players.values()) this.#runInputs(p);
    if (this.intro) {
      this.#runIntro();
      return;
    }
    this.time += ROOM_DT;
    settleDoors(this.world, this.bodies);
    for (const p of this.players.values()) this.#updateCondition(p);
    for (const p of this.players.values()) this.#voice(p);
    this.#runMachines();
    this.#stepEntity();
    this.#board();
    if (!this.intro) this.#checkEnd();
  }

  #runIntro() {
    settleDoors(this.world, this.bodies);
    this.intro.tick(ROOM_DT);
    for (const p of this.players.values()) {
      p.speech = 0; // burada kimse dinlemiyor
      p.lastStride = p.body.stride;
    }
    if (!this.intro.done) return;
    this.intro = null;
    if (this.riders) this.#end();
  }

  #runInputs(p) {
    // Bütçe: kimse gerçek zamandan hızlı oynayamaz, ama kısa ağ takılması telafi edilir.
    p.budget = Math.min(p.budget + TICKS_PER_STEP, MAX_QUEUE);
    while (p.queue.length > 0 && p.budget >= 1) {
      p.budget -= 1;
      const input = p.queue.shift();
      p.ack = input.seq;
      const pressed = input.buttons & ~p.buttons;
      p.buttons = input.buttons;
      if (this.intro && !this.intro.done) {
        this.intro.step(p, input, pressed);
        continue;
      }
      stepPlayer(p.body, input, TICK_DT, this.world.collision);
      this.#footsteps(p);
      if (pressed & BUTTON.PILL) this.#takePill(p.body);
      this.#interactions(p, (pressed & BUTTON.INTERACT) !== 0, (input.buttons & BUTTON.INTERACT) !== 0);
    }
  }

  #footsteps(p) {
    const { body } = p;
    if (body.impact > 5) this.#noise(body, 10, 'land');
    if (body.stride - p.lastStride < STRIDE) return;
    p.lastStride = body.stride;
    const gait = body.crouched ? 'crouch' : body.sprinting ? 'sprint' : 'walk';
    this.#noise(body, STEP_NOISE[gait], 'step');
  }

  #voice(p) {
    p.speechWait -= ROOM_DT;
    if (p.speech === 0 || p.speechWait > 0) return;
    const { id, hidden } = p.body;
    // Ses saklanılan yerin ağzından çıkar; gövdesi duvar sayılsa içeriden hiç duyulmazdı.
    const from = hidden ? { ...this.world.hideSpots.get(hidden).def.enter, id } : p.body;
    this.#noise(from, speechRadius(p.speech) * (hidden ? MUFFLED : 1), 'speech');
    p.speech = 0;
    p.speechWait = SPEECH_EVERY;
  }

  #noise({ x, y, z, id }, radius, kind) {
    if (this.outdoors.has(this.players.get(id)?.body.zone)) return; // bahçedeki ses içeri işlemez
    this.entity.hear({ x, y, z, radius, kind, playerId: id });
  }

  // ---------- Etkileşim ----------

  #interactions(p, pressed, held) {
    const { body } = p;
    if (body.status !== STATUS.OK && body.status !== STATUS.HURT) {
      p.hold = null;
      return;
    }
    if (pressed) {
      if (body.hidden) {
        this.#leaveHide(body);
        return;
      }
      const target = findTarget(this.world, body, this.bodies);
      if (target) this.#use(p, target);
      return;
    }
    if (!p.hold) return;
    if (!held) {
      p.hold = null;
      return;
    }
    const target = findTarget(this.world, body, this.bodies);
    if (target?.kind !== p.hold.kind || target.id !== p.hold.id) {
      p.hold = null;
      return;
    }
    this.#advanceHold(p);
  }

  #use(p, { kind, id, entity }) {
    const { body } = p;
    if (kind === 'item') this.#takeItem(body, entity);
    else if (kind === 'door') this.#useDoor(body, entity);
    else if (kind === 'hide') this.#enterHide(body, entity);
    else if (kind === 'station') this.#useStation(p, id, entity);
    else p.hold = { kind, id, progress: 0 };
  }

  #say(body, text) {
    this.emit(body.id, 'say', { text });
  }

  #takeItem(body, item) {
    const { kind, id } = item.def;
    if (kind === 'battery' && body.spares >= FLASHLIGHT.maxSpares) return this.#say(body, 'Daha fazla pil taşıyamazsın.');
    if (kind === 'pills' && body.pills >= MAX_PILLS) return this.#say(body, 'Daha fazla ilaç taşıyamazsın.');
    item.taken = true;
    if (kind === 'battery') body.spares += 1;
    else if (kind === 'pills') body.pills += 1;
    else this.objectives.take(kind);
    this.#noise(body, 3, 'item');
    this.emit(null, 'item', { id, kind, by: body.id, name: ITEM_NAMES[kind] });
    this.#objectivesChanged();
  }

  #useDoor(body, door) {
    const { id, lock, locked } = door.def;
    if (this.objectives.isLocked(door)) {
      if (!lock?.startsWith('key:') || !this.objectives.keys.has(lock)) {
        this.#noise(body, 4, 'door');
        this.emit(null, 'rattle', { id });
        this.#say(body, locked);
        return;
      }
      this.emit(null, 'unlock', { id });
    }
    door.locked = false;
    this.#moveDoor(id, !door.open, body);
  }

  #moveDoor(id, open, body = null) {
    if (!setDoor(this.world, id, open, [...this.bodies, this.#entityBody()])) {
      if (body) this.#say(body, 'Kapının önünde biri var.');
      return;
    }
    if (body) this.#noise(body, body.crouched ? 4 : 8, 'door');
    this.emit(null, 'door', { id, open });
  }

  /** Kapı yaratığın üstüne kapanmasın diye onun kapladığı yer. */
  #entityBody() {
    const { x, y, z } = this.entity.snapshot();
    return { x, y, z, crouched: false, hidden: null };
  }

  #useStation(p, id, station) {
    const { body } = p;
    const goals = this.objectives;
    const { type } = station.def;
    if (type in SLOTS) this.#fillSlot(body, id, type);
    else if (type === 'generator') {
      if (goals.power) return this.#say(body, 'Jeneratör çalışıyor.');
      if (!goals.isFull('fusebox')) {
        this.emit(null, 'crank-fail', { id });
        this.#noise(body, 12, 'generator');
        return this.#say(body, 'Marş basıyor ama tutmuyor. Önce panoya sigorta gerek.');
      }
      p.hold = { kind: 'station', id, type, progress: goals.generator };
    } else if (type === 'kasa') {
      if (goals.keys.has('key:bati')) return this.#say(body, 'Kasa boş.');
      if (!goals.isFull('pano')) return this.#say(body, 'Üç haneli bir şifre istiyor. Başhekim onu filmlere yazmış olmalı.');
      p.hold = { kind: 'station', id, type, progress: goals.kasa };
    } else if (type === 'chain') {
      if (goals.chainCut) return this.#say(body, 'Zincir kesildi.');
      if (!goals.cutter) return this.#say(body, 'Bu zinciri elle açamazsın. Demir makası gerek.');
      p.hold = { kind: 'station', id, type, progress: goals.chain };
    }
  }

  /** Sigorta, film ya da künye: her basışta biri yerine girer. */
  #fillSlot(body, id, type) {
    const goals = this.objectives;
    const { placed, needed } = SLOTS[type];
    const [full, empty] = SLOT_TALK[type];
    if (goals.isFull(type)) return this.#say(body, full);
    if (type === 'pano' && !goals.power) return this.#say(body, 'Pano karanlık.');
    if (!goals.insert(type)) return this.#say(body, [empty, { n: needed - goals[placed] }]);
    this.#noise(body, 6, 'item');
    this.emit(null, 'slot', { id, type, count: goals[placed] });
    if (type === 'kunye' && goals.isFull(type)) {
      // Son künyeyle panonun arkasındaki çekmece kayar: makas oradadır.
      goals.take('cutter');
      this.#noise(body, 14, 'item');
      this.emit(null, 'cutter', { id, by: body.id });
      this.#wakeDead();
    }
    this.#objectivesChanged();
  }

  #advanceHold(p) {
    const { hold, body } = p;
    const goals = this.objectives;
    if (hold.kind === 'friend') {
      hold.progress += TICK_DT / REVIVE_SECONDS;
      if (hold.progress < 1) return;
      p.hold = null;
      const friend = this.players.get(hold.id)?.body;
      if (friend) {
        friend.sanity = Math.max(friend.sanity, 0.3);
        this.#setStatus(friend, STATUS.HURT);
      }
      return;
    }
    goals[hold.type] = Math.min(1, goals[hold.type] + TICK_DT / WORK_SECONDS[hold.type]);
    hold.progress = goals[hold.type];
    if (hold.progress < 1) return;
    if (hold.type === 'generator') {
      goals.power = true;
      this.emit(null, 'power', {});
      this.#wakeDead();
      this.#noise(body, 40, 'generator');
    } else if (hold.type === 'kasa') {
      goals.take('key:bati');
      this.#noise(body, 12, 'door');
      this.emit(null, 'safe', { id: hold.id, by: body.id });
      this.#wakeDead();
    } else {
      goals.chainCut = true;
      this.emit(null, 'chain-cut', {});
      this.#wakeDead(); // kaçışı kimse kaçırmasın
      for (const door of this.world.doors.values()) {
        if (door.def.lock !== 'chain') continue;
        door.locked = false;
        this.#moveDoor(door.def.id, true);
      }
    }
    for (const other of this.players.values()) if (other.hold?.id === hold.id) other.hold = null;
    this.#objectivesChanged();
  }

  #objectivesChanged() {
    this.emit(null, 'goals', this.objectives.serialize());
  }

  #enterHide(body, spot) {
    if (spot.user !== null) return;
    spot.user = body.id;
    const { inside, eye, id } = spot.def;
    Object.assign(body, { x: inside.x, y: inside.y, z: inside.z, vx: 0, vy: 0, vz: 0, eye, hidden: id });
    if (spot.def.type !== 'koltuk') this.#noise(body, 3, 'door');
    this.emit(null, 'hide', { id: body.id, spot: id });
  }

  #leaveHide(body) {
    const spot = this.world.hideSpots.get(body.hidden);
    spot.user = null;
    const { enter } = spot.def;
    Object.assign(body, { x: enter.x, y: enter.y, z: enter.z, hidden: null, grounded: true, eye: PLAYER.crouchEye });
    this.emit(null, 'hide', { id: body.id, spot: null });
  }

  #takePill(body) {
    if (body.pills === 0 || (body.status !== STATUS.OK && body.status !== STATUS.HURT)) return;
    if (body.sanity > 0.95 && body.status === STATUS.OK) return;
    body.pills -= 1;
    body.sanity = Math.min(1, body.sanity + 0.5);
    this.emit(null, 'pill', { id: body.id });
    if (body.status === STATUS.HURT) this.#setStatus(body, STATUS.OK);
  }

  // ---------- Bedenin hali ----------

  #updateCondition(p) {
    const { body } = p;
    if (body.status === STATUS.DOWN) {
      const helped = [...this.players.values()].some((o) => o.hold?.kind === 'friend' && o.hold.id === body.id);
      if (!helped) p.bleed -= ROOM_DT;
      if (p.bleed <= 0) this.#setStatus(body, STATUS.DEAD);
      return;
    }
    if (body.status !== STATUS.OK && body.status !== STATUS.HURT) return;
    this.#mend(p);
    const zone = zoneAt(this.level, body.x, body.y, body.z);
    body.zone = zone?.id ?? null;
    let friendNear = false;
    for (const other of this.players.values()) {
      const o = other.body;
      if (o === body || (o.status !== STATUS.OK && o.status !== STATUS.HURT)) continue;
      if (Math.abs(o.y - body.y) < 2 && Math.hypot(o.x - body.x, o.z - body.z) < 7) friendNear = true;
    }
    const rate = sanityRate({
      lit: isLit(this.lamps, body.zone, this.objectives.power, body),
      flashlightOn: body.flashlightOn,
      ambience: zone?.ambience,
      friendNear,
      solo: this.solo,
      hidden: body.hidden !== null,
      menace: this.#menace(body),
      status: body.status,
    });
    body.sanity = Math.min(1, Math.max(0, body.sanity + rate * ROOM_DT));
  }

  #menace(body) {
    const e = this.entity.snapshot();
    if (e.mode === 'dormant' || Math.abs(e.y - body.y) > 2.5) return 0;
    const distance = Math.hypot(e.x - body.x, e.z - body.z);
    if (distance > 11) return 0;
    const chased = e.targetId === body.id && (e.mode === 'hunt' || e.mode === 'attack');
    return (1 - distance / 11) * (chased ? 1 : 0.6);
  }

  /** Yara, sakin kalınca kapanır: uzun gecede tek darbe maçın sonuna dek sürmesin. */
  #mend(p) {
    const { body } = p;
    if (body.status !== STATUS.HURT) return;
    p.mend = this.#menace(body) > 0.3 ? 0 : p.mend + ROOM_DT;
    if (p.mend >= (this.solo ? MEND.solo : MEND.team)) this.#setStatus(body, STATUS.OK);
  }

  #putToBed(body) {
    this.returns -= 1;
    const bed = this.level.hideSpots.find((spot) => spot.id === 'exam-bed')?.enter ?? this.level.spawn;
    Object.assign(body, { x: bed.x, y: bed.y, z: bed.z, vx: 0, vy: 0, vz: 0, sanity: 0.5, stamina: 1 });
    this.players.get(body.id).mend = 0;
    this.emit(null, 'wake', { id: body.id, bed: true });
    this.#say(body, this.returns > 0 ? 'Başhekim seni yatağına geri yatırdı.' : 'Başhekim seni yine yatağına yatırdı. Bir daha uyandırmayacak.');
  }

  /** Büyük bir görev bitince ölenler holde uyanır: kimse gecenin kalanını seyrederek geçirmesin. */
  #wakeDead() {
    this.bodies.forEach((body, i) => {
      if (body.status !== STATUS.DEAD) return;
      const { x, y, z, yaw } = this.level.spawns?.[i] ?? this.level.spawn;
      Object.assign(body, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, sanity: 0.6, stamina: 1, hidden: null, crouched: false });
      this.#setStatus(body, STATUS.HURT);
      this.emit(null, 'wake', { id: body.id });
    });
  }

  #setStatus(body, status) {
    if (body.status === status) return;
    body.status = status;
    const p = this.players.get(body.id);
    p.hold = null;
    p.mend = 0;
    if (status === STATUS.DOWN) p.bleed = BLEED_SECONDS;
    this.emit(null, 'status', { id: body.id, status });
  }

  #hurt(id) {
    const body = this.players.get(id)?.body;
    if (!body || (body.status !== STATUS.OK && body.status !== STATUS.HURT)) return;
    if (body.hidden) this.#leaveHide(body);
    body.sanity = Math.max(0, body.sanity - 0.18);
    this.emit(null, 'strike', { id });
    if (body.status === STATUS.OK) return this.#setStatus(body, STATUS.HURT);
    if (this.returns > 0) return this.#putToBed(body);
    // Kaldıracak kimse yoksa yere serilmek uzatmadan ölümdür.
    const helper = this.bodies.some((b) => b !== body && (b.status === STATUS.OK || b.status === STATUS.HURT));
    this.#setStatus(body, helper ? STATUS.DOWN : STATUS.DEAD);
  }

  // ---------- Yaratık ----------

  #runMachines() {
    const goals = this.objectives;
    const busy = new Set([...this.players.values()].map((p) => p.hold?.type).filter(Boolean));
    for (const type of new Set([...busy, ...this.working])) {
      if (busy.has(type) !== this.working.has(type)) this.emit(null, 'work', { type, on: busy.has(type) });
    }
    this.working = busy;
    if (!goals.power && !busy.has('generator')) goals.generator = Math.max(0, goals.generator - ROOM_DT / GENERATOR_FADE);
    this.noiseLoop -= ROOM_DT;
    if (this.noiseLoop > 0) return;
    this.noiseLoop = 0.5;
    for (const { hold, body } of this.players.values()) {
      if (hold?.type) this.#noise(body, WORK_NOISE[hold.type], hold.type);
    }
  }

  #stepEntity() {
    const players = [];
    for (const { body, away } of this.players.values()) {
      if (away || this.#isOut(body)) continue;
      players.push({
        id: body.id,
        x: body.x,
        y: body.y,
        z: body.z,
        yaw: body.yaw,
        pitch: body.pitch,
        eye: body.eye,
        crouched: body.crouched,
        sprinting: body.sprinting,
        speed: Math.hypot(body.vx, body.vz),
        flashlightOn: body.flashlightOn,
        hidden: body.hidden,
        status: body.status,
        sanity: body.sanity,
      });
    }
    const doors = new Map();
    for (const [id, door] of this.world.doors) {
      doors.set(id, { def: door.def, open: door.open, locked: this.objectives.isLocked(door) });
    }
    const events = this.entity.step(ROOM_DT, {
      time: this.time, stage: this.objectives.stage, power: this.objectives.power, doors, players,
    });
    for (const event of events) this.#applyEntityEvent(event);
  }

  #applyEntityEvent(event) {
    if (event.type === 'door') {
      const door = this.world.doors.get(event.id);
      if (door && !this.objectives.isLocked(door)) this.#moveDoor(event.id, event.open);
      return;
    }
    if (event.type === 'attack') this.#hurt(event.playerId);
    if (event.type === 'drag-out') {
      const body = this.players.get(event.playerId)?.body;
      if (body?.hidden) this.#leaveHide(body);
    }
    this.emit(event.type === 'heard' ? event.playerId : null, 'entity', event);
  }

  // ---------- Kaçış ----------

  /** Bahçede ya da arabada: yaratık oraya gelmez. */
  #isOut({ zone, hidden }) {
    return this.outdoors.has(zone) || (hidden !== null && this.world.hideSpots.get(hidden).def.type === 'koltuk');
  }

  /** Ayaktaki herkes binince araba kalkar; geride kalan sonsuza kadar beklenmez. */
  #board() {
    if (!this.objectives.chainCut) return;
    const all = [...this.players.values()];
    const standing = all.filter(({ body, away }) => !away && (body.status === STATUS.OK || body.status === STATUS.HURT));
    if (!this.fled && standing.some(({ body }) => this.#isOut(body))) {
      this.fled = true;
      this.emit(null, 'cue', { cue: 'kacis' });
    }
    const aboard = all.map((p) => p.body).filter(({ hidden }) => hidden && this.world.hideSpots.get(hidden).def.type === 'koltuk');
    if (aboard.length === 0) {
      this.boarding = null;
      return;
    }
    this.boarding ??= { at: this.time, calls: [...BOARDING.calls] };
    const waited = this.time - this.boarding.at;
    const absent = all.map((p) => p.body).filter((body) => !aboard.includes(body) && body.status !== STATUS.DEAD);
    const missing = absent.some((body) => body.status === STATUS.DOWN) || standing.some(({ body }) => !aboard.includes(body));
    if (missing && BOARDING.wait - waited <= this.boarding.calls[0]) {
      const left = this.boarding.calls.shift();
      for (const body of absent) this.#say(body, ['Araba {n} saniye sonra kalkıyor.', { n: left }]);
    }
    if (waited < BOARDING.settle || (missing && waited < BOARDING.wait)) return;
    this.#depart(aboard);
  }

  #depart(aboard) {
    this.riders = new Set(aboard.map((body) => body.id));
    for (const type of this.working) this.emit(null, 'work', { type, on: false });
    // Direksiyona oturan sürer: koltuk sırası dönüş yolunda da korunur.
    const riders = [...aboard].sort((a, b) => a.hidden.localeCompare(b.hidden)).map((body) => body.id);
    for (const p of this.players.values()) {
      const { body } = p;
      if (body.hidden) this.world.hideSpots.get(body.hidden).user = null;
      p.hold = null;
      const left = body.status === STATUS.DEAD ? STATUS.DEAD : STATUS.DOWN;
      Object.assign(body, { hidden: null, sanity: 1, stamina: 1, flashlightOn: false, status: this.riders.has(body.id) ? STATUS.OK : left });
    }
    this.intro = new Outro({
      players: this.players, emit: this.emit, riders,
      tale: { away: this.bodies.filter((body) => !this.riders.has(body.id)).map((body) => body.name), total: this.players.size, seconds: Math.round(this.time) },
    });
  }

  /** Kimse içeride kalmayınca Başhekim kapının ağzında belirir; dışarı adım atmaz. */
  #farewell() {
    const standing = this.bodies.filter((body) => body.status === STATUS.OK || body.status === STATUS.HURT);
    if (!this.fled || standing.length === 0 || !standing.every((body) => this.#isOut(body))) return null;
    return standing.every(({ x, z }) => Math.hypot(x - FAREWELL.x, z - FAREWELL.z) > 11) ? FAREWELL : NOBODY;
  }

  // ---------- Bitiş ----------

  #checkEnd() {
    const statuses = this.bodies.map((b) => b.status);
    if (statuses.length === 0) return;
    if (statuses.some((s) => s === STATUS.OK || s === STATUS.HURT)) return;
    this.#end();
  }

  #end() {
    this.result = this.riders ? 'won' : 'lost';
    for (const body of this.bodies) if (this.riders?.has(body.id)) body.status = STATUS.ESCAPED;
    this.emit(null, 'end', {
      result: this.result,
      seconds: Math.round(this.time),
      players: this.bodies.map(({ id, name, status }) => ({ id, name, status })),
    });
  }

  // ---------- Yayın ----------

  /** Katılana ya da yeniden bağlanana verilen tam durum. */
  fullState() {
    return {
      time: this.clock,
      intro: this.intro?.snapshot() ?? null,
      players: this.bodies.map(({ id, name, color, status, hidden, x, y, z, yaw }) => ({ id, name, color, status, hidden, x, y, z, yaw })),
      doors: [...this.world.doors].filter(([, d]) => d.open).map(([id]) => id),
      items: [...this.world.items.values()].filter((i) => !i.taken).map((i) => i.def),
      goals: this.objectives.serialize(),
    };
  }

  snapshotFor(id) {
    const own = this.players.get(id);
    const e = this.intro ? this.intro.figure : this.#farewell() ?? this.entity.snapshot();
    return {
      t: this.clock,
      i: this.intro?.snapshot() ?? null,
      a: own.ack,
      me: OWN_FIELDS.map((key) => own.body[key]),
      h: own.hold ? [own.hold.kind, own.hold.type ?? '', round(own.hold.progress)] : null,
      b: own.body.status === STATUS.DOWN ? round(own.bleed) : 0,
      p: [...this.players.values()].filter((p) => p !== own).map(({ body, away }) => [
        body.id, round(body.x), round(body.y), round(body.z), round(body.yaw), round(body.pitch),
        round(Math.hypot(body.vx, body.vz)), round(body.stride),
        (body.crouched ? 1 : 0) | (body.sprinting ? 2 : 0) | (body.flashlightOn ? 4 : 0) | (body.hidden ? 8 : 0) | (away ? 16 : 0),
      ]),
      e: [round(e.x), round(e.y), round(e.z), round(e.yaw), e.mode, round(e.speed), e.targetId ?? null],
    };
  }
}

/** Yüksek sesin açık havadaki erimi; duvar ve kat `listen` içinde düşülür. */
export function speechRadius(level) {
  if (level < LOUD) return 0;
  return SPEECH.near + (SPEECH.far - SPEECH.near) * Math.min(1, (level - LOUD) / (1 - LOUD));
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}
