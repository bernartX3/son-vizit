import { Box3, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';

import { crow, deer, perchedCrow } from './animalModels.js';
import { Model } from './modelKit.js';
import { bicycle, bus, tractor } from './wreckModels.js';

const PI = Math.PI;
const UP = [-PI / 2, 0, 0];
const SIDE = [0, PI / 2, 0];
const BOTH = [-1, 1];
const vec = (p) => new Vector3(...p);
const delta = (a, b) => b.clone().sub(a);
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const paint = (tone) => ['metal', tone];
const timber = (tone) => ['wood', tone];
const stone = (tone) => ['concrete', tone];
const RUST = paint([0.49, 0.21, 0.095]);
const IRON = paint([0.23, 0.22, 0.19]);
const STEEL = paint([0.7, 0.69, 0.6]);
const BRASS = paint([0.9, 0.58, 0.22]);
const BLACK = ['screed', 0.068];
const IVORY = ['plaster', [0.95, 0.86, 0.69]];
const RED = paint([0.85, 0.114, 0.065]);

function ellipse(n, x, y, z, a, b) {
  return range(n, (i) => {
    const t = i * 2 * PI / n;
    return new Vector3(x + a * Math.cos(t), y + b * Math.sin(t), z);
  });
}

function corners(w, h, cut) {
  const x = w / 2, y = h / 2;
  return cut ? [
    [-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut],
    [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut],
  ] : [[-x, -y], [x, -y], [x, y], [-x, y]];
}

class RoadModel {
  constructor(seed) {
    this.kit = new Model(seed);
    this.shapes = [];
    this.matrix = new Matrix4();
  }

  between(a, b) {
    return a + this.kit.random() * (b - a);
  }

  local(p, angles, build) {
    const saved = this.matrix;
    const rotation = angles.isQuaternion ? new Matrix4().makeRotationFromQuaternion(angles)
      : new Matrix4().makeRotationFromEuler(new Euler(...angles));
    this.matrix = saved.clone().multiply(rotation.setPosition(...p));
    build();
    this.matrix = saved;
  }

  skin([material, tone], rows, smooth = false, loop = false) {
    for (const row of rows) for (const p of row) p.applyMatrix4(this.matrix);
    const angle = smooth === 'skin' ? 1.45 : smooth ? Math.min(1.4, 2 * PI / rows[0].length + 0.08) : 0;
    this.shapes.push({ material, tone, rows, angle, loop });
  }

  panel(finish, xy, back, front) {
    const outline = ShapeUtils.isClockWise(xy.map(([x, y]) => new Vector2(x, y))) ? [...xy].reverse() : xy;
    this.skin(finish, [back, front].map((z) => outline.map(([x, y]) => new Vector3(x, y, z))));
  }

  box(finish, p, [w, h, d], cut = 0, angles = []) {
    this.local(p, angles, () => {
      // Ahşapta lif yönü parçanın en uzun eksenini izlemeli.
      if (w > d && w >= h) {
        this.local([0, 0, 0], SIDE, () => this.panel(finish, corners(d, h, cut), -w / 2, w / 2));
      } else if (h > d) {
        this.local([0, 0, 0], UP, () => this.panel(finish, corners(w, d, cut), -h / 2, h / 2));
      } else this.panel(finish, corners(w, h, cut), -d / 2, d / 2);
    });
  }

  form(finish, p, rows, n, angles = []) {
    this.local(p, angles, () => {
      this.skin(finish, rows.map(([z, a, b, x = 0, y = 0]) => ellipse(n, x, y, z, a, b)), 'skin');
    });
  }

  oval(finish, p, [x, y, z], n = 8, angles = []) {
    this.form(finish, p, [-1.38, -0.8, 0, 0.8, 1.38].map((a) =>
      [z * Math.sin(a), x * Math.cos(a), y * Math.cos(a)]), n, angles);
  }

  turn(finish, p, profile, n = 12, angles = [], loop = false) {
    this.local(p, angles, () => {
      this.skin(finish, profile.map(([z, r]) => ellipse(n, 0, 0, z, r, r)), 'round', loop);
    });
  }

  ring(finish, p, r, tube, n, angles = [], sides = 5) {
    this.turn(finish, p, range(sides, (i) => {
      const a = 2 * PI * i / sides;
      return [tube * Math.sin(a), r + tube * Math.cos(a)];
    }), n, angles, true);
  }

  span(start, end, build) {
    const axis = delta(vec(start), vec(end));
    const length = axis.length();
    this.local(start, new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis.normalize()), () => build(length));
  }

  rod(finish, start, end, r, tip = r, n = 7) {
    this.span(start, end, (length) => this.turn(finish, [0, 0, 0], [[0, r], [length, tip]], n));
  }

  beam(finish, start, end, w, h, cut = 0) {
    this.span(start, end, (length) => this.panel(finish, corners(w, h, cut), 0, length));
  }

  // Yatık araçların en alçak noktası lastik, pedal ya da gidon olabilir.
  ground(size) {
    const bounds = new Box3();
    for (const { rows } of this.shapes) {
      for (const row of rows) for (const p of row) bounds.expandByPoint(p);
    }
    const center = bounds.getCenter(new Vector3());
    const scale = size ? vec(size).divide(bounds.getSize(new Vector3())) : new Vector3(1, 1, 1);
    center.y = bounds.min.y;
    for (const { rows } of this.shapes) {
      for (const row of rows) for (const p of row) p.sub(center).multiply(scale);
    }
  }

  // UV ölçeği ve normallerin doğru kalması için son ölçülerle üçgenliyoruz.
  finish() {
    for (const { material, tone, rows, angle, loop } of this.shapes) {
      this.kit.loft(material, tone, rows.map((row) => row.map((p) => p.toArray())), angle, loop);
    }
    return this.kit.parts;
  }
}

