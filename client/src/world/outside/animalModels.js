import { Vector3 } from 'three';

const UP = [-Math.PI / 2, 0, 0];
const BOTH = [-1, 1];
const BLACK = ['screed', 0.068];
const COAT = ['plaster', [0.54, 0.321, 0.19]];
const MANE = ['plaster', [0.34, 0.187, 0.113]];
const BUFF = ['plaster', [0.851, 0.704, 0.49]];
const HORN = ['screed', [0.84, 0.694, 0.51]];
const EYE = ['metal', [0.026, 0.018, 0.013]];

// Çatalların kıvrımında kesit iki dal yönünün ortasına bakar, boğumda çatlak kalmaz.
function branch(m, points, widths, n) {
  const path = points.map((p) => new Vector3(...p));
  const dirs = path.slice(1).map((v, i) => v.clone().sub(path[i]).normalize());
  m.skin(HORN, path.map((p, i) => {
    const axis = (dirs[i - 1] ?? dirs[0]).clone().add(dirs[i] ?? dirs.at(-1)).normalize();
    const v = axis.clone().cross(new Vector3(1, 0, 0)).normalize();
    const u = v.clone().cross(axis);
    return Array.from({ length: n }, (_, j) => {
      const a = 2 * Math.PI * j / n;
      return p.clone().addScaledVector(u, widths[i] * Math.cos(a)).addScaledVector(v, widths[i] * Math.sin(a));
    });
  }), 'skin');
}

function antler(m, s, running) {
  const point = (x, y, z) => [s * x, y, z];
  const tip = m.between(1.844, 1.882);
  const stem = [
    point(0.065, 1.466, 0.715), point(0.092, 1.568, 0.687), point(0.151, 1.645, 0.565),
    point(0.221, 1.691, 0.452), point(0.29, 1.764, 0.382), point(0.313, tip - 0.039, 0.413),
  ];
  const widths = [0.033, 0.026, 0.023, 0.019, 0.014, 0.002];
  m.rod(MANE, point(0.067, 1.49, 0.709), point(0.077, 1.526, 0.699), 0.041, 0.039, running ? 6 : 9);
  branch(m, stem, widths, running ? 6 : 10);
  for (const [i, elbow, end] of [
    [1, point(0.103, 1.665, 0.743), point(0.098, 1.711, 0.824)],
    [2, point(0.18, 1.766, 0.587), point(0.19, tip - 0.019, 0.642)],
    [3, point(0.281, 1.801, 0.492), point(0.279, tip, 0.52)],
  ]) {
    branch(m, [stem[i], elbow, end], [0.018, 0.012, 0.0017], running ? 5 : 8);
  }
}

function deerHead(m, running) {
  m.form(COAT, [0, 0, 0], [
    [0.583, 0.043, 0.055, 0, 1.402], [0.617, 0.091, 0.104, 0, 1.405],
    [0.695, 0.114, 0.132, 0, 1.399], [0.767, 0.109, 0.117, 0, 1.388],
    [0.809, 0.091, 0.098, 0, 1.368], [0.857, 0.069, 0.082, 0, 1.344],
    [0.938, 0.061, 0.061, 0, 1.308], [0.981, 0.043, 0.038, 0, 1.302],
  ], running ? 10 : 14);
  m.form(BUFF, [0, 0, 0], [[0.731, 0.063, 0.049, 0, 1.31], [0.837, 0.059, 0.041, 0, 1.292],
    [0.946, 0.048, 0.026, 0, 1.259], [0.969, 0.025, 0.019, 0, 1.261]], running ? 6 : 10);
  m.oval(BLACK, [0, 1.307, 0.971], [0.057, 0.038, 0.036], running ? 6 : 10);
  for (const s of BOTH) {
    if (!running) {
      m.oval(EYE, [s * 0.032, 1.31, 0.995], [0.011, 0.016, 0.008], 6);
      m.oval(BUFF, [s * 0.093, 1.412, 0.775], [0.018, 0.022, 0.041], 7, [0.22, s * -0.37, 0]);
      m.oval(MANE, [s * 0.095, 1.437, 0.759], [0.019, 0.013, 0.052], 6, [0.2, -s * 0.35, 0]);
    }
    m.oval(EYE, [s * 0.104, 1.414, 0.778], [0.015, 0.016, 0.024], running ? 5 : 8, [0.21, -s * 0.41, 0]);
    const pitch = s > 0 ? 0.063 : -0.054;
    m.local([s * 0.065, 1.432, 0.68], [pitch, 0, -s * (0.938 + pitch)], () => {
      m.form(COAT, [0, 0, 0], [[0, 0.013, 0.023], [0.065, 0.039, 0.024],
        [0.126, 0.05, 0.019], [0.187, 0.032, 0.013], [0.23, 0.003, 0.004]], running ? 6 : 8, UP);
      m.form(MANE, [0, 0, 0.014], [[0.039, 0.008, 0.009], [0.114, 0.034, 0.011],
        [0.174, 0.024, 0.006, 0, 0.004], [0.212, 0.002, 0.002, 0, 0.008]], running ? 5 : 7, UP);
    });
    antler(m, s, running);
  }
}

