import '@fontsource/league-gothic/latin-400.css';
import '@fontsource/league-gothic/latin-ext-400.css';
import '@fontsource/barlow-condensed/latin-400.css';
import '@fontsource/barlow-condensed/latin-ext-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-ext-500.css';
import './styles.css';

import { makeInvite, readCode, readInvite } from '@shared/invite.js';

import { AudioEngine } from './audio/AudioEngine.js';
import { SOUND } from './audio/names.js';
import { routeOutput } from './audio/output.js';
import { Game } from './core/Game.js';
import { canFullscreen, setFullscreen, watchFullscreen } from './core/fullscreen.js';
import { shell } from './core/shell.js';
import { Input } from './core/Input.js';
import { keyName } from './core/keys.js';
import { currentLanguage, onLanguage, setLanguage, t } from './core/language.js';
import { loadSettings, saveSettings } from './core/settings.js';
import { Connection } from './net/connection.js';
import { LocalLink, RemoteLink } from './net/links.js';
import { local } from './net/local.js';
import { report } from './net/presence.js';
import { measureRefresh } from './render/refresh.js';
import { RenderPipeline } from './render/RenderPipeline.js';
import { Hud } from './ui/Hud.js';
import { Menu } from './ui/Menu.js';
import { Prologue } from './ui/Prologue.js';
import { VoiceChat } from './voice/VoiceChat.js';

const RESULT_AFTER = 3500; // ms: son anı göstermeden tabelayı açma

const canvas = document.getElementById('view');
const settings = loadSettings();
await setLanguage(settings.language);
const input = new Input(canvas, settings);
const hud = new Hud();
const audio = new AudioEngine();
const connection = new Connection();
const voice = new VoiceChat(settings);
let game = null;
let lobby = null;
let line = null; // masaüstü: arkadaşların bu odaya ulaşacağı { url, listed }

const menu = new Menu({
  settings,
  voice,
  discord: Boolean(local?.discord),
  actions: {
    create: async () => {
      if (local) await connection.reach(local.rooms);
      await connection.create(settings.name || t('Nöbetçi'));
      showLobby();
    },
    join: async (text) => {
      const invite = local && readInvite(text);
      const code = invite?.code ?? readCode(text);
      if (!code) throw new Error('Arkadaşının verdiği dört harfli kodu yaz.');
      if (local) await connection.reach(invite?.url ?? await local.findRoom(code));
      await connection.join(code, settings.name || t('Nöbetçi'));
      if (!game.session) showLobby();
    },
    solo: async () => {
      const link = new LocalLink(game.level, settings.name || t('Nöbetçi'), { intro: true });
      voice.alone((strain) => link.speak(strain));
      enterMatch(link, link.match, true);
    },
    ready: async () => {
      if (lobby.host === connection.seat.you) await connection.start();
      else await connection.ready(!lobby.members.find((m) => m.id === connection.seat.you).ready);
    },
    copy: async () => {
      if (local && !line) return openLine(); // ilk deneme tutmadı
      const { code } = connection.seat;
      await copyText(code);
      menu.say(['{kod} kopyalandı. Arkadaşın Oyna bölümüne yazıp katılır.', { kod: code }]);
    },
    copyLink: async () => {
      const { code } = connection.seat;
      await copyText(local ? makeInvite(line.url, code) : `${location.origin}${location.pathname}?oda=${code}`);
      menu.say('Bağlantı kopyalandı.');
    },
    mic: async () => {
      settings.micMode = voice.open ? 'kapali' : settings.micTalk;
      try {
        await voice.apply();
      } catch (error) {
        settings.micMode = 'kapali';
        throw error;
      } finally {
        saveSettings(settings);
      }
      if (voice.open) menu.say(settings.micMode === 'bas' ? ['Mikrofon açık. Konuşurken basılı tut: {tus}. Maçta Başhekim de duyar.', { tus: keyName(settings.keys.konus) }] : 'Mikrofon açık. Konuşunca arkadaşların duyar, maçta Başhekim de.');
    },
    redraw: () => {
      drawLobby();
      voice.onChange();
    },
    language: async (choice) => {
      settings.language = choice;
      saveSettings(settings);
      await setLanguage(choice);
    },
    friend: (id, value) => voice.setTrim(id, value),
    fullscreen: (on) => setFullscreen(on),
    showDevices: () => voice.revealDevices(),
    testSound: async () => {
      await audio.unlock();
      audio.play(SOUND.BELL, null, { gain: 0.9 });
    },
    voice: (monitor) => {
      voice.testing = menu.panel === 'settings';
      voice.monitor = monitor;
      return voice.apply();
    },
    leave: async () => {
      await leaveRoom();
      menu.show('home');
    },
    view: (name) => {
      game?.lookAt(name);
      tellDiscord();
    },
    exit: async () => {
      window.close();
      await new Promise((resolve) => { setTimeout(resolve, 600); });
      throw new Error('Tarayıcı kapatmaya izin vermedi. Sekmeyi sen kapatabilirsin.');
    },
    resume: lockMouse,
    quit: async () => {
      const { solo } = game.session;
      game.leave();
      voice.alone(null);
      if (!solo) await leaveRoom();
      menu.show('home');
    },
    resultDone: async () => {
      if (connection.seat) showLobby();
      else menu.show('home');
    },
    settings: () => {
      saveSettings(settings);
      game?.applySettings(settings);
      audio.setOutput(settings.output);
      tellDiscord();
    },
  },
});