const factory = (build) => ({ seed = 1934 } = {}) => {
  const m = new RoadModel(seed);
  build(m);
  return m.finish();
};

function pole(m) {
  const wood = timber(m.between(0.69, 0.88));
  const bow = m.between(-0.03, 0.03);
  m.form(wood, [0, 0, 0], [
    [0, 0.154, 0.148], [0.39, 0.14, 0.141], [2.7, 0.122, 0.13, bow, 0.022],
    [5.58, 0.11, 0.108, bow * 0.4], [6.64, 0.103, 0.1], [7.46, 0.092, 0.096], [7.5, 0.078, 0.08],
  ], 12, UP);
  m.turn(timber(0.33), [0, 0, 0], [[0, 0.158], [0.23, 0.153], [0.45, 0.144]], 14, UP);
  m.box(wood, [0, 6.63, 0.143], [1.93, 0.168, 0.145], 0.016);
  for (const s of BOTH) {
    m.beam(IRON, [0, 6.025, 0.132], [s * 0.724, 6.645, 0.226], 0.052, 0.032);
    for (const x of [0.35, 0.75]) {
      const cx = s * x;
      m.rod(IRON, [cx, 6.515, 0.143], [cx, 6.85, 0], 0.021);
      m.turn(IVORY, [cx, 6.785, 0], [
        [0, 0.045], [0.005, 0.084], [0.026, 0.09], [0.063, 0.059], [0.078, 0.058],
        [0.081, 0.079], [0.099, 0.082], [0.134, 0.054], [0.169, 0.052],
        [0.183, 0.065], [0.195, 0.061], [0.199, 0.042], [0.218, 0.042],
        [0.225, 0.059], [0.242, 0.056], [0.255, 0.032],
      ], 12, UP);
      m.turn(IRON, [cx, 7, 0], [[-0.009, 0.044], [0.003, 0.044]], 10, UP);
      m.rod(RUST, [cx, 6.63, 0.2], [cx, 6.63, 0.253], 0.031, 0.028, 6);
    }
  }
  for (const y of [6.02, 6.63, 7.38, 1.43]) {
    const r = y < 2 ? 0.142 : y > 7 ? 0.102 : 0.115;
    m.turn(IRON, [y < 2 ? bow * 0.45 : 0, y, y < 2 ? -0.01 : 0], [[-0.032, r], [0.032, r]], 14, UP);
  }
  m.box(IRON, [0, 6.63, 0.226], [0.128, 0.144, 0.028], 0.005);
  for (const y of [6.02, 6.63]) m.rod(RUST, [0, y, 0.1], [0, y, y > 6.5 ? 0.266 : 0.17], 0.034);
  m.box(paint(0.65), [bow * 0.45, 1.54, 0.13], [0.142, 0.224, 0.019], 0.005);
  m.panel(IRON, [[-0.044, 1.48], [0.04, 1.48], [0, 1.6]], 0.139, 0.142);
  m.panel(IVORY, [[0.005, 1.573], [-0.021, 1.524], [0, 1.525], [-0.009, 1.49], [0.022, 1.536], [0, 1.535]], 0.141, 0.144);
}

