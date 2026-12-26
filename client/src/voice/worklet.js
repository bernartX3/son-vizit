// Ses iş parçacığında çalışan iki parça: mikrofonu 40 ms'lik dilimlere bölen
// "kulak" ve ağdan düzensiz gelen sesi akıcı çalan "agiz".
//
// Bu dosya işlenmeden sunulur; başka dosyadan içe aktarma yapamaz.

const RATE = 48000;
const FRAME = 1920;
const MS = RATE / 1000;

/** Ağın düzensizliğini saklayan tampon. Örnek hızı 48 kHz, tek kanal. */
export class JitterBuffer {
  constructor({ start = 90, least = 60, most = 260 } = {}) {
    this.ring = new Float32Array(RATE * 1.5);
    this.write = 0;
    this.read = 0; // kesirli olabilir: gecikme birikince biraz hızlı okunur
    this.playing = false;
    this.ended = false;
    this.target = start * MS;
    this.least = least * MS;
    this.most = most * MS;
    this.calm = 0;
    this.last = 0;
  }

  get waiting() {
    return this.write - this.read;
  }

  push(samples) {
    this.ended = false;
    // Sekme uyuyup uyandıysa birikmiş eski konuşma çalınmaz.
    if (this.waiting + samples.length > this.target + 800 * MS) this.read = this.write + samples.length - this.target;
    for (let i = 0; i < samples.length; i++) this.ring[(this.write + i) % this.ring.length] = samples[i];
    this.write += samples.length;
  }

  end() {
    this.ended = true;
  }

  pull(out) {
    if (!this.playing) {
      const enough = this.waiting >= this.target || (this.ended && this.waiting > 0);
      if (!enough) return this.#fade(out, 0);
      this.playing = true;
    }
    // Geride kalındıysa hissedilmeyecek kadar hızlı okuyup yetişir.
    const excess = this.waiting - this.target - 50 * MS;
    const step = excess > 0 ? 1 + Math.min(0.08, (excess / RATE) * 0.3) : 1;
    const size = this.ring.length;
    for (let i = 0; i < out.length; i++) {
      if (this.write - this.read < 2) {
        this.playing = false;
        if (!this.ended) this.target = Math.min(this.most, this.target + 30 * MS); // ağ yetişemedi
        this.read = this.write;
        this.calm = 0;
        return this.#fade(out, i);
      }
      const at = Math.floor(this.read);
      const part = this.read - at;
      this.last = this.ring[at % size] * (1 - part) + this.ring[(at + 1) % size] * part;
      out[i] = this.last;
      this.read += step;
    }
    this.calm += out.length;
    if (this.calm > RATE * 8) {
      this.calm = 0;
      this.target = Math.max(this.least, this.target - 10 * MS);
    }
  }

  /** Ses bitince tık etmesin. */
  #fade(out, from) {
    for (let i = from; i < out.length; i++) {
      this.last *= 0.94;
      out[i] = Math.abs(this.last) < 1e-5 ? 0 : this.last;
    }
  }
}

/** Gelen örnekleri sabit boylu dilimlere toplar. */
export class Slicer {
  constructor(size, emit) {
    this.emit = emit;
    this.size = size;
    this.slice = new Float32Array(size);
    this.fill = 0;
  }

  push(samples) {
    let from = 0;
    while (from < samples.length) {
      const count = Math.min(samples.length - from, this.size - this.fill);
      this.slice.set(samples.subarray(from, from + count), this.fill);
      this.fill += count;
      from += count;
      if (this.fill < this.size) continue;
      const done = this.slice;
      this.slice = new Float32Array(this.size);
      this.fill = 0;
      this.emit(done);
    }
  }
}

if (globalThis.registerProcessor) {
  registerProcessor('kulak', class extends AudioWorkletProcessor {
    slicer = new Slicer(FRAME, (slice) => this.port.postMessage(slice, [slice.buffer]));

    process([[channel]]) {
      if (channel) this.slicer.push(channel);
      return true;
    }
  });

  registerProcessor('agiz', class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.buffer = new JitterBuffer();
      this.open = true;
      this.port.onmessage = ({ data }) => {
        if (data === 'end') this.buffer.end();
        else if (data === 'close') this.open = false;
        else this.buffer.push(data);
      };
    }

    process(inputs, [[channel]]) {
      this.buffer.pull(channel);
      return this.open;
    }
  });
}
