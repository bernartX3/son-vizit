import { CAR as TOP, carPoint, SEATS } from '../../../shared/intro/car.js';
import { CREEK, GATE } from '../../../shared/intro/land.js';
import { ENTRANCE } from '../../../shared/intro/roadLevel.js';
import { PARKED } from '../net/Session.js';
import { SCARES, SOUND, STEPS } from './names.js';

const PROP_SURFACE = {
  bed: 'metal', cart: 'metal', tub: 'metal', generator: 'metal', boiler: 'metal',
  railing: 'metal', wall: 'plaster', rubble: 'plaster',
};
const PICKUP = { battery: SOUND.BATTERY, pills: SOUND.PICKUP, fuse: SOUND.PICKUP, film: SOUND.PICKUP, tag: SOUND.KEY };
const SLOT_SOUND = { fusebox: SOUND.FUSE, pano: SOUND.FLASHLIGHT, kunye: SOUND.KEY };
// Süren işin sesi: [ses, en az ara, araya eklenen rastgele pay, hız]
const WORK = { generator: [SOUND.CRANK, 1.08, 0.45, 1], chain: [SOUND.CHAIN_CUT, 0.66, 0.2, 1], kasa: [SOUND.BOLT, 0.5, 0.4, 1.6] };
const { ENTITY } = SOUND;
const STEEL = new Set(['chain', 'power', 'key:bodrum']);

export class SoundDirector {
  constructor(audio) {
    this.audio = audio;
    this.state = { listener: {} };
  }

