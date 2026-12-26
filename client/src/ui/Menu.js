// Menü: solda yön levhaları (ana ekran, oda, duraklatma, sonuç), sağında açılan
// pano (oyna, ayarlar, oda...). Ne olacağına karar vermez; düğmeleri `actions` ile
// dışarı bildirir.

import { clock } from './clock.js';
import { readCode } from '@shared/invite.js';
import { LANGUAGES } from '@shared/i18n/translate.js';
import { LOUD } from '@shared/voice.js';

import { canChooseOutput } from '../audio/output.js';
import { canFullscreen } from '../core/fullscreen.js';
import { decimal, fit, onLanguage, percent, put, t } from '../core/language.js';
import { resetSettings } from '../core/settings.js';
import { QUALITY } from '../render/RenderPipeline.js';
import { KeyPanel } from './KeyPanel.js';

const $ = (id) => document.getElementById(id);

export const PLAYER_COLORS = ['#d9a441', '#6fa8a0', '#b86a5a', '#8d8fc0'];
const INVITE = {
  opening: 'Kod birkaç saniye içinde açılıyor',
  ready: 'Arkadaşların bu kodla katılır. Kopyalamak için koda tıkla.',
  link: 'Kod rehberine ulaşılamadı. Arkadaşlarına bağlantıyı gönder.',
  failed: 'Arkadaşların şu an katılamaz. Yeniden denemek için koda tıkla.',
};
const RESULT = { escaped: 'Kaçtı', dead: 'Öldü', down: 'Geride kaldı', ok: 'Geride kaldı', hurt: 'Geride kaldı' };

const MIC_HINT = {
  kapali: 'Arkadaşların seni duymaz, sen onları duyarsın.',
  bas: 'Tuşa basılı tuttuğun sürece sesin gider.',
  acik: 'Konuşmaya başlayınca kendiliğinden açılır, susunca kapanır.',
};
const HOME_PANEL = { lobby: 'lobby', result: 'result' }; // bu ekranlarda pano hep açıktır

export class Menu {
  /** @param actions create, join(code), solo, ready, copy, copyLink, mic, leave, resume, quit, resultDone, settings, fullscreen, friend(kimlik, düzey), voice(kendini duy), showDevices, testSound, view(ad), exit */
  constructor({ settings, actions, voice, discord = false }) {
    this.voice = voice;
    this.root = $('menu');
    this.panelBox = $('panel');
    this.title = $('title');
    this.notice = $('notice');
    this.status = $('status');
    this.settings = settings;
    this.actions = actions;
    this.screen = 'home'; // levhalar: home | lobby | pause | result
    this.panel = null; // açık pano: play | lobby | result | settings | keys | exit
    this.rails = new Map([...document.querySelectorAll('[data-rail]')].map((el) => [el.dataset.rail, el]));
    this.panels = new Map([...document.querySelectorAll('[data-panel]')].map((el) => [el.dataset.panel, el]));

    const on = (id, action) => $(id).addEventListener('click', () => this.#run(action));
    on('create', actions.create);
    on('solo', actions.solo);
    on('ready', actions.ready);
    on('copy', actions.copy);
    on('copy-link', actions.copyLink);
    on('leave-lobby', actions.leave);
    on('mic-toggle', actions.mic);
    on('resume', actions.resume);
    on('quit', actions.quit);
    on('result-done', actions.resultDone);
    on('exit', actions.exit);
    on('show-devices', actions.showDevices);
    on('test-sound', actions.testSound);
    $('join-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.#run(() => actions.join(this.code));
    });
    // Kutu kod içindir ama yedek bağlantı da yapıştırılabilir.
    $('code').addEventListener('input', (event) => {
      const text = event.target.value.trim();
      if (!text.includes('/')) event.target.value = (readCode(text) ?? text.toLocaleUpperCase('en').replace(/[^A-Z]/g, '')).slice(0, 4);
      event.target.classList.toggle('link', text.includes('/'));
    });
    $('discord-row').hidden = !discord;
    $('output-row').hidden = !canChooseOutput;
    $('fullscreen-row').hidden = !canFullscreen;
    for (const sign of document.querySelectorAll('[data-open]')) {
      sign.addEventListener('click', () => this.open(this.panel === sign.dataset.open ? null : sign.dataset.open));
    }
    for (const id of ['panel-close', 'stay']) $(id).addEventListener('click', () => this.open(null));
    this.root.addEventListener('keydown', (event) => this.#key(event));
    this.#bindTabs();
    this.#bindSettings();
    this.keys = new KeyPanel({
      settings, list: $('key-list'), say: (message) => this.say(message), onChange: () => actions.settings(settings),
    });
    $('reset-keys').addEventListener('click', () => this.keys.reset());
    this.#bindReset();
    onLanguage(() => {
      this.refresh();
      this.actions.redraw();
    });

    // Fare, karanlıktaki levhaları gezen bir fener gibi aydınlatır.
    const lit = [...document.querySelectorAll('.lit')];
    this.root.addEventListener('pointermove', (event) => {
      for (const el of lit) {
        const box = el.getBoundingClientRect();
        if (box.width === 0) continue;
        const zoom = el.currentCSSZoom ?? 1;
        el.style.setProperty('--lx', `${(event.clientX - box.left) / zoom}px`);
        el.style.setProperty('--ly', `${(event.clientY - box.top) / zoom}px`);
      }
    });
  }

  get code() {
    return $('code').value.trim();
  }

  set code(value) {
    $('code').value = value;
  }

  get visible() {
    return !this.root.hidden;
  }

  /** Uyarı satırı. @param {string|Array} message çevrilecek mesaj */
  say(message) {
    put(this.notice, message);
  }

  /** İstek sürerken düğmeler kilitli; hata tabelada yazar. */
  async #run(action) {
    if (this.busy) return;
    this.busy = true;
    this.say('');
    this.root.classList.add('busy');
    try {
      await action();
    } catch (error) {
      this.say(error.message);
    } finally {
      this.busy = false;
      this.root.classList.remove('busy');
    }
  }

