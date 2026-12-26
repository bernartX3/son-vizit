// İlk duvarlar milisaniye cinsinden. Üst bantlar betonda daha hızlı söner.
export const ROOMS = [
  [0.58, 0.72, [4, 7, 11, 17, 20, 26]],
  [1.28, 0.49, [6, 15, 32, 57, 86, 117]],
  [2.24, 0.54, [18, 26, 42, 59, 78, 102]],
  [1.63, 0.38, [9, 16, 23, 38, 53, 71]],
  [2.83, 0.44, [8, 21, 46, 93, 147, 208]],
];

export function impulses(ctx) {
  const sr = ctx.sampleRate;
  let seed = 2136;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  return ROOMS.map(([time, brightness, taps]) => {
    const n = Math.round(sr * time);
    const buffer = ctx.createBuffer(2, n, sr);
    for (let ear = 0; ear < 2; ear++) {
      const data = new Float32Array(n);
      for (let i = 0; i < taps.length; i++) {
        const offset = (ear ? 1 : -1) * (i % 2 ? 0.32 : -0.22);
        const at = Math.round((taps[i] + offset) * sr / 1000);
        const level = (i % 2 ? -1 : 1) * (0.56 + random() * 0.09) / (1 + i * 0.56);
        data[at] = level;
        data[at + 1] = level * (1 - brightness);
      }
      const start = Math.floor(taps[2] * sr / 1000);
      const decay = Math.exp(-7 / n);
      const damping = Math.exp(-7 / (brightness * n));
      const filter = 1 - Math.exp(-2 * Math.PI * 1150 / sr);
      let bass = 0, low = 3.9 / Math.sqrt(n), high = low * brightness;
      for (let i = start; i < n; i++) {
        const noise = random();
        bass += (noise - bass) * filter;
        const density = Math.min(1, (i - start) / (sr * 0.024));
        data[i] += density * (bass * low + (noise - bass) * high);
        low *= decay;
        high *= damping;
      }
      buffer.copyToChannel(data, ear);
    }
    return buffer;
  });
}
