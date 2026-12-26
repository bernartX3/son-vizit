import { active, distance } from './senses.js';

export class Director {
  constructor(rounds, random) {
    this.rounds = rounds;
    this.random = random;
    this.tension = 0;
    this.quiet = 0;
    this.recent = 0;
    this.lastId = null;
  }

  step(dt, entity, players) {
    this.players = players.filter(active);
    this.solo = this.players.length <= 1;
    const chase = entity.mode === 'hunt' || entity.mode === 'attack';
    const near = this.players.some((p) => Math.abs(entity.y - p.y) < 2 && distance(entity, p) < 6);
    const pressure = chase ? 0.05 : near ? 0.012 : -0.018;
    this.tension = Math.max(0, Math.min(1, this.tension + pressure * dt));
    this.recent = Math.max(0, this.recent - dt);
    if (chase || near || entity.mode === 'dormant') this.quiet = 0;
    else if (entity.mode === 'patrol') this.quiet += dt;
  }

  attention(id) {
    if (this.solo) return 0.8;
    return this.recent > 0 && id === this.lastId ? 0.55 : 1;
  }

  choose(from, noticed) {
    let best = null;
    let score = Infinity;
    for (const p of noticed) {
      const d = distance(from, p) + (p.id === this.lastId ? 7 : 0) + (p.status === 'hurt' ? 2 : 0);
      if (d < score) {
        best = p;
        score = d;
      }
    }
    return best;
  }

  pursue(id) {
    this.lastId = id;
    this.tension = Math.min(1, this.tension + (this.recent > 0 ? 0.45 : 0.16));
    this.recent = 35;
    this.quiet = 0;
  }

  hit() {
    this.tension = 1;
    // Yalnız oyuncuyu kaldıracak kimse yok: ilk vuruştan sonra toparlanacak vakti olsun.
    return (this.solo ? 20 : 8) + this.random() * (this.solo ? 5 : 4);
  }

  get needsRest() {
    return this.tension >= (this.solo ? 0.65 : 0.85);
  }

  // Sıradaki yatağı atlamadan, sessiz geçen vizite bir ara durak ekle.
  detour(from) {
    if (!this.rounds.length || this.quiet < (this.solo ? 70 : 48) || this.tension > 0.3) return null;
    this.quiet = 0;
    const p = this.choose(from, this.players.filter((p) => p.hidden == null));
    if (!p) return null;
    const near = this.rounds.reduce((best, stop) => distance(stop, p) < distance(best, p) ? stop : best);
    return distance(near, from) > 1 ? near : null;
  }

  retreat(from) {
    this.quiet = 0;
    this.tension *= 0.35;
    const score = (stop) => {
      const d = distance(from, stop);
      if (!this.players.length) return d;
      return Math.min(...this.players.map((p) => distance(stop, p))) + 0.3 * d;
    };
    return this.rounds.slice().sort((a, b) => score(b) - score(a));
  }
}
