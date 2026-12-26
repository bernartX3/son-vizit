import { FACADE_MODELS } from './facadeModels.js';
import { Model, radial, series, TAU } from './modelKit.js';

const { sin, cos, PI } = Math;
const sides = [-1, 1];
const stone = 'concrete', render = 'plaster', mortar = 'screed', wood = 'wood', iron = 'metal';
const rust = [.35, .21, .145], oxide = [.22, .155, .118], soot = [.105, .11, .105];
const lime = [.8, .78, .69], damp = [.41, .435, .365];

export const GARDEN_MODELS = {
  havuz, lamba, bank, vazo, salincak, salincakOturak, kamelya, kuyu, ...FACADE_MODELS,
};

function block(m, tone, profile, begin, end, steps, chipped = false) {
  const sections = series(steps + 1, (i) => profile.map(([r, y], j) => {
    const a = begin + (end - begin) * i / steps;
    const missing = chipped && !i && (j === 2 || j === 3);
    return radial(r - (missing ? .055 : 0), y - (missing ? .042 : 0), a + (missing ? .012 : 0));
  }));
  m.loft(stone, tone, sections, .34);
}

function havuz({ seed } = {}) {
  const m = new Model(seed);
  m.turn(stone, .58, [
    [2.96, 0], [3, .036], [3, .107], [2.972, .133], [2.86, .133],
    [2.86, .164], [2.815, .21], [2.79, .417], [2.838, .465], [2.838, .508],
    [2.5, .508], [2.5, .22], [2.46, .14], [2.4, .1],
  ], 64);
  const coping = [[2.86, .502], [2.91, .541], [2.91, .625], [2.875, .66],
    [2.467, .66], [2.43, .623], [2.43, .537], [2.47, .502]];
  const step = TAU / 28;
  for (let i = 0; i < 28; i++) {
    const a = i * step + .002, b = (i + 1) * step - .002;
    const tone = .65 + .24 * m.random();
    if (i % 9 === 2) {
      const split = (a + b) / 2 + .018;
      block(m, tone, coping, a, split - .002, 2);
      block(m, tone * .85, coping, split + .002, b, 2, true);
    } else block(m, tone, coping, a, b, 3, i === 23);
  }

  m.turn(stone, .58, [
    [.54, .093], [.54, .18], [.48, .205], [.46, .265], [.401, .303], [.37, .489],
    [.324, .53], [.279, .57], [.245, .8], [.255, .84], [.313, .875], [.313, .922],
  ], 20);
  const bowl = [[.26, 0], [.46, .042], [.686, .124], [.916, .252], [.97, .272], [.978, .32],
    [.944, .346], [.867, .343], [.81, .259], [.638, .17], [.38, .106]];
  for (const [y, scale, n] of [[.901, 1, 32], [1.506, .64, 24]]) {
    m.turn(stone, .8, bowl.map(([r, h]) => [r * scale, y + h * scale]), n);
    m.turn(stone, damp, [[.883, .23], [.946, .244], [.946, .275], [.88, .273]]
      .map(([r, h]) => [r * scale, y + h * scale]), n, true);
  }
  m.turn(stone, .69, [[.243, .986], [.245, 1.06], [.178, 1.105], [.142, 1.32],
    [.159, 1.394], [.206, 1.45], [.201, 1.54]], 20);
  m.turn(stone, .66, [[.194, 1.548], [.153, 1.689], [.19, 1.746], [.29, 1.766], [.29, 1.84]], 24);
  mourner(m);
  return m.parts;
}

