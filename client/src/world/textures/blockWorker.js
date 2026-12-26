import { prepareTexture } from './blocks.js';
import { readPicture } from './picture.js';

self.onmessage = async ({ data: { id, ...job } }) => {
  try {
    const levels = prepareTexture(job.url ? { ...job, ...await readPicture(job) } : job);
    self.postMessage({ id, levels }, levels.map((level) => level.data.buffer));
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
