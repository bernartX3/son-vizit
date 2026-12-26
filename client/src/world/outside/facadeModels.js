import { Model, radial, series, TAU } from './modelKit.js';

const { sin, cos, PI } = Math;
const sides = [-1, 1];
const stone = 'concrete', render = 'plaster', mortar = 'screed', wood = 'wood', iron = 'metal';
const rust = [.35, .21, .145], oxide = [.22, .155, .118], soot = [.105, .11, .105];
const lime = [.8, .78, .69], damp = [.41, .435, .365];

export const FACADE_MODELS = { ambulans, camasirlik, revak, saatKulesi, catiPenceresi, baca, balkon, oluk };

const enamel = [.785, .743, .591], patina = [.545, .53, .445], chrome = [.58, .58, .54];
const glass = [.053, .084, .087], rubber = [.067, .065, .059], red = [.47, .081, .052];
const axles = [-1.531, 1.351];

function wheel(m, s, z) {
  // Lastiğin altı zemine yayılırken jant daire kalır.
  const sections = [[-.103, .212], [-.12, .298], [-.094, .361], [-.062, .377],
    [.064, .377], [.099, .357], [.121, .301], [.095, .212]];
  m.loft(iron, rubber, sections.map(([offset, r]) => series(24, (i) => {
    const a = i * TAU / 24;
    const y = .291 + r * cos(a);
    return [s * (.773 + offset * (1 + Math.max(-y * 4, 0))), Math.max(y, 0), z + r * sin(a)];
  })), 1.16, true);
  const rim = m.at(s * .773, .291, z, 0, 0, -s * PI / 2);
  rim.turn(iron, .33, [[.218, -.101], [.224, .087], [.212, .106], [.187, .106],
    [.169, .072], [.132, .066], [.116, .095]], 20);
  rim.turn(iron, s === -1 && z > 0 ? oxide : chrome, [[.116, .088], [.111, .127],
    [.075, .149], [.024, .155]], 16);
  for (let i = 0; i < 5; i++) {
    const a = TAU * i / 5;
    rim.rod(iron, oxide, radial(.146, .066, a), radial(.146, .086, a), .015, 6);
  }
}

function rounded(w, h, r) {
  return [[-w + r, -h], [w - r, -h], [w, -h + r], [w, h - r],
    [w - r, h], [-w + r, h], [-w, h - r], [-w, -h + r]];
}

function glazing(m, w, h, side = 1, rake = 0) {
  const edge = (pad) => rounded(w - pad, h - pad, .057 - pad * .6)
    .map(([x, y]) => [x + rake * (y + h) * (w - x) / (2 * w), y]);
  m.panel(iron, rubber, edge(0), -.014 * side, .023 * side);
  m.panel(iron, glass, edge(.027), .019 * side, .026 * side);
}

function ambulanceSide(m, s) {
  const sheet = m.at(s * .826, 0, 0, -PI / 2);
  const flank = [[-2.252, .546], [-2.192, .42]];
  for (const z of axles) {
    const arch = series(17, (i) => {
      const a = .199 + i * (PI - .398) / 16;
      return [z - .462 * cos(a), .329 + .46 * sin(a)];
    });
    flank.push(...arch, [z + .53, .42]);
    const flare = [[.454, .004], [.462, .057], [.495, .072], [.533, .046], [.54, -.02]];
    sheet.loft(iron, patina, series(17, (i) => {
      const a = .199 + i * (PI - .398) / 16;
      return flare.map(([r, off]) => [z - r * cos(a), .329 + r * sin(a), -s * off]);
    }), .82);
    wheel(m, s, z);
  }
  flank.push([2.052, .42], [2.117, .507], [2.117, 1.118], [-1, 1.118], [-2.09, 1.042], [-2.252, .938]);
  sheet.panel(iron, enamel, flank, .173 * s, -.014 * s);
  sheet.box(iron, .43, -.078, .449, -.021 * s, 1.625, .039, .059, .009);
  sheet.box(iron, red, .543, 1.026, -.02 * s, 3.104, .058, .019);
  sheet.box(iron, chrome, -.026, .936, -.023 * s, 4.081, .023, .028, .005);
  for (const [z, base] of [[-.969, .457], [.011, .444], [1.993, .459]]) {
    sheet.box(iron, oxide, z, (.996 + base) / 2, -.016 * s, .011, .996 - base, .012);
  }
  for (let i = 0; i < 7; i++) {
    const a = sheet.at(-1.54 + i * .057, .961, -.025 * s, 0, 0, -.172);
    a.box(iron, .28, 0, 0, 0, .018, .121, .015);
  }
  const door = m.at(s * .838, 1.107, 0, 0, 0, s * .08).at(0, 0, 0, -PI / 2);
  door.panel(iron, enamel, [[-.997, 0], [2.117, 0], [2.097, .695], [2.028, .812], [-.565, .812]], .092 * s, -.003 * s);
  glazing(door.at(-.469, .408, 0), .468, .349, -s, .485);
  glazing(door.at(.544, .408, 0), .461, .349, -s);
  glazing(door.at(1.541, .408, 0), .442, .349, -s);
  door.box(iron, chrome, -.186, .406, -.029 * s, .022, .674, .015);
  door.box(iron, oxide, .012, .403, -.009 * s, .009, .798, .011);
  door.box(iron, chrome, .544, .012, -.011 * s, 3.089, .021, .035);
  sheet.box(iron, chrome, -.129, 1.078, -.055 * s, .164, .024, .053, .008);
  sheet.box(iron, oxide, -.184, 1.079, -.038 * s, .052, .047, .054);
  sheet.rod(iron, .41, [-.773, 1.126, 0], [-.818, 1.313, -s * .087], .01);
  sheet.box(iron, .35, -.823, 1.302, -s * .087, .134, .09, .024, .01);
  const moon = series(19, (i) => {
    const a = .801 + (TAU - 1.602) * i / 18;
    return [.181 * cos(a), .181 * sin(a)];
  });
  for (let i = 1; i < 14; i++) {
    const a = -1.127 - (TAU - 2.254) * i / 14;
    moon.push([.064 + .144 * cos(a), .144 * sin(a)]);
  }
  sheet.at(.465, .708, -.019 * s).panel(iron, red, moon, -.005, .005);
  for (let i = 0; i < 9; i++) {
    const z = -.803 + m.random() * 1.56;
    const base = .46 + m.random() * .024;
    const w = .012 + m.random() * .073;
    sheet.panel(iron, i % 2 ? rust : oxide, [[z - w, base], [z - w * .8, base + .027],
      [z - .012, base + .035 + m.random() * .066], [z + .024, base + .026], [z + w, base - .022]], -.012 * s, -.018 * s);
  }
}

