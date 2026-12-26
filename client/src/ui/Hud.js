// Oyun içi göstergeler. DOM'a yalnız değer değişince dokunur.

import { ITEM_NAMES, SLOTS } from '@shared/game/objectives.js';
import { LOUD } from '@shared/voice.js';

import { listNames, onLanguage, t } from '../core/language.js';
import { PLAYER_COLORS } from './Menu.js';

const $ = (id) => document.getElementById(id);

const HIDE_TEXT = { dolap: 'Dolaba gir', yatak: 'Yatağın altına gir', masa: 'Masanın altına gir', perde: 'Paravanın arkasına geç', koltuk: 'Arabaya bin' };
const STATION_TEXT = {
  fusebox: 'Sigorta tak', generator: 'Jeneratörü çalıştır (basılı tut)', chain: 'Zinciri kes (basılı tut)',
  pano: 'Filmi panoya tak', kasa: 'Kasayı aç (basılı tut)', kunye: 'Künyeyi as',
};
const INTRO_STATION = { direksiyon: 'Direksiyona geç', koltuk: 'Arabaya bin', 'bahce-kapisi': 'Kapıyı aç', giris: 'İçeri gir', yatak: 'Yat' };
const CREW_TEXT = { hurt: '{ad}, yaralı', down: '{ad}, yerde', dead: '{ad}, öldü', escaped: '{ad}, kaçtı' };

export class Hud {
  constructor() {
    this.root = $('hud');
    this.prompt = $('prompt');
    this.promptText = $('prompt-text');
    this.messageBox = $('message');
    this.battery = $('battery');
    this.cells = [...$('battery-cells').children];
    this.spares = $('spares');
    this.stamina = $('stamina');
    this.staminaFill = $('stamina-fill');
    this.debugBox = $('debug');
    this.messageTime = 0;
    this.heardTime = 0;
    this.toldAt = -Infinity;
    this.cache = {};
    this.frames = [];
    this.debugAt = 0;
    onLanguage(() => { this.cache = {}; });
  }

  applySettings({ hudScale, showFps }) {
    this.root.style.zoom = String(hudScale);
    $('fps').hidden = !showFps;
  }

  show(visible) {
    this.root.hidden = !visible;
  }

  message(message, seconds = 3.2) {
    this.messageBox.textContent = t(message);
    this.messageBox.classList.add('on');
    this.messageTime = seconds;
  }

