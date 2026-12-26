const HEIGHT = 3.1;

export function room(b, id, name, storey, ambience, x0, z0, x1, z1, floor = 'tile', ceiling = true) {
  b.area(id, name, storey, ambience, x0, z0, x1, z1);
  const y = storey * 4;
  if (floor) b.slab(floor, x0, z0, x1, z1, y);
  if (ceiling) b.slab(storey < 0 ? 'concrete' : 'plaster', x0, z0, x1, z1, y + HEIGHT + 0.25, 0.25);
}

function bounds(b, id) {
  return b.level.zones.find((zone) => zone.id === id).box;
}

export function link(b, a, to, center, { id, lock, width = 1.3, height = 2.3, dir = 1, swing, y } = {}) {
  const p = bounds(b, a);
  const q = bounds(b, to);
  const axis = p.z1 === q.z0 || p.z0 === q.z1 ? 'x' : 'z';
  const normal = axis === 'x' ? 'z' : 'x';
  const side = p[normal + '1'] === q[normal + '0'] ? 1 : -1;
  const at = side > 0 ? p[normal + '1'] : p[normal + '0'];
  const bottom = y ?? Math.max(p.y0, q.y0);
  if (!id) return b.opening(a, to, axis, at, center - width / 2, center + width / 2, bottom, bottom + height);
  b.in(a).door({ id, to, axis, at, hinge: center - dir * width / 2, dir, swing: swing ?? side, width, height, y: bottom, lock });
}

// Duvar boşluklarını portaldan üret: kasa, görüş ve geçilebilir aralık birlikte değişsin.
export function walls(b, id, material = 'wall', sides = ['z0', 'z1', 'x0', 'x1'], top) {
  const p = bounds(b, id);
  b.in(id);
  for (const edge of sides) {
    const axis = edge[0] === 'z' ? 'x' : 'z';
    const inward = edge[1] === '0' ? 1 : -1;
    const at = p[edge];
    const openings = [];
    for (const { a, b: other, box } of b.level.portals) {
      if (a !== id && other !== id) continue;
      if (box[edge[0] + '0'] >= at || box[edge[0] + '1'] <= at) continue;
      openings.push({ from: box[axis + '0'], to: box[axis + '1'], bottom: box.y0, top: box.y1 });
    }
    for (const w of b.level.windows) {
      if (w.zone === id && w.axis === axis && Math.abs(w.at - at) < 0.05) openings.push(w);
    }
    const end = top ?? p.y0 + HEIGHT;
    b.face(material, axis, at, inward, p[axis + '0'], p[axis + '1'], p.y0, end, openings);
  }
}

export function pane(b, id, edge, center, width = 1.5) {
  const p = bounds(b, id);
  b.in(id).window({
    axis: edge[0] === 'z' ? 'x' : 'z', at: p[edge], inward: edge[1] === '0' ? 1 : -1,
    from: center - width / 2, to: center + width / 2, bottom: p.y0 + 1.05, top: p.y0 + 2.73,
  });
}

export function light(b, id, x, z, y = bounds(b, id).y0 + 2.99, fixture = 'tube') {
  b.in(id).lamp({ x, y, z, channel: 'power', fixture, intensity: 1.45 });
}

const HIDES = {
  locker: ['dolap', 0.97, 1.46],
  bed: ['yatak', 1, 0.25],
  dining: ['masa', 1.05, 0.52],
  screen: ['perde', 0.96, 1.1],
  stretcher: ['yatak', 0.95, 0.36],
};

export function hide(b, id, type, x, y, z, turn = 0) {
  const [kind, distance, eye] = HIDES[type];
  const dx = [0, 1, 0, -1][turn];
  const dz = [1, 0, -1, 0][turn];
  const enter = { x: x + distance * dx, y, z: z + distance * dz };
  const inside = { x, y, z };
  b.level.hideSpots.push({ id, type: kind, zone: b.zone, enter, inside, eye, yaw: Math.atan2(-dx, -dz) });
  return b;
}

export function refuge(b, id, type, x, y, z, turn = 0) {
  b.prop(type, x, y, z, turn);
  return hide(b, id, type, x, y, z, turn);
}