function ambulanceNose(m) {
  const nose = m.at(0, 0, 0, PI);
  // Kaputun eteği teker yuvasını kapatmadan farlara doğru iner.
  nose.loft(iron, enamel, [[.935, .808, 1.135, .706], [1.107, .812, 1.151, .807],
    [1.943, .818, 1.079, .804], [2.149, .799, 1.046, .49], [2.247, .723, .96, .49], [2.268, .656, .859, .49]]
    .map(([z, w, y, base]) => rounded(w, (y - base) / 2, .123)
      .map(([x, dy]) => [x, (y + base) / 2 + dy, z])), 1.03);
  nose.box(iron, soot, 0, .682, 1.573, 1.305, .538, 1.195);
  nose.bar(iron, chrome, [0, 1.15, 1.012], [0, 1.054, 2.141], .024, .023);
  nose.panel(iron, soot, rounded(.489, .162, .074).map(([x, y]) => [x, y + .742]), 2.244, 2.293);
  for (let i = -3; i <= 3; i++) {
    nose.box(iron, chrome, 0, .74 + .041 * i, 2.3, .964 - .014 * i * i, .018, .029);
  }
  nose.box(iron, .54, 0, .74, 2.327, .041, .343, .041, .009);
  nose.box(iron, .43, 0, .47, 2.329, 1.677, .126, .131, .024);
  nose.box(iron, patina, 0, .46, 2.4, .38, .106, .021, .007);
  for (const s of sides) {
    const f = nose.at(s * .642, .858, 2.074, s * .076, PI / 2);
    f.turn(iron, enamel, [[.192, -.169], [.192, .062], [.173, .168], [.137, .204]], 16);
    f.turn(iron, chrome, [[.142, .196], [.137, .237], [.124, .249]], 20);
    f.turn(iron, [.39, .398, .337], [[.109, .245], [.105, .261], [.061, .275], [.024, .278]], 20);
    nose.box(iron, [.6, .31, .085], s * .654, .621, 2.269, .147, .055, .053, .013);
    nose.box(iron, chrome, s * .52, .495, 2.392, .055, .251, .099, .02);
    nose.bar(iron, chrome, [s * .822, .476, 2.33], [s * .875, .476, 2.057], .089, .123, .018);
  }
  const shield = nose.at(0, 1.509, .791, 0, -.496);
  shield.box(iron, enamel, 0, 0, 0, 1.594, .925, .079, .028);
  for (const s of sides) {
    glazing(shield.at(s * .381, 0, .034), .376, .421);
    shield.bar(iron, .31, [s * .603, -.403, .074], [s * .232, -.167, .079], .014);
    shield.bar(iron, .2, [s * .441, -.246, .08], [s * .118, -.113, .08], .019);
  }
}

function rearDoors(m) {
  m.box(iron, .36, 0, .412, 2.148, 1.725, .113, .196, .027);
  m.box(iron, rubber, 0, .474, 2.184, 1.24, .021, .112);
  m.box(iron, oxide, 0, 1.89, 2.05, 1.511, .054, .084);
  for (const s of sides) {
    m.box(iron, patina, s * .749, 1.197, 2.087, .127, 1.386, .089, .024);
    m.box(iron, chrome, s * .777, .723, 2.14, .102, .297, .046, .015);
    m.box(iron, red, s * .777, .752, 2.159, .087, .203, .049, .021);
    const door = m.at(s * .7, 0, 2.113, s > 0 ? .397 : 0);
    const x = -s * .347;
    door.box(iron, s < 0 ? enamel : patina, x, 1.187, 0, .688, 1.376, .069, .015);
    door.box(iron, red, x, 1.026, .037, .686, .058, .01);
    door.box(iron, chrome, x, 1.12, .039, .674, .02, .02);
    glazing(door.at(x, 1.494, .031), .301, .302);
    door.panel(iron, patina, rounded(.286, .176, .039).map(([u, v]) => [x + u, .75 + v]), .03, .039);
    for (const y of [.631, 1.708]) {
      door.box(iron, .38, -s * .044, y, .04, .102, .037, .019);
      door.rod(iron, oxide, [0, y - .043, .038], [0, y + .043, .038], .016);
    }
    if (s > 0) {
      door.box(iron, oxide, -.623, .948, .05, .054, .084, .044, .009);
      door.box(iron, chrome, -.566, .948, .078, .163, .027, .027, .007);
    } else door.box(iron, .3, x, .771, .047, .353, .104, .021, .008);
  }
}

