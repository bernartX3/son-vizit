// Pişirmeyi çekirdeklere dağıtır: harita büyük, iş bölge bölge bağımsız.

import { bakeZones } from './bakeZones.js';

const MAX_WORKERS = 6;

export async function bakeWorld(level, metres) {
  const zones = level.zones.map((zone) => zone.id);
  const count = Math.min(MAX_WORKERS, Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
  // Karmaşık nesnelerin prototipi olmadığı için harita olduğu gibi kopyalanabilir.
  const parts = await Promise.all(share(level, zones, count).map((part) => bakePart(level, metres, part)));
  return parts.flat();
}

async function bakePart(level, metres, zones) {
  let worker;
  try {
    worker = new Worker(new URL('./bakeWorker.js', import.meta.url), { type: 'module' });
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = (event) => reject(new Error(event.message || 'Pişirme işçisi açılamadı'));
      worker.postMessage({ level, metres, zones });
    });
  } catch (error) {
    // İçerik güvenlik ilkesi işçiyi engelleyebilir: yavaş ama aynı sonuç.
    console.warn(error);
    return bakeZones(level, metres, new Set(zones));
  } finally {
    worker?.terminate();
  }
}

/** Yükü yüzey alanına göre dengeler: en ağır bölge en boş işçiye. */
function share(level, zones, count) {
  const cost = new Map(zones.map((id) => [id, 1]));
  for (const { zone, x0, y0, z0, x1, y1, z1 } of level.solids) {
    const [a, b, c] = [x1 - x0, y1 - y0, z1 - z0];
    cost.set(zone, cost.get(zone) + (a * b + b * c + a * c) * 2);
  }
  for (const { zone } of level.props) cost.set(zone, cost.get(zone) + 12);
  const parts = Array.from({ length: count }, () => ({ zones: [], cost: 0 }));
  for (const id of [...zones].sort((a, b) => cost.get(b) - cost.get(a))) {
    const lightest = parts.reduce((best, part) => (part.cost < best.cost ? part : best));
    lightest.zones.push(id);
    lightest.cost += cost.get(id);
  }
  return parts.filter((part) => part.zones.length > 0).map((part) => part.zones);
}