function milestone(m) {
  const crown = (r, base) => [[-r, base], [r, base], ...range(21, (i) => [
    r * Math.cos(i * PI / 20), 0.72 + r * Math.sin(i * PI / 20),
  ])];
  const chip = m.between(0.012, 0.033);
  const layers = [-0.126, -0.108, 0.108, 0.126].map((z, i) => {
    const inset = i === 0 || i === 3 ? 0.018 : 0;
    return crown(0.23 - inset, 0.03 + inset).map(([x, y], j) => {
      const damage = i === 3 && (j === 5 || j === 18) ? chip : 0;
      return new Vector3(x * (1 - damage * 2), y - damage, z);
    });
  });
  m.skin(stone(0.96), layers);
  m.box(['screed', 0.72], [0, 0.081, 0], [0.508, 0.162, 0.308], 0.022);
  m.box(stone(0.67), [0, 0.182, 0], [0.478, 0.052, 0.279], 0.012);
  for (const s of BOTH) {
    m.local([0, 0, s * 0.125], [0, s > 0 ? 0 : PI, 0], () => {
      m.panel(paint([0.83, 0.48, 0.135]), crown(0.2, 0.672), 0, 0.004);
      m.box(IRON, [0, 0.631, 0.002], [0.41, 0.019, 0.005]);
      m.box(IVORY, [0, 0.438, 0], [0.38, 0.322, 0.007], 0.002);
      for (const x of [-0.154, 0.154]) m.rod(RUST, [x, 0.556, 0.003], [x, 0.556, 0.009], 0.012);
      m.panel(IRON, [[-0.083, 0.508], [-0.033, 0.538], [0.089, 0.434],
        [-0.033, 0.33], [-0.083, 0.358], [0.009, 0.434]], 0.003, 0.007);
      m.panel(['screed', 0.46], [[-0.189, 0.278], [-0.118, 0.28], [-0.141, 0.302],
        [-0.168, 0.295], [-0.188, 0.347]], 0.003, 0.006);
    });
  }
}