function roofLine(y, w, d) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]], r = .164;
  return corners.flatMap(([sx, sz], i) => series(4, (j) => {
    const a = i * PI / 2 + j * PI / 6;
    return [sx * (w - r) + r * cos(a), y, .745 + sz * (d - r) + r * sin(a)];
  }));
}

function ambulans({ seed } = {}) {
  const m = new Model(seed);
  for (const s of sides) ambulanceSide(m, s);
  ambulanceNose(m);
  m.box(iron, soot, 0, .344, -.037, 1.296, .18, 4.261, .036);
  for (const z of axles) m.rod(iron, oxide, [-.739, .29, z], [.739, .29, z], .061, 10);
  // Aralık kanattan sedye rayları ve şoför bölmesinin karanlık yüzü görünür.
  m.box(iron, .22, 0, .468, .013, 1.308, .106, 4.185, .017);
  for (const s of sides) m.box(iron, soot, s * .631, .637, 1.351, .044, .402, 1.088);
  m.box(iron, soot, 0, 1.201, .009, 1.46, 1.417, .078);
  for (const s of sides) m.box(iron, .39, s * .306, .54, 1.054, .046, .046, 1.987);
  const roof = [[1.886, .803, 1.373], [1.921, .807, 1.38], [1.984, .768, 1.345],
    [2.036, .68, 1.282], [2.067, .542, 1.165], [2.079, .296, .946]];
  m.loft(iron, enamel, roof.map(([y, w, d]) => roofLine(y, w, d)), 1.18);
  m.loft(iron, chrome, [1.894, 1.918].map((y) => roofLine(y, .83, 1.395)), .74);
  const beacon = m.at(0, 2.043, -.33);
  beacon.turn(iron, oxide, [[.142, 0], [.137, .063], [.105, .075]], 16);
  beacon.turn(iron, red, [[.098, .071], [.096, .156], [.08, .188], [.044, .207]], 20);
  rearDoors(m);
  return m.parts;
}

const sag = (x) => 1.737 + .027 * x * x;

function linen(m, left, width, length, tear) {
  const phase = TAU * m.random(), wind = .065 + .061 * m.random();
  const cols = series(20, (i) => {
    const t = i / 19;
    const notch = i === tear ? .43 : i === tear + 6 ? .227 : i === tear - 4 ? .14 : 0;
    const rag = notch + .105 * m.random() + .038 * sin(9 * t + phase);
    return { x: left + width * t, t, rag };
  });
  // Kıvrımlar mandallarda sönümlenir. Eteğin kesikleri arkada da aynı çizgiyi izler.
  const rows = [0, .112, .33, .59, .812, .955, 1].map((v) => cols.map(({ x, t, rag }) => {
    const fold = TAU * (4.2 * t + .078 * sin(5 * v + t * 6) + .1 * v) + phase;
    const z = .016 + v * wind + .057 * sin(PI * v) + (.026 + .039 * v) * sin(fold) * Math.min(1, v * 6);
    return [x + .054 * sin(v * PI / 2), sag(x) + .018 - length * v + rag * v * v, z];
  }));
  m.sheet(render, .59 + .21 * m.random(), rows, [0, 0, -.006], 1.14);
  m.sheet(render, .53, [rows[0], cols.map(({ x, t }) =>
    [x, sag(x) - .123 + .014 * cos(11 * t), -.034 + .015 * sin(26 * t + phase)])], [0, -.006, .004]);
  for (const t of [.076, .929]) {
    const x = left + t * width;
    const peg = m.at(x, sag(x), 0, 0, .09, m.random() * .23 - .115);
    for (const s of sides) peg.at(0, 0, s * .018, 0, -s * .101).box(wood, .57, 0, .017, 0, .023, .123, .018);
    peg.box(iron, oxide, 0, .023, 0, .028, .013, .06);
  }
}

function camasirlik({ seed } = {}) {
  const m = new Model(seed);
  for (const s of sides) {
    const post = m.at(s * 2.265, 0, 0);
    post.turn(stone, damp, [[.134, 0], [.132, .108], [.106, .142]], 10);
    post.turn(iron, .36, [[.066, .126], [.067, .243], [.049, .271], [.043, 1.953],
      [.056, 1.962], [.054, 1.984], [.024, 2]], 12);
    post.turn(iron, rust, [[.069, .145], [.07, .186]], 10);
    for (let j = -1; j <= 1; j++) {
      const y = sag(2.265) + j * .022;
      post.turn(wood, .41 + .15 * m.random(), [[.056, y - .01], [.056, y + .01]], 10);
    }
    post.rod(wood, .44, [0, 1.869, .044], [s * .034, 1.645, .073], .009, 6);
    post.rod(iron, oxide, [0, .677, 0], [s * .098, .145, 0], .017);
  }
  m.loft(wood, .39, series(21, (i) => {
    const x = 2.265 * (i / 10 - 1);
    return series(6, (j) => [x, sag(x) + .012 * cos(j * PI / 3), .012 * sin(j * PI / 3)]);
  }), 1.17);
  linen(m, -2.075, 1.318, 1.274, 8);
  linen(m, -.609, 1.202, 1.547, 12);
  linen(m, .729, 1.354, 1.406, 6);
  return m.parts;
}