  /** Arabanın radyosu: konuşulandan ayrı durur, kendiliğinden silinir. */
  radio(text) {
    const box = $('radio');
    box.textContent = t(text);
    box.getAnimations().forEach((a) => a.cancel());
    box.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: 6400 });
  }

  /** Başhekim oyuncunun konuşmasını duydu ve sese geliyor. */
  heard() {
    this.heardTime = 2;
    const now = performance.now();
    if (now - this.toldAt > 20_000) this.message('Başhekim sesini duydu.');
    this.toldAt = now;
  }

  /** Göz kırpma: dolaba girip çıkarken kameranın sıçramasını örter. */
  blink() {
    $('blink').getAnimations().forEach((a) => a.cancel());
    $('blink').animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
  }

  /** Başka bir yerde uyanış: uzun karanlık, sonra ağır ağır açılan göz. */
  wake() {
    $('blink').getAnimations().forEach((a) => a.cancel());
    $('blink').animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0.3, offset: 0.7 }, { opacity: 0.8, offset: 0.78 }, { opacity: 0 }], { duration: 3200 });
  }

  update(session, dt, watching = null, voice = null) {
    const { player } = session;
    if (this.messageTime > 0) {
      this.messageTime -= dt;
      if (this.messageTime <= 0) this.messageBox.classList.remove('on');
    }
    this.#prompt(session);
    this.#hold(session.hold);
    const scene = Boolean(session.intro && !session.intro.walking);
    this.#set('scene', scene, () => this.root.classList.toggle('scene', scene));
    this.#tasks(session.intro ? introTasks(session) : session.aboard ? boardTasks(session) : session.goals.tasks);
    this.#crew(session, voice);
    this.heardTime = Math.max(0, this.heardTime - dt);
    this.#mic(voice);
    this.#belt(player);

    const down = player.status === 'down' && !session.intro;
    this.#set('down', down ? Math.ceil(session.bleed) : null, (left) => {
      $('downed').hidden = left === null;
      $('downed-text').textContent = t('Bir arkadaşın {n} saniye içinde kaldırmazsa ölürsün.', { n: left });
    });
    this.#set('watching', watching, () => {
      $('watching').hidden = watching === null;
      $('watching').textContent = watching ? t('{ad} izleniyor. Değiştirmek için tıkla.', { ad: watching }) : '';
    });
    this.#set('alive', session.intro ? 'ok' : player.status, (status) => this.root.classList.toggle('gone', status === 'dead' || status === 'escaped'));
  }

  #prompt(session) {
    const target = session.target();
    const label = target ? t(describe(target, session.goals)) : '';
    this.#set('prompt', label, () => {
      this.prompt.classList.toggle('on', label !== '');
      if (label) this.promptText.textContent = label;
    });
  }

  #hold(hold) {
    const amount = hold ? Math.round(hold.progress * 100) : null;
    this.#set('hold', amount, () => {
      $('hold').classList.toggle('on', amount !== null);
      if (amount !== null) $('hold-fill').style.strokeDashoffset = String(100 - amount);
    });
  }

  #tasks(messages) {
    const tasks = messages.map((message) => t(message));
    this.#set('tasks', tasks.join('\n'), () => {
      $('tasks').replaceChildren(...tasks.map((text) => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
    });
  }

  #crew(session, voice) {
    const rows = session.others.map(({ id, name, color, status, away }) => ({
      color, text: t(away ? '{ad}, bağlantısı koptu' : CREW_TEXT[status] ?? '{ad}', { ad: name }), talking: voice?.talking(id) ?? false,
    }));
    this.#set('crew', JSON.stringify(rows), () => {
      $('crew').replaceChildren(...rows.map(({ color, text, talking }) => {
        const item = document.createElement('li');
        item.style.setProperty('--who', PLAYER_COLORS[color]);
        item.classList.toggle('talking', talking);
        item.textContent = text;
        return item;
      }));
    });
  }

  /** Mikrofon açıkken görünür; ses gerçekten gidiyorsa parlar. */
  #mic(voice) {
    const mode = voice?.open ? voice.settings.micMode : null;
    this.#set('mic', mode, () => {
      $('mic').hidden = mode === null;
      $('mic-key').hidden = mode !== 'bas';
    });
    const sending = mode !== null && voice.sending;
    this.#set('sending', sending, () => $('mic').classList.toggle('on', sending));
    const strain = mode === null ? 0 : Math.round(voice.strain * 50) / 50;
    this.#set('strain', strain, () => {
      $('strain-fill').style.transform = `scaleX(${strain})`;
      $('strain').classList.toggle('loud', strain >= LOUD);
    });
    const heard = this.heardTime > 0;
    this.#set('heard', heard, () => $('mic').classList.toggle('heard', heard));
  }

  #belt(player) {
    const cells = Math.ceil(player.battery * 4 - 0.001);
    this.#set('cells', cells, () => {
      this.cells.forEach((cell, i) => cell.classList.toggle('full', i < cells));
      this.battery.classList.toggle('low', cells <= 1);
    });
    this.#set('spares', player.spares, () => {
      this.spares.textContent = player.spares > 0 ? `+${player.spares}` : '';
    });
    this.#set('flash', player.flashlightOn, () => this.battery.classList.toggle('on', player.flashlightOn));
    this.#set('pills', player.pills, () => {
      $('pills').classList.toggle('on', player.pills > 0);
      $('pills-text').textContent = t('İlaç {n}', { n: player.pills });
    });
    const needsPill = player.pills > 0 && (player.status === 'hurt' || player.sanity < 0.35);
    this.#set('needsPill', needsPill, () => $('pills').classList.toggle('needed', needsPill));

    const stamina = Math.round(player.stamina * 200) / 200;
    this.#set('stamina', stamina, () => {
      this.staminaFill.style.transform = `scaleX(${stamina})`;
      this.stamina.classList.toggle('on', stamina < 1);
    });
    this.#set('exhausted', player.exhausted, () => this.stamina.classList.toggle('empty', player.exhausted));
  }

  #set(key, value, apply) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  frame(elapsed) {
    this.frames.push(elapsed);
    if (this.frames.length > 120) this.frames.shift();
    this.fpsWait = (this.fpsWait ?? 0) - elapsed;
    if (this.fpsWait > 0 || $('fps').hidden) return;
    this.fpsWait = 500;
    const recent = this.frames.slice(-60);
    $('fps').textContent = `${Math.round((recent.length * 1000) / recent.reduce((sum, ms) => sum + ms, 0))} FPS`;
  }

  toggleDebug() {
    this.debugBox.hidden = !this.debugBox.hidden;
  }

  debug({ pipeline, session, time, zones }) {
    if (this.debugBox.hidden || time - this.debugAt < 0.25) return;
    this.debugAt = time;
    const { render } = pipeline.renderer.info;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
    const worst = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
    const lines = [
      `${(1000 / mean).toFixed(0)} FPS   ort ${mean.toFixed(1)} ms   en kötü %1 ${worst.toFixed(1)} ms`,
      `çizim ${render.calls}   üçgen ${(render.triangles / 1000).toFixed(0)}k   ${pipeline.internalSize.join('x')} (${pipeline.scale.value.toFixed(2)})`,
    ];
    if (session) {
      const { player } = session;
      lines.push(
        `x ${player.x.toFixed(2)}  y ${player.y.toFixed(2)}  z ${player.z.toFixed(2)}   akıl ${player.sanity.toFixed(2)}`,
        `bölge ${zones ? [...zones].join(' ') : ''}`,
      );
    }
    this.debugBox.textContent = lines.join('\n');
  }
}