function fountain(m) {
  const ashlar = () => stone(m.between(0.69, 0.98));
  const damp = ['screed', [0.54, 0.59, 0.46]];
  m.box(stone(0.71), [0, 0.074, 0], [2.6, 0.148, 1.4], 0.035);
  m.box(damp, [0, 0.175, -0.01], [2.48, 0.082, 1.31], 0.02);
  m.box(ashlar(), [0, 1.284, -0.516], [2.16, 2.28, 0.31], 0.035);
  m.box(stone(0.51), [0, 1.322, -0.34], [1.68, 2.05, 0.074], 0.014);
  const spring = 1.512;
  const arc = (r, t) => [r * Math.cos(t), spring + r * Math.sin(t)];
  m.panel(['plaster', [0.61, 0.64, 0.53]], [[-0.619, 0.494], [0.619, 0.494],
    ...range(23, (i) => arc(0.619, i * PI / 22))], -0.32, -0.288);
  for (const s of BOTH) {
    for (let i = 0; i < 7; i++) {
      const z = m.between(-0.181, -0.161);
      m.box(ashlar(), [s * 0.965, 0.372 + i * 0.31, z], [0.288, 0.305, 0.39], 0.018);
    }
    m.box(stone(0.79), [s * 0.725, 0.844, -0.136], [0.204, 1.238, 0.423], 0.025);
    for (const y of [0.57, 1.44]) m.box(ashlar(), [s * 0.727, y, -0.13], [0.268, 0.138, 0.496], 0.02);
    m.box(ashlar(), [s * 1.052, 0.37, 0.289], [0.173, 0.326, 0.5], 0.022);
    m.box(stone(0.94), [s * 1.052, 0.542, 0.286], [0.202, 0.069, 0.534], 0.014);
    const curve = range(10, (i) => arc(0.813, (9 - i) * PI / 18));
    const shoulder = [...curve, [0.843, spring], [0.843, 2.4], [0, 2.4]];
    m.panel(ashlar(), shoulder.map(([x, y]) => [s * x, y]), -0.353, -0.003);
  }
  for (let i = 0; i < 13; i++) {
    const a = PI * i / 13 + 0.004, b = PI * (i + 1) / 13 - 0.004;
    const key = i === 6;
    const inside = key ? 0.553 : 0.62;
    const outside = key ? 0.881 : 0.83;
    m.panel(key ? stone(1) : ashlar(), [arc(inside, a), arc(outside, a),
      arc(outside, b), arc(inside, b)], -0.325, key ? 0.164 : m.between(0.071, 0.094));
  }
  for (const [y, w, h, d] of [[2.406, 2.28, 0.086, 0.792], [2.49, 2.41, 0.09, 0.856], [2.563, 2.49, 0.074, 0.886]]) {
    m.box(ashlar(), [0, y, -0.255], [w, h, d], 0.021);
  }

  m.box(damp, [0, 0.235, 0.108], [2.05, 0.072, 0.841], 0.01);
  m.box(ashlar(), [0, 0.351, 0.554], [2.302, 0.305, 0.155], 0.028);
  m.box(stone(0.93), [0, 0.531, 0.549], [2.32, 0.08, 0.191], 0.016);
  m.box(stone(0.66), [0, 0.286, 0.635], [2.263, 0.064, 0.027], 0.009);
  for (let i = 0; i < 7; i++) {
    const x = m.between(-0.138, 0.138);
    m.panel(damp, [[x, 1.139], [x + m.between(0.024, 0.071), 1.108],
      [x + 0.016, m.between(0.292, 0.856)]], -0.293, -0.286 + i * 0.0003);
  }
  m.turn(stone(0.95), [0, 1.146, -0.289], [[0, 0.24], [0.038, 0.24], [0.06, 0.203]], 16);
  m.turn(BRASS, [0, 1.146, -0.236], [[0, 0.13], [0.044, 0.123], [0.064, 0.069],
    [0.092, 0.054], [0.377, 0.046], [0.394, 0.057], [0.438, 0.056]], 14);
  m.turn(BRASS, [0, 1.146, 0.162], [[-0.134, 0.051], [-0.119, 0.055], [-0.097, 0.041],
    [0, 0.041], [0, 0.029], [-0.134, 0.031]], 12, UP, true);
  m.rod(BLACK, [0, 1.062, 0.162], [0, 1.087, 0.162], 0.033);
  m.turn(IRON, [0, 0.27, 0.157], [[0, 0.084], [0.006, 0.073]], 12, UP);
  for (let i = -2; i <= 2; i++) m.box(BLACK, [0.023 * i, 0.276, 0.157], [0.013, 0.003, 0.097]);
  m.ring(stone(0.92), [0, 1.76, -0.281], 0.157, 0.019, 18);
  for (let i = 0; i < 8; i++) {
    m.local([0, 1.76, -0.285], [0, 0, i * PI / 4], () => {
      m.panel(ashlar(), [[0, 0.012], [0.036, 0.079], [0, 0.138], [-0.036, 0.079]], -0.012, 0.023);
    });
  }
}