  loading(text) {
    put($('open-play'), text);
  }

  /** Oyun oynanabilir. Davetle gelen doğrudan katılma panosunu görür. */
  ready() {
    $('open-play').disabled = false;
    put($('open-play'), 'Oyna');
    if (this.code) {
      this.open('play');
      $('join').focus({ preventScroll: true });
    } else if (!this.panel) $('open-play').focus({ preventScroll: true });
  }

  /** @param {'home'|'lobby'|'pause'|'result'} screen */
  show(screen, notice = '') {
    this.screen = screen;
    if (screen === 'home') this.#friends([]);
    this.root.hidden = false;
    this.root.classList.toggle('at-home', screen === 'home');
    this.root.classList.toggle('over', screen === 'pause' || screen === 'result');
    if (screen !== 'result') put(this.title, 'Son Vizit');
    for (const [name, element] of this.rails) element.hidden = name !== screen;
    for (const sign of this.rails.get(screen).querySelectorAll('.sign')) fit(sign);
    fit(this.title);
    this.open(null, notice);
    if (screen === 'lobby') this.#watchVoice();
    this.rails.get(screen).querySelector('.sign:not(:disabled)')?.focus({ preventScroll: true });
  }

  /** Panoyu açar. null: kapatır, odadayken ve sonuçta kendi panosuna döner. */
  open(name, notice = '') {
    this.keys.cancel();
    const from = this.panel;
    const next = name ?? HOME_PANEL[this.screen] ?? null;
    this.panel = next;
    this.panelBox.hidden = next === null;
    this.root.classList.toggle('open', next !== null);
    for (const [key, element] of this.panels) element.hidden = key !== next;
    for (const sign of this.rails.get(this.screen).querySelectorAll('[data-open]')) {
      sign.setAttribute('aria-expanded', String(sign.dataset.open === next));
    }
    // Uyarı, sebep olan düğmenin yanında dursun.
    if (next) this.panelBox.append(this.notice);
    else this.status.before(this.notice);
    this.say(notice);
    if (next) {
      put($('panel-title'), this.panels.get(next).dataset.title);
      $('panel-close').hidden = next === HOME_PANEL[this.screen] || next === 'exit'; // çıkışta Vazgeç var
      this.panelBox.scrollTop = 0;
    }
    if (next !== from) {
      if (next) swing(this.panelBox);
      if (next === null) this.rails.get(this.screen).querySelector(`[data-open="${from}"]`)?.focus({ preventScroll: true });
      if (next === 'settings') this.say(this.voice.problem ?? '');
      if (from === 'settings') $('mic-monitor').checked = false;
      if (next === 'settings' || from === 'settings') this.#voiceSetting();
    }
    this.actions.view(next ?? 'home');
  }