function deerLeg(m, s, front, running) {
  const x = (front ? 0.117 : 0.128) * s;
  const point = (y, z) => [x, y, z];
  const stride = s * (front ? 0.043 : -0.051);
  const hip = front ? point(1.061, 0.246) : point(1.043, -0.531);
  let joint, knee, ankle, toe;
  if (!running) {
    joint = front ? point(0.755, 0.323) : point(0.683, -0.413);
    knee = front ? point(0.401, 0.312 + stride) : point(0.391, -0.607 + stride);
    ankle = point(0.114, (front ? 0.305 : -0.562) + 1.5 * stride);
    toe = point(0.052, ankle[2] + 0.049);
  } else if (front) {
    joint = point(0.758, 0.353);
    knee = s > 0 ? point(0.588, 0.643) : point(0.485, 0.548);
    ankle = s > 0 ? point(0.409, 0.394) : point(0.215, 0.409);
    toe = point(ankle[1] - 0.067, ankle[2] - 0.066);
  } else {
    joint = point(0.717, -0.295);
    knee = s > 0 ? point(0.401, -0.449) : point(0.428, -0.522);
    ankle = s > 0 ? point(0.214, -0.232) : point(0.124, -0.43);
    toe = point(ankle[1] - 0.07, ankle[2] + 0.071);
  }

  // Kesitler kürek kemiği, diz ve incik boyunca ayrı ayrı daralır.
  m.span(hip, joint, (length) => {
    const w = front ? 0.087 : 0.108, h = front ? 0.143 : 0.171;
    m.form(COAT, [0, 0, 0], [[-0.046, 0.022, 0.048], [0.019, w * 0.8, h * 0.82],
      [0.121, w, h], [length * 0.71, w * 0.87, h * 0.889],
      [length, w * 0.65, h * 0.557], [length + 0.064, 0.032, 0.036]], running ? 6 : 10);
  });
  m.span(joint, knee, (length) => {
    m.form(COAT, [0, 0, 0], [[-0.053, 0.042, 0.038], [0.029, 0.062, front ? 0.075 : 0.097],
      [0.131, 0.051, 0.067], [length * 0.806, 0.029, 0.035],
      [length, 0.034, 0.045], [length + 0.031, 0.019, 0.023]], running ? 5 : 9);
  });
  m.span(knee, ankle, (length) => {
    m.form(MANE, [0, 0, 0], [[-0.017, 0.029, 0.033], [0.019, 0.034, 0.044],
      [0.102, 0.021, 0.028], [length - 0.035, 0.02, 0.024],
      [length, 0.028, 0.035], [length + 0.019, 0.022, 0.028]], running ? 5 : 8);
  });
  m.rod(COAT, ankle, toe, 0.026, 0.032, running ? 5 : 8);
  m.local(toe, [front && running ? 2.48 : running && s > 0 ? 0.39 : 0, 0, 0], () => {
    if (running) {
      m.form(BLACK, [0, 0, 0], [[-0.052, 0.032, 0.056, 0, -0.016],
        [-0.032, 0.036, 0.058, 0, -0.013], [0.019, 0.027, 0.029]], 6, UP);
      return;
    }
    for (const half of BOTH) {
      m.form(BLACK, [half * 0.017, 0, 0], [[-0.052, 0.017, 0.052, 0, -0.016],
        [-0.041, 0.018, 0.058, 0, -0.013], [0.009, 0.016, 0.037],
        [0.02, 0.01, 0.022]], 7, UP);
    }
  });
}

