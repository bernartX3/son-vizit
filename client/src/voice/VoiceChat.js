// Sesli sohbet: mikrofonu, arkadaşların sesini ve bas konuş tuşunu bir arada tutar.
// Oyunun seslerinden ayrı bir ses bağlamı kullanır; lobide de çalışır.

import { EVENT } from '@shared/protocol.js';
import { unpackVoice, VOICE, voiceLevel } from '@shared/voice.js';

import { Mixer } from '../audio/Mixer.js';
import { routeOutput } from '../audio/output.js';
import { t } from '../core/language.js';
import { keyOf } from '../core/keys.js';
import { shell } from '../core/shell.js';
import { askPermission, Microphone } from './Microphone.js';
import { Speaker } from './Speaker.js';
import workletUrl from './worklet.js?url&no-inline';

const BACKLOG = 30; // hat tıkandıysa konuşma birikmesin

export class VoiceChat {
  constructor(settings) {
    this.settings = settings;
    this.speakers = new Map(); // oyuncu kimliği -> Speaker
    this.trims = new Map(); // oyuncu kimliği -> 0-2, ayarlardan kısılan ya da açılan ses
    this.socket = null;
    this.witness = null; // tek başına oyunda sesi yalnız yaratık dinler
    this.mic = null;
    this.testing = false; // ayarlar ekranı açık: düzey ölçülür
    this.monitor = false; // ayarlarda kendi sesini duyuyor; ses arkadaşlara gitmez
    this.onChange = () => {}; // mikrofon açıldı, kapandı ya da aygıt listesi değişti
    this.onDenied = () => {}; // kapalı mikrofonla konuşma tuşuna basıldı
    this.onProblem = () => {}; // odaya girerken mikrofon açılamadı

    const talks = (event) => keyOf(event) === this.settings.keys.konus;
    const press = (event) => {
      if (!talks(event) || event.repeat) return;
      const typed = event.type === 'keydown';
      if (typed && (event.altKey || event.metaKey || (event.ctrlKey && !shell))) return; // programda Ctrl çömelme olabilir
      if (typed && event.target.matches?.('input[type=text]')) return;
      if (event.code === 'Space') event.preventDefault(); // odaktaki düğmeye basmasın
      if (this.mic) this.mic.pressed = true;
      else if ((this.socket || this.witness) && this.settings.micMode === 'kapali') this.onDenied();
    };
    const lift = (event) => talks(event) && this.#release();
    for (const type of ['keydown', 'mousedown']) document.addEventListener(type, press);
    for (const type of ['keyup', 'mouseup']) document.addEventListener(type, lift);
    window.addEventListener('blur', () => this.#release());
  }

  /** Bu tarayıcıda ve adreste kullanılamıyorsa nedeni, kullanılabiliyorsa null. */
  get problem() {
    if (!window.isSecureContext) return 'Sesli sohbet yalnız https adresinde ya da SonVizit.exe içinde çalışır.';
    if (!('AudioEncoder' in window && 'AudioDecoder' in window && 'AudioWorkletNode' in window)) return 'Bu tarayıcı sesli sohbeti desteklemiyor. Güncel Edge ya da Chrome kullan.';
    return null;
  }

  get open() {
    return Boolean(this.mic?.stream);
  }

  get sending() {
    return Boolean(this.mic?.sending);
  }

  /** Konuşmanın gürlüğü (0-1); yarısını geçince yaratık duyar. */
  get strain() {
    return this.mic?.strain ?? 0;
  }

  /** 0-1 arası, göstergeye uygun ölçekte mikrofon düzeyi. */
  get level() {
    return this.mic ? scale(this.mic.level) : 0;
  }

  /** Aynı ölçekte, sesin konuşma sayıldığı sınır. */
  get threshold() {
    return this.mic ? scale(this.mic.gate.threshold) : 0;
  }

  talking(id) {
    return this.speakers.get(id)?.talking ?? false;
  }

  unlock() {
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // ---------- Oda ----------

  /** Odaya girildi: konuşmalar bu soketten gelir ve gider. */
  join(socket) {
    if (this.socket === socket) return;
    this.leave();
    this.socket = socket;
    socket.on(EVENT.VOICE, this.#hear);
    this.#ready().catch(() => {}); // desteklenmiyorsa ayarlarda nedeni yazar
    this.apply().catch((error) => this.onProblem(error));
  }

  /** Tek başına oyun. @param {((strain:number) => void)|null} witness */
  alone(witness) {
    this.witness = witness;
    this.apply().catch((error) => this.onProblem(error));
  }

  leave() {
    this.socket?.off(EVENT.VOICE, this.#hear);
    this.socket = null;
    for (const speaker of this.speakers.values()) speaker.close();
    this.speakers.clear();
    this.trims.clear();
    this.apply().catch(() => {});
  }

  /** Bir arkadaşın sesini kısar ya da açar. @param {number} value 0-2 */
  setTrim(id, value) {
    this.trims.set(id, value);
    this.speakers.get(id)?.trim.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03);
  }

  /** Odadan ayrılanların sesini kapatır. */
  keep(ids) {
    for (const [id, speaker] of this.speakers) {
      if (ids.includes(id)) continue;
      speaker.close();
      this.speakers.delete(id);
    }
  }

  #hear = (id, packet) => {
    const voice = unpackVoice(packet);
    if (!voice || typeof id !== 'string' || !this.mix || this.ctx.state !== 'running') return;
    let speaker = this.speakers.get(id);
    if (!speaker) {
      speaker = new Speaker(this.ctx, this.mix);
      speaker.trim.gain.value = this.trims.get(id) ?? 1;
      this.speakers.set(id, speaker);
    }
    speaker.play(voice);
  };

  #send = (packet) => {
    const { socket, witness } = this;
    witness?.(voiceLevel(packet));
    if (!socket?.connected || socket.io.engine.writeBuffer.length > BACKLOG) return;
    socket.emit(EVENT.VOICE, packet);
  };

  // ---------- Mikrofon ----------

  /** Ayarlara göre mikrofonu açar, kapatır ya da değiştirir. İzin verilmezse hata fırlar. */
  apply() {
    // Arka arkaya gelen istekler sırayla işlensin: iki mikrofon birden açılmasın.
    this.pending = (this.pending ?? Promise.resolve()).catch(() => {}).then(() => this.#apply());
    return this.pending;
  }

  async #apply() {
    const { micMode, micDevice, micGain, micSense, micLoud, voiceVolume, output } = this.settings;
    await routeOutput(this.ctx, output);
    if (this.volume) this.volume.gain.setTargetAtTime(voiceVolume, this.ctx.currentTime, 0.03);
    const wanted = micMode !== 'kapali' && (this.socket || this.witness || this.testing);
    if (this.mic && (!wanted || this.device !== micDevice)) {
      this.mic.close();
      this.mic = null;
      this.onChange();
    }
    if (!wanted) return;
    if (!this.mic) {
      await this.#ready();
      const mic = new Microphone(this.ctx, this.#send);
      this.mic = mic;
      this.device = micDevice;
      try {
        await mic.open(micDevice);
      } catch (error) {
        mic.close();
        if (this.mic === mic) this.mic = null;
        this.onChange();
        throw error;
      }
      mic.stream.getAudioTracks()[0].addEventListener('ended', () => { // aygıt çıkarıldı
        if (this.mic !== mic) return;
        mic.close();
        this.mic = null;
        this.onChange();
      });
      this.onChange();
    }
    const monitor = this.testing && this.monitor;
    this.mic.tune({
      gain: micGain, sense: micSense, loud: micLoud, always: micMode === 'acik',
      muted: !(this.socket || this.witness) || monitor, monitor: monitor ? this.volume : null,
    });
  }

  /** @returns {Promise<{known:boolean, inputs:{id,label}[], outputs:{id,label}[]}>} known: adlar görülebiliyor */
  async devices() {
    const all = await navigator.mediaDevices?.enumerateDevices?.() ?? [];
    const list = (kind) => [
      { id: '', label: t('Windows’ta seçili olan') },
      ...all.filter((d) => d.kind === kind && d.label && !['', 'default', 'communications'].includes(d.deviceId))
        .map(({ deviceId, label }) => ({ id: deviceId, label })),
    ];
    return { known: all.some((d) => d.label), inputs: list('audioinput'), outputs: list('audiooutput') };
  }

  /** Aygıt adlarını görebilmek için izin ister. */
  async revealDevices() {
    if (!window.isSecureContext) throw new Error(this.problem);
    await askPermission();
    this.onChange();
  }

  #release() {
    if (this.mic) this.mic.pressed = false;
  }

  #ready() {
    this.preparing ??= this.#prepare().catch((error) => {
      this.preparing = null;
      throw error;
    });
    return this.preparing;
  }

  async #prepare() {
    if (this.problem) throw new Error(this.problem);
    this.ctx = new AudioContext({ sampleRate: VOICE.rate, latencyHint: 'interactive' });
    await routeOutput(this.ctx, this.settings.output);
    await this.ctx.audioWorklet.addModule(workletUrl);
    this.volume = this.ctx.createGain();
    this.volume.gain.value = this.settings.voiceVolume;
    this.volume.connect(this.ctx.destination);
    this.mix = new Mixer(this.ctx, this.volume, this.impulses?.() ?? []);
  }

  // ---------- Yer ----------

  /**
   * Maçta her karede çağrılır.
   * @param {{listener:object, ambience:string, collision:object, players:object[], alone:boolean}} scene
   *   alone: dinleyen maçtan düştü, konuşanlar yerden bağımsız duyulur
   */
  update({ listener, ambience, collision, players, alone }) {
    if (!this.mix) return;
    this.mix.update(listener, ambience ?? 'hol', 0, false);
    for (const player of players) {
      const speaker = this.speakers.get(player.id);
      if (!speaker) continue;
      const placed = this.settings.voiceNear && !alone && player.pose;
      speaker.place(placed ? { x: player.pose.x, y: player.pose.y + 1.5, z: player.pose.z } : null, listener, collision);
    }
  }

  /** Maç bitti ya da lobideyiz: herkes yan yana. */
  gather() {
    for (const speaker of this.speakers.values()) speaker.place(null);
  }
}

function scale(level) {
  return Math.min(1, Math.sqrt(level) * 1.9);
}
