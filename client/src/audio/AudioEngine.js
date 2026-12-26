import { Howler } from 'howler';

import { loadBank } from './load.js';
import { Mixer } from './Mixer.js';
import { routeOutput } from './output.js';
import { BEDS, ENTITY_STEPS, FAR, SCARES, SOUND, STEPS } from './names.js';
import { PcmHowl, unlockAudio } from './PcmHowl.js';
import { distortion, isInner, Soundscape } from './Soundscape.js';
import { distance, distanceGain, Spatial } from './spatial.js';

export const MAX_SPATIAL = 24;
const IMPORTANT = new Set([...SCARES, ...SOUND.WHEEL, SOUND.BELL, SOUND.POWER,
  ...Object.values(SOUND.ENTITY).flat()]);
const DISTANT = new Set(FAR);
const AMBIENT = new Set([...FAR, ...Object.values(BEDS)]);
const SCARE = new Set(SCARES);

function score(voice, listener) {
  const { name, gain, point } = voice;
  let priority = 1;
  if (IMPORTANT.has(name)) priority = 3;
  else if (voice.loop || ENTITY_STEPS.includes(name)) priority = 2;
  else if (DISTANT.has(name)) priority = 0;
  return priority + Math.min(1, gain * (listener ? distanceGain(distance(listener, point)) : 1));
}

export class AudioEngine {
  constructor() {
    this.failed = false;
    this.output = '';
    this.trims = { ambience: 1, scares: 1 };
    this.voices = new Set();
    this.tickVoice = (voice) => {
      voice.space?.update(this.listener, this.collision, this.now);
      if (!voice.inner && this.repitch) this.#levels(voice, voice.gain, voice.rate);
    };
    this.loops = new Map();
    this.spatial = 0;
    this.previous = new Map();
    this.scene = new Soundscape(this);
  }

  async load(progress) {
    this.loading ??= this.#prepare(progress);
    await this.loading;
  }