function bridge(m) {
  const oak = () => timber(m.between(0.54, 0.91));
  for (const x of [-3.86, -2.04, 0, 2.04, 3.86]) {
    m.box(oak(), [x, -0.24, 0], [0.283, 0.22, 12], 0.023);
  }
  for (let i = 0; i < 48; i++) {
    const z = -5.875 + i * 0.25;
    const top = i === 0 ? -0.02 : m.between(-0.034, -0.025);
    const width = i === 0 ? 8.4 : m.between(8.24, 8.383);
    m.box(oak(), [0, top - 0.058, z], [width, 0.116, m.between(0.234, 0.246)], 0.012);
    if (i % 2 === 0) continue;
    for (const s of BOTH) {
      const x = 3.547 * s + m.between(-0.035, 0.035);
      m.rod(i % 3 ? IRON : RUST, [x, top - 0.012, z], [x, top + 0.005, z], 0.022, 0.019, 4);
    }
  }
  for (const z of [-4.4, 0, 4.4]) {
    m.box(oak(), [0, -0.491, z], [8.306, 0.301, 0.408], 0.031);
    for (const s of BOTH) {
      for (const x of [1.18, 3.542]) {
        m.turn(timber(0.49), [s * x, -3, z], [[0, 0.227], [1.03, 0.21], [2.43, 0.193]], 10, UP);
        m.turn(IRON, [s * x, -0.789, z], [[-0.06, 0.205], [0.06, 0.205]], 10, UP);
      }
      m.beam(oak(), [3.55 * s, -2.826, z + 0.232], [1.02 * s, -0.56, z + 0.232], 0.206, 0.15, 0.013);
      m.beam(oak(), [1.08 * s, -2.807, z - 0.222], [3.63 * s, -0.541, z - 0.222], 0.196, 0.15, 0.012);
    }
  }

  for (const s of BOTH) {
    const x = s * 3.932;
    const post = (i) => -5.86 + i * (11.72 / 6);
    const gap = s > 0 ? 3 : 1;
    for (let i = 0; i <= 6; i++) {
      const z = post(i);
      const broken = i === gap + 1;
      const h = broken ? 0.36 : 1.1;
      m.box(oak(), [x, (h - 0.183) / 2, z], [0.194, h + 0.183, 0.183], 0.018);
      m.box(IRON, [x, 0.113, z], [0.21, 0.103, 0.199], 0.019);
      for (const y of broken ? [0.111] : [0.111, 0.974]) {
        m.rod(RUST, [x - s * 0.12, y, z], [x - s * 0.199, y, z], 0.035, 0.029, 6);
      }
      if (i === 6) continue;
      const end = post(i + 1);
      for (const y of [0.467, 0.974]) {
        const side = 3.811 * s;
        if (i === gap || i === gap + 1) {
          const dir = i === gap ? 1 : -1;
          const from = dir > 0 ? z : end;
          const to = from + dir * m.between(0.63, 1.35);
          const drop = y > 0.5 ? m.between(0.19, 0.73) : 0.355;
          m.beam(oak(), [side, y, from], [side, y - drop, to], 0.107, 0.155, 0.013);
          for (const j of BOTH) {
            m.beam(timber(0.99), [side + 0.025 * j, y - drop + 0.03, to - dir * 0.056],
              [side + 0.024 * j, y - drop - 0.046 * j, to + dir * m.between(0.077, 0.252)], 0.031, 0.025);
          }
        } else {
          m.box(oak(), [side, y, (z + end) / 2], [0.11, 0.159, end - z - 0.007], 0.014);
        }
      }
      if (i === 0 || i === 5) {
        m.beam(oak(), [x, 0.105, z], [x, 0.97, end], 0.093, 0.094, 0.01);
      }
    }
  }
}

