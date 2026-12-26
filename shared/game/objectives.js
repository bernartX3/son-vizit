// Görev zinciri ve eşya dağıtımı. Durum takımındır: anahtar ve sigorta kimin
// cebinde diye uğraşılmaz, taşıyan ölürse oyun kilitlenmez.

export const FUSES_NEEDED = 3;
export const FILMS_NEEDED = 3;
export const TAGS_NEEDED = 4;

/** Başında durup beklenen işler (saniye). */
export const WORK_SECONDS = Object.freeze({ generator: 9, kasa: 7, chain: 11 });

export const ITEM_NAMES = Object.freeze({
  'key:kat1': 'Kat anahtarı',
  'key:bodrum': 'Bodrum anahtarı',
  'key:bati': 'Batı kanadı anahtarı',
  fuse: 'Sigorta',
  film: 'Röntgen filmi',
  tag: 'Hasta künyesi',
  cutter: 'Demir makası',
  battery: 'Pil',
  pills: 'İlaç',
});

/** Tek tek takılan parçalar: durak türü -> cepteki ve yerindeki sayının adı. */
export const SLOTS = Object.freeze({
  fusebox: { pocket: 'fuses', placed: 'fusesIn', needed: FUSES_NEEDED },
  pano: { pocket: 'films', placed: 'filmsIn', needed: FILMS_NEEDED },
  kunye: { pocket: 'tags', placed: 'tagsIn', needed: TAGS_NEEDED },
});

export class Objectives {
  /** @param {() => number} random kasanın şifresi her maçta değişir */
  constructor(random = () => 0.5) {
    this.keys = new Set();
    for (const { pocket, placed } of Object.values(SLOTS)) this[pocket] = this[placed] = 0;
    this.code = String(100 + Math.floor(random() * 900));
    this.generator = 0;
    this.power = false;
    this.kasa = 0;
    this.cutter = false;
    this.chain = 0;
    this.chainCut = false;
  }

  /** Bulunan ve yerine takılan toplam. */
  found(type) {
    const { pocket, placed, needed } = SLOTS[type];
    return Math.min(this[pocket] + this[placed], needed);
  }

  isFull(type) {
    return this[SLOTS[type].placed] >= SLOTS[type].needed;
  }

  get stage() {
    if (this.chainCut) return 9;
    if (this.cutter) return 8;
    if (this.keys.has('key:bati')) return this.found('kunye') < TAGS_NEEDED ? 6 : 7;
    if (this.power) return this.found('pano') < FILMS_NEEDED ? 4 : 5;
    if (this.found('fusebox') >= FUSES_NEEDED && this.keys.has('key:bodrum')) return 3;
    return this.keys.has('key:kat1') ? 2 : 1;
  }

  /** Ekranda gösterilecek görevler; çeviriyi istemci yapar (i18n/translate.js). */
  tasks() {
    switch (this.stage) {
      case 1:
        return ['Zemin katta kat anahtarını bul'];
      case 2:
        return [
          ...(this.found('fusebox') < FUSES_NEEDED ? [['Sigortaları bul: {n}/{hepsi}', { n: this.found('fusebox'), hepsi: FUSES_NEEDED }]] : []),
          ...(this.keys.has('key:bodrum') ? [] : ['1. katta bodrum anahtarını bul']),
        ];
      case 3:
        return this.isFull('fusebox') ? ['Jeneratörü çalıştır'] : [['Bodrumdaki panoya sigortaları tak: {n}/{hepsi}', { n: this.fusesIn, hepsi: FUSES_NEEDED }]];
      case 4:
        return [['Doğu kanadında röntgen filmlerini bul: {n}/{hepsi}', { n: this.found('pano'), hepsi: FILMS_NEEDED }]];
      case 5:
        return this.isFull('pano')
          ? [['2. katta başhekimin kasasını aç, şifre {sifre}', { sifre: this.code }]]
          : [['Filmleri röntgen odasındaki panoya tak: {n}/{hepsi}', { n: this.filmsIn, hepsi: FILMS_NEEDED }]];
      case 6:
        return [['Hasta künyelerini bul: {n}/{hepsi}', { n: this.found('kunye'), hepsi: TAGS_NEEDED }], 'Batı pavyonu, 2. kat ve çatı'];
      case 7:
        return [['Künyeleri morgdaki panoya as: {n}/{hepsi}', { n: this.tagsIn, hepsi: TAGS_NEEDED }]];
      case 8:
        return ['Girişteki zinciri kes'];
      default:
        return ['Bahçeden arabaya koş'];
    }
  }

  take(kind) {
    const pocket = { fuse: 'fuses', film: 'films', tag: 'tags' }[kind];
    if (pocket) this[pocket] += 1;
    else if (kind.startsWith('key:')) this.keys.add(kind);
    else if (kind === 'cutter') this.cutter = true;
  }

  /** Cepteki bir parçayı yerine takar. */
  insert(type) {
    const { pocket, placed } = SLOTS[type];
    if (this[pocket] === 0 || this.isFull(type)) return false;
    this[pocket] -= 1;
    this[placed] += 1;
    return true;
  }

  /** Kapı bu takım için hâlâ kilitli mi? */
  isLocked(door) {
    if (!door.locked) return false;
    const { lock } = door.def;
    if (lock === 'power') return !this.power;
    if (lock === 'chain') return !this.chainCut;
    return true;
  }

  serialize() {
    const { keys, fuses, fusesIn, films, filmsIn, tags, tagsIn, generator, power, kasa, cutter, chain, chainCut } = this;
    return {
      stage: this.stage, tasks: this.tasks(), keys: [...keys],
      fuses, fusesIn, films, filmsIn, tags, tagsIn, generator, power, kasa, cutter, chain, chainCut,
      code: this.code.slice(0, filmsIn), // her film bir rakamını gösterir
    };
  }
}

/** Her maçta farklı yerleşim: adaylardan rastgele seçer, bir noktaya tek eşya koyar. */
export function placeItems(level, random, playerCount) {
  const wanted = [
    ['key:kat1', 1],
    ['key:bodrum', 1],
    ['fuse', FUSES_NEEDED + 1], // biri yedek: son parçayı aramak bıktırmasın
    ['film', FILMS_NEEDED + 1],
    ['tag', 3, (spot) => spot.y < 4], // batı pavyonu da üst katlar da gezilsin
    ['tag', 2, (spot) => spot.y >= 4],
    ['battery', 7 + playerCount * 2],
    ['pills', 5 + playerCount],
  ];
  const used = new Set();
  const items = [];
  for (const [kind, count, fits = () => true] of wanted) {
    const spots = level.itemSpots.filter((s) => s.kinds.includes(kind) && !used.has(s.id) && fits(s));
    shuffle(spots, random);
    for (const spot of spreadByZone(spots).slice(0, count)) {
      used.add(spot.id);
      items.push({ id: `${kind}@${spot.id}`, kind, zone: spot.zone, x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw ?? 0 });
    }
  }
  return items;
}

/** Aynı bölgeye yığılmasın: önce her bölgeden bir tane. */
function spreadByZone(spots) {
  const first = [];
  const rest = [];
  const zones = new Set();
  for (const spot of spots) {
    (zones.has(spot.zone) ? rest : first).push(spot);
    zones.add(spot.zone);
  }
  return [...first, ...rest];
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}