function mourner(m) {
  // Etek ucunda derinleşen pililer ve öne kayan ağırlık, taşın altında bedeni sezdirir.
  function drape(tone, rings, n, folds, phase) {
    m.loft(stone, tone, rings.map(([y, rx, rz, z, ripple, x = 0, tilt = 0]) => series(n, (i) => {
      const a = TAU * i / n;
      const r = ripple * (.72 * sin(folds * a + y * 3 + phase) + .37 * cos(5 * a - y * 4));
      return [x + sin(a) * (rx + r), y + tilt * cos(a), z + cos(a) * (rz + r)];
    })), 1.18);
  }
  drape(.8, [
    [1.82, .243, .202, .015, .024], [1.872, .254, .215, .015, .028],
    [1.95, .218, .185, .006, .025], [2.123, .177, .136, -.013, .021, -.015],
    [2.313, .152, .112, -.018, .016, -.019], [2.425, .14, .106, -.009, .01, -.021],
    [2.52, .116, .092, .004, .009, -.012], [2.626, .15, .116, .018, .01],
    [2.725, .166, .112, .015, .011], [2.762, .132, .097, .02, .009], [2.8, .061, .069, .044, .002],
  ], 40, 10, .6);
  for (const s of sides) {
    const arm = m.at(s * .155, 2.708, 0, 0, 0, -s * .12);
    arm.turn(stone, .71, [[.058, -.289], [.076, -.253], [.064, -.141], [.069, -.046], [.06, .004], [.028, .046]], 14);
    const hand = [s * .02, 2.55 + s * .026, .184];
    const elbow = [s * .132, 2.45, .021];
    const [sleeve, length] = m.along(elbow, hand);
    sleeve.turn(stone, .84, [[.06, 0], [.071, .041], [.061, .115], [.053, length - .074],
      [.06, length - .052], [.054, length - .036]], 14);
    sleeve.turn(stone, .7, [[.031, length - .05], [.036, length], [.023, length + .052], [.01, length + .063]], 10);
  }
  drape(lime, [
    [2.592, .213, .168, .02, .016, 0, -.049], [2.621, .216, .17, .02, .014, 0, -.05],
    [2.727, .218, .134, .018, .009, .002, -.026], [2.772, .175, .119, .04, .008],
    [2.819, .119, .118, .065, .007], [2.895, .095, .109, .09, .007, .003, -.052],
    [2.974, .102, .114, .097, .005, .005, -.05], [3.02, .099, .1, .097, .003, .007, -.041],
    [3.059, .068, .068, .103, .001, .007, -.026], [3.075, .027, .032, .1, .001, .007, -.011],
  ], 32, 8, 1.2);
  // Başlığın çıkıntısı örtülü yüzü gölgede bırakır.
  const hood = series(8, (j) => series(13, (i) => {
    const a = (i / 12 - .5) * PI, t = j / 7;
    const r = .123 - .055 * t ** 3;
    return [.006 + r * sin(a), 2.846 + .15 * cos(a) + .081 * sin(t * PI) - .03 * t,
      .226 - .231 * t - .057 * (1 - cos(a))];
  }));
  m.sheet(stone, .91, hood, [0, -.014, 0], 1.08);
}

function oval(m, material, tone, rx, ry, radius, n = 16, k = 6) {
  m.loft(material, tone, series(n, (i) => {
    const a = TAU * i / n;
    return series(k, (j) => {
      const b = TAU * j / k;
      return [(rx + radius * cos(b)) * sin(a), (ry + radius * cos(b)) * cos(a), radius * sin(b)];
    });
  }), 1.17, true);
}