  setSession(session) {
    this.audio.stopAll();
    this.session = session;
    this.audio.setCollision(session.place.collision);
    this.motor = 0;
    this.flashlightOn = false;
    this.battery = session.player.battery;
    this.mode = null;
    this.voiceIn = 1.6;
    this.quiet = 0;
    this.speaking = null;
    this.engine = session.goals.power ? 1 : 0;
    this.stations = {};
    this.jobs = {};
    for (const { def, box } of session.world.stations.values()) {
      this.stations[def.type] = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z: (box.z0 + box.z1) / 2 };
    }
  }

  /** Açılışın bölümü değişti: ses artık öteki mekânda yayılır. */
  setPlace() {
    this.audio.setCollision(this.session.place.collision);
  }

  /** Açılışın ipuçları: araba, bahçe kapısı ve holdeki kilitlenme. */
  #cue({ cue, seat, force, song }) {
    const { audio, session } = this;
    const door = { x: 0, y: 1.2, z: -0.2 };
    const ward = { x: -4, y: 5.2, z: -12.3 };
    const play = (sound, at, gain = 1, rate = 1) => audio.play(sound, at, { gain, rate });
    const cues = {
      'far-bell': () => play(SOUND.BELL, null, 0.32, 0.92),
      'car-door': () => play(SOUND.CAR.DOOR, seat === session.intro?.seat ? null : carPoint(session.intro.pose, SEATS[seat])),
      bump: () => play(SOUND.CAR.BUMP, null, 0.35 + 0.6 * force),
      dark: () => { play(SOUND.FUSE, null, 0.8, 0.7); play(SCARES, null, 0.5); },
      light: () => play(SOUND.FUSE, null, 0.55, 0.9),
      gate: () => play(SOUND.GATE, { x: 0, y: 1.4, z: GATE.z }),
      entrance: () => play(SOUND.DOORS.wood.open, { x: 0, y: 1.2, z: ENTRANCE.z }, 1.2, 0.8),
      slam: () => { play(SOUND.DOORS.metal.close, door, 1.7, 0.78); play(SOUND.BOLT, door, 1.2); },
      chain: () => play(SOUND.CHAIN_CUT, door, 1.2),
      'chain-lock': () => { play(SOUND.KEY, door, 1.2); play(SOUND.BOLT, door, 1.3, 1.1); },
      seen: () => { play(SCARES, null, 0.8); play(ENTITY.LOST, { x: 0, y: 1.6, z: -0.8 }); },
      kacis: () => { play('far_thunder', null, 1.1); play(SOUND.BELL, { x: 0, y: 2, z: -3 }, 1.5, 0.94); },
      mars: () => play(SOUND.CAR.START, null, 0.95),
      farlar: () => play(SOUND.FLASHLIGHT, null, 0.6, 0.8),
      'seen-gate': () => { play(SCARES, null, 0.85); play(ENTITY.LOST, { x: 0, y: 1.6, z: GATE.z - 8 }, 0.8); },
      geri: () => play(SOUND.CAR.BUMP, null, 0.5),
      radyo: () => (song ? play(SOUND.LULLABY, null, 0.32, 0.97) : play(SOUND.RADIO, null, 0.5)),
      ninni: () => play(SOUND.LULLABY, null, 0.75),
      yatak: () => play(SOUND.BEDDING, null, 0.8),
      'ward-lock': () => { play(SOUND.KEY, ward, 1.6); play(SOUND.BOLT, ward, 1.6); },
    };
    cues[cue]?.();
  }

  /** Motor: marş kesimin başında, sonra hıza göre yükselen döngü. */
  #car(dt) {
    const { audio, session: { intro } } = this;
    const { CAR } = SOUND;
    const leaving = intro?.chapter === 'kalkis';
    const running = Boolean(intro?.route) || (leaving && !intro.state.d && intro.t > 1);
    if (!running) {
      if (this.motor > 0) {
        audio.stopLoop('motor');
        audio.stopLoop('yol');
        if (intro?.chapter === 'bahce' || intro?.chapter === 'gece') audio.play(CAR.STOP, null, { gain: 0.6 });
        this.motor = 0;
      }
      return;
    }
    const setting = intro.chapter === 'yol' && intro.state.s === 0;
    if (this.motor === 0 && setting && intro.t < 2) audio.play(CAR.START, null, { gain: 0.9 });
    this.motor += dt;
    const late = setting ? Math.min(1, Math.max(0, intro.t - 1.7) / 1.2) : 1;
    const pace = Math.min(1, Math.abs(intro.shown.speed) / TOP.topSpeed);
    // Vites: devir hızla yükselir, geçişte düşer.
    const gear = pace < 0.42 ? pace / 0.42 : 0.35 + ((pace - 0.42) / 0.58) * 0.65;
    this.rev = (this.rev ?? 0) + (gear - (this.rev ?? 0)) * (1 - Math.exp(-3.5 * dt));
    audio.loop('motor', CAR.RUN, null, { gain: 0.001 + late * (0.36 + 0.3 * this.rev), rate: 0.86 + 0.62 * this.rev });
    // Köprüde çakılın yerini boş döşemenin gümbürtüsü alır.
    const bridge = Math.abs(intro.shown.z - GATE.z - CREEK.d) < 7;
    if (bridge !== this.bridge && this.bridge !== undefined) audio.play(CAR.BUMP, null, { gain: 0.5, rate: 0.8 });
    this.bridge = bridge;
    audio.loop('yol', CAR.ROAD, null, { gain: 0.001 + (bridge ? 0.95 : 0.62) * pace ** 1.3, rate: (bridge ? 0.5 : 0.75) + 0.45 * pace });
  }

  #door(type, { id, open }) {
    const { closedBox: b, def } = this.session.holding(id).doors.get(id);
    const point = { x: (b.x0 + b.x1) / 2, y: b.y0 + 1.1, z: (b.z0 + b.z1) / 2 };
    if (type === 'unlock') {
      this.audio.play(SOUND.KEY, point);
      this.audio.play(SOUND.BOLT, point);
      return;
    }
    const metal = def.material ? def.material === 'metal' : STEEL.has(def.lock);
    const set = metal ? SOUND.DOORS.metal : SOUND.DOORS.wood;
    this.audio.play(type === 'rattle' ? set.locked : open ? set.open : set.close, point);
  }

  #who(id) {
    if (id === this.session.you) return null;
    const pose = this.session.players.get(id)?.pose;
    return pose ? { x: pose.x, y: pose.y + 1.1, z: pose.z } : undefined;
  }

  // Motorun sürekli sesi, marşın kuyruğu sönerken belirir.
  #generator(dt) {
    if (!this.engine) return;
    this.engine = Math.min(1, this.engine + dt / 4.2);
    const rise = Math.max(0, (this.engine - 0.4) / 0.6);
    this.audio.loop('jenerator', SOUND.GENERATOR_RUN, this.stations.generator,
      { gain: 0.001 + 0.85 * rise * rise, rate: 0.9 + 0.1 * rise });
  }

  surfaceAt({ x, y, z }) {
    const { box } = this.session.place.collision.raycast(x, y + 0.3, z, 0, -1, 0, 0.8);
    const material = box?.material;
    return Object.hasOwn(STEPS, material) ? material : PROP_SURFACE[material] ?? 'wood';
  }

  event([type, data]) {
    const { audio, session, stations } = this;
    if (type === 'cue') {
      this.#cue(data);
      return;
    }
    if (type === 'step') {
      const { pose, id } = data;
      const gait = pose.crouched ? 'crouch' : pose.sprinting ? 'sprint' : 'walk';
      audio.footstep(this.surfaceAt(pose), pose, { gait, self: id === session.you });
    } else if (type === 'land') {
      audio.footstep(this.surfaceAt(data.pose), null, { gait: 'sprint', self: true });
    } else if (type === 'door' || type === 'rattle' || type === 'unlock') {
      this.#door(type, data);
    } else if (type === 'item') {
      audio.play(data.kind.startsWith('key:') ? SOUND.KEY : PICKUP[data.kind], this.#who(data.by), { gain: 0.7 });
    } else if (type === 'slot') {
      audio.play(SLOT_SOUND[data.type], stations[data.type]);
    } else if (type === 'safe' || type === 'cutter') {
      if (type === 'safe') this.jobs.kasa = null;
      audio.play(SOUND.DOORS.metal.open, stations[type === 'safe' ? 'kasa' : 'kunye']);
      audio.play(SOUND.KEY, this.#who(data.by), { gain: 0.8 });
    } else if (type === 'crank-fail') {
      audio.play(SOUND.GENERATOR_FAIL, stations.generator);
    } else if (type === 'work') {
      this.jobs[data.type] = data.on ? 0 : null;
    } else if (type === 'power') {
      this.jobs.generator = null;
      audio.play(SOUND.IGNITION, stations.generator);
      audio.play(SOUND.POWER, null, { gain: 0.8 });
      this.engine = 0.01;
      this.#generator(0);
    } else if (type === 'chain-cut') {
      this.jobs.chain = null;
      audio.play(SOUND.CHAIN_BREAK, stations.chain);
    } else if (type === 'pill') {
      audio.play(SOUND.PILLS, this.#who(data.id));
    } else if (type === 'hide' && data.spot?.startsWith('koltuk-')) {
      audio.play(SOUND.CAR.DOOR, data.id === session.you ? null : carPoint(PARKED, SEATS[Number(data.spot.at(-1))]));
    } else if (type === 'wake') {
      if (data.id === session.you) audio.play(SOUND.RING, null, { gain: 0.8 });
    } else if (type === 'hide') {
      audio.play(data.spot ? SOUND.DOORS.wood.close : SOUND.DOORS.wood.open, this.#who(data.id), { gain: 0.3, rate: 1.25 });
    } else if (type === 'strike') {
      audio.play(SOUND.HURT, this.#who(data.id));
      if (data.id === session.you) audio.play(SOUND.RING);
    } else if (type === 'entity') {
      this.#entity(data);
    }
  }

  #work(type, dt) {
    if (this.jobs[type] == null || (this.jobs[type] -= dt) > 0) return;
    const [sound, least, spread, rate] = WORK[type];
    this.audio.play(sound, this.stations[type], { rate });
    this.jobs[type] = least + Math.random() * spread;
  }

  #voice(set) {
    const { x, y, z } = this.session.entity;
    const bell = set === SOUND.BELL;
    const voice = this.audio.play(set, { x, y: y + 1.63, z }, { gain: bell ? 1.4 : 1.12 });
    const seconds = voice ? this.audio.duration(voice) : 1.4;
    // Zil arabada çalar, gırtlak üstüne konuşabilir. Tek ağız iki ses çıkaramaz.
    if (!bell) {
      this.audio.hush(this.speaking);
      this.speaking = voice;
    }
    this.quiet = bell ? 2.4 : seconds * 0.85;
    this.voiceIn = seconds + (set === ENTITY.SUSPECT ? 1.2 + Math.random() * 1.8 : 1.6 + Math.random() * 3.4);
  }

  #entity({ type, kind, playerId }) {
    if (type === 'bell') this.#voice(SOUND.BELL);
    else if (type === 'lost') this.#voice(ENTITY.LOST);
    else if (type === 'attack') this.#voice(ENTITY.ATTACK);
    else if (type === 'voice') {
      if (kind === 'roar') this.#voice(ENTITY.ROAR);
      else if (this.quiet <= 0) this.#voice(kind === 'breath' ? ENTITY.SUSPECT : ENTITY.PATROL);
    } else if (type === 'drag-out') this.audio.play(SOUND.DRAG, this.#who(playerId));
    else if (type === 'spotted' && playerId === this.session.you) this.audio.play(SCARES, null, { gain: 0.74 });
  }

  #respiration(dt, mode) {
    this.quiet -= dt;
    this.voiceIn -= dt;
    const alert = mode === 'investigate' || mode === 'search';
    if (alert && this.mode !== mode) {
      this.voiceIn = 0;
      // Ses duyunca vizit soluğunu yarıda keser. Kükremenin sonu ise beklenir.
      if (this.mode === 'patrol' || this.mode === 'retreat') this.quiet = 0;
    }
    if (this.quiet <= 0 && this.voiceIn <= 0) {
      if (alert) this.#voice(ENTITY.SUSPECT);
      else if (mode === 'patrol' || mode === 'retreat') this.#voice(ENTITY.PATROL);
    }
    this.mode = mode;
    if (this.speaking && this.session.entity) {
      const { x, y, z } = this.session.entity;
      this.mouth ??= {};
      this.mouth.x = x;
      this.mouth.y = y + 1.63;
      this.mouth.z = z;
      this.audio.follow(this.speaking, this.mouth);
    }
  }

  update(dt, { player, steps, visions, camera, ambience, threat, power }) {
    const { audio, state } = this;
    if (player.flashlightOn !== this.flashlightOn) {
      this.flashlightOn = player.flashlightOn;
      audio.play(SOUND.FLASHLIGHT, null, { gain: 0.7 });
    }
    if (player.battery > this.battery + 0.2) audio.play(SOUND.BATTERY, null);
    this.battery = player.battery;
    for (let i = 0; i < steps.length; i++) audio.footstep(null, steps[i], { entity: true });
    for (let i = 0; i < visions.length; i++) audio.play(visions[i], null, { gain: 0.6 });
    for (const type in WORK) this.#work(type, dt);
    this.#generator(dt);
    this.#car(dt);
    const { position, rotation } = camera;
    const { entity } = this.session;
    this.#respiration(dt, entity?.mode);
    state.listener.x = position.x;
    state.listener.y = position.y;
    state.listener.z = position.z;
    state.listener.yaw = rotation.y;
    state.listener.pitch = rotation.x;
    state.ambience = ambience;
    state.threat = threat;
    state.sanity = player.sanity;
    state.power = power;
    state.hidden = Boolean(player.hidden);
    state.hurt = player.status === 'hurt' || player.status === 'down';
    state.sprinting = player.sprinting && player.speed > 0.2 && player.status !== 'dead';
    state.entity = entity?.mode === 'dormant' ? null : entity;
    audio.update(dt, state);
  }
}
