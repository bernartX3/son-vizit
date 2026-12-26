import { BufferGeometry, Euler, Float32BufferAttribute, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';

import { seeded } from './plan.js';

export const TAU = Math.PI * 2;
export const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const radial = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];
const vector = (p) => new Vector3(...p);

// İçbükey kesitlerde kapak, en geniş izdüşümde üçgenlenince kenar sırası korunur.
function cap(points, start, n, reverse, faces) {
  const loop = points.slice(start, start + n);
  const area = new Vector3();
  loop.forEach((p, i) => area.add(new Vector3().crossVectors(p, loop[(i + 1) % n])));
  const sizes = area.toArray().map(Math.abs);
  const axis = sizes.indexOf(Math.max(...sizes));
  const flat = loop.map((v) => new Vector2(v.getComponent((axis + 1) % 3), v.getComponent((axis + 2) % 3)));
  const flip = ShapeUtils.isClockWise(flat) !== reverse;
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat, [])) {
    faces.push([start + a, start + (flip ? c : b), start + (flip ? b : c)]);
  }
}

function quad(faces, a, b, c, d) {
  faces.push([a, b, c], [a, c, d]);
}

function geometryOf(points, faces, smooth) {
  // Kesitler iki yönde de çizilebilir. İç duvarları da doğru çevirmek için
  // tek tek yüzlerin merkeze uzaklığı yerine bütün katının işaretli hacmi gerekir.
  const areas = faces.map(([a, b, c]) => points[b].clone().sub(points[a]).cross(points[c].clone().sub(points[a])));
  const volume = faces.reduce((sum, [a], i) => sum + areas[i].dot(points[a]), 0);
  if (volume < 0) {
    faces.forEach((f) => f.reverse());
    areas.forEach((v) => v.negate());
  }
  const normals = areas.map((v) => v.normalize());
  const corners = points.map(() => []);
  if (smooth) {
    faces.forEach((face, i) => face.forEach((a, j) => {
      const e = points[face[(j + 1) % 3]].clone().sub(points[a]);
      const f = points[face[(j + 2) % 3]].clone().sub(points[a]);
      corners[a].push([normals[i], e.angleTo(f)]);
    }));
  }

  const position = [], normal = [], uv = [], index = [];
  const previous = new Map();
  const threshold = Math.cos(smooth);
  const u = new Vector3(), v = new Vector3(), shade = new Vector3();
  faces.forEach((face, i) => {
    const n = normals[i];
    // Yerel teğet düzlemi, eğik yüzlerde de dokunun metre ölçeğini korur.
    if (Math.abs(n.y) > .85) u.set(1, 0, 0).addScaledVector(n, -n.x).normalize();
    else u.set(n.z, 0, -n.x).normalize();
    v.crossVectors(n, u);
    for (const a of face) {
      const p = points[a];
      if (smooth) {
        shade.set(0, 0, 0);
        for (const [other, angle] of corners[a]) {
          if (n.dot(other) >= threshold) shade.addScaledVector(other, angle);
        }
        shade.normalize();
      } else shade.copy(n);
      const s = p.dot(u), t = p.dot(v);
      const prev = previous.get(a);
      if (prev && prev.n.distanceToSquared(shade) < 1e-12 && Math.abs(prev.s - s) + Math.abs(prev.t - t) < 1e-7) {
        index.push(prev.id);
      } else {
        const id = position.length / 3;
        previous.set(a, { id, n: shade.clone(), s, t });
        index.push(id);
        position.push(p.x, p.y, p.z);
        normal.push(shade.x, shade.y, shade.z);
        uv.push(s, t);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export class Model {
  constructor(seed = 1934) {
    this.random = seeded(seed);
    this.parts = [];
    this.matrix = new Matrix4();
  }

  at(x, y, z, yaw = 0, pitch = 0, roll = 0) {
    const local = new Matrix4().makeRotationFromEuler(new Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z);
    const child = Object.create(this);
    child.matrix = this.matrix.clone().multiply(local);
    return child;
  }

  solid(material, tone, points, faces, smooth = 0) {
    const geometry = geometryOf(points, faces, smooth).applyMatrix4(this.matrix);
    this.parts.push({ material, geometry, tone });
  }

  loft(material, tone, loops, smooth = 0, closed = false) {
    const n = loops[0].length;
    const points = loops.flat().map(vector);
    const faces = [];
    for (let i = 0; i < loops.length - (closed ? 0 : 1); i++) {
      const a = i * n, b = ((i + 1) % loops.length) * n;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        quad(faces, a + j, a + k, b + k, b + j);
      }
    }
    if (!closed) {
      cap(points, 0, n, true, faces);
      cap(points, points.length - n, n, false, faces);
    }
    this.solid(material, tone, points, faces, smooth);
  }

  turn(material, tone, profile, n = 16, closed = false, phase = 0) {
    const loops = profile.map(([r, y]) => series(n, (i) => radial(r, y, phase + i * TAU / n)));
    this.loft(material, tone, loops, n >= 8 ? .91 : 0, closed);
  }

  panel(material, tone, outline, back, front) {
    this.loft(material, tone, [back, front].map((z) => outline.map(([x, y]) => [x, y, z])));
  }

  box(material, tone, x, y, z, w, h, d, bevel = 0) {
    const rect = (dy, inset) => {
      const a = w / 2 - inset, b = d / 2 - inset;
      return [[x - a, y + dy, z + b], [x + a, y + dy, z + b],
        [x + a, y + dy, z - b], [x - a, y + dy, z - b]];
    };
    const half = h / 2;
    this.loft(material, tone, bevel
      ? [rect(-half, bevel), rect(-half + bevel, 0), rect(half - bevel, 0), rect(half, bevel)]
      : [rect(-half, 0), rect(half, 0)]);
  }

  along(a, b) {
    const dir = vector(b).sub(vector(a));
    const length = dir.length();
    const yaw = Math.atan2(dir.x, dir.z);
    return [this.at(...a, yaw, Math.atan2(Math.hypot(dir.x, dir.z), dir.y)), length];
  }

  bar(material, tone, a, b, width, depth = width, bevel = 0) {
    const [frame, length] = this.along(a, b);
    frame.box(material, tone, 0, length / 2, 0, width, length, depth, bevel);
  }

  rod(material, tone, a, b, radius, n = 8, end = radius) {
    const [frame, length] = this.along(a, b);
    frame.turn(material, tone, [[radius, 0], [end, length]], n);
  }

  // Kalınlık, kıvrımın iki tarafını ve yırtığın iç kenarını da görünür tutar.
  sheet(material, tone, rows, delta, smooth = 0) {
    const w = rows[0].length, h = rows.length, count = w * h;
    const offset = vector(delta);
    const points = rows.flat().map(vector);
    points.push(...points.map((p) => p.clone().add(offset)));
    const faces = [];
    const edge = (a, b) => quad(faces, b, a, a + count, b + count);
    for (let i = 0; i < h - 1; i++) {
      for (let j = 0; j < w - 1; j++) {
        const a = i * w + j, b = a + count;
        quad(faces, a, a + 1, a + w + 1, a + w);
        quad(faces, b, b + w, b + w + 1, b + 1);
        if (!i) edge(a, a + 1);
        if (!j) edge(a + w, a);
        if (i === h - 2) edge(a + w + 1, a + w);
        if (j === w - 2) edge(a + 1, a + w + 1);
      }
    }
    this.solid(material, tone, points, faces, smooth);
  }
}