/** Odayı kuran kapatırsa herkesin oyunu biter: pencere kapanmadan bir kez sorulur. */
function hostsOthers() {
  return Boolean(local && connection.seat && connection.url === local.rooms && lobby?.members.length > 1);
}

/** Discord'da görünecek durum; değişmediyse hiçbir şey göndermez. */
function tellDiscord() {
  shell?.tell(`uyar ${Number(hostsOthers())}`);
  if (!settings.discord) return report(null);
  const language = currentLanguage();
  const session = game?.session;
  const color = connection.seat && lobby?.members.find((m) => m.id === connection.seat.you)?.color;
  if (session) report({ place: session.solo ? 'solo' : 'match', players: session.others.length + 1, stage: session.intro && !session.intro.homeward ? 0 : session.goals.stage, color: color || 0, language });
  else if (connection.seat && lobby) report({ place: 'lobby', players: lobby.members.length, color: color || 0, language });
  else report({ place: 'menu', language });
}

/** Programın kendi pencereleri ve Discord da aynı dilde olsun. */
function spreadLanguage() {
  shell?.tell(`dil ${currentLanguage()}`);
  tellDiscord();
}
onLanguage(spreadLanguage);
spreadLanguage();

function drawLobby() {
  if (connection.seat && lobby) menu.lobby(lobby, connection.seat.you);
}

/** Lobi yayını koltuk yanıtından önce gelmiş olabilir: gösterirken yeniden çizilir. */
function showLobby() {
  drawLobby();
  menu.show('lobby');
  if (local) openLine().catch((error) => { if (menu.screen === 'lobby') menu.say(error.message); });
}

/** Masaüstü: davet düğmesi, dışarıdan ulaşılan adres belli olunca açılır. */
async function openLine() {
  line = connection.url === local.rooms ? null : { url: connection.url, listed: true };
  menu.invite(line ? 'ready' : 'opening');
  try {
    line ??= await local.openLine(connection.seat.code);
    menu.invite(line.listed ? 'ready' : 'link');
  } catch (error) {
    menu.invite('failed');
    throw error;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error('Kopyalanamadı. Kodu arkadaşlarına sen söyle.');
  }
}

async function leaveRoom() {
  voice.leave();
  await connection.leave();
  if (local) connection.close();
}

async function lockMouse() {
  audio.unlock();
  if (!(await input.lock())) throw new Error('Tarayıcı fareyi kilitleyemedi. Bir saniye bekleyip yeniden dene.');
}

/** Maça girer. Oda sahibi dışındakiler tıklamadan geldiği için fare kilidi reddedilebilir. */
function enterMatch(link, match, solo) {
  game.start(link, match, solo);
  game.setPaused(true);
  menu.show('pause');
  lockMouse().catch(() => menu.show('pause', 'Maç başladı. Girmek için Nöbete dön düğmesine bas.'));
}

connection.onStatus = (status) => {
  menu.setStatus(local && !connection.socket ? { ...status, error: 'Oda kurarsan sunucu bu bilgisayarda açılır.' } : status);
  if (!status.connected && game?.session && !game.session.solo) hud.message('Bağlantı koptu. Yeniden bağlanılıyor.', 60);
};
connection.onLobby = (next) => {
  lobby = next;
  voice.keep(next.members.map((m) => m.id));
  drawLobby();
  tellDiscord();
};
connection.onMatch = (match) => {
  if (game.session && !game.session.solo) {
    game.resync(match);
    hud.message('Bağlantı geri geldi.');
  } else {
    enterMatch(new RemoteLink(connection.socket), match, false);
  }
};
connection.onSeat = (socket) => voice.join(socket);
connection.onSeatLost = (reason) => {
  voice.leave();
  if (game.session && !game.session.solo) game.leave();
  if (local) connection.close();
  input.unlock();
  menu.show('home', reason);
};