function lamba({ seed, lean = 0 } = {}) {
  const m = new Model(seed);
  // Taban zeminden ayrılmasın ve ışık yuvası aynı kotta kalsın.
  m.matrix.elements[4] = Math.max(-.045, Math.min(.045, lean === true ? .036 : lean));
  m.turn(iron, oxide, [[.197, 0], [.197, .053], [.18, .074], [.154, .074], [.148, .13],
    [.121, .17], [.111, .47], [.126, .496], [.119, .523], [.082, .574]], 20);
  m.turn(iron, .32, [[.082, .56], [.091, .594], [.09, .62], [.063, .66],
    [.045, 2.65], [.068, 2.68], [.068, 2.728], [.051, 2.745], [.049, 2.924],
    [.091, 3.003], [.126, 3.041], [.132, 3.097]], 20);
  for (let i = 0; i < 8; i++) {
    const f = m.at(0, 0, 0, i * PI / 4);
    f.rod(iron, .45, [0, .172, .115], [0, .48, .105], .012, 6, .009);
    f.rod(iron, .39, [0, .654, .06], [0, 2.64, .044], .008, 5, .004);
    if (!(i % 2)) f.rod(iron, rust, [0, .061, .165], [0, .088, .165], .018, 6);
  }
  m.rod(iron, .32, [-.284, 2.823, 0], [.284, 2.823, 0], .019, 12);
  for (const s of sides) {
    m.at(s * .263, 2.815, 0).turn(iron, .39, [[.025, -.028], [.038, .003], [.026, .044], [.007, .061]], 10);
    oval(m.at(s * .122, 2.75, 0, 0, 0, s * .38), iron, .28, .088, .052, .011, 12, 5);
  }
  m.turn(iron, .44, [[.13, 3.077], [.176, 3.11], [.179, 3.137], [.145, 3.15]], 6);
  m.turn(iron, oxide, [[.058, 3.141], [.049, 3.18], [.034, 3.201]], 12);
  for (let i = 0; i < 6; i++) {
    const f = m.at(0, 0, 0, i * TAU / 6);
    f.bar(iron, .3 + m.random() * .11, [0, 3.125, .154], [0, 3.455, .217], .016, .019);
    f.rod(iron, .52, [0, 3.451, .225], [0, 3.538, .068], .009, 6);
  }
  m.turn(iron, .29, [[.214, 3.437], [.246, 3.452], [.246, 3.47], [.159, 3.486], [.061, 3.547]], 6);
  m.turn(iron, .47, [[.07, 3.528], [.07, 3.555], [.031, 3.56], [.023, 3.586], [.009, 3.6]], 12);
  return m.parts;
}

function bank({ seed } = {}) {
  const m = new Model(seed);
  const back = m.at(0, .41, -.177, 0, -.194);
  const grain = () => .5 + m.random() * .28;
  for (let j = 0; j < 5; j++) {
    m.box(wood, grain(), 0, .425 - .009 * sin(j * .8), .239 - .091 * j, 1.8, .045, .081, .006);
  }
  back.box(wood, grain(), 0, .126, 0, 1.792, .109, .039, .006);
  back.box(wood, grain(), 0, .385, 0, 1.8, .116, .039, .006);
  for (const s of sides) {
    const x = s * .691;
    const broken = back.at(0, .253, 0, s < 0 ? PI : 0);
    const cut = series(11, (i) => [.055 + m.random() * .1 + (s < 0 ? .12 : 0), i * .0108 - .054]);
    broken.panel(wood, grain(), [[.896, -.054], ...cut, [.896, .054]], -.019, .019);
    m.box(iron, .3, x, .38, .052, .051, .045, .469, .009);
    back.box(iron, oxide, x, .171, -.032, .049, .421, .031, .005);
    const frame = m.at(x, 0, 0, -PI / 2);
    for (const leg of sides) {
      const foot = frame.at(.047, 0, 0, leg < 0 ? PI : 0);
      foot.panel(iron, .34, [[.026, .387], [.074, .279], [.133, .244], [.158, .155],
        [.156, .062], [.173, .029], [.218, .029], [.192, .094], [.196, .18],
        [.181, .265], [.131, .314], [.169, .384]], -.023, .023);
      foot.box(iron, rust, .189, .019, 0, .096, .038, .076, .008);
      oval(foot.at(.081, .205, 0, 0, 0, -.4), iron, .39, .049, .091, .012, 14, 5);
      foot.rod(iron, .5, [.132, .262, -.03], [.132, .262, .03], .017, 8);
    }
    frame.bar(iron, .27, [-.201, .446, 0], [-.116, .288, 0], .038, .035);
    frame.panel(iron, .41, [[-.224, .613], [.154, .613], [.186, .598], [.188, .55],
      [.119, .423], [.171, .422], [.225, .548], [.221, .608], [.19, .637], [-.23, .649]], -.025, .025);
    oval(frame.at(.044, .523, 0, 0, 0, .45), iron, .32, .077, .099, .013);
    for (let j = 0; j < 5; j++) {
      const y = .448 - .009 * sin(j * .8);
      m.rod(iron, oxide, [x, y - .005, .239 - .091 * j], [x, y + .004, .239 - .091 * j], .009, 7);
    }
    for (const y of [.126, .253, .386]) back.rod(iron, .29, [x, y, .014], [x, y, .025], .01, 7);
  }
  m.rod(iron, oxide, [-.705, .359, .094], [.705, .359, .094], .017, 10);
  return m.parts;
}

