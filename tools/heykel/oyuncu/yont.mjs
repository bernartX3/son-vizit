// Dört oyuncuyu yontar. Her kişi kendi iş parçacığında: yontu, açılım ve boya birbirine bağlı değil.
// node yont.mjs [--mesh]   (--mesh: yalnız biçim, doku olduğu gibi kalır)
import { fileURLToPath } from 'node:url';
import { Worker,isMainThread,parentPort,workerData } from 'node:worker_threads';
import { Model } from '../lib/mesh.mjs';
import { atlas } from '../lib/atlas.mjs';
import { encode,write } from '../lib/pack.mjs';
import { bakePixels,savePixels } from '../lib/bake.mjs';
import { PEOPLE,Person } from './kisi.mjs';
import { trunk,legs,arms,clothes } from './govde.mjs';
import { head } from './kafa.mjs';

const base='../../../client/public/modeller/oyuncu', ankle=0.085;
// Dördü tek doku sayfasını paylaşır: ekranda kaç kişi olursa olsun üç resim. Herkes bir çeyrek alır.
const size=2048, quarter=size/2, pad=3, far=4800;
const corner=i=>[i%2*quarter,(i>>1)*quarter];

function skeleton(m,{ hips,legX }) {
  const length=(hips-ankle)/2;
  m.bone('hips',null,[0,hips,0]);
  m.bone('spine','hips',[0,0,0]);
  for(const k of [-1,1]) {
    m.bone('thigh'+k,'hips',[k*legX,0,0]);
    m.bone('knee'+k,'thigh'+k,[0,-length,0]);
    m.bone('foot'+k,'knee'+k,[0,-length,0]);
  }
}

async function carve({ name,index,painted }) {
  const person=new Person(name), model=new Model();
  skeleton(model,person);
  for(const make of [trunk,legs,arms,head,clothes]) make(model,person);
  for(const part of model.parts) part.person=person;
  const list=atlas(model,quarter,pad);
  const pixel=painted?bakePixels({ size:quarter,list,cell:0.009 },(await import('./boya.mjs')).paint,pad):null;
  const [x,y]=corner(index);
  parentPort.postMessage({ ...encode({ name,model,list,size,sheet:'',far,x,y }),pixel });
}

async function main() {
  process.chdir(fileURLToPath(new URL('.',import.meta.url)));
  const painted=!process.argv.includes('--mesh');
  console.time('oyuncular');
  const people=await Promise.all(Object.keys(PEOPLE).map((name,index)=>new Promise((resolve,reject)=>{
    new Worker(new URL(import.meta.url),{ workerData:{ name,index,painted } })
      .once('message',resolve).once('error',reject);
  })));
  write(base+'.bin',people.map(({ header,data })=>({ header,data:Buffer.from(data) })));
  if(painted) {
    const sheet=new Uint8Array(size*size*9);
    people.forEach(({ pixel },i)=>{
      const [x,y]=corner(i), row=quarter*9;
      for(let j=0;j<quarter;j++) sheet.set(pixel.subarray(j*row,(j+1)*row),((y+j)*size+x)*9);
    });
    savePixels(sheet,size,base,[78,62,50]);
  }
  console.timeEnd('oyuncular');
}

await (isMainThread?main():carve(workerData));
