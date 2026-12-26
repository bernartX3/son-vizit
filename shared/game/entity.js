import { Director } from './director.js';
import { Senses, active, distance, listen, withinReach } from './senses.js';

const SPEED = { patrol: 1.25, retreat: 1.25, investigate: 1.9, search: 1.25, hunt: 3.7, attack: 3.7 };
const TO_VOICE = 2.7; // m/s: konuşmaya vizit adımıyla değil, hızlı yürüyerek gelir
const EPS = 1e-8;
const PINPOINT = 5; // m: saklanırken konuşanın yerini seçebildiği uzaklık

function point({ x, y, z }) {
  return { x, y, z };
}

export class Entity {
  constructor({ level, collision, nav, random }) {
    const spawn = level.entitySpawn ?? level.rounds[0] ?? level.spawn;
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.yaw = spawn.yaw ?? 0;
    this.speed = 0;
    this.round = 0;
    this.stop = 0;
    this.mode = 'dormant';
    this.targetId = null;
    this.wakeAt = 75 + 35 * random();
    this.elapsed = 0;
    this.timer = 0;
    this.rounds = level.rounds;
    this.collision = collision;
    this.nav = nav;
    this.random = random;
    this.director = new Director(level.rounds, random);
    this.senses = new Senses(collision, (level.hideSpots ?? []).filter((spot) => spot.type !== 'koltuk'));
    this.noises = [];
    this.alarms = [];
    this.deferred = [];
    this.unreachable = new Map();
    this.doors = new Map();
    this.replan = 0;
    this.doorWait = 0;
  }

  snapshot() {
    const { x, y, z, yaw, mode, speed, targetId, round } = this;
    return { x, y, z, yaw, mode, speed, targetId, round };
  }

  hear(noise) {
    this.noises.push({ ...noise });
  }

  step(dt, view) {
    this.events = [];
    this.dt = dt;
    this.speed = 0;
    this.elapsed = Math.max(this.elapsed + dt, view.time ?? 0);
    this.timer -= dt;
    this.replan -= dt;
    this.doorWait -= dt;
    this.pace = 1 + 0.015 * (view.stage - 1);
    this.#doors(view.doors);
    this.director.step(dt, this, view.players);
    const noise = this.#listen(view.players);
    if (this.mode === 'dormant' && (this.elapsed >= this.wakeAt || view.stage > 1 || this.alarms.length)) {
      this.#bell();
    }
    const resting = this.mode === 'dormant' || this.mode === 'retreat' || this.recovering;
    const { noticed, witness } = this.senses.observe(dt, this, view, resting ? null : this.director);
    if (this.mode === 'dormant') return this.events;

    const target = view.players.find((p) => p.id === this.targetId);
    if (witness && (!target || target.hidden === witness.id)) {
      this.#search(witness.enter);
    } else if (this.mode === 'attack') {
      this.#attack(target);
    } else if (this.mode === 'hunt') {
      this.#hunt(target, noise);
    } else {
      const candidates = noticed.filter((p) => {
        const blocked = this.unreachable.get(p.id);
        return !blocked || distance(blocked, p) > 0.75;
      });
      if (candidates.length) this.#pursue(this.director.choose(this, candidates));
      else this.#visit(view.players, noise);
    }
    return this.events;
  }

