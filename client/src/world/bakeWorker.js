import { bakeZones } from './bakeZones.js';

self.onmessage = ({ data: { level, metres, zones } }) => {
  const meshes = bakeZones(level, metres, new Set(zones));
  self.postMessage(meshes, meshes.flatMap((mesh) => Object.values(mesh).filter(ArrayBuffer.isView).map((a) => a.buffer)));
};