function column(m) {
  m.box(stone, damp, 0, .083, 0, .948, .166, .948, .029);
  m.box(stone, .67, 0, .224, 0, .84, .125, .84, .018);
  m.turn(stone, .73, [[.398, .28], [.436, .321], [.427, .378], [.342, .422],
    [.371, .456], [.356, .495]], 20);
  // Yiv, kaideye ve boyun bileziğine girerken taşın içinde kaybolur.
  const profile = [[.482, .327, 0], [.572, .329, .032], [1.36, .323, .032],
    [3.02, .283, .027], [3.111, .287, 0]];
  m.loft(render, .68 + m.random() * .141, profile.map(([y, r, cut]) => series(56, (i) => {
    const j = i % 4;
    return radial(r - cut * [0, .76, 1, .76][j], y, i * TAU / 56);
  })), .83);
  m.turn(stone, lime, [[.3, 3.087], [.315, 3.13], [.296, 3.162], [.297, 3.21],
    [.378, 3.271], [.418, 3.337], [.418, 3.385]], 20);
  m.box(stone, .73, 0, 3.445, 0, .888, .133, .888, .024);
}

function wreath(m) {
  for (const s of sides) {
    const bow = m.at(0, 0, 0, s < 0 ? PI : 0);
    bow.loft(stone, .63, series(15, (i) => {
      const a = i * .199;
      return [[.247, 0], [.269, .028], [.308, .023], [.318, -.018]]
        .map(([r, z]) => [r * sin(a), -r * cos(a), z * s]);
    }), .66);
    for (let i = 0; i < 8; i++) {
      const a = i * .333 + .027;
      for (const branch of sides) {
        const leaf = m.at(s * .282 * sin(a), -.282 * cos(a), .023, 0, 0,
          s * (a - PI / 2 - branch * .47 + .06 * m.random()));
        leaf.loft(stone, .72 + .19 * m.random(), [[0, .012], [.069, .039], [.147, .005]]
          .map(([y, w]) => [[-w, y, 0], [0, y, w * .79], [w, y, 0], [0, y, -.017]]));
      }
    }
    bow.panel(stone, .76, [[0, -.26], [.199, -.339], [.17, -.347], [.189, -.391], [.01, -.322]],
      .015 * s, .056 * s);
  }
  m.at(0, -.292, .036, 0, PI / 2).turn(stone, lime, [[.072, -.016], [.063, .043], [.028, .066]], 10);
}

function revak({ seed } = {}) {
  const m = new Model(seed);
  for (const x of [-2.66, 2.66]) {
    for (const z of [.49, 2.344]) column(m.at(x, 0, z));
    m.box(stone, .61, x, 3.597, 1.394, .886, .194, 2.788, .018);
  }
  m.box(stone, .68, 0, 3.599, 2.353, 6.251, .196, .898, .021);
  m.box(render, .49, 0, 3.738, 1.367, 6.178, .161, 2.734);
  for (let i = -2; i <= 2; i++) {
    for (const z of [.486, 1.433]) {
      m.box(render, .7 + m.random() * .066, .86 * i, 3.645, z, .781, .065, .861, .026);
    }
  }
  m.box(stone, .79, 0, 3.717, 1.432, 6.404, .076, 2.864, .016);
  m.box(stone, .58, 0, 3.866, 1.394, 6.276, .233, 2.788);
  for (let i = -14; i <= 14; i++) {
    if (i !== -9) m.box(stone, .71 + m.random() * .13, i * .216, 3.886, 2.827, .124, .167, .111);
  }
  m.box(stone, .77, 0, 4.01, 1.481, 6.624, .122, 2.962, .026);
  m.panel(render, .62, [[-3.31, 4.066], [3.31, 4.066], [0, 5.147]], 0, 2.804);
  for (const s of sides) {
    const slope = m.at(0, 0, 0, s < 0 ? PI : 0);
    slope.panel(stone, lime, [[0, 5.006], [3.073, 4.057], [3.367, 4.057], [0, 5.143]],
      2.787 * s, 2.958 * s);
    slope.panel(iron, .405, [[0, 5.124], [3.381, 4.037], [3.4, 4.104], [0, 5.2]], 0, 3 * s);
    for (let i = 1; i <= 6; i++) {
      const x = i * .486;
      slope.box(iron, .49, x, 5.198 - .322 * x, s * 1.484, .031, .044, 2.966, .007);
    }
  }
  wreath(m.at(0, 4.504, 2.816));
  return m.parts;
}