export function deer(m, running = false) {
  m.form(COAT, [0, 0, 0], [
    [-0.788, 0.044, 0.064, 0, 0.944], [-0.756, 0.121, 0.14, 0, 0.936],
    [-0.664, 0.185, 0.196, 0, 0.922], [-0.541, 0.205, 0.225, 0, 0.905],
    [-0.421, 0.185, 0.193, 0, 0.909], [-0.271, 0.167, 0.189, 0, 0.9],
    [-0.151, 0.186, 0.215, 0, 0.878], [0.024, 0.204, 0.24, 0, 0.861],
    [0.156, 0.205, 0.257, 0, 0.868], [0.285, 0.194, 0.269, 0, 0.881],
    [0.391, 0.171, 0.236, 0, 0.892], [0.478, 0.129, 0.164, 0, 0.903],
    [0.534, 0.039, 0.058, 0, 0.932],
  ], running ? 12 : 16);
  m.form(MANE, [0, 0, 0], [
    [0.753, 0.101, 0.093, 0, -0.371], [0.891, 0.168, 0.212, 0, -0.342],
    [1.042, 0.146, 0.221, 0, -0.39], [1.124, 0.127, 0.187, 0, -0.466],
    [1.211, 0.102, 0.152, 0, -0.538], [1.335, 0.088, 0.126, 0, -0.627],
    [1.421, 0.093, 0.103, 0, -0.663], [1.472, 0.068, 0.061, 0, -0.674],
  ], running ? 10 : 14, UP);
  m.form(BUFF, [0, 0, 0], [[1.092, 0.013, 0.034, 0, -0.617], [1.236, 0.054, 0.044, 0, -0.667],
    [1.302, 0.068, 0.049, 0, -0.708], [1.356, 0.042, 0.033, 0, -0.733]], running ? 5 : 9, UP);
  m.oval(BUFF, [0, 0.924, -0.753], [0.106, 0.138, 0.049], running ? 5 : 9, [-0.29, 0, 0]);
  m.form(MANE, [0, 1.046, -0.707], [[0, 0.031, 0.019], [0.094, 0.05, 0.036],
    [0.167, 0.047, 0.027], [0.215, 0.008, 0.009]], running ? 5 : 8, [running ? 2.91 : 2.174, 0, 0]);
  for (const s of BOTH) {
    deerLeg(m, s, true, running);
    deerLeg(m, s, false, running);
  }
  m.local([0, 1.402, 0.669], [running ? 0.15 : 0, 0, 0], () => {
    m.local([0, -1.402, -0.669], [], () => deerHead(m, running));
  });
  m.ground();
}

const INK = ['plaster', [0.041, 0.045, 0.054]];
const SLATE = ['plaster', [0.058, 0.071, 0.094]];
const BILL = ['metal', [0.089, 0.092, 0.103]];

function feather(m, start, end, width, tilt = 0, n = 6) {
  const [dx, dy, dz] = end.map((v, i) => v - start[i]);
  const length = Math.hypot(dx, dy, dz);
  const gloss = m.between(0.052, 0.094);
  const color = ['plaster', [gloss * 0.76, gloss * 0.88, gloss]];
  // Teleğin en geniş yeri gövdeden uzakta, uca doğru dış kenar daha dar.
  m.form(color, start, [
    [0, width * 0.43, 0.004], [length * 0.52, width, 0.0045, 0, 0.003],
    [length * 0.9, width * 0.62, 0.0026, width * 0.13], [length, 0.002, 0.0012, width * 0.23, -0.003],
  ], n, [-Math.asin(dy / length), Math.atan2(dx, dz), tilt, 'YXZ']);
}

function crowBody(m, perched) {
  m.form(INK, [0, 0, 0], [
    [-0.125, 0.016, 0.012, 0, 0.009], [-0.094, 0.034, 0.026, 0, 0.005],
    [-0.051, 0.049, 0.047, 0, -0.003], [0.011, 0.061, 0.061, 0, -0.006],
    [0.055, 0.054, 0.057], [0.078, 0.044, 0.047, 0, 0.014],
    [0.105, 0.035, 0.033, 0, 0.031], [0.119, 0.014, 0.015, 0, 0.037],
  ], 12);
  for (let i = -3; i <= 3; i++) {
    const spread = perched ? 0.011 : 0.022;
    feather(m, [i * 0.006, 0.008, -0.062], [i * spread, 0.006 - Math.abs(i) * 0.003,
      -0.247 + i * i * 0.0026], 0.017, i * 0.068);
  }
  m.local([0, 0.037, 0.104], [perched ? 0.52 : 0.074, perched ? -0.41 : 0, 0], () => {
    m.form(INK, [0, 0, 0], [
      [-0.052, 0.011, 0.017], [-0.027, 0.039, 0.04, 0, 0.002], [0, 0.042, 0.047, 0, 0.006],
      [0.025, 0.034, 0.038, 0, 0.006], [0.039, 0.024, 0.022, 0, -0.002],
      [0.047, 0.014, 0.011, 0, -0.006],
    ], 12);
    m.form(BILL, [0, 0, 0], [[0.026, 0.021, 0.011], [0.049, 0.017, 0.012],
      [0.079, 0.008, 0.007, 0, -0.005], [0.092, 0.004, 0.005, 0, -0.01],
      [0.098, 0.001, 0.001, 0, -0.016]], 8);
    m.form(BLACK, [0, -0.014, 0], [[0.022, 0.019, 0.014], [0.058, 0.012, 0.007],
      [0.091, 0.002, 0.001]], 7);
    for (const s of BOTH) {
      m.oval(EYE, [s * 0.035, 0.009, 0.022], [0.005, 0.008, 0.007], 6);
      m.rod(['metal', 0.64], [s * 0.038, 0.012, 0.024], [s * 0.04, 0.012, 0.024], 0.0015, 0.001, 5);
    }
  });
}