function sign(m) {
  for (const s of BOTH) {
    const x = s * 0.57;
    m.box(timber(m.between(0.73, 0.93)), [x, 1.169, -0.083], [0.146, 2.338, 0.142], 0.012);
    m.box(timber(0.38), [x, 0.154, -0.083], [0.155, 0.308, 0.15], 0.014);
    m.box(IRON, [x, 2.317, -0.083], [0.166, 0.071, 0.16], 0.013);
    m.local([x, 2.349, -0.083], UP, () => {
      m.skin(RUST, [0, 0.051].map((z, i) => corners(i ? 0.059 : 0.17, i ? 0.059 : 0.17, 0.009)
        .map(([a, b]) => new Vector3(a, b, z))));
    });
    for (const y of [0.333, 1.429, 2.073]) {
      m.box(IRON, [x, y, -0.082], [0.161, 0.056, 0.156], 0.009);
      m.rod(RUST, [x, y, -0.152], [x, y, -0.187], 0.028, 0.026, 6);
    }
    m.box(timber(0.75), [s * 0.776, 1.75, 0.015], [0.048, 0.899, 0.09], 0.009);
    for (const y of [1.321, 2.179]) {
      m.rod(STEEL, [s * 0.723, y, 0.052], [s * 0.723, y, 0.067], 0.012);
    }
  }
  for (let i = 0; i < 5; i++) {
    m.box(timber(m.between(0.63, 0.9)), [0, 1.43 + i * 0.16, 0.013], [1.51, 0.159, 0.051], 0.006);
  }
  // Yazı yüzünde çivi ve pahlar harfleri örtmemeli.
  m.box(IVORY, [0, 1.75, 0.043], [1.5, 0.8, 0.014]);
  for (const y of [1.322, 2.178]) m.box(timber(0.79), [0, y, 0.019], [1.6, 0.056, 0.087], 0.008);
  m.box(IRON, [0, 2.217, 0], [1.6, 0.031, 0.217], 0.006, [0.105, 0, 0]);
  m.beam(timber(0.58), [-0.58, 1.389, -0.18], [0.581, 2.11, -0.18], 0.074, 0.082, 0.008);
}

function logs(m) {
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5 - row; col++) {
      const z = (col + row / 2 - 2) * 0.355;
      const y = 0.174 + row * 0.297;
      const r = m.between(0.168, 0.179);
      const left = m.between(-2.19, -1.817);
      const right = m.between(1.893, 2.185);
      m.local([0, y, z], SIDE, () => {
        const bark = range(10, () => m.between(0.947, 1.055));
        const rows = [left, -0.54, 0.78, right].map((x, i) => {
          const radius = r * (1 - 0.017 * i);
          const ring = ellipse(10, i === 1 ? 0.015 : 0, i === 2 ? 0.017 : 0, x, radius, radius);
          return ring.map((p, j) => new Vector3(p.x * bark[j], p.y * bark[j], p.z));
        });
        m.skin(timber(m.between(0.39, 0.74)), rows, 'skin');
        for (const s of BOTH) {
          const x = s < 0 ? left : right;
          const cut = ['plaster', [0.8, m.between(0.471, 0.625), 0.338]];
          m.turn(cut, [0, 0, x], [[-0.007, r * 0.871], [0.007, r * 0.873]], 7);
          m.local([0, 0, x], [0, s > 0 ? 0 : PI, m.between(0, 6)], () => {
            m.panel(timber(0.34), [[-0.012, -0.142], [-0.023, -0.085], [0, 0.042],
              [-0.009, -0.087], [0.014, -0.12]], 0.005, 0.01);
          });
        }
      });
    }
  }
  for (const s of BOTH) {
    for (const side of BOTH) {
      m.beam(timber(0.57), [s * 1.39, 0, side * 0.82], [s * 1.424, 0.78, side * 0.854], 0.091, 0.081);
      m.beam(IRON, [s * 1.409, 0.209, side * 0.875], [s * 1.41, 1.501, side * 0.061], 0.059, 0.019);
    }
    m.box(IRON, [s * 1.41, 1.501, 0], [0.059, 0.017, 0.133]);
  }
  m.ground([4.4, 1.5, 1.8]);
}