function describe({ kind, id, entity }, goals) {
  if (kind === 'leave') return id.startsWith('koltuk-') ? 'Arabadan in' : 'Çık';
  if (kind === 'friend') return ['Kaldır: {ad} (basılı tut)', { ad: entity.name }];
  if (kind === 'item') return ['Al: {esya}', { esya: [ITEM_NAMES[entity.def.kind]] }];
  if (kind === 'door') return entity.open ? 'Kapat' : 'Aç';
  if (kind === 'hide') return HIDE_TEXT[entity.def.type];
  const { type } = entity.def;
  if (type === 'generator' && goals.power) return '';
  if (type === 'chain' && goals.chainCut) return '';
  if (type === 'kasa' && goals.keys.includes('key:bati')) return '';
  if (type in SLOTS && goals[SLOTS[type].placed] >= SLOTS[type].needed) return '';
  return STATION_TEXT[type] ?? INTRO_STATION[type] ?? '';
}

/** Arabada bekleyene kimin eksik olduğu söylenir. */
function boardTasks({ others }) {
  const missing = others.filter((p) => !p.away && p.status !== 'dead' && !p.hidden?.startsWith('koltuk-'));
  return missing.length > 0 ? [['Beklenen: {adlar}', { adlar: listNames(missing.map((p) => p.name)) }]] : [];
}

/** Açılışta ne yapılacağı. Kendiliğinden giden sahnelerde yazı yoktur. */
function introTasks({ intro, others, players, you }) {
  const { chapter, seat, state, scene } = intro;
  if (chapter === 'ev') {
    if (seat < 0) return ['Evden çık, arabaya bin'];
    const left = others.filter((p) => !p.away && !state.w.includes(p.id)).length;
    return left > 0 ? [left === 1 ? 'Bir arkadaşını bekle' : ['Beklenen arkadaş: {n}', { n: left }]] : [];
  }
  if (intro.route && !scene) {
    const driver = state.w[0];
    return [driver === you ? (intro.homeward ? 'Eve sür' : 'Hastaneye sür') : ['Arabayı süren: {ad}', { ad: players.get(driver)?.name ?? '…' }]];
  }
  if (chapter === 'gece' && !intro.lost) return [seat < 0 ? 'Eve gir, bir yatağa yat' : 'Gözlerini dinlendir'];
  if (chapter === 'bahce' && !state.f) return [state.g ? 'Binaya gir' : 'Bahçe kapısını aç'];
  return [];
}