function wing(m, s) {
  const rise = s > 0 ? 0.041 : 0.029;
  const p = (x, y, z) => [x * s, y + x * rise, z];
  // Bilekte hücum kenarı öne çıkar, dış telekler yelpaze gibi açılır.
  const rows = [
    [0.022, 0.017, 0.001, 0.076, 0.031], [0.074, 0.028, -0.001, 0.082, 0.025],
    [0.149, 0.051, -0.026, 0.079, 0.021], [0.232, 0.075, 0, 0.081, 0.017],
    [0.292, 0.071, 0.019, 0.064, 0.013], [0.337, 0.049, 0.035, 0.039, 0.009],
    [0.366, 0.036, 0.039, 0.015, 0.004],
  ];
  m.skin(SLATE, rows.map(([x, y, z, chord, depth]) => Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5;
    return new Vector3(...p(x, y + depth * Math.sin(a) - 0.009 * Math.cos(a) ** 2,
      z - chord * Math.cos(a) * s));
  })), 'skin');
  const tips = [
    [0.421, 0.006, 0.037], [0.447, -0.009, 0.006], [0.45, -0.016, -0.034],
    [0.432, -0.011, -0.068], [0.406, 0.001, -0.099], [0.378, 0.018, -0.123],
    [0.342, 0.028, -0.136], [0.303, 0.037, -0.14],
  ];
  tips.forEach(([x, y, z], i) => {
    feather(m, p(0.308 - i * 0.012, 0.063, 0.052 - i * 0.014), p(x, y, z), 0.02, s * 0.12);
  });
  for (let i = 0; i < 7; i++) {
    const x = 0.055 + 0.027 * i;
    feather(m, p(x, 0.018 + i * 0.009, -0.021),
      p(0.076 + i * 0.032, i * 0.006, -0.121 - 0.027 * Math.sin(i * 0.38)), 0.023, s * 0.16, 5);
  }
}

export function crow(m) {
  crowBody(m, false);
  for (const s of BOTH) {
    wing(m, s);
    m.rod(BILL, [s * 0.023, -0.034, -0.03], [s * 0.026, -0.042, -0.104], 0.006, 0.003, 5);
    m.rod(BILL, [s * 0.026, -0.042, -0.104], [s * 0.02, -0.031, -0.129], 0.004, 0.001, 5);
  }
  m.ground([0.9, 0.173, 0.449]);
}

export function perchedCrow(m) {
  m.local([0, 0.148, 0], [-0.51, 0, 0], () => {
    crowBody(m, true);
    for (const s of BOTH) {
      m.form(SLATE, [s * 0.049, 0.006, 0], [
        [-0.171, 0.003, 0.005, -s * 0.025, 0.007], [-0.115, 0.009, 0.021, -s * 0.013, 0.009],
        [-0.061, 0.018, 0.036, 0, 0.011], [-0.004, 0.023, 0.046],
        [0.034, 0.017, 0.04], [0.061, 0.006, 0.017, -s * 0.012, 0.006],
      ], 10);
      for (let i = 0; i < 7; i++) {
        feather(m, [s * 0.066, 0.033 - i * 0.009, -0.003],
          [s * (0.028 + i * 0.0034), 0.015 - i * 0.007, -0.195 + i * 0.014], 0.012, s * 1.38);
      }
      m.oval(INK, [s * 0.024, -0.045, -0.012], [0.022, 0.031, 0.033], 8);
    }
  });
  for (const s of BOTH) {
    const x = s * 0.028, z = s * 0.009;
    const heel = [x, 0.063, z - 0.025], foot = [x, 0.013, z + 0.012];
    m.rod(BILL, [x, 0.116, 0.023], heel, 0.009, 0.005, 7);
    m.rod(BILL, heel, foot, 0.006, 0.004, 7);
    m.oval(BILL, foot, [0.007, 0.006, 0.009], 6);
    for (const [dx, dz] of [[-0.022, 0.037], [0, 0.049], [0.022, 0.032], [0.002, -0.033]]) {
      const joint = [x + dx * 0.8, 0.008, foot[2] + dz * 0.8];
      m.rod(BILL, foot, joint, 0.004, 0.003, 6);
      m.rod(EYE, joint, [x + dx, 0, foot[2] + dz], 0.003, 0.0006, 5);
    }
  }
  m.ground();
}