/** Metni yazar ve ekrana çizilmesi için bir kare bekler. */
function progress(text) {
  menu.loading(text);
  // Arka plandaki sekmede kare gelmez; yükleme orada da ilerlesin.
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 120);
  });
}

async function boot() {
  const refresh = measureRefresh();
  await progress('Hastane açılıyor');
  await Promise.all([
    document.fonts.load('40px "League Gothic"', 'KOĞUŞ'),
    document.fonts.load('16px "Barlow Condensed"', 'Işık'),
  ]);

  let pipeline;
  try {
    pipeline = new RenderPipeline(canvas);
  } catch {
    menu.fail('Bu tarayıcıda WebGL 2 açılamadı. Donanım hızlandırmayı aç ya da güncel Chrome, Edge veya Firefox kullan.');
    return;
  }
  canvas.addEventListener('webglcontextlost', () => {
    pipeline.renderer.setAnimationLoop(null);
    input.unlock();
    menu.fail('Ekran kartı bağlantısı koptu. Sayfayı yenile.');
  });

  game = new Game({ pipeline, input, hud, prologue: new Prologue(), audio, voice });
  game.applySettings(settings);
  await game.load(progress);
  pipeline.setRefresh(await refresh);

  game.onProgress = tellDiscord;
  game.onEnd = (result) => {
    const { you } = game.session;
    setTimeout(() => {
      if (!game.session) return; // sonuç beklenirken maçtan çıkıldı
      game.leave();
      voice.alone(null);
      input.unlock();
      menu.result(result, you, Boolean(connection.seat));
    }, RESULT_AFTER);
  };
  input.onLockChange = (locked) => {
    if (!game.session) return;
    game.setPaused(!locked);
    if (locked) menu.hide();
    else menu.show('pause');
  };
  input.onDebugKey = () => hud.toggleDebug();
  window.addEventListener('resize', () => game.resize());
  window.addEventListener('pointerdown', () => {
    audio.unlock();
    voice.unlock();
  });
  voice.impulses = () => {
    const impulses = audio.samples?.impulses ?? [];
    return impulses.every((buffer) => buffer.sampleRate === voice.ctx.sampleRate) ? impulses : [];
  };
  voice.onChange = async () => {
    const devices = await voice.devices();
    menu.devices(devices);
    // Takılan kulaklık geri gelince yine ondan, çıkınca varsayılandan çalsın.
    const there = !devices.known || devices.outputs.some((d) => d.id === settings.output);
    await audio.setOutput(there ? settings.output : '');
    await routeOutput(voice.ctx, there ? settings.output : '');
  };
  voice.onDenied = () => {
    const text = 'Mikrofonun kapalı. Esc, Ayarlar, Mikrofon bölümünden açabilirsin.';
    if (game.session) hud.message(text, 4);
    else if (menu.screen === 'lobby') menu.say('Mikrofonun kapalı. Önce Mikrofonu aç düğmesine bas.');
  };
  voice.onProblem = (error) => { if (menu.screen === 'lobby') menu.say(error.message); };
  navigator.mediaDevices?.addEventListener('devicechange', () => voice.onChange());
  await voice.onChange();
  game.lookAt(menu.panel ?? 'home');

  const invited = new URLSearchParams(location.search).get('oda');
  if (invited) menu.code = invited.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  game.startLoop();
  menu.ready();
  tellDiscord();
  if (local && !connection.seat) connection.close();
  else connection.open(import.meta.env.VITE_SERVER_URL || undefined);
  if (canFullscreen) {
    // Kayıtlı tam ekran, tarayıcıda izin gereği ilk tıklamada açılır. Programda pencere zaten öyle gelir.
    if (settings.fullscreen && !shell) window.addEventListener('pointerup', () => setFullscreen(true).catch(() => {}), { once: true });
    watchFullscreen((on) => {
      settings.fullscreen = on;
      saveSettings(settings);
      menu.refresh();
    });
  }
  window.addEventListener('beforeunload', (event) => {
    if (!shell && hostsOthers()) event.preventDefault();
  });
  if (import.meta.env.DEV) window.sonVizit = { game, connection, menu, voice }; // otomatik denemeler için
}

boot().catch((error) => {
  console.error(error);
  menu.fail(['Oyun açılamadı: {neden}', { neden: [error.message] }]);
}).finally(() => {
  // İlk kare ekrana çıkmış olsun: program açılış tabelasını o zaman kaldırır.
  if (shell) requestAnimationFrame(() => requestAnimationFrame(() => shell.tell('hazir')));
});
