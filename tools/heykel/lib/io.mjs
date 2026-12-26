import { readFileSync,writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

function chunk(type,payload) {
  const buf=Buffer.alloc(12+payload.length);
  buf.writeUInt32BE(payload.length);
  buf.write(type,4);
  buf.set(payload,8);
  buf.writeUInt32BE(crc32(buf.subarray(4,-4)),buf.length-4);
  return buf;
}

function png(path,w,h,bytes) {
  const info=Buffer.alloc(13);
  info.writeUInt32BE(w);
  info.writeUInt32BE(h,4);
  info.set([8,2],8);
  const stride=w*3;
  const rows=Buffer.alloc((stride+1)*h);
  for(let y=0;y<h;y++) rows.set(bytes.subarray(y*stride,(y+1)*stride),y*(stride+1)+1);
  writeFileSync(path,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',info),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
}

export function readRGB(path,w,h) {
  const raw=readFileSync('bakis/'+basename(path)+'.rgb');
  if(raw.length!==w*h*3) throw Error(path+' boyutu uyuşmuyor');
  return raw;
}

export function saveRGB(path,w,h,bytes,quality=86) {
  if(path.endsWith('.png')) return png(path,w,h,bytes);
  const raw='bakis/'+basename(path)+'.rgb';
  writeFileSync(raw,bytes);
  writeFileSync(raw+'.json',JSON.stringify({path,w,h,quality}));
}