function barrier(m) {
  for (const s of BOTH) {
    const x = s * 1.039;
    for (const d of BOTH) {
      m.beam(timber(m.between(0.58, 0.86)), [x, 0.023, d * 0.36], [x, 0.765, d * 0.022], 0.107, 0.095, 0.011);
    }
    m.box(timber(0.57), [x, 0.048, 0], [0.123, 0.096, 0.9], 0.012);
    m.box(IRON, [x, 0.659, 0], [0.132, 0.107, 0.217], 0.014);
    m.rod(RUST, [x, 0.662, -0.145], [x, 0.662, 0.176], 0.032, 0.027, 6);
    m.beam(timber(0.61), [x, 0.239, -0.035], [0.531 * s, 0.62, -0.035], 0.067, 0.067, 0.006);
  }
  m.box(timber(0.71), [0, 0.35, 0], [2.304, 0.119, 0.082], 0.009);
  m.box(IVORY, [0, 0.633, 0.108], [2.8, 0.251, 0.088], 0.012);
  for (let i = 0; i < 7; i++) {
    const x = -1.32 + i * 0.389;
    const color = paint([m.between(0.69, 0.91), 0.16, 0.108]);
    for (const z of [0.063, 0.153]) {
      m.panel(color, [[x, 0.519], [x + 0.176, 0.519], [x + 0.33, 0.747], [x + 0.154, 0.747]], z - 0.003, z + 0.003);
    }
    const nick = m.between(0.012, 0.074);
    m.panel(timber(0.64), [[x + 0.09, 0.518], [x + 0.141, 0.521], [x + 0.157, 0.519 + nick],
      [x + 0.116, 0.531]], 0.155, 0.157);
  }
  m.local([0.837, 0.758, 0.103], [], () => {
    m.turn(RUST, [0, 0, 0], [[0, 0.071], [0.017, 0.073], [0.023, 0.064],
      [0.05, 0.058], [0.059, 0.035], [0.072, 0.043]], 14, UP);
    m.form(['plaster', [0.97, 0.48, 0.157]], [0, 0, 0], [[0.069, 0.038, 0.038],
      [0.091, 0.053, 0.053], [0.119, 0.055, 0.055], [0.175, 0.039, 0.039]], 14, UP);
    m.turn(IRON, [0, 0, 0], [[0.169, 0.055], [0.18, 0.058], [0.19, 0.036],
      [0.207, 0.036], [0.209, 0.046], [0.225, 0.025]], 12, UP);
    for (const s of BOTH) {
      m.rod(RUST, [s * 0.062, 0.024, 0], [s * 0.071, 0.158, 0], 0.009);
      m.rod(RUST, [s * 0.071, 0.155, 0], [s * 0.03, 0.201, 0], 0.009);
      m.rod(IRON, [s * 0.039, 0.061, 0.041], [-s * 0.036, 0.179, 0.043], 0.003);
    }
    for (let i = 0; i < 8; i++) {
      const p = (j) => [0.072 * Math.cos(j * PI / 8), 0.153 + 0.135 * Math.sin(j * PI / 8), 0];
      m.rod(IRON, p(i), p(i + 1), 0.004, 0.004, 5);
    }
  });
}

export const ROAD_MODELS = {
  direk: factory(pole),
  kilometreTasi: factory(milestone),
  cesme: factory(fountain),
  otobus: factory(bus),
  kopru: factory(bridge),
  geyik: factory(deer),
  geyikKosan: factory((m) => deer(m, true)),
  karga: factory(crow),
  kargaTuneyen: factory(perchedCrow),
  traktor: factory(tractor),
  bisiklet: factory(bicycle),
  tabelaDirek: factory(sign),
  kutukYigini: factory(logs),
  bariyer: factory(barrier),
};
