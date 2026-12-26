// Ekranın yenileme adımı. Açılışta, daha hiçbir şey çizilmezken ölçülür: oyun
// başlayınca kare aralığı ekranı değil, yetişemeyen kartı gösterir.

const SAMPLES = 40;
const PATIENCE = 4000; // ms: arka plandaki pencereye kare gelmez

/** @returns {Promise<number|undefined>} ms */
export function measureRefresh() {
  return new Promise((resolve) => {
    const steps = [];
    let last = null;
    const finish = () => resolve(typical(steps));
    const timer = setTimeout(finish, PATIENCE);
    const frame = (now) => {
      if (last !== null) steps.push(now - last);
      last = now;
      if (steps.length < SAMPLES) return requestAnimationFrame(frame);
      clearTimeout(timer);
      finish();
    };
    requestAnimationFrame(frame);
  });
}

/** Meşgul açılış aralıkları yalnız uzatır: adım, kısaların arasındadır. */
export function typical(steps) {
  if (steps.length < SAMPLES / 4) return undefined;
  return steps.toSorted((a, b) => a - b)[steps.length >> 2];
}
