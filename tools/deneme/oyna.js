// Botlarla gerçek haritada tam maçlar: node tools/deneme/oyna.js [maç sayısı] [oyuncu sayıları] [sus|temkinli|geveze]
// Örnek: node tools/deneme/oyna.js 8 2,4 geveze

import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

import { Room } from '../../shared/game/room.js';
import { buildHospital } from '../../shared/level/hastane.js';
import { NavGrid } from '../../shared/nav.js';
import { Team } from './bot.js';

const LIMIT = 45 * 60;
const WALL = 20_000; // ms: bir maçın hesabı bundan uzun sürerse bot bir yerde dönüp duruyordur

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function play(level, nav, seed, count, talk) {
  const random = seeded(seed * 7919 + count);
  const marks = {};
  let strikes = 0;
  let heard = 0;
  let team;
  const room = new Room({
    level, nav, random,
    emit: (to, type, data) => {
      if (type === 'strike') strikes++;
      if (type === 'entity' && data.type === 'heard') heard++;
      if (type === 'goals') marks[data.stage] ??= Math.round(room.time);
      if (type === 'status' && data.status === 'dead') marks.dead ??= Math.round(room.time);
    },
  });
  room.start(Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Bot ${i}`, color: i })));
  team = new Team(room, nav, seeded(seed + 1), talk);
  const began = performance.now();
  while (!room.result && !room.intro && room.time < LIMIT) { // araba kalkınca maç bitmiştir
    if (performance.now() - began > WALL) {
      team.log.push(`yavaş #${seed}: ${team.bots.map((b) => `${b.job?.type} ${b.job?.id ?? b.job?.zone} @${[b.body.x, b.body.y, b.body.z].map((v) => v.toFixed(1))} ${b.body.status}`).join(' | ')}`);
      break;
    }
    team.tick();
    room.tick();
  }
  for (const id of room.intro?.lost ?? []) {
    const bot = team.bots.find((b) => b.id === id);
    team.log.push(`arabaya yetişemedi: ${bot.body.status} ${bot.job?.type ?? '-'} kat ${Math.round(bot.body.y / 4)}`);
  }
  return {
    seed, count, result: room.intro ? 'won' : room.result ?? 'süre', minutes: +(room.time / 60).toFixed(1), stage: room.objectives.stage, marks, strikes, heard,
    escaped: room.intro ? count - room.intro.lost.length : 0,
    hides: team.bots.reduce((s, b) => s + b.stats.hides, 0),
    chased: Math.round(team.bots.reduce((s, b) => s + b.stats.chased, 0)),
    log: team.log,
  };
}

if (isMainThread) {
  const matches = Number(process.argv[2] ?? 6);
  const counts = (process.argv[3] ?? '1,2,4').split(',').map(Number);
  const talk = process.argv[4] ?? 'sus';
  const jobs = counts.flatMap((count) => Array.from({ length: matches }, (_, i) => ({ seed: i + 1, count, talk })));
  const results = [];
  const size = Math.min(jobs.length, Math.max(1, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: size }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => (jobs.length ? worker.postMessage(jobs.shift()) : worker.terminate().then(resolve));
    worker.on('message', (r) => { if (r !== 'hazır') results.push(r); next(); });
    worker.on('error', reject);
  })));
  results.sort((a, b) => a.count - b.count || a.seed - b.seed);
  for (const r of results) {
    const marks = Object.entries(r.marks).map(([k, s]) => `${k}:${(s / 60).toFixed(1)}`).join(' ');
    console.log(`${r.count} kişi #${r.seed} ${r.result} ${r.minutes} dk | aşama ${r.stage} (${marks}) | vuruş ${r.strikes} duyulma ${r.heard} saklanma ${r.hides} av ${r.chased} sn çıkan ${r.escaped}`);
  }
  for (const count of counts) {
    const of = results.filter((r) => r.count === count);
    const won = of.filter((r) => r.result === 'won').map((r) => r.minutes).sort((a, b) => a - b);
    const mean = (key) => (of.reduce((s, r) => s + r[key], 0) / of.length).toFixed(1);
    console.log(`== ${talk}, ${count} kişi: vuruş ${mean('strikes')} duyulma ${mean('heard')} av ${mean('chased')} sn | ${won.length}/${of.length} kazanıldı, ortanca ${won[Math.floor(won.length / 2)] ?? '-'} dk`);
  }
  const issues = new Map();
  for (const line of results.flatMap((r) => r.log)) issues.set(line, (issues.get(line) ?? 0) + 1);
  for (const [line, n] of [...issues].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(n, line);
} else {
  const level = buildHospital();
  const nav = new NavGrid(level);
  parentPort.on('message', ({ seed, count, talk }) => parentPort.postMessage(play(level, nav, seed, count, talk)));
  parentPort.postMessage('hazır');
}
