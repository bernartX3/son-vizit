import { Surface } from './mesh.js';

export function cushion({ size: [w, h, d], sag = .02, phase = 0, nx = 8, nz = 5, puff = .16 }) {
  const mesh = new Surface();
  const border = [];
  const corner = Math.min(h * .36, w * .09, d * .09);
  const at = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const s = 2 * i / nx - 1, t = 1 - 2 * j / nz;
    const x = s * (w / 2 - corner * (.67 + .51 * t ** 8));
    const z = t * (d / 2 - corner * (.67 + .51 * s ** 8));
    const edge = Math.max(Math.abs(s), Math.abs(t));
    const fold = Math.sin(29 * s + 4 * t + phase) + .55 * Math.sin(19 * t - s * 5);
    const y = h * (.5 - puff * edge ** 5 + .037 * fold * edge) - sag * (1-s*s) * (1-t*t);
    const k = mesh.vertex([x, y, z], [s * .34 + .5, .5 - t * .34], [z, x]);
    if (i && j) mesh.quad(at(i-1, j-1), k - nx - 1, k, k - 1);
  }
  for (let i = 0; i < nx; i++) border.push(at(i, 0));
  for (let j = 0; j < nz; j++) border.push(at(nx, j));
  for (let i = nx; i > 0; i--) border.push(at(i, nz));
  for (let j = nz; j > 0; j--) border.push(at(0, j));
  let prev = border;
  for (const [inset, height] of [[0, .17], [.02, -.32], [.65, -.5]]) {
    const row = border.map((id, i) => {
      const s = (id % (nx + 1)) * 2 / nx - 1, t = 1 - Math.floor(id / (nx + 1)) * 2 / nz;
      const roll = inset+.64*Math.max(0,puff-.22)*Math.abs(height)*4;
      const x = s * (w / 2 - corner * (roll + .58 * t ** 8));
      const z = t * (d / 2 - corner * (roll + .58 * s ** 8));
      const y = h * (height + (height > -.5 ? .044 * Math.sin(i * 2.6 + phase) : 0));
      const f = h * (.5 - height);
      return mesh.vertex([x, y, z], [.5 + (.34+.15*f/h)*s, .5 - (.34+.15*f/h)*t], [z + t*f, x + s*f]);
    });
    row.forEach((id, i) => {
      const next = (i + 1) % row.length;
      mesh.quad(id, row[next], prev[next], prev[i]);
    });
    prev = row;
  }
  const c = mesh.vertex([0, -h/2, 0], [.5, .5], [0, 0]);
  prev.forEach((id, i) => mesh.indices.push(c, prev[(i+1)%prev.length], id));
  return mesh.build();
}

// Sıralar arka kenardan eteğe gider. Etekte büyüyen pililer yerçekimi yönünde açılır.
export function cloth({ width, rows, folds = 5, phase = 0, amp = .03, skew = 0, hem = .055,
  mound, reverse = true, n = folds * 4, rigid = false }) {
  const mesh = new Surface();
  const distance = [0];
  for (let i = 1; i < rows.length; i++) {
    distance.push(distance[i-1] + Math.hypot(rows[i][0] - rows[i-1][0], rows[i][1] - rows[i-1][1]));
  }
  for (const back of reverse ? [false, true] : [false]) {
    rows.forEach(([y, z, dy = 0, dz = 1], j) => {
      const v = distance[j] / distance.at(-1);
      for (let i = 0; i <= n; i++) {
        const u = i/n;
        const a = u * folds * Math.PI * 2 + phase + (rigid ? 0 : Math.sin(u * 9 + v * 2));
        const wave = rigid ? Math.cos(a) : Math.sin(a) + .29 * Math.cos(2*a + v);
        const f = amp * wave;
        const x = width * (u - .5) + skew * (v - .5) + (rigid ? 0 : .009 * Math.sin(a + j) + .018 * Math.sin(4*v+phase) * (u-.5));
        let rise = 0;
        if (mound) {
          const q = (x - mound) * 1.1;
          rise = (.162 * Math.exp(-49*(q+.69)**2) + .252 * Math.exp(-6.8*(q+.127)**2)
            + .137 * Math.exp(-9*(q-.542)**2)) * Math.exp(-((z / .26) ** 4));
        }
        const drop = hem * v ** 3 * (.58 * Math.sin(6*u + phase) + .42 * Math.sin(16*u));
        const k = mesh.vertex([x, y + dy*f + rise + drop, z + dz*f], [u, 1-v], [width*u, -distance[j]]);
        if (i && j) {
          if (back) mesh.quad(k-n-2, k-n-1, k, k-1);
          else mesh.quad(k-n-2, k-1, k, k-n-1);
        }
      }
    });
  }
  return mesh.build();
}