function dial(m) {
  const metalwork = m.at(0, 0, 0, 0, PI / 2);
  metalwork.turn(iron, [.26, .255, .203], [[.833, -.028], [.874, .049], [.844, .102],
    [.799, .119], [.745, .084]], 28);
  metalwork.turn(render, [.87, .809, .639], [[.75, .076], [.75, .096]], 28);
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const mark = m.at(0, 0, 0, 0, 0, -i * PI / 6);
    const roman = numerals[i], width = (c) => c === 'I' ? .052 : .118;
    let x = -[...roman].reduce((sum, c) => sum + width(c), 0) / 2;
    for (const c of roman) {
      const mid = x + width(c) / 2;
      if (c === 'I') mark.box(iron, soot, mid, .603, .102, .028, .161, .016);
      else {
        for (const s of sides) {
          mark.bar(iron, soot, [mid + (c === 'V' ? 0 : -s * .045), .524, .102],
            [mid + s * .045, .682, .102], .023, .017);
        }
      }
      x += width(c);
    }
  }
  // Akrep ve yelkovan ayrı kotlarda dökülür, göbekte yüzeyler çakışmaz.
  for (const hour of [false, true]) {
    const hand = m.at(0, 0, hour ? .12 : .146, 0, 0, hour ? -PI / 2 : 0);
    const tip = hour ? .461 : .702, w = hour ? .067 : .044;
    hand.panel(iron, soot, [[0, -.164], [-w, -.112], [-.026, 0], [-.021, tip - .183],
      [-w, tip - .127], [0, tip], [w, tip - .127], [.021, tip - .183], [.026, 0], [w, -.112]], 0, .019);
  }
  metalwork.turn(iron, [.386, .274, .145], [[.071, .091], [.069, .18], [.04, .207]], 10);
}

function belfryFace(m) {
  const arch = series(17, (i) => [-.768 * cos(i * PI / 16), 4.707 + .768 * sin(i * PI / 16)]);
  m.panel(render, .692, [[-1.468, 3.507], [-.768, 3.507], ...arch, [.768, 3.507], [1.468, 3.507],
    [1.468, 5.846], [-1.468, 5.846]], 1.134, 1.463);
  for (const s of sides) {
    m.box(stone, .76, s * .87, 4.145, 1.491, .204, 1.183, .117);
    m.box(stone, lime, s * .912, 4.672, 1.504, .382, .113, .198, .021);
    m.box(stone, .623, s * 1.341, 4.664, 1.448, .246, 2.209, .171, .024);
  }
  for (let i = 0; i < 11; i++) {
    const key = i === 5;
    const wedge = series(3, (j) => {
      const a = PI * (i + .019 + j * .481) / 11;
      const at = (r, z) => [r * cos(a), 4.707 + r * sin(a), z];
      const inner = key ? .711 : .76, outer = key ? 1.046 : .967;
      const z = key ? 1.613 : 1.552;
      return [at(inner, 1.427), at(inner, z), at(outer, z), at(outer, 1.427)];
    });
    m.loft(stone, key ? .86 : .606 + .143 * m.random(), wedge);
  }
}

const lead = [.317, .36, .357];

function spire(m) {
  const tiers = [[6.017, 1.912, .096], [6.111, 1.883, .096], [6.395, 1.336, .18],
    [6.808, .924, .273], [7.465, .528, .273], [8.516, .081, .273]];
  m.loft(iron, lead, tiers.map(([y, w, cut]) => rounded(w, w, w * cut).map(([x, z]) => [x, y, z])));
  for (let i = 0; i < 8; i++) {
    const rib = m.at(0, 0, 0, i * PI / 4);
    rib.loft(iron, .47, tiers.map(([y, w, cut]) => {
      const z = i % 2 ? w * (2 - cut) / Math.SQRT2 : w;
      return [[-.019, y, z - .016], [0, y, z + .036], [.019, y, z - .016]];
    }));
  }
  m.turn(iron, [.43, .354, .211], [[.121, 8.426], [.127, 8.521], [.052, 8.586],
    [.106, 8.651], [.108, 8.707], [.055, 8.768], [.012, 9]], 12);
}

function bell(m) {
  const bronze = [.334, .287, .173];
  m.box(wood, .32, 0, 5.414, 0, 2.755, .232, .27, .036);
  for (const x of [-.204, .204]) m.box(iron, oxide, x, 5.305, 0, .072, .359, .322);
  m.turn(iron, bronze, [[.194, 5.329], [.228, 5.168], [.423, 5.062], [.49, 4.627],
    [.587, 4.417], [.724, 4.298], [.718, 4.22], [.644, 4.22], [.419, 4.579], [.354, 4.978]], 16);
  m.turn(iron, .242, [[.049, 5.01], [.061, 4.317], [.138, 4.189],
    [.13, 4.074], [.053, 3.991]], 10);
}

function saatKulesi({ seed } = {}) {
  const m = new Model(seed);
  m.box(stone, damp, 0, .149, 0, 4.4, .298, 4.4, .048);
  m.box(stone, .646, 0, .391, 0, 4.094, .219, 4.094, .051);
  m.box(render, .727, 0, 1.857, 0, 3.343, 2.746, 3.343);
  m.box(stone, .801, 0, .612, 0, 3.879, .253, 3.879, .056);
  for (let i = 0; i < 4; i++) {
    const face = m.at(0, 0, 0, i * PI / 2);
    face.box(stone, .591 + m.random() * .154, 1.561, 1.945, 1.561, .433, 2.453, .433, .032);
    face.box(stone, lime, 1.561, 3.016, 1.561, .543, .217, .543, .035);
    dial(face.at(0, 1.942, 1.67));
    belfryFace(face);
  }
  m.box(stone, .61, 0, 3.231, 0, 3.639, .247, 3.639, .037);
  m.box(stone, .79, 0, 3.433, 0, 3.973, .223, 3.973, .049);
  m.box(stone, .59, 0, 5.82, 0, 3.253, .161, 3.253, .028);
  m.box(stone, .77, 0, 5.961, 0, 3.572, .172, 3.572, .041);
  bell(m);
  spire(m);
  return m.parts;
}

