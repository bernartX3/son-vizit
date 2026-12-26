import { Howl, Howler } from 'howler';

// Howler 2.2.4 ham PCM kabul etmiyor. WAV'a çevirip yeniden çözmemek için
// yalnız bu Howl örneğinin kaynaklarını bellekteki AudioBuffer'lardan alıyoruz.
export class PcmHowl extends Howl {
  constructor() {
    super({ src: 'pcm:son-vizit', preload: false, volume: 0 });
  }

  install({ buffers, loops }) {
    this.loops = loops;
    this.buffers = buffers;
    for (const [name, buffer] of buffers) {
      this._sprite[name] = [0, buffer.duration * 1000];
    }
    this._state = 'loaded';
  }

  _refreshBuffer(sound) {
    const source = Howler.ctx.createBufferSource();
    source.buffer = this.buffers.get(sound._sprite);
    source.loop = sound._loop;
    const range = this.loops.get(sound._sprite);
    if (source.loop && range) {
      source.loopStart = range[0];
      source.loopEnd = range[1];
    }
    sound._node.disconnect();
    sound._node.bufferSource = source;
    source.connect(sound._node);
  }

  start(name, loop, destination, ended) {
    this._loop = loop;
    const id = this.play(name, true);
    // Perde değişince duvar saati şaşar. Bitişi doğrudan ses saati bildirsin.
    this._clearTimer(id);
    const node = this._soundById(id)._node;
    const source = node.bufferSource;
    node.gain.cancelScheduledValues(0);
    node.connect(destination);
    source.onended = ended;
    return {
      gain: node.gain,
      rate: source.playbackRate,
      stop: () => {
        source.onended = null;
        this.stop(id);
        source.disconnect();
        node.disconnect();
      },
    };
  }
}

export function unlockAudio() {
  const ctx = Howler.ctx;
  if (!ctx || ctx.state === 'closed') return;
  // Tarayıcı sekmeyi kendisi askıya aldıysa Howler hâlâ 'running' sanabilir.
  if (Howler.state === 'suspending') {
    Howler._autoResume();
    return;
  }
  return ctx.resume().then(() => {
    if (ctx === Howler.ctx && ctx.state === 'running') Howler.state = 'running';
  }).catch(() => {});
}
