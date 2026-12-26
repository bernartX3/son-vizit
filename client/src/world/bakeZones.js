// Bölgelerin durağan ağlarını kurar ve ışığını pişirir. Worker'da çalışır; DOM yok.

import * as THREE from 'three';

import { GeometryBatch } from './geometryBatch.js';
import { LightBaker } from './lightBaker.js';
import { doorParts, modelParts, partGeometry } from './props.js';

const FIXTURE_BODY = { tube: 'tubeBody', bulb: 'bulbBody', desk: 'deskBody' };
/** Uzaktan seçilmeyen küçük eşyalar ayrı ağda toplanır, uzaktayken çizilmez. */
const DETAIL = new Set(['papers', 'rubble', 'tally']);

/**
 * @param {object} level
 * @param {Record<string, number>} metres malzemenin doku boyu
 * @param {Set<string>} zones bu çağrının yapacağı bölgeler
 */
export function bakeZones(level, metres, zones) {
  const baker = new LightBaker(level);
  const metresOf = (material) => metres[material] ?? 1;
  const batch = new GeometryBatch(baker, metresOf);
  for (const solid of level.solids) {
    if (!solid.render || !zones.has(solid.zone)) continue;
    batch.addSolid({ ...solid, material: visibleMaterial(solid) });
  }
  for (const prop of level.props) if (zones.has(prop.zone)) addModel(batch, prop.type, prop, DETAIL.has(prop.type));
  level.lamps.forEach((lamp, i) => {
    if (!lamp.fixture || !zones.has(lamp.zone)) return;
    addModel(batch, FIXTURE_BODY[lamp.fixture], { ...lamp, dead: lamp.channel ? null : i % 2 ? 'hanging' : 'dark' });
  });

  const meshes = batch.pack();
  for (const def of level.doors) if (zones.has(def.zone)) meshes.push(bakeDoor(def, baker, metresOf));
  return meshes;
}

/** Yapının `material`i ayak sesini de belirler; görünen yüzü bazen farklıdır. */
function visibleMaterial({ material, collide, x0, x1, y0, y1, z0, z1 }) {
  if (material === 'water' && collide) return 'tile'; // su altındaki zemin
  if (material === 'concrete' && y1 - y0 < 0.4 && Math.min(x1 - x0, z1 - z0) > 1.2) return 'screed'; // döşeme
  return material;
}

function addModel(batch, type, { x, y, z, turn = 0, zone, ...options }, detail = false) {
  const place = new THREE.Matrix4().makeRotationY((turn * Math.PI) / 2).setPosition(x, y, z);
  for (const part of modelParts(type, options)) {
    const { geometry, matrix } = partGeometry(part);
    batch.addPart({
      zone,
      material: part.m,
      detail,
      geometry,
      matrix: matrix.premultiply(place),
      tint: part.tint ?? 1,
      floorY: y,
      longAxis: part.size ? part.size.indexOf(Math.max(...part.size)) : null,
    });
  }
}

/** Kapalı kanadın dünyadaki dönüşü ve açılma açısı. */
export function doorPose({ axis, at, hinge, dir, swing, y }) {
  const angle = (open) => {
    const sign = open ? swing : dir;
    return (axis === 'x') !== open ? Math.atan2(0, sign) : Math.atan2(-sign, 0);
  };
  const closed = angle(false);
  let turn = angle(true) - closed;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  const pivot = axis === 'x' ? [hinge, y, at] : [at, y, hinge];
  return { closed, turn, pivot };
}

function bakeDoor(def, baker, metresOf) {
  const { closed, pivot } = doorPose(def);
  const place = new THREE.Matrix4().makeRotationY(closed).setPosition(...pivot);
  const batch = new GeometryBatch(baker, metresOf);
  for (const part of doorParts(def)) {
    const { geometry, matrix } = partGeometry(part);
    batch.addPart({ zone: def.zone, material: 'metal', geometry, matrix: matrix.premultiply(place), tint: part.tint ?? 1, floorY: def.y });
  }
  const [packed] = batch.pack();
  // Işık dünya konumunda pişirildi; ağı yeniden menteşe uzayına al.
  const back = place.clone().invert();
  const vector = new THREE.Vector3();
  for (let i = 0; i < packed.position.length; i += 3) {
    vector.fromArray(packed.position, i).applyMatrix4(back).toArray(packed.position, i);
  }
  for (let i = 0; i < packed.normal.length; i += 4) {
    vector.fromArray(packed.normal, i).transformDirection(back).multiplyScalar(127).round().toArray(packed.normal, i);
  }
  return { ...packed, door: def.id };
}
