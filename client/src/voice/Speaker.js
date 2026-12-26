// Bir arkadaşın sesi: Opus çözücü, gecikme tamponu ve dünyadaki yeri.

import { VOICE } from '../../../shared/voice.js';

import { obstruction, Spatial } from '../audio/spatial.js';

const NEAR = 9; // m: bu uzaklığa kadar tam duyulur
const FAR = 27; // m: ötesi duyulmaz
const HEARD = 220; // ms: son paketten sonra "konuşuyor" sayılan süre

/** Sözler duvarın ardında boğuklaşır ama anlaşılır kalır. */
class VoiceSpace extends Spatial {
  measure(listener, collision) {
    const out = obstruction(listener, this.point, collision, this.occlusion);
    out.gain = 0.35 + 0.65 * out.gain;
    out.frequency = Math.max(1900, out.frequency);
    return out;
  }
}

export function reach(metres) {
  const t = Math.min(Math.max((metres - NEAR) / (FAR - NEAR), 0), 1);
  return (1 - t) * (1 - t);
}

export class Speaker {
  /** @param {import('../audio/Mixer.js').Mixer} mix */
  constructor(ctx, mix) {
    this.ctx = ctx;
    this.mix = mix;
    this.heardAt = -Infinity;
    this.node = new AudioWorkletNode(ctx, 'agiz', { numberOfInputs: 0, outputChannelCount: [1] });
    this.level = ctx.createGain();
    this.trim = ctx.createGain(); // oyuncunun bu arkadaş için seçtiği düzey
    this.node.connect(this.trim);
    this.trim.connect(this.level);
    this.level.connect(mix.limit);
    this.space = null;
    this.clock = 0;
  }

  get talking() {
    return performance.now() - this.heardAt < HEARD;
  }

  play({ end, opus }) {
    if (end) {
      this.heardAt = -Infinity;
      this.decoder?.flush().then(() => this.node.port.postMessage('end'), () => {});
      return;
    }
    this.heardAt = performance.now();
    if (this.decoder?.state !== 'configured') this.#prepare();
    this.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: this.clock, data: opus }));
    this.clock += (VOICE.frame / VOICE.rate) * 1e6;
  }

  #prepare() {
    this.decoder = new AudioDecoder({
      output: (data) => {
        const samples = new Float32Array(data.numberOfFrames);
        data.copyTo(samples, { planeIndex: 0, format: 'f32-planar' });
        data.close();
        this.node.port.postMessage(samples, [samples.buffer]);
      },
      error: (error) => console.warn('Ses açılamadı:', error), // sonraki paket yeni çözücü kurar
    });
    this.decoder.configure({ codec: 'opus', sampleRate: VOICE.rate, numberOfChannels: 1 });
  }

  /** @param {{x,y,z}|null} point dünyadaki yer; null ise her yerden aynı duyulur */
  place(point, listener, collision) {
    const now = this.ctx.currentTime;
    if (!point) {
      if (this.space) {
        this.level.disconnect();
        this.level.connect(this.mix.limit);
        this.space.disconnect();
        this.space = null;
      }
      this.level.gain.setTargetAtTime(1, now, 0.05);
      return;
    }
    if (this.space) this.space.move(point, now);
    else {
      this.space = new VoiceSpace(this.ctx, this.mix.world, point, true);
      this.level.disconnect();
      this.level.connect(this.space.input);
    }
    this.space.update(listener, collision, now);
    this.level.gain.setTargetAtTime(reach(Math.hypot(point.x - listener.x, point.y - listener.y, point.z - listener.z)), now, 0.08);
  }

  close() {
    this.node.port.postMessage('close');
    this.node.disconnect();
    this.trim.disconnect();
    this.level.disconnect();
    this.space?.disconnect();
    if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
  }
}
