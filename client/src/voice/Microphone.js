// Mikrofon: yakala, konuşma mı diye bak, Opus'a sıkıştır, paketi dışarı ver.

import { packVoice, VOICE, VOICE_END } from '@shared/voice.js';

import { shell } from '../core/shell.js';
import { loudness, SpeechGate } from './gate.js';
import { StrainMeter } from './strain.js';

const TAIL = 5; // dilim: tuş bırakılınca son hece kesilmesin (200 ms)
const LEAD = 2; // dilim: kapı açılmadan önceki ses de gitsin, ilk ünsüz yutulmasın
const EVEN = { target: 0.075, least: 0.6, most: 5, pace: 0.02 }; // arkadaşlara giden sesin dengelenmesi
const CODEC = Object.freeze({
  codec: 'opus', sampleRate: VOICE.rate, numberOfChannels: 1, bitrate: VOICE.bitrate,
  opus: { frameDuration: (VOICE.frame / VOICE.rate) * 1e6, application: 'voip' },
});
const PROBLEMS = {
  NotAllowedError: shell
    ? 'Windows mikrofona izin vermiyor. Windows Ayarları, Gizlilik ve güvenlik, Mikrofon bölümünden masaüstü uygulamalarına izin ver.'
    : 'Mikrofon izni verilmedi. Adres çubuğundaki mikrofon simgesinden izin ver.',
  NotFoundError: 'Bu bilgisayarda mikrofon bulunamadı.',
  NotReadableError: 'Mikrofonu başka bir program kullanıyor olabilir. Onu kapatıp yeniden dene.',
};

export class Microphone {
  /** @param {AudioContext} ctx worklet'i yüklenmiş bağlam @param {(packet:Uint8Array) => void} send */
  constructor(ctx, send) {
    this.ctx = ctx;
    this.send = send;
    this.gate = new SpeechGate();
    this.meter = new StrainMeter();
    this.strain = 0; // gürlük: LOUD ve üstünü yaratık duyar
    this.lift = 1.6;
    this.level = 0;
    this.speaking = false; // tuş basılı olsa da susuluyorsa false
    this.sending = false;
    this.pressed = false; // bas konuş tuşu
    this.always = false; // tuşsuz, konuşunca açılır
    this.muted = false; // yalnız ölçüm: ses gitmez
    this.tail = 0;
    this.recent = [];
    this.clock = 0;
    this.gain = ctx.createGain();
    this.monitor = null;
  }

  async open(device) {
    const stream = await capture(device);
    if (this.closed) {
      stopTracks(stream);
      return;
    }
    this.stream = stream;
    this.encoder = new AudioEncoder({
      output: (chunk) => {
        const opus = new Uint8Array(chunk.byteLength);
        chunk.copyTo(opus);
        this.send(packVoice(opus, this.speaking ? this.strain : 0));
      },
      error: (error) => console.warn('Ses sıkıştırılamadı:', error),
    });
    this.encoder.configure(CODEC);
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.gain);
    this.node = new AudioWorkletNode(this.ctx, 'kulak', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    this.node.port.onmessage = ({ data }) => this.#slice(data);
    this.gain.connect(this.node);
  }

  /** @param {{gain:number, sense:number, loud:number, always:boolean, muted:boolean, monitor:AudioNode|null}} options monitor: kendi sesini duyacağı yer */
  tune({ gain, sense, loud, always, muted, monitor }) {
    this.gain.gain.value = gain;
    this.gate.setSense(sense);
    this.meter.setLimit(loud);
    this.always = always;
    this.muted = muted;
    if (monitor === this.monitor) return;
    if (this.monitor) this.gain.disconnect(this.monitor);
    if (monitor) this.gain.connect(monitor);
    this.monitor = monitor;
  }

  #slice(samples) {
    const level = loudness(samples);
    this.level = Math.max(level, this.level * 0.75);
    this.speaking = this.gate.feed(level);
    this.strain = this.meter.feed(this.level, this.speaking);
    this.#even(samples, level);
    if (this.pressed) this.tail = TAIL;
    else if (this.tail > 0) this.tail -= 1;
    const talk = !this.muted && (this.always ? this.speaking : this.tail > 0);
    if (!talk) {
      if (this.sending) this.#finish();
      this.recent.push(samples);
      if (this.recent.length > LEAD) this.recent.shift();
      return;
    }
    this.sending = true;
    if (this.always) for (const early of this.recent) this.#encode(early);
    this.recent.length = 0;
    this.#encode(samples);
  }

  /** Tarayıcının kendi yükseltmesi fısıltıyı bağırışa çevirdiği için kapalıdır; arkadaşlara giden ses burada dengelenir. */
  #even(samples, level) {
    const from = this.lift;
    if (this.speaking && level > 0.002) {
      const wanted = Math.min(EVEN.most, Math.max(EVEN.least, EVEN.target / level));
      this.lift += (wanted - from) * (wanted < from ? EVEN.pace * 6 : EVEN.pace);
    }
    const step = (this.lift - from) / samples.length;
    samples.forEach((v, i) => { samples[i] = Math.tanh(v * (from + step * i)); });
  }

  #encode(samples) {
    if (this.encoder.state !== 'configured') return;
    const data = new AudioData({
      format: 'f32-planar', sampleRate: VOICE.rate, numberOfChannels: 1,
      numberOfFrames: samples.length, timestamp: this.clock, data: samples,
    });
    this.clock += (samples.length / VOICE.rate) * 1e6;
    this.encoder.encode(data);
    data.close();
  }

  #finish() {
    this.sending = false;
    this.encoder.flush().then(() => this.send(VOICE_END), () => {});
  }

  close() {
    this.closed = true;
    this.sending = false;
    this.level = this.strain = 0;
    this.source?.disconnect();
    this.gain.disconnect();
    this.node?.disconnect();
    if (this.node) this.node.port.onmessage = null;
    if (this.encoder && this.encoder.state !== 'closed') this.encoder.close();
    if (this.stream) stopTracks(this.stream);
    this.stream = null;
  }
}

/** Mikrofonu ister; reddedilirse nedeni anlaşılır bir hata olur. */
async function capture(device) {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: device ? { ideal: device } : undefined,
        channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false,
      },
    });
  } catch (error) {
    throw new Error(PROBLEMS[error.name] ?? 'Mikrofon açılamadı.', { cause: error });
  }
}

/** Tarayıcı aygıt adlarını ancak mikrofon izninden sonra verir: izin alınır, mikrofon hemen kapanır. */
export async function askPermission() {
  stopTracks(await capture());
}

function stopTracks(stream) {
  for (const track of stream.getTracks()) track.stop();
}