function vazo({ seed } = {}) {
  const m = new Model(seed);
  m.box(stone, .49, 0, .069, 0, .707, .138, .707, .03);
  m.box(stone, .62, 0, .166, 0, .635, .08, .635, .016);
  m.turn(stone, .72, [[.396, .2], [.341, .27], [.318, .695], [.371, .759]], 4, false, PI / 4);
  for (let i = 0; i < 4; i++) {
    const f = m.at(0, 0, 0, i * PI / 2);
    f.panel(stone, .58, [[-.171, .318], [.168, .318], [.152, .647], [-.152, .647]], .22, .248);
    f.box(stone, .78, 0, .471, .247, .265, .268, .025, .009);
  }
  m.box(stone, .69, 0, .791, 0, .64, .09, .64, .022);
  m.turn(stone, .66, [[.213, .835], [.213, .891], [.166, .926], [.119, .974],
    [.123, 1.055], [.22, 1.081], [.273, 1.136]], 20);
  const bowl = [[.21, 1.084, 0], [.286, 1.133, .012], [.337, 1.231, .025],
    [.348, 1.304, .02], [.316, 1.38, 0], [.326, 1.439, 0]];
  m.loft(stone, lime, bowl.map(([r, y, ridge]) => series(48, (i) =>
    radial(r + ridge * cos(i * PI / 2), y, i * TAU / 48))), 1.13);
  m.turn(stone, .83, [[.316, 1.378], [.37, 1.42], [.383, 1.476], [.36, 1.5],
    [.301, 1.5], [.289, 1.463], [.29, 1.379]], 28, true);
  m.turn(mortar, .25, [[.297, 1.431], [.293, 1.448]], 20);
  for (const s of sides) oval(m.at(s * .319, 1.32, 0, 0, 0, -s * .18), stone, .64, .066, .103, .014, 12, 5);
  for (let i = 0; i < 3; i++) {
    const vine = m.at(0, 0, 0, i * 2.11 + .22);
    let last = [0, 1.47, .337];
    for (let j = 0; j < 10; j++) {
      const y = 1.436 - j * (.096 - .01 * i);
      const p = radial(j < 4 ? .392 - j * .015 : .316 + .02 * sin(j), y, .23 * sin(j * 1.1) + j * .05);
      vine.rod(wood, oxide, last, p, .008 - j * .00046, 5);
      if (j >= 3 && j % 2) {
        const twig = [p[0] + (m.random() - .5) * .088, y - .07, p[2] + .013];
        const scale = Math.min(1, .36 / Math.hypot(twig[0], twig[2]));
        twig[0] *= scale;
        twig[2] *= scale;
        vine.rod(wood, .29, p, twig, .004, 4);
        vine.at(...twig, j * 1.8, .3, m.random() - .5)
          .panel(wood, [.41, .305, .157], [[0, 0], [.022, -.018], [.016, -.042], [0, -.073], [-.02, -.023]], 0, .004);
      }
      last = p;
    }
  }
  return m.parts;
}

