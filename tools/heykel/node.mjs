import { readFileSync } from 'node:fs';
import { setBodyData } from '../../client/src/world/actors/body.js';

setBodyData('/modeller/bashekim.bin',
  readFileSync(new URL('../../client/public/modeller/bashekim.bin',import.meta.url)));
