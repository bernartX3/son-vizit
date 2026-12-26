import { listen } from './spatial.js';


const SENDS = {
  oda: [0.12, 0, 0, 0, 0], koridor: [0.03, 0.23, 0, 0, 0],
  hol: [0, 0.06, 0.26, 0, 0], islak: [0.27, 0.09, 0, 0, 0],
  bodrum: [0, 0, 0, 0.28, 0], tunel: [0, 0, 0, 0.06, 0.34],
  cati: [0.025, 0, 0, 0, 0],
};

function peakCurve() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i - 2048) / 2048;
    const excess = Math.abs(x) - 0.7;
    curve[i] = excess <= 0 ? x : Math.sign(x) * (0.7 + 0.24 * Math.tanh(excess / 0.24));
  }
  return curve;
}

export class Mixer {
  constructor(ctx, master, impulses) {
    this.ctx = ctx;
    this.world = ctx.createBiquadFilter();
    this.world.type = 'lowpass';
    this.world.frequency.value = 18000;
    this.world.Q.value = -3;
    this.limit = ctx.createDynamicsCompressor();
    this.limit.threshold.value = -7;
    this.limit.knee.value = 4;
    this.limit.ratio.value = 20;
    this.limit.attack.value = 0.002;
    this.limit.release.value = 0.14;
    this.clip = ctx.createWaveShaper();
    this.clip.curve = peakCurve();
    this.world.connect(this.limit);
    this.limit.connect(this.clip);
    this.clip.connect(master);
    this.rooms = impulses.map((buffer) => {
      const send = ctx.createGain();
      send.gain.value = 0;
      const reverb = ctx.createConvolver();
      reverb.normalize = false;
      reverb.buffer = buffer;
      this.world.connect(send);
      send.connect(reverb);
      reverb.connect(this.limit);
      return { send, reverb };
    });
    this.pitch = 1;
  }

  update(listener, ambience, distortion, hidden) {
    const now = this.ctx.currentTime;
    listen(this.ctx, listener);
    if (this.ambience !== ambience) {
      this.ambience = ambience;
      const levels = SENDS[ambience] ?? SENDS.hol;
      this.rooms.forEach(({ send }, i) => send.gain.setTargetAtTime(levels[i], now, 0.42));
    }
    const cutoff = (hidden ? 1630 : 18000) / (1 + distortion * (hidden ? 1.1 : 5.5));
    if (cutoff !== this.cutoff) {
      this.cutoff = cutoff;
      this.world.frequency.setTargetAtTime(cutoff, now, 0.14);
    }
    this.pitch = 1 - distortion * (0.042 + 0.025 * Math.sin(now * 2.6));
  }

  disconnect() {
    for (const { send, reverb } of this.rooms) {
      send.disconnect();
      reverb.disconnect();
      reverb.buffer = null;
    }
    this.world.disconnect();
    this.limit.disconnect();
    this.clip.disconnect();
  }
}