const chainX = .26;
function salincak({ seed } = {}) {
  const m = new Model(seed);
  m.rod(iron, .41, [-1.58, 2.33, 0], [1.58, 2.33, 0], .054, 16);
  for (const s of sides) {
    const x = s * 1.394;
    m.rod(iron, oxide, [x - .11, 2.33, 0], [x + .11, 2.33, 0], .07, 12);
    m.rod(iron, rust, [1.555 * s, 2.33, 0], [1.6 * s, 2.33, 0], .061, 12, .049);
    m.rod(iron, .28, [x, 1.32, -.23], [x, 1.32, .23], .022, 10);
    m.rod(iron, .38, [x, 2.146, 0], [x - s * .259, 2.324, 0], .029, 8);
    for (const t of sides) {
      const base = [x, .048, t * .499], top = [x, 2.338, 0];
      const [leg, length] = m.along(base, top);
      m.at(x, 0, base[2]).turn(stone, damp, [[.099, 0], [.096, .066], [.078, .097]], 10);
      leg.turn(iron, .29 + .13 * m.random(), [[.048, 0], [.043, length]], 12);
      leg.turn(iron, rust, [[.059, .021], [.057, .185], [.047, .204]], 10);
      leg.turn(iron, oxide, [[.052, length - .234], [.059, length - .213], [.058, length - .02]], 10);
      leg.rod(iron, .48, [-.066, length - .159, 0], [.066, length - .159, 0], .014, 6);
      const hinge = m.at(.72 * s + t * chainX, 2.33, 0);
      hinge.rod(iron, oxide, [-.055, 0, 0], [.055, 0, 0], .065, 12);
      for (const a of sides) hinge.box(iron, .34, a * .028, -.084, 0, .013, .101, .047);
      hinge.rod(iron, rust, [-.046, -.124, 0], [.046, -.124, 0], .016, 10);
    }
  }
  return m.parts;
}

function salincakOturak({ seed } = {}) {
  const m = new Model(seed);
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const link = m.at(s * chainX, -.044 - i * .06975, 0, i % 2 * PI / 2);
      oval(link, iron, i > 19 ? rust : .32 + m.random() * .17, .015, .0395, .0045, 8, 4);
    }
    oval(m.at(s * chainX, -1.689, 0), iron, oxide, .023, .038, .007, 10, 4);
    m.box(iron, .31, chainX * s, -1.72, 0, .051, .06, .263, .006);
    for (const z of [-.084, .084]) m.rod(iron, rust, [chainX * s, -1.7, z], [chainX * s, -1.682, z], .012, 6);
  }
  for (const z of [-.062, .062]) m.box(wood, z < 0 ? .49 : .66, 0, -1.72, z, .667, .056, .116, .009);
  return m.parts;
}

function kamelya({ seed } = {}) {
  const m = new Model(seed);
  const angle = TAU / 6, half = angle / 2;
  m.turn(stone, .49, [[2.108, 0], [2.108, .103], [2.08, .133], [2.034, .133], [2.034, .195]], 6, false, half);
  m.turn(wood, .49, [[2.061, .192], [2.061, .237], [2.032, .258]], 6, false, half);
  for (let i = 0; i < 6; i++) {
    const a = angle * i;
    const post = m.at(...radial(1.894, 0, a + half), a + half);
    post.box(wood, .43 + m.random() * .22, 0, 1.372, 0, .152, 2.242, .152, .014);
    post.box(wood, .35, 0, .455, 0, .205, .417, .205, .025);
    post.box(wood, .6, 0, 2.364, 0, .23, .178, .23, .026);
    post.box(iron, oxide, 0, .312, 0, .209, .038, .209);
    const side = m.at(0, 0, 0, a).at(0, 0, 1.641);
    side.box(wood, .4, 0, 2.482, 0, 1.949, .142, .17, .013);
    for (const s of sides) side.bar(wood, .55, [s * .907, 1.987, 0], [s * .509, 2.436, 0], .087, .091);
    if (i) {
      side.box(wood, .39, 0, .453, 0, 1.806, .085, .103);
      side.box(wood, .64, 0, 1.135, 0, 1.813, .115, .154, .018);
      for (const s of sides) {
        for (let j = -3; j <= 3; j++) {
          const x = j * .304;
          const lo = Math.max(-.887, x - .279), hi = Math.min(.887, x + .279);
          const point = (u) => [u, .787 + s * (u - x) * 1.121, s * .016];
          if (i !== 4 || j !== 1 || s < 0) side.bar(wood, .35 + m.random() * .21, point(lo), point(hi), .032, .037);
        }
      }
    }

    const ribs = [[2.2, 2.526], [1.702, 2.71], [1.164, 3.071], [.683, 3.29], [.128, 3.411]];
    const roof = m.at(0, 0, 0, a);
    for (let j = 0; j < 5; j++) {
      const gap = i === 1 && j === 3 || i === 4 && j === 1;
      const rot = i === 0 && j === 1 || i === 4 && j === 2;
      const rows = ribs.slice(gap ? 2 : 0).map(([r, y], t) => [j + .009, j + .991].map((k) => {
        const worn = rot && !t ? .24 + .186 * (k - j) : 0;
        return [(r - worn) * (k / 5 - .5), y + worn * .26, (r - worn) * cos(half)];
      }));
      roof.sheet(wood, .3 + m.random() * .27, rows, [0, .044, 0]);
    }
    for (let j = 1; j < ribs.length; j++) {
      const node = ([r, y]) => radial(r - .044, y, a + half);
      m.bar(wood, .35, node(ribs[j - 1]), node(ribs[j]), .061, .098);
    }
  }
  m.turn(iron, oxide, [[.213, 3.424], [.156, 3.504], [.05, 3.527], [.028, 3.6]], 10);
  return m.parts;
}