  /** Esc panoyu kapatır, yukarı ve aşağı oklar levhalar arasında gezer. */
  #key(event) {
    if (event.key === 'Escape' && this.panel && this.panel !== HOME_PANEL[this.screen]) {
      event.preventDefault();
      this.open(null);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !event.target.matches('.sign, body, main')) return;
    const signs = [...this.rails.get(this.screen).querySelectorAll('.sign:not(:disabled)')];
    event.preventDefault();
    signs.at((signs.indexOf(event.target) + step) % signs.length)?.focus();
  }

  hide() {
    this.root.hidden = true;
  }

  fail(text) {
    for (const element of this.rails.values()) element.hidden = true;
    this.open(null);
    this.root.hidden = false;
    this.say(text);
  }

  setStatus({ connected, latency, error }) {
    this.status.classList.toggle('up', connected);
    put(this.status, connected
      ? latency === null ? 'Sunucu bağlı' : ['Sunucu bağlı, gecikme {n} ms', { n: latency }]
      : error ?? 'Sunucuya ulaşılamıyor. Tek başına oynayabilirsin.');
  }

  /** @param {'opening'|'ready'|'link'|'failed'} state masaüstünde dışarıya açılan hat */
  invite(state) {
    put($('lobby-hint'), INVITE[state]);
    $('copy').disabled = state === 'opening';
    $('copy').classList.toggle('waiting', state === 'opening');
    $('copy-link').hidden = state !== 'link'; // kod çalışıyorsa bağlantıya gerek yok
  }

  /** @param {{code, host, members}} lobby @param {string} you */
  lobby({ code, host, members }, you) {
    this.members = members;
    this.you = you;
    this.#friends(members.filter((m) => m.id !== you));
    $('lobby-code').replaceChildren(...[...code].map((letter) => element('b', letter)));
    const rows = members.map((m) => {
      const row = element('li');
      row.style.setProperty('--who', PLAYER_COLORS[m.color]);
      row.dataset.id = m.id;
      row.append(element('span', m.id === you ? t('{ad} (sen)', { ad: m.name }) : m.name));
      row.append(element('em', t(m.away ? 'Bağlantısı koptu' : m.id === host ? 'Oda sahibi' : m.ready ? 'Hazır' : 'Hazır değil')));
      return row;
    });
    while (rows.length < 4) rows.push(Object.assign(element('li', t('Boş')), { className: 'empty' }));
    $('roster').replaceChildren(...rows);

    const me = members.find((m) => m.id === you);
    const waiting = members.filter((m) => m.id !== host && !m.ready).length;
    const button = $('ready');
    if (you === host) {
      put(button, waiting > 0 ? ['Hazır olmayan: {n}', { n: waiting }] : members.length > 1 ? 'Vizite başla' : 'Tek kişi başla');
      button.disabled = waiting > 0;
    } else {
      put(button, me?.ready ? 'Hazır değilim' : 'Hazırım');
      button.disabled = false;
    }
  }

  result({ result, seconds, players }, you, room) {
    put($('result-done'), room ? 'Odaya dön' : 'Ana menü');
    const won = result === 'won';
    const mine = players.find((p) => p.id === you)?.status;
    put(this.title, won ? 'Taburcu' : 'Vizit bitti');
    const ending = won
      ? mine === 'escaped' ? 'Karaçam arkanda kaldı.' : 'Biri kapıdan çıktı, sen çıkamadın.'
      : 'Koğuşta boş yatak kalmadı.';
    put($('result-text'), '{ekip} Gece {sure} sürdü.', { ekip: [ending], sure: clock(seconds) });
    $('result-list').replaceChildren(...players.map((p) => {
      const row = element('li');
      const fate = element('em');
      put(fate, RESULT[p.status]);
      row.append(element('span', p.name), fate);
      return row;
    }));
    this.show('result');
  }

  // ---------- Sesli sohbet ----------

  /** Mikrofon açıldı, kapandı ya da aygıtlar değişti. @param {{known, inputs, outputs}} devices */
  devices({ known, inputs, outputs }) {
    const { micMode, micDevice, output } = this.settings;
    const { open, problem } = this.voice;
    put($('mic-toggle'), open ? 'Mikrofonu kapat' : 'Mikrofonu aç');
    for (const radio of $('mic-mode').querySelectorAll('input')) {
      radio.checked = radio.value === micMode;
      radio.disabled = Boolean(problem);
    }
    this.#micRows();
    $('mic-setup').hidden = !open;
    fill($('mic-device'), inputs, micDevice);
    fill($('output'), outputs, output);
    $('show-devices').hidden = known;
    $('devices-hint').hidden = known;
    this.#watchVoice();
  }

  #micRows() {
    const { micMode } = this.settings;
    put($('mic-hint'), MIC_HINT[micMode]);
    $('talk-row').hidden = micMode !== 'bas';
    $('sense-row').hidden = micMode !== 'acik';
    $('mic-limit').hidden = micMode !== 'acik';
  }

  /** Odadaki her arkadaş için ayrı ses ayarı. Kadro değişmedikçe satırlar durur. */
  #friends(others) {
    const crew = others.map(({ id, name }) => `${id} ${name}`).join('\n');
    if (crew === this.crew) return;
    this.crew = crew;
    $('friends').replaceChildren(...others.map(({ id, name, color }) => {
      const label = element('label', name);
      const value = element('output');
      const slider = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 2, step: 0.05 });
      slider.value = this.voice.trims.get(id) ?? 1;
      const show = () => { put(value, slider.value === '0' ? 'Susturuldu' : percent(slider.value)); };
      slider.addEventListener('input', () => {
        show();
        this.actions.friend(id, Number(slider.value));
      });
      show();
      label.style.setProperty('--who', PLAYER_COLORS[color]);
      label.append(value, slider);
      return label;
    }));
  }

  /** Konuşanların ve mikrofon düzeyinin göstergesi; yalnız görünürken çalışır. */
  #watchVoice() {
    if (this.watching) return;
    this.watching = true;
    const draw = () => {
      const lobby = !this.root.hidden && this.screen === 'lobby';
      const setup = !this.root.hidden && this.panel === 'settings' && this.voice.open;
      if (!lobby && !setup) {
        this.watching = false;
        return;
      }
      if (setup) {
        $('mic-level').firstElementChild.style.transform = `scaleX(${this.voice.level.toFixed(3)})`;
        const loud = this.voice.strain;
        $('strain-test').firstElementChild.style.transform = `scaleX(${loud.toFixed(3)})`;
        $('strain-test').classList.toggle('loud', loud >= LOUD);
        $('mic-limit').style.left = `${(this.voice.threshold * 100).toFixed(1)}%`;
      } else {
        for (const row of $('roster').children) {
          const { id } = row.dataset;
          row.classList.toggle('talking', id === this.you ? this.voice.sending : this.voice.talking(id));
        }
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  // ---------- Ayarlar ----------

  /** Sekmeler: sol ve sağ oklar da değiştirir. */
  #bindTabs() {
    const tabs = [...$('tabs').children];
    const pick = (chosen) => {
      this.keys?.cancel();
      for (const tab of tabs) {
        const on = tab === chosen;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        $(tab.getAttribute('aria-controls')).hidden = !on;
      }
    };
    for (const [i, tab] of tabs.entries()) {
      tab.addEventListener('click', () => pick(tab));
      tab.addEventListener('keydown', ({ key }) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
        if (!step) return;
        const next = tabs[(i + step + tabs.length) % tabs.length];
        pick(next);
        next.focus();
      });
    }
    pick(tabs[0]);
  }

  /** Mikrofon isteği reddedilirse nedeni tabelada yazar. */
  #voiceSetting() {
    this.actions.voice($('mic-monitor').checked).then(() => this.#watchVoice(), (error) => { this.say(error.message); });
  }

  /** Yanlışlıkla basılmasın diye ikinci basışı bekler. */
  #bindReset() {
    const button = $('reset-settings');
    const text = 'Bütün ayarları sıfırla';
    const calm = () => {
      put(button, text);
      this.sure = false;
    };
    button.addEventListener('blur', calm);
    button.addEventListener('click', () => {
      if (!this.sure) {
        this.sure = true;
        put(button, 'Emin misin? Bir daha bas');
        return;
      }
      calm();
      resetSettings(this.settings);
      this.refresh();
      this.keys.refresh();
      this.actions.fullscreen(this.settings.fullscreen);
      this.actions.settings(this.settings);
      this.#voiceSetting();
      this.say('Ayarlar ilk hâline döndü.');
    });
  }

  /** Ayarların değerlerini düğmelere yeniden yazar. */
  refresh() {
    for (const write of this.writers) write();
    this.#micRows();
    this.#labels();
  }

  #bindSettings() {
    const { settings } = this;
    this.writers = [];
    const quality = $('quality');
    for (const [value, { label }] of Object.entries(QUALITY)) {
      const option = new Option('', value);
      put(option, label);
      quality.add(option);
    }
    for (const select of document.querySelectorAll('.language')) {
      const system = new Option('', '');
      put(system, 'Windows’un dili');
      select.append(system, ...Object.entries(LANGUAGES).map(([code, name]) => Object.assign(new Option(name, code), { lang: code })));
      this.writers.push(() => { select.value = settings.language; });
      select.value = settings.language;
      select.addEventListener('input', () => this.#run(() => this.actions.language(select.value)));
    }

    const bind = (id, key, read, write) => {
      const el = $(id);
      this.writers.push(() => write(el, settings[key]));
      write(el, settings[key]);
      el.addEventListener('input', () => {
        settings[key] = read(el);
        this.#labels();
        this.actions.settings(settings);
        if (/^(mic|voice|output)/.test(key)) this.#voiceSetting();
      });
    };
    const number = (el) => Number(el.value);
    const setValue = (el, value) => { el.value = String(value); };
    const checked = (el) => el.checked;
    const setChecked = (el, value) => { el.checked = value; };
    bind('name', 'name', (el) => el.value.trim(), setValue);
    bind('ambience', 'ambience', number, setValue);
    bind('scares', 'scares', number, setValue);
    bind('fov', 'fov', number, setValue);
    bind('frame-limit', 'frameLimit', (el) => el.value, setValue);
    bind('fullscreen', 'fullscreen', checked, setChecked);
    $('fullscreen').addEventListener('input', () => this.#run(() => this.actions.fullscreen(settings.fullscreen)));
    bind('effects', 'effects', checked, setChecked);
    bind('show-fps', 'showFps', checked, setChecked);
    bind('invert-y', 'invertY', checked, setChecked);
    bind('crouch-hold', 'crouchHold', checked, setChecked);
    bind('sprint-toggle', 'sprintToggle', checked, setChecked);
    bind('hud-scale', 'hudScale', number, setValue);
    bind('volume', 'volume', number, setValue);
    bind('sensitivity', 'sensitivity', number, setValue);
    bind('brightness', 'brightness', number, setValue);
    bind('quality', 'quality', (el) => el.value, setValue);
    bind('head-bob', 'headBob', checked, setChecked);
    bind('discord', 'discord', checked, setChecked);
    bind('mic-mode', 'micMode', (el) => el.querySelector(':checked').value, (el, value) => { el.querySelector(`[value=${value}]`).checked = true; });
    $('mic-mode').addEventListener('input', () => {
      if (settings.micMode !== 'kapali') settings.micTalk = settings.micMode;
      this.#micRows();
      this.actions.settings(settings);
    });
    $('mic-monitor').addEventListener('input', () => this.#voiceSetting());
    bind('mic-gain', 'micGain', number, setValue);
    bind('mic-sense', 'micSense', number, setValue);
    bind('mic-loud', 'micLoud', number, setValue);
    bind('output', 'output', (el) => el.value, () => {});
    bind('mic-device', 'micDevice', (el) => el.value, () => {});
    bind('voice-volume', 'voiceVolume', number, setValue);
    bind('voice-near', 'voiceNear', checked, setChecked);
    this.#labels();
  }

  #labels() {
    $('ambience-value').textContent = percent(this.settings.ambience);
    $('scares-value').textContent = percent(this.settings.scares);
    $('hud-scale-value').textContent = percent(this.settings.hudScale);
    $('fov-value').textContent = `${this.settings.fov}°`;
    $('volume-value').textContent = percent(this.settings.volume);
    $('voice-volume-value').textContent = percent(this.settings.voiceVolume);
    $('mic-gain-value').textContent = percent(this.settings.micGain);
    $('mic-sense-value').textContent = percent(this.settings.micSense);
    put($('mic-loud-value'), this.settings.micLoud < 6 ? 'Kolay duyar' : this.settings.micLoud < 10 ? 'Olağan' : 'Zor duyar');
    $('brightness-value').textContent = percent(this.settings.brightness);
    $('sensitivity-value').textContent = decimal(this.settings.sensitivity);
  }
}


/** Kayıtlı aygıt o an takılı değilse varsayılan seçili görünür, kayıt silinmez. */
function fill(select, devices, chosen) {
  select.replaceChildren(...devices.map(({ id, label }) => new Option(label, id)));
  select.value = devices.some((d) => d.id === chosen) ? chosen : '';
}

/** Pano, levhaların direğine menteşeli gibi savrularak açılır. */
function swing(box) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const running of box.getAnimations()) running.cancel();
  box.animate(
    [{ transform: 'perspective(1400px) rotateY(62deg)', opacity: 0 }, { transform: 'perspective(1400px) rotateY(-7deg)', opacity: 1, offset: 0.62 }, { transform: 'perspective(1400px) rotateY(0)' }],
    { duration: 420, easing: 'cubic-bezier(.2, .7, .3, 1)' },
  );
}

function element(tag, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
