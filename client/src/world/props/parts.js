import { Euler, Quaternion, Vector3 } from 'three';

export const sides = [-1, 1], half = Math.PI / 2;
export const alongX = [0, 0, -half], alongZ = [half, 0, 0];
export const mint = [.312, .484, .45], iron = [.29, .32, .31];
export const corners = (x, z) => sides.flatMap(s => sides.map(t => [s*x, t*z]));
export const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).flat();

const cells = ['files', 'chart', 'label', 'news', 'dial', 'danger', 'painting', 'leather',
  'card', 'amber', 'linen', 'glass', 'grill', 'brass', 'black', 'teal'];

function part(shape, material, at, tint, rot, data) {
  const i = cells.indexOf(material);
  if (i < 0) return { shape, m: material, at, tint, rot, ...data };
  const u = (i % 4) * 256 + 13, v = (3 - (i >> 2)) * 256 + 13;
  const uv = [u, v, u + 230, v + 230].map(x => x / 1024);
  return { shape, m: 'sheet', at, tint, rot, uv, ...data };
}

export const box = (m, size, at, tint, rot, bevel) => part('box', m, at, tint, rot, { size, bevel });
export const strip = (m, size, at, tint, rot) => box(m, size, at, tint, rot, 0);
export const rod = (m, r, length, at, tint, rot, n = 8, open = false) =>
  part('rod', m, at, tint, rot, { r, length, n, open });
export const ring = (m, r, tube, at, tint, rot, n = 16, radial = 5) =>
  part('ring', m, at, tint, rot, { r, tube, n, radial });
export const lathe = (m, profile, at, tint, rot, n = 12, scaleXZ, exponent) =>
  part('lathe', m, at, tint, rot, { profile, n, scaleXZ, exponent });
export const tube = (m, r, path, tint, n = 6) => part('tube', m, [0,0,0], tint, null, { r, path, n });
export const beam = (m, section, path, tint) => part('extrude', m, [0,0,0], tint, null, { section, path });
export const pad = (m, size, at, tint, rot, opts) => part('cushion', m, at, tint, rot, { size, ...opts });
export const cloth = (m, width, rows, at, tint, rot, opts) => part('cloth', m, at, tint, rot, { width, rows, ...opts });
export const panel = (m, w, h, at, tint, rot) => part('panel', m, at, tint, rot, { size: [w,h] });
export const disc = (m, r, at, tint, rot, n = 16) => part('disc', m, at, tint, rot, { r, n });
export const ribs = (m, w, h, folds, amp, at, tint, rot) =>
  part('ribbed', m, at, tint, rot, { width:w, rows:[[h/2,0],[-h/2,0]], folds, amp, rigid:true, hem:0, reverse:false });

export function place(parts, at, rot) {
  const q = new Quaternion().setFromEuler(new Euler(...rot));
  return parts.map(p => {
    const pos = new Vector3(...p.at).applyQuaternion(q).add(new Vector3(...at));
    const local = new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0,0,0])));
    const e = new Euler().setFromQuaternion(q.clone().multiply(local));
    return { ...p, at: pos.toArray(), rot: [e.x, e.y, e.z] };
  });
}
