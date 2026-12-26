// Tuş atama düğmeleri ve sayfada tuş adı yazan yerler (data-key).

import { onLanguage, put, t } from '../core/language.js';
import { ACTIONS, assign, defaultKeys, keyName, keyOf, loadLayout, refusal } from '../core/keys.js';

const labelOf = (action) => ACTIONS.find(({ id }) => id === action).label;

export class KeyPanel {
  /** @param {{settings:object, list:HTMLElement, say:(message:string|Array) => void, onChange:() => void}} options */
  constructor({ settings, list, say, onChange }) {
    Object.assign(this, { settings, say, onChange });
    this.waiting = null; // yeni tuşunu bekleyen düğme
    list.replaceChildren(...ACTIONS.map(({ id, label }) => {
      const row = document.createElement('div');
      const name = document.createElement('span');
      const button = Object.assign(document.createElement('button'), { type: 'button' });
      put(name, label);
      button.dataset.bind = id;
      row.append(name, button);
      return row;
    }));
    this.buttons = [...document.querySelectorAll('[data-bind]')];
    for (const button of this.buttons) {
      button.classList.add('key');
      button.addEventListener('click', () => this.#listen(button));
    }
    window.addEventListener('blur', () => this.cancel());
    this.refresh();
    loadLayout().then(() => this.refresh());
    onLanguage(() => this.refresh());
  }

  refresh() {
    const { keys } = this.settings;
    for (const button of this.buttons) {
      const { bind } = button.dataset;
      const waiting = button === this.waiting;
      button.textContent = waiting ? t('Tuşa bas') : keyName(keys[bind]);
      button.classList.toggle('waiting', waiting);
      button.setAttribute('aria-label', waiting ? t('{is}: yeni tuşa bas', { is: [labelOf(bind)] }) : t('{is}: {tus}. Değiştirmek için tıkla', { is: [labelOf(bind)], tus: button.textContent }));
    }
    for (const el of document.querySelectorAll('[data-key]')) {
      el.textContent = el.dataset.key.split(' ').map((id) => keyName(keys[id])).join(' ');
    }
  }

  reset() {
    this.settings.keys = defaultKeys();
    this.refresh();
    this.onChange();
  }

  cancel() {
    if (!this.waiting) return;
    this.waiting = null;
    for (const type of ['keydown', 'mousedown']) window.removeEventListener(type, this.#take, true);
    this.refresh();
  }

  #listen(button) {
    this.cancel();
    this.waiting = button;
    this.say('Yeni tuşa ya da fare düğmesine bas. Vazgeçmek için Esc.');
    for (const type of ['keydown', 'mousedown']) window.addEventListener(type, this.#take, true);
    this.refresh();
  }

  /** Oyundan ve menüden önce yakalar: basılan tuş başka iş yapmasın. */
  #take = (event) => {
    const code = keyOf(event);
    if (code === 'Mouse0') { // başka yere tıkladı
      this.say('');
      this.cancel();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (code === 'Escape') {
      this.say('');
      this.cancel();
      return;
    }
    const problem = refusal(code);
    if (problem) {
      this.say(problem);
      return;
    }
    const action = this.waiting.dataset.bind;
    const other = assign(this.settings.keys, action, code);
    this.cancel();
    this.say(other ? ['{tus} başka işteydi. {is} artık {yeni}.', { tus: keyName(code), is: [labelOf(other)], yeni: keyName(this.settings.keys[other]) }] : '');
    this.onChange();
  };
}
