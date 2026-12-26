import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export class Surface {
  points = [];
  normals = [];
  uv = [];
  metric = [];
  indices = [];

  vertex(p, uv, metric = uv, normal) {
    this.points.push(...p);
    this.uv.push(...uv);
    this.metric.push(...metric);
    if (normal) this.normals.push(...normal);
    return this.points.length / 3 - 1;
  }

  quad(a, b, c, d) {
    this.indices.push(a, b, d, b, c, d);
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('metric', new Float32BufferAttribute(this.metric, 2));
    g.setIndex(this.indices);
    if (this.normals.length) g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    else g.computeVertexNormals();
    return g;
  }
}

export function bevelBox({ size, bevel = .012 }) {
  const b = Math.min(bevel, Math.min(...size) * .26);
  const mesh = new Surface();
  const axes = [0, 1, 2];
  const signs = [-1, 1];
  const face = (n) => {
    const fixed = axes.filter(i => n[i]);
    const free = axes.filter(i => !n[i]);
    const axis = fixed[0];
    const u = axis === 0 ? 2 : 0;
    const v = axis === 1 ? 2 : 1;
    const verts = [];
    for (const i of fixed) {
      for (let mask = 0; mask < 2 ** free.length; mask++) {
        const s = [...n];
        free.forEach((j, k) => s[j] = mask & (1 << k) ? 1 : -1);
        const p = size.map((d, j) => s[j] * (d / 2 - (i === j ? 0 : b)));
        const st = [p[u] * (axis === 0 ? -1 : 1) * n[axis], p[v] * (axis === 1 ? -1 : 1)];
        const normal = new Vector3(...n);
        if (fixed.length > 1) normal.setComponent(i, s[i] * 1.65);
        const id = mesh.vertex(p, [st[0] / size[u] + .5, st[1] / size[v] + .5],
          size[u] > size[v] ? [st[1], st[0]] : st, normal.normalize());
        verts.push({ p: new Vector3(...p), id });
      }
    }
    const [a, c, d, e] = verts;
    const flip = c.p.sub(a.p).cross(d.p.sub(a.p)).dot(new Vector3(...n)) < 0;
    const [l, r] = flip ? [d.id, c.id] : [c.id, d.id];
    if (e) mesh.quad(a.id, l, e.id, r);
    else mesh.indices.push(a.id, l, r);
  };
  for (const x of [0, ...signs]) for (const y of [0, ...signs]) for (const z of [0, ...signs]) {
    if (x || y || z) face([x, y, z]);
  }
  return mesh.build();
}

// Merkeze kapanan yüzeyi düzlemde açmak, doku çizgilerinin göbekte toplanmasını önler.
export function lathe({ profile, n = 12, scaleXZ = [1, 1], exponent = 1 }) {
  const mesh = new Surface();
  const length = [0];
  const slopes = [];
  for (let j = 1; j < profile.length; j++) {
    const dx = profile[j][0] - profile[j - 1][0];
    const dy = profile[j][1] - profile[j - 1][1];
    const d = Math.hypot(dx, dy);
    length.push(length.at(-1) + d);
    slopes.push(new Vector3(dy / d, -dx / d, 0));
  }
  const radius = Math.max(...profile.map(p => p[0]));
  const horizontal = profile.every(p => Math.abs(p[1]-profile[0][1]) < radius*.82);
  const circumference = Math.PI * radius * (scaleXZ[0] + scaleXZ[1]);
  const power = (x, t) => Math.abs(x) < 1e-8 ? 0 : Math.sign(x) * Math.abs(x) ** t;
  let last;
  profile.forEach(([r, h], j) => {
    const row = [];
    const slope = (slopes[j] ?? slopes.at(-1)).clone();
    if (j && j < slopes.length) slope.add(slopes[j - 1]).normalize();
    for (let i = 0; i <= (r ? n : 0); i++) {
      const a = i * 2 * Math.PI / n;
      const x = Math.sin(a), z = Math.cos(a);
      const normal = new Vector3(slope.x * power(x, 2 - exponent) / scaleXZ[0],
        slope.y, slope.x * power(z, 2 - exponent) / scaleXZ[1]).normalize();
      const px = r * power(x, exponent), pz = r * power(z, exponent);
      const pos = [px * scaleXZ[0], h, pz * scaleXZ[1]];
      const uv = horizontal ? [.5 + .5*px/radius, .5 - .5*pz/radius] : [i/n, length[j]/length.at(-1)];
      const metric = horizontal ? [pos[0], -pos[2]] : [i/n*circumference, length[j]];
      row.push(mesh.vertex(pos, uv, metric, normal));
    }
    if (last) for (let i = 0; i < n; i++) {
      if (last.length === 1) mesh.indices.push(last[0], row[i + 1], row[i]);
      else if (!r) mesh.indices.push(last[i], last[i + 1], row[0]);
      else mesh.quad(last[i], last[i + 1], row[i + 1], row[i]);
    }
    last = row;
  });
  return mesh.build();
}

// Kesiti büküm boyunca taşımak, dik dirseklerden geçerken yarım tur dönmesini önler.
export function sweep({ path, r, n = 6, section }) {
  const pts = path.map(p => new Vector3(...p));
  const mesh = new Surface();
  const distance = [0];
  for (let i = 1; i < pts.length; i++) distance.push(distance.at(-1) + pts[i].distanceTo(pts[i - 1]));
  let side;
  const ring = section ?? Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * i / n;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const count = ring.length;
  const lengths = [0];
  ring.forEach(([x, y], i) => {
    const [a, b] = ring[(i + 1) % count];
    lengths.push(lengths.at(-1) + Math.hypot(x - a, y - b));
  });
  pts.forEach((p, j) => {
    const tangent = new Vector3();
    if (j) tangent.add(p.clone().sub(pts[j - 1]).normalize());
    if (j + 1 < pts.length) tangent.add(pts[j + 1].clone().sub(p).normalize());
    tangent.normalize();
    side ??= Math.abs(tangent.x) > .96 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    if (Math.abs(side.dot(tangent)) > .999) side = Math.abs(tangent.y) > .96 ? new Vector3(0,0,1) : new Vector3(0,1,0);
    const up = tangent.clone().cross(side).normalize();
    side = up.clone().cross(tangent);
    for (let i = 0; i <= count; i++) {
      const [x, y] = ring[i % count];
      const offset = side.clone().multiplyScalar(x).addScaledVector(up, y);
      const normal = offset.clone().normalize();
      if (section) {
        const [x0,y0] = ring[(i+count-1)%count], [x1,y1] = ring[(i+1)%count];
        const n0 = new Vector3(y-y0,x0-x).normalize(), n1 = new Vector3(y1-y,x-x1).normalize();
        const bevel = n0.add(n1).normalize();
        normal.copy(side).multiplyScalar(bevel.x).addScaledVector(up, bevel.y);
      }
      const k = mesh.vertex(p.clone().add(offset), [lengths[i] / lengths.at(-1), distance[j] / distance.at(-1)],
        [lengths[i], distance[j]], normal);
      if (j && i) mesh.quad(k - count - 2, k - count - 1, k, k - 1);
    }
  });
  return mesh.build();
}