  async #prepare(progress) {
    try {
      Howler.volume();
      if (!Howler.usingWebAudio || !Howler.ctx) {
        this.failed = true;
        return;
      }
      // İlk Howl, kilit açma hazırlığında bağlamı farklı örnek hızında yenileyebilir.
      this.bank = new PcmHowl();
      this.samples = await loadBank(Howler.ctx, progress);
      this.bank?.install(this.samples);
      this.setOutput(this.output);
    } catch {
      this.failed = true;
      this.samples = null;
      this.stopAll();
    }
  }

  unlock() {
    return unlockAudio();
  }

  setVolume(volume) {
    Howler.volume(Math.min(1, Math.max(0, volume)));
  }

  /** Ortamın ve ani korkutmaların, öteki seslere göre düzeyi. */
  setTrims({ ambience, scares }) {
    this.trims = { ambience, scares };
  }

  #trim(name) {
    if (AMBIENT.has(name)) return this.trims.ambience;
    return SCARE.has(name) ? this.trims.scares : 1;
  }

  /** @param {string} id kulaklık ya da hoparlör; boş: işletim sisteminin seçtiği */
  setOutput(id) {
    this.output = id;
    return routeOutput(Howler.ctx, id);
  }

  setCollision(collision) {
    this.collision = collision;
  }

  #ready() {
    // Askıdayken play çağrısı Howler'ın devam kuyruğuna girer.
    if (!this.samples || Howler.ctx?.state !== 'running' || Howler.state !== 'running') return false;
    if (!this.bank) {
      this.bank = new PcmHowl();
      this.bank.install(this.samples);
    }
    this.mix ??= new Mixer(Howler.ctx, Howler.masterGain, this.samples.impulses);
    return true;
  }

  #choose(variants) {
    const last = this.previous.get(variants);
    let index = Math.floor(Math.random() * (variants.length - (last === undefined ? 0 : 1)));
    if (last !== undefined && index >= last) index++;
    this.previous.set(variants, index);
    return variants[index];
  }

  play(name, position = null, { gain = 1, rate = 1 } = {}) {
    if (!this.#ready()) return;
    if (!Number.isFinite(gain) || !Number.isFinite(rate) || rate <= 0) return;
    if (Array.isArray(name)) {
      name = name.length > 1 ? this.#choose(name) : name[0];
      rate *= 0.96 + Math.random() * 0.08;
      gain *= 10 ** ((Math.random() * 3 - 1.5) / 20);
    }
    return this.#start(name, position, gain * this.#trim(name), rate);
  }

  footstep(surface, position, { gait = 'walk', self = false, entity = false } = {}) {
    if (!this.#ready()) return;
    const variants = entity ? ENTITY_STEPS : STEPS[surface]?.[gait] ?? STEPS.tile.walk;
    const point = self || !position ? null : { x: position.x, y: position.y + 0.08, z: position.z };
    this.play(variants, point, { gain: self ? 0.68 : 1 });
  }

  loop(id, name, position, { gain = 1, rate = 1 } = {}) {
    if (!this.#ready() || !Number.isFinite(gain) || !Number.isFinite(rate) || rate <= 0) return;
    gain *= this.#trim(name);
    const existing = this.loops.get(id);
    if (existing && existing.name === name && !!existing.space === !!position) {
      if (position) existing.space.move(position, Howler.ctx.currentTime);
      this.#levels(existing, gain, rate);
      return;
    }
    if (existing) this.#stop(existing);
    this.#start(name, position, gain, rate, id);
  }

  duration(voice) {
    return this.samples.buffers.get(voice.name).duration / voice.rate;
  }

  // Uzun bir ses, çıkaranla birlikte yürür. Bitmişse çağrı etkisizdir.
  follow(voice, point) {
    if (voice?.space && this.voices.has(voice)) voice.space.move(point, Howler.ctx.currentTime);
  }

  // Sözü kesilen ses tık etmesin diye önce kısılır, sonra kendi sonunda kapanır.
  hush(voice) {
    if (voice && this.voices.has(voice)) voice.sound.gain.setTargetAtTime(0, Howler.ctx.currentTime, 0.05);
  }

  stopLoop(id) {
    const voice = this.loops.get(id);
    if (voice) this.#stop(voice);
  }

  #reserve(incoming) {
    if (this.spatial < MAX_SPATIAL) return true;
    let victim;
    let lowest = Infinity;
    for (const voice of this.voices) {
      if (!voice.space) continue;
      const value = score(voice, this.listener);
      if (value >= lowest) continue;
      victim = voice;
      lowest = value;
    }
    if (score(incoming, this.listener) < lowest) return false;
    this.#stop(victim);
    return true;
  }

  #start(name, point, gain, rate, id) {
    if (!this.samples.buffers.has(name) || !Number.isFinite(gain) || !Number.isFinite(rate) || rate <= 0) return;
    const voice = { id, name, point, gain, loop: id !== undefined, inner: isInner(name) };
    let target = voice.inner ? this.mix.limit : this.mix.world;
    if (point) {
      if (!this.#reserve(voice)) return;
      const carry = IMPORTANT.has(name);
      voice.space = new Spatial(Howler.ctx, target, point, carry, this.spatial);
      if (carry && !voice.loop) this.scene.foreground(this.samples.buffers.get(name).duration / rate);
      voice.point = voice.space.point;
      voice.space.update(this.listener, this.collision, Howler.ctx.currentTime);
      target = voice.space.input;
      this.spatial++;
    }
    voice.sound = this.bank.start(name, voice.loop, target, () => this.#stop(voice));
    this.voices.add(voice);
    if (voice.loop) this.loops.set(id, voice);
    this.#levels(voice, gain, rate, true);
    return voice;
  }

  #levels(voice, gain, rate, initial = false) {
    const now = Howler.ctx.currentTime;
    const pitch = rate * (voice.inner ? 1 : this.mix.pitch);
    if (initial) {
      voice.sound.gain.setValueAtTime(voice.loop ? 0 : gain, now);
      voice.sound.rate.setValueAtTime(pitch, now);
    }
    if ((initial && voice.loop) || gain !== voice.gain) voice.sound.gain.setTargetAtTime(gain, now, 0.026);
    if (!initial && pitch !== voice.pitch) voice.sound.rate.setTargetAtTime(pitch, now, 0.056);
    voice.pitch = pitch;
    voice.gain = gain;
    voice.rate = rate;
  }

  #stop(voice) {
    if (!this.voices.delete(voice)) return;
    voice.sound.stop();
    if (voice.loop) this.loops.delete(voice.id);
    if (voice.space) {
      voice.space.disconnect();
      this.spatial--;
    }
  }

  update(dt, state) {
    if (!this.#ready()) return;
    const { listener, ambience = 'hol', sanity = 1, hidden } = state;
    this.listener = listener;
    const strain = distortion(sanity);
    const previous = this.mix.pitch;
    this.mix.update(listener, ambience, strain, hidden);
    this.scene.update(dt, state, strain);
    this.repitch = previous !== this.mix.pitch;
    this.now = Howler.ctx.currentTime;
    this.voices.forEach(this.tickVoice);
  }

  stopAll() {
    for (const voice of this.voices) this.#stop(voice);
    this.mix?.disconnect();
    this.mix = null;
    this.bank?.unload();
    this.bank = null;
    this.listener = null;
    this.previous.clear();
    this.scene = new Soundscape(this);
  }
}