function sash(m) {
  m.box(wood, [.025, .026, .022], 0, .758, -.19, 1.027, 1.091, .085);
  for (const s of sides) {
    m.box(wood, .56, s * .508, .752, -.123, .09, 1.14, .122, .014);
    m.box(wood, .733, s * .564, .748, -.137, .025, 1.158, .097, .007);
    for (const y of [.235, 1.267]) {
      m.rod(iron, rust, [s * .503, y, -.083], [s * .503, y, -.052], .011, 7);
    }
    for (let j = 0; j < 3; j++) {
      const pane = m.at(s * .244, .424 + j * .329, -.135);
      if (s < 0 && j === 1) {
        // Kırıkların arasında odanın karanlığı görünsün.
        pane.panel(iron, glass, [[-.213, -.157], [.213, -.157], [.213, -.029], [.164, -.067],
          [.057, .013], [.041, -.113], [-.082, -.044], [-.17, -.087], [-.213, .064]], -.016, 0);
        pane.panel(iron, [.113, .148, .151], [[-.213, .157], [.213, .157], [.213, .043], [.137, .109],
          [-.008, .065], [-.066, .121], [-.213, .093]], -.016, 0);
      } else {
        pane.box(iron, j === 2 ? [.099, .133, .136] : glass, 0, 0, 0, .438, .315, .021);
      }
      for (const edge of sides) pane.box(wood, .386, edge * .209, 0, .019, .016, .309, .031);
    }
  }
  for (let j = 0; j <= 3; j++) {
    m.box(wood, .52 + m.random() * .157, 0, .259 + j * .329, -.101, .964, .045, .065, .007);
  }
  m.box(wood, .626, 0, .751, -.094, .064, 1.046, .095, .009);
  m.box(iron, .361, 0, .739, -.039, .024, .112, .026, .005);
  m.box(stone, .571, 0, .181, -.154, 1.337, .118, .308, .023);
  m.box(iron, lead, 0, .089, -.107, 1.249, .178, .08, .01);
}

function dormerSide(m, s) {
  const side = m.at(s * .571, 0, 0, -PI / 2);
  side.panel(wood, .28, [[-.114, .021], [-1.553, 1.124], [-1.553, 1.412], [-.114, 1.412]],
    .082 * s, -.014 * s);
  for (let i = 0; i < 9; i++) {
    const y = .113 + .14 * i;
    const cut = (h) => Math.max(-1.554, -.104 - h * 1.286);
    side.panel(wood, .37 + m.random() * .206, [[-.117, y], [cut(y), y],
      [cut(y + .135), y + .135], [-.117, y + .135]], -.009 * s, -.038 * s);
  }
  side.panel(iron, lead, [[-.094, 0], [-1.571, 1.115], [-1.571, 1.269], [-.094, .158]], -.005 * s, -.061 * s);
  side.bar(iron, .49, [-.119, .04, -.069 * s], [-1.547, 1.13, -.069 * s], .091, .035);
  for (let i = 0; i < 5; i++) {
    const z = -.217 - .303 * i;
    side.rod(iron, oxide, [z, -.754 * z + .015, -.048 * s], [z, -.754 * z + .015, -.076 * s], .011, 6);
  }
}

function catiPenceresi({ seed } = {}) {
  const m = new Model(seed);
  sash(m);
  m.panel(wood, .48, [[-.637, 1.265], [.637, 1.265], [.637, 1.39],
    [0, 1.814], [-.637, 1.39]], -1.557, -.114);
  m.box(wood, .652, 0, 1.304, -.153, 1.302, .097, .205, .014);
  const eye = m.at(0, 1.532, -.109, 0, PI / 2);
  eye.turn(iron, soot, [[.137, -.011], [.132, .012]], 24);
  eye.turn(wood, .71, [[.173, -.018], [.173, .024], [.15, .047],
    [.117, .046], [.115, -.011]], 24, true);
  for (let i = -2; i <= 2; i++) {
    m.at(0, 1.532 + .042 * i, -.081, 0, -.47)
      .box(iron, .37, 0, 0, 0, .245 - .016 * i * i, .013, .037);
  }
  for (const s of sides) {
    dormerSide(m, s);
    const slope = m.at(0, 1.818, 0, 0, 0, -s * .568);
    slope.box(wood, .46, .433 * s, -.067, -.812, .945, .092, 1.546, .009);
    slope.box(wood, .676, .437 * s, -.085, -.06, .907, .139, .104, .013);
    for (let i = 0; i < 4; i++) {
      slope.box(iron, .352 + .073 * m.random(), .455 * s, .016, -.215 - .394 * i, .939, .056, .392, .008);
      slope.box(iron, lead, .45 * s, .046, -.024 - .394 * i, .915, .039, .023, .005);
    }
    m.box(iron, lead, s * .758, 1.272, -.813, .069, .108, 1.563, .011);
    for (const z of [-.24, -.88, -1.42]) {
      m.bar(wood, .357, [s * .568, 1.093, z], [s * .721, 1.284, z], .048, .062);
    }
  }
  m.rod(iron, .434, [0, 1.851, -1.6], [0, 1.851, 0], .049, 12);
  return m.parts;
}