function kuyu({ seed } = {}) {
  const m = new Model(seed);
  const angle = TAU / 12;
  m.turn(mortar, .33, [[.721, 0], [.721, .765], [.581, .765], [.581, 0]], 24, true);
  for (let row = 0; row < 4; row++) {
    const r = row === 3 ? .805 : .75, y = row * .206;
    const section = [[r, y], [r, y + .168], [r - .025, y + .199], [.55, y + .199], [.533, y + .165], [.533, y]];
    for (let i = 0; i < 12; i++) {
      const a = angle * (i + row * .5);
      block(m, .46 + .34 * m.random(), section, a + .007, a + angle - .007, 2);
    }
  }
  for (const s of sides) {
    const x = s * .616;
    m.box(wood, .47, x, 1.387, 0, .119, 1.248, .141, .014);
    m.box(iron, oxide, x, .878, 0, .129, .096, .15);
    m.rod(iron, .29, [x - .084, 1.369, 0], [x + .084, 1.369, 0], .092, 8);
    for (const t of sides) m.bar(wood, .48, [x, 2.216, 0], [x, 1.831, t * .577], .078, .085);
    for (let i = 0; i < 4; i++) {
      const panel = m.at(0, 2.208 - .104 * i, s * (.086 + i * .154), 0, s * .594);
      panel.box(wood, .41 + m.random() * .23, 0, 0, 0, 1.68 - m.random() * .064, .055, .192, .006);
    }
  }
  m.box(iron, oxide, 0, 2.263, 0, 1.698, .074, .143, .02);
  m.rod(iron, oxide, [-.721, 1.369, 0], [.775, 1.369, 0], .036, 8);
  m.rod(wood, .51, [-.502, 1.369, 0], [.504, 1.369, 0], .102, 12);
  for (let i = 0; i < 7; i++) {
    const x = -.113 + i * .031;
    m.rod(wood, i % 2 ? .69 : .55, [x, 1.369, 0], [x + .03, 1.369, 0], .124, 10);
  }
  m.bar(iron, rust, [.743, 1.369, 0], [.743, 1.185, .128], .045);
  m.rod(wood, .37, [.722, 1.185, .128], [.85, 1.185, .128], .032);
  m.rod(wood, .56, [.075, 1.375, .115], [.091, .956, .12], .011, 6);
  const bucket = m.at(.091, .481, .12, -.29, -.047);
  bucket.turn(iron, .36, [[.14, 0], [.169, .286], [.153, .286], [.129, .024]], 14);
  bucket.turn(iron, rust, [[.164, .257], [.175, .257], [.175, .29], [.157, .29]], 14, true);
  oval(bucket.at(0, .292, 0), iron, .38, .17, .188, .009, 14, 4);
  return m.parts;
}