  #mode(mode) {
    this.mode = mode;
    this.timer = 0;
    this.path = null;
    if (mode !== 'attack' && mode !== 'hunt') this.targetId = null;
  }

  #listen(players) {
    let best = null;
    for (const noise of this.noises) {
      const signal = listen(this.collision, this, noise, this.random);
      if (!signal) continue;
      // Görev sesleri av veya toparlanma yüzünden kaybolmamalı.
      if (signal.urgent) {
        const same = (a) => a.kind === signal.kind;
        if (!this.alarms.some(same) && !this.deferred.some(same)) this.alarms.push(signal);
        continue;
      }
      const source = players.find((p) => p.id === noise.playerId);
      if (source && !active(source)) continue;
      if (this.mode === 'dormant' && noise.radius >= 12 && (noise.kind === 'speech' || distance(this, noise) < 4)) {
        this.wakeAt -= Math.min(15, signal.strength);
      }
      if (!best || signal.strength > best.strength) best = signal;
    }
    if (best?.kind === 'speech' && distance(this, best) < PINPOINT) {
      best.den = this.senses.betray(best.playerId);
      if (best.den) Object.assign(best, point(best.den.enter));
    }
    this.noises.length = 0;
    return best;
  }

  #bell() {
    this.round++;
    this.stop = 0;
    this.events.push({ type: 'bell' });
    this.#mode('patrol');
  }

  #visit(players, noise) {
    if (this.mode === 'retreat' && (this.protected || !(this.alarms.length || noise?.kind === 'speech'))) {
      if (this.timer <= EPS) this.#resume();
      else if (this.away.length && this.#walk(this.away[0]) === null) this.away.shift();
      return;
    }
    let signal = this.alarms[0] ?? noise;
    if (signal?.den && this.mode === 'search') {
      // Zaten başında arıyor. Aynı sese yeniden yürüse dolabı hiç açamazdı.
      this.#suspect(signal.den);
      signal = null;
    }
    if (signal && this.mode !== 'investigate') {
      this.#mode('investigate');
      this.#follow(signal);
      if (signal.kind === 'speech') this.events.push({ type: 'voice', kind: 'mutter' });
    }
    if (this.mode === 'investigate') {
      if (signal && (signal.urgent || distance(signal, this.source) > 1)) this.#follow(signal);
      const arrived = this.#walk(this.source);
      if (arrived !== false) {
        if (this.source.urgent) {
          this.alarms.shift();
          if (!arrived) this.deferred.push(this.source);
        }
        this.#search(this);
      }
    } else if (this.mode === 'search') {
      this.#inspect(players);
    } else {
      this.#patrol();
    }
  }

  #follow(signal) {
    this.source = signal;
    if (signal.kind === 'speech') this.events.push({ type: 'heard', playerId: signal.playerId });
  }

  #suspect(spot) {
    if (this.points[0]?.spot === spot) return;
    this.points = [{ ...spot.enter, spot }, ...this.points.filter((goal) => goal.spot !== spot)];
    this.path = null;
    this.timer = 0;
  }

  #resume() {
    if (this.stop >= this.rounds.length) this.#bell();
    else this.#mode('patrol');
  }

  #patrol() {
    if (this.timer > EPS) return this.#look();
    if (this.stop >= this.rounds.length) return this.#retreat();
    if (!this.path && !this.extra) {
      const extra = this.director.detour(this);
      if (extra !== this.rounds[this.stop]) this.extra = extra;
    }
    const stop = this.extra ?? this.rounds[this.stop];
    const arrived = this.#walk(stop);
    if (arrived === false) return;
    if (!this.extra) this.stop++;
    this.extra = null;
    this.path = null;
    if (arrived) {
      this.timer = stop.wait;
      this.events.push({ type: 'voice', kind: 'mutter' });
    }
  }

  #retreat(protectedTime = 0) {
    this.#mode('retreat');
    this.protected = protectedTime > 0;
    this.timer = protectedTime || 25 + this.random() * 25;
    this.away = this.director.retreat(this);
    this.extra = null;
  }

  #look() {
    this.yaw += this.dt * 1.4 * Math.cos(this.timer * 1.5);
  }

  #search(center) {
    this.#mode('search');
    this.events.push({ type: 'voice', kind: 'breath' });
    this.points = this.senses.searchPoints(center, this.random);
  }

  #inspect(players) {
    if (this.timer > EPS) return this.#look();
    const goal = this.points[0];
    if (!goal) {
      if (this.director.needsRest || this.stop >= this.rounds.length) this.#retreat();
      else this.#mode('patrol');
      return;
    }
    let close = this.#nearSpot(goal);
    if (!close) {
      if (this.#walk(goal) === false) return;
      close = this.#nearSpot(goal);
    }
    if (close) {
      this.events.push({ type: 'search-spot', id: goal.spot.id });
      const p = this.senses.inspect(goal.spot, players, this.random, this.director.solo);
      if (p) {
        this.events.push({ type: 'drag-out', playerId: p.id });
        return this.#pursue(p, goal);
      }
    }
    this.path = null;
    this.points.shift();
    this.timer = 0.7 + this.random() * 0.8;
  }

  #nearSpot(goal) {
    return goal.spot && distance(this, goal.spot.inside) <= 1.2 && withinReach(this.collision, this, goal, 1.2);
  }

  #pursue(p, position = p) {
    this.#mode('hunt');
    this.director.pursue(p.id);
    this.targetId = p.id;
    this.last = point(position);
    this.ahead = null;
    this.checked = false;
    this.unseen = 0;
    this.patience = (this.director.solo ? 3.5 : 6) + this.random() * 3;
    this.events.push({ type: 'spotted', playerId: p.id }, { type: 'voice', kind: 'roar' });
  }

  #hunt(p, noise) {
    if (!active(p)) return this.#lose();
    const visible = this.senses.memory.get(p.id).visible;
    if (visible) {
      const dx = p.x - this.last.x;
      const dz = p.z - this.last.z;
      const d = Math.hypot(dx, dz);
      this.last = point(p);
      this.ahead = d > EPS ? { x: p.x + 3 * dx / d, y: p.y, z: p.z + 3 * dz / d } : null;
      this.unseen = 0;
      this.checked = false;
      if (this.#canHit(p)) {
        this.#mode('attack');
        this.timer = 0.55;
        // Yürüyen hedef hazırlık boyunca 1,27 m ilerler. Son adımın
        // yönünü şimdi sabitle ki yana kaçmak mümkün olsun.
        const away = dx * (p.x - this.x) + dz * (p.z - this.z);
        this.lunge = away > EPS ? { x: p.x + 0.55 * dx / d, y: p.y, z: p.z + 0.55 * dz / d } : null;
        return;
      }
    } else {
      this.unseen += this.dt;
      if (noise?.playerId === p.id) {
        if (noise.den) return this.#search(noise.den.enter);
        this.ahead = noise;
        this.unseen = 0;
      }
      if (this.unseen >= this.patience) return this.#lose();
    }
    const goal = this.checked ? this.ahead : this.last;
    if (!goal) return this.#look();
    const arrived = this.#walk(goal);
    if (visible && arrived !== false && !this.#canHit(p)) {
      // Alçak geçitte görünen ama ulaşılamayan hedef aynı avı yeniden başlatmasın.
      this.unreachable.set(p.id, point(p));
      return this.#lose();
    }
    if (!visible && arrived !== false) {
      if (this.checked) this.ahead = null;
      this.checked = true;
      this.path = null;
    }
  }

  #lose() {
    this.events.push({ type: 'lost', playerId: this.targetId });
    this.#search(this);
  }

  #canHit(p) {
    return active(p) && p.hidden == null && withinReach(this.collision, this, p, 1.1);
  }

  #attack(p) {
    if (!active(p)) this.targetId = null;
    if (this.recovering) {
      if (this.timer <= EPS) {
        this.recovering = false;
        this.#retreat(this.director.hit());
      }
    } else if (!active(p)) {
      this.#search(this);
    } else {
      if (this.lunge && this.#walk(this.lunge) !== false) this.lunge = null;
      if (this.timer > EPS) return;
      if (!this.#canHit(p)) return this.#mode('hunt');
      this.events.push({ type: 'attack', playerId: p.id });
      this.recovering = true;
      this.timer = 2;
    }
  }

  #doors(doors) {
    for (const [id, door] of doors) {
      const locked = door.locked ?? Boolean(door.def.lock ?? door.def.locked);
      const cost = door.open ? 0 : locked ? Infinity : 1;
      if (cost !== this.doors.get(id)) {
        this.doors.set(id, cost);
        this.path = null;
        this.unreachable.clear();
        this.alarms.push(...this.deferred);
        this.deferred.length = 0;
      }
    }
  }

  #turn(node) {
    const delta = Math.atan2(this.x - node.x, this.z - node.z) - this.yaw;
    const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
    const limit = this.dt * (this.mode === 'hunt' ? 5.5 : 3);
    this.yaw += Math.max(-limit, Math.min(limit, angle));
    return Math.max(0.15, Math.cos(angle));
  }

  // false: yolda, true: vardı, null: ulaşılamıyor.
  #walk(goal) {
    if (this.doorWait > EPS) return false;
    if (this.opening != null) {
      const closed = this.doors.get(this.opening) !== 0;
      this.opening = null;
      if (closed && this.path) return null;
    }
    if (!this.path || distance(this.goal, goal) > 0.4) {
      if (this.replan <= EPS) {
        this.replan = 0.25;
        this.goal = point(goal);
        this.path = this.nav.findPath(this, goal, (id) => this.doors.get(id) ?? Infinity);
        if (!this.path?.length) return null;
        // Hareketli hedefte her hesapta en yakın düğüme geri adım atma.
        if (this.path.length > 1 && !this.path[0].door && distance(this, this.path[0]) < 0.22) this.path.shift();
      } else if (!this.path?.length) {
        return false;
      }
    }
    if (!this.path.length) return true;
    const speed = (this.mode === 'investigate' && this.source.kind === 'speech' ? TO_VOICE : SPEED[this.mode]) * this.pace * this.#turn(this.path[0]);
    let budget = speed * this.dt;
    while (this.path.length && budget > EPS) {
      const node = this.path[0];
      const d = distance(this, node);
      if (node.door != null && this.doors.get(node.door) !== 0 && d <= 0.4) {
        if (this.mode === 'attack' || this.doors.get(node.door) === Infinity) return null;
        this.opening = node.door;
        this.events.push({ type: 'door', id: node.door, open: true });
        this.doorWait = this.mode === 'hunt' ? 0.35 : 0.7;
        return false;
      }
      const travel = Math.min(d, budget);
      const f = d ? travel / d : 0;
      this.x += (node.x - this.x) * f;
      this.y += (node.y - this.y) * f;
      this.z += (node.z - this.z) * f;
      this.speed += travel / this.dt;
      budget -= travel;
      if (d <= travel) this.path.shift();
    }
    return !this.path.length && distance(this.goal, goal) <= 0.4;
  }
}