function baca({ seed } = {}) {
  const m = new Model(seed);
  const square = (w, y) => [[-w, y, -w], [w, y, -w], [w, y, w], [-w, y, w]];
  const rim = (material, tone, profile) => m.loft(material, tone, profile.map(([w, y]) => square(w, y)), 0, true);
  rim(mortar, .412, [[.384, 0], [.384, 1.753], [.268, 1.753], [.268, 0]]);
  rim(iron, lead, [[.55, 0], [.546, .052], [.432, .11], [.429, .224], [.354, .223], [.354, 0]]);
  rim(iron, oxide, [[.441, .178], [.441, .213], [.416, .224], [.415, .181]]);
  // Yarım tuğla şaşırtma köşede de sürsün diye her sırada uzun yüzler yer değiştirir.
  for (let j = 0; j < 12; j++) {
    const y = .272 + j * .124;
    for (let i = 0; i < 4; i++) {
      const face = m.at(0, 0, 0, i * PI / 2);
      const n = (i + j) % 2 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * .277;
        const value = m.random() * .138 - .011 * j;
        const clay = [.544 + value, .319 + value, .226 + value];
        face.box(stone, clay, x, y, .34 + m.random() * .005, .269, .115, .134, j >= 9 ? .01 : 0);
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const face = m.at(0, 0, 0, i * PI / 2);
    const edge = series(31, (k) => {
      const x = k * .027 - .405;
      const height = 1.038 + .213 * cos(k * .24 + i * 1.7) - .083 * sin(k * .57 + i);
      return [x, height + .152 * (m.random() - .5)];
    });
    face.panel(render, .593 + .082 * m.random(), [[-.405, .21], ...edge, [.405, .21]], .392, .423);
    // Sacın üstünde kalan sıva su çektiği için nem çizgisi derzlerden yukarı tırmanır.
    const stain = series(18, (k) => [k * .047 - .399, .27 + .043 * cos(k + i) + .12 * m.random()]);
    face.panel(render, damp, [[-.399, .211], ...stain, [.4, .211]], .415, .427);
    const [x, y] = edge[7 + i * 5];
    face.panel(mortar, .228, [[x - .004, y], [x + .04, y - .092], [x + .019, y - .131],
      [x + .071, y - .225], [x + .026, y - .131], [x + .048, y - .091], [x + .005, y]], .418, .425);
    face.box(iron, oxide, .342, 1.993, .342, .058, .37, .058, .009);
    face.bar(iron, .36, [.341, 1.934, .344], [.19, 2.169, .341], .028, .032);
    face.rod(iron, rust, [.342, 1.931, .363], [.342, 1.931, .383], .014, 6);
    face.bar(iron, .46, [.521, 2.175, .521], [.041, 2.377, .041], .027, .032);
  }
  rim(stone, .474, [[.424, 1.69], [.492, 1.736], [.492, 1.784], [.272, 1.784], [.272, 1.69]]);
  rim(stone, .684, [[.513, 1.78], [.533, 1.808], [.533, 1.859], [.49, 1.883],
    [.274, 1.883], [.263, 1.842], [.263, 1.78]]);
  rim(mortar, soot, [[.286, .242], [.286, 1.894], [.24, 1.894], [.24, .242]]);
  m.loft(iron, lead, [square(.547, 2.124), square(.547, 2.174), square(.059, 2.378)]);
  m.box(iron, .411, 0, 2.375, 0, .136, .05, .136, .012);
  return m.parts;
}

function corbel(m) {
  const side = m.at(0, 0, 0, -PI / 2);
  const scroll = [[0, -.5], [.197, -.5], [.226, -.47], [.243, -.419], [.306, -.377],
    [.436, -.339], [.667, -.299], [.881, -.282], [.982, -.26], [1.021, -.218],
    [1.046, -.147], [0, -.147]];
  side.panel(stone, .643, scroll, -.137, .137);
  side.box(stone, .739, .548, -.154, 0, 1.096, .092, .362, .022);
  for (const s of sides) {
    side.panel(stone, .504, [[.043, -.424], [.161, -.424], [.268, -.343],
      [.594, -.25], [.624, -.211], [.043, -.211]], .129 * s, .153 * s);
    side.rod(stone, .748, [.147, -.303, .151 * s], [.147, -.303, .177 * s], .074, 10, .056);
  }
}

function railing(m, width) {
  m.box(iron, .282, 0, .168, 0, width, .052, .048);
  m.box(iron, .381, 0, .933, 0, width, .052, .053);
  m.box(iron, .467, 0, .986, 0, width, .064, .092, .014);
  m.box(iron, oxide, 0, .548, 0, .025, .747, .029);
  for (const s of sides) {
    const x = s * width * .314;
    m.box(iron, .332, x, .548, 0, .022, .757, .028);
    for (const y of [.262, .837]) m.box(iron, oxide, x, y, 0, .039, .053, .045);
    // Aynı lama, üst ve alt kıvrım arasında kesintisiz döner.
    const path = [[.133, .735], [.139, .767], [.186, .792], [.233, .777], [.256, .727],
      [.245, .673], [.195, .616], [.086, .563], [.041, .51], [.035, .411],
      [.075, .333], [.147, .304], [.221, .335], [.253, .402], [.236, .451],
      [.189, .477], [.148, .465], [.134, .426]];
    const loops = path.map(([u, y], i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(i + 1, path.length - 1)];
      const angle = Math.atan2(b[1] - a[1], width * (b[0] - a[0]));
      return [[-.012, -.016], [-.012, .016], [.012, .016], [.012, -.016]]
        .map(([r, z]) => [s * (u * width - r * sin(angle)), y + r * cos(angle), z]);
    });
    m.loft(iron, .308 + .068 * m.random(), loops, .857);
    m.bar(iron, .336, [x, .547, 0], [s * .211 * width, .62, 0], .02);
  }
  m.panel(iron, .439, [[0, .87], [.064, .762], [0, .66], [-.064, .762]], -.024, .024);
}

