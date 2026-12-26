// Pişmiş bedenleri oyunu açmadan, bağlama duruşunda gösterir.
// node bak.mjs [--out ad] [--aci derece] [--yuz] [--fener] [--kisi a,b] [--uzak]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readRGB,saveRGB } from '../lib/io.mjs';
import { render } from '../lib/render.mjs';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const args=process.argv.slice(2), flag=n=>args.includes('--'+n);
const arg=(n,d)=>flag(n)?args[args.indexOf('--'+n)+1]:d;
const file=readFileSync('../../../client/public/modeller/oyuncu.bin');
const start=8+file.readUInt32LE(4), items=JSON.parse(file.subarray(8,start));
let maps=null;
if(!flag('ham')) maps=['renk','normal','orm'].map(k=>readRGB(`oyuncu-${k}.webp`,2048,2048));

const angle=Number(arg('aci',0))*Math.PI/180, only=arg('kisi','').split(',').filter(Boolean);
const people=[];
let at=start;
for(const item of items) {
  const vertices=[], index=[], shift=at;
  at+=item.count*32+2*(item.indices+item.far);
  if(only.length&&!only.includes(item.name)) continue;
  for(let i=0;i<item.count;i++) {
    const o=shift+i*32, s16=k=>file.readInt16LE(o+k)/32767, u16=k=>file.readUInt16LE(o+k)/65535;
    const spin=([x,y,z])=>[x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle)];
    vertices.push({ p:spin([0,2,4].map(k=>file.readInt16LE(o+k)/10000)),n:spin([6,8,10].map(s16)),
      t:[...spin([12,14,16].map(s16)),s16(18)],uv:[u16(20),u16(22)] });
  }
  const first=shift+item.count*32+(flag('uzak')?2*item.indices:0);
  for(let i=0;i<(flag('uzak')?item.far:item.indices);i++) index.push(file.readUInt16LE(first+2*i));
  people.push({ vertices,index,maps,size:2048,item });
}
const face=flag('yuz'), gap=face?0.34:0.86;
people.forEach((p,i)=>{
  const head=p.item.bones.find(b=>b.name==='head').position[1]+p.item.bones[0].position[1];
  for(const v of p.vertices) v.p=[v.p[0]-(i-(people.length-1)/2)*gap,v.p[1]+(face?1.6-head:0),v.p[2]];
});
const height=Number(arg('boy',face?0.4:1.95)), h=Number(arg('h',face?620:1000));
const w=Math.round(h*(gap*people.length+0.12)/height), aim=[0,Number(arg('y',face?1.68:0.93)),0];
const eye=[0,aim[1]+(face?0:0.15),-(face?2.4:7)];
saveRGB('bakis/'+arg('out','beden')+'.png',w,h,render(people,{ w,h,aim,eye,height,flash:flag('fener') }));
