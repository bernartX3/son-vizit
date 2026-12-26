// Açılışın ve sonun yazılı katmanı: siyah ekranda hikâye, sahne geçişlerinin perdesi,
// sinema bantları ve atlama oyu. Zamanı kendisi saymaz, açılışın durumundan okur.

import { LEAVE_SECONDS, SLEEP, STORY, STORY_PAGE, STORY_SECONDS } from '../../../shared/intro/script.js';
import { GATE } from '../../../shared/intro/land.js';
import { listNames, onLanguage, put } from '../core/language.js';
import { clock } from './clock.js';

const $ = (id) => document.getElementById(id);

const FADE_IN = { ev: 2.6, yol: 1.8, bahce: 2, kilit: 1.1, kalkis: 0.7, donus: 1.8, gece: 2.2 }; // sn: bölüm karanlıktan açılır
const LEAVE = 1.1; // sn: kararma

export class Prologue {
  constructor() {
    this.root = $('intro');
    this.curtain = $('curtain');
    this.note = $('story-note');
    this.skip = $('skip');
    this.cache = {};
    this.parked = 0;
    this.lids = [...document.querySelectorAll('.lid')];
    $('morning').querySelector('img').src = `${import.meta.env.BASE_URL}dokular/sabah.webp`;
    this.lines = STORY.map((line) => {
      if (line.note) return { ...line, node: this.note };
      const node = document.createElement('p');
      put(node, line.text);
      $(`story-${line.page}`).append(node);
      return { ...line, node };
    });
    onLanguage(() => { for (const key of ['skip', 'tale']) delete this.cache[key]; });
  }

  hide() {
    this.root.hidden = true;
    this.cache = {};
    this.root.classList.remove('sleeping', 'telling', 'bars');
    for (const id of ['ending', 'ending-0', 'ending-1', 'morning']) $(id).classList.remove('on');
  }

  /** @param {object|null} intro oturumun açılış kopyası */
  update(dt, intro, alone) {
    if (!intro) {
      if (!this.root.hidden) this.hide();
      return;
    }
    this.root.hidden = false;
    const { chapter, t, state } = intro;
    const telling = chapter === 'hikaye';
    this.#set('telling', telling, () => this.root.classList.toggle('telling', telling));
    if (telling) this.#tell(t);
    if (chapter === 'uyku') this.#sleep(t, state.r);
    const bars = intro.scene && !telling && chapter !== 'uyku';
    this.#set('bars', bars, () => this.root.classList.toggle('bars', bars));
    this.#set('dark', Math.round(this.#darkness(dt, intro) * 200) / 200, (v) => { this.curtain.style.opacity = String(v); });
    this.#set('skip', `${state.v}/${state.n}`, () => {
      this.skip.classList.toggle('voted', state.v > 0);
      put($('skip-text'), alone ? 'Geç' : ['Geç ({n}/{hepsi})', { n: state.v, hepsi: state.n }]);
    });
  }

  /** Gözler iki kez kapanıp açılır, sonra kapanır; karanlıkta yazılar, ardından sabah. */
  #sleep(t, tale) {
    this.#set('sleeping', true, () => this.root.classList.add('sleeping'));
    const shut = SLEEP.shut;
    const heavy = Math.min(1, t / shut);
    const blink = heavy < 1 ? 0.34 * Math.sin(heavy * Math.PI * 5) ** 2 * (1 - heavy) : 0;
    const closed = Math.min(1, heavy ** 1.7 + blink);
    this.#set('lids', Math.round(closed * 300) / 300, (v) => {
      this.lids.forEach((lid, i) => { lid.style.transform = `translateY(${(i === 0 ? -1 : 1) * 118 * (1 - v)}%)`; });
    });
    this.#set('tale', Boolean(tale), () => {
      if (!tale) return;
      const { away, total, seconds } = tale;
      put($('ending-0'), away.length > 0 ? ['O geceden dönmeyen: {adlar}', { adlar: listNames(away) }] : total === 1 ? 'Karaçam arkanda kaldı.' : 'Karaçam arkanızda kaldı.');
      put($('ending-1'), away.length > 0 ? 'Vizit zili bir daha çalmadı.' : 'O gece vizit zili çalmadı.');
      const home = total - away.length;
      const crew = total === 1 ? ['Eve döndün.'] : away.length === 0 ? ['Hepiniz eve döndünüz.'] : ['Eve dönen: {n}/{hepsi}.', { n: home, hepsi: total }];
      put($('morning-text'), '{ekip} Gece {sure} sürdü.', { ekip: crew, sure: clock(seconds) });
    });
    const word = t >= SLEEP.morning - 0.6 ? 2 : t >= SLEEP.words[1] ? 1 : t >= SLEEP.words[0] ? 0 : -1;
    this.#set('word', word, (n) => {
      $('ending').classList.toggle('on', n === 0 || n === 1);
      $('ending-0').classList.toggle('on', n === 0);
      $('ending-1').classList.toggle('on', n === 1);
    });
    this.#set('morning', t >= SLEEP.morning, (on) => $('morning').classList.toggle('on', on));
  }

  #tell(t) {
    const page = t < STORY_PAGE ? 0 : 1;
    const over = t > STORY_SECONDS - LEAVE;
    this.#set('page', over ? 2 : page, (value) => { this.root.dataset.page = String(value); });
    const shown = this.lines.filter((line) => t >= line.at).length;
    this.#set('lines', shown, () => this.lines.forEach(({ node }, i) => {
      node.classList.toggle('on', i < shown);
      node.classList.toggle('past', i < shown - 1);
    }));
  }

  /** Perdenin koyuluğu: 1 tam siyah. */
  #darkness(dt, { chapter, t, state, shown, route }) {
    if (chapter === 'hikaye') return 1;
    if (chapter === 'uyku') return t >= SLEEP.shut ? 1 : 0;
    if (chapter === 'kalkis' && t > LEAVE_SECONDS - LEAVE) return Math.min(1, (t - LEAVE_SECONDS + LEAVE) / (LEAVE - 0.1));
    let dark = Math.max(0, 1 - t / FADE_IN[chapter]) ** 1.6;
    // Araba kapının önünde durunca ve binaya girilince kararır.
    const last = route?.sections.at(-1);
    const stopping = last && state.s === route.sections.length - 1 && shown.speed < 0.25 && Math.abs(shown.z - GATE.z - last.until) < 1.4;
    this.parked = stopping || state.f ? this.parked + dt : 0;
    dark = Math.max(dark, Math.min(1, this.parked / LEAVE));
    return dark;
  }

  #set(key, value, apply) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }
}