function balkon({ seed } = {}) {
  const m = new Model(seed);
  for (const x of [-1.206, 0, 1.206]) corbel(m.at(x, 0, 0));
  m.box(stone, damp, 0, -.132, .623, 3.091, .102, 1.246, .024);
  m.box(stone, .756, 0, -.064, .65, 3.2, .109, 1.3, .017);
  for (let i = -2; i <= 2; i++) {
    m.box(mortar, .467 + .126 * m.random(), .624 * i, -.014, .627, .62, .028, 1.253);
  }
  const step = .978, front = 1.183, rear = .059;
  for (let i = -1; i <= 1; i++) railing(m.at(step * i, 0, front), step);
  for (const s of sides) {
    const end = 1.5 * s * step;
    railing(m.at(end, 0, (front + rear) / 2, -PI / 2), front - rear);
    for (const y of [.168, .964]) m.box(iron, oxide, end, y, .025, .092, .104, .05);
    for (const [x, z] of [[end, front], [s * step / 2, front], [end, rear]]) {
      const post = m.at(x, 0, z);
      post.box(iron, rust, 0, .052, 0, .113, .109, .113);
      post.box(iron, .291, 0, .548, 0, .058, .959, .058);
      post.turn(iron, .405, [[.052, .99], [.034, 1.03], [.051, 1.063], [.012, 1.1]], 8);
    }
  }
  return m.parts;
}

function drainClamp(m) {
  m.box(iron, oxide, 0, 0, .009, .097, .142, .018, .006);
  m.box(iron, .32, 0, 0, .027, .048, .047, .043);
  for (const s of sides) {
    m.rod(iron, rust, [0, s * .05, .012], [0, s * .05, .024], .011, 6);
    m.box(iron, .39, s * .072, 0, .088, .034, .042, .017, .004);
    m.rod(iron, oxide, [s * .078, 0, .071], [s * .078, 0, .105], .009, 6);
  }
  m.at(0, 0, .088).turn(iron, .437, [[.059, -.023], [.066, -.022],
    [.066, .022], [.059, .023]], 16, true);
}

function oluk({ seed } = {}) {
  const m = new Model(seed);
  const pipe = m.at(0, 0, .088);
  pipe.turn(iron, lead, [[.058, .209], [.058, 7.651], [.053, 7.651], [.053, .209]], 20, true);
  pipe.turn(iron, .405, [[.061, 7.587], [.062, 7.704], [.081, 7.816],
    [.082, 7.956], [.088, 7.964], [.088, 8], [.078, 8], [.075, 7.824], [.05, 7.703], [.05, 7.587]], 20, true);
  // Çıkışın eğik ağzı da açık kalır, dış cidar kesitte içeri döner.
  const angle = .49;
  const lip = .064 * sin(angle);
  const profile = [[.061, .245, .088, 0], [.061, .167, .088, 0], [.059, .095, .096, .233],
    [.059, .056, .107, angle], [.064, .049, .111, angle], [.064, lip, .122, angle],
    [.052, lip, .122, angle], [.052, .095, .096, .233], [.051, .167, .088, 0], [.051, .245, .088, 0]];
  m.loft(iron, [.266, .291, .268], profile.map(([r, y, z, tilt]) => series(20, (i) => {
    const a = TAU * i / 20;
    return [r * sin(a), y + r * cos(a) * sin(tilt), z + r * cos(a) * cos(tilt)];
  })), .84, true);
  const joints = [.244, 2.116, 4.185, 6.19, 7.607];
  for (let i = 1; i < joints.length; i++) {
    const y = joints[i - 1];
    pipe.at(0, 0, .001, .635 + .188 * m.random())
      .box(iron, .414, 0, (y + joints[i]) / 2, .058, .007, joints[i] - y, .005);
    if (i === 1) continue;
    pipe.turn(iron, i === 3 ? rust : .373, [[.058, y - .064], [.062, y - .049],
      [.063, y + .024], [.068, y + .036], [.067, y + .055], [.056, y + .055]], 16, true);
  }
  for (const y of [.477, 2.218, 4.285, 6.29, 7.468]) drainClamp(m.at(0, y, 0));
  return m.parts;
}
