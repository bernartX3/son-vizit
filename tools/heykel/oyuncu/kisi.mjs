// Dört kişinin ölçüleri: kavram sayfasından okunan satırlar ve metre cinsinden eklemler.
import { readFileSync } from 'node:fs';
import { readRGB } from '../lib/io.mjs';
import { mix } from '../lib/sdf.mjs';

const { max,min,floor }=Math;
const sheet=JSON.parse(readFileSync(new URL('bakis/siluet.json',import.meta.url)));
const HALF=sheet.width/2;

export const PEOPLE={
  hastabakici:{
    hips:0.93, legX:0.118, shoulder:[0.174,1.425], spread:0.214, upper:0.285, lower:0.25,
    hem:0.655, solid:0.63, armpit:1.15,
    trunk:[[1.15,0.168],[1.25,0.173],[1.34,0.176],[1.4,0.175],[1.44,0.168],[1.47,0.148],[1.5,0.117],[1.53,0.087],[1.555,0.068]],
    sleeve:[[0,0.066],[0.1,0.062],[0.2,0.055],[0.27,0.053]], cuff:[0.262,0.338,0.056],
    face:{cx:0.4,dx:9.2,eye:31.3,brow:27.8,nose:43,mouth:49.7,chin:60,ear:38,earX:20.5,half:17.5,
      fore:27.5,tip:34.2,lip:30.6,chinZ:28,earZ:-0.5,crown:4,back:-23},
    hair:'wavy', nape:1.5,
  },
  bekci:{
    hips:0.92, legX:0.128, shoulder:[0.2,1.405], spread:0.25, upper:0.3, lower:0.268,
    hem:0.62, solid:0.6, armpit:1.03,
    trunk:[[1.03,0.225],[1.12,0.216],[1.25,0.212],[1.34,0.206],[1.4,0.203],[1.44,0.19],[1.48,0.16],[1.52,0.117],[1.545,0.092]],
    sleeve:[[0,0.079],[0.12,0.078],[0.27,0.073],[0.42,0.068],[0.51,0.062]], cuff:[0.462,0.528,0.066],
    face:{cx:1.6,dx:9.3,eye:27.6,brow:23.5,nose:38.6,mouth:47.7,chin:59.3,ear:39.5,earX:22.5,half:19.5,
      fore:30.6,tip:38.6,lip:34,chinZ:33,earZ:1.5,crown:9,back:-23},
    hair:'cap', cuffTint:[58,47,41], moustache:0.012, scarf:true,
  },
  hemsire:{
    hips:0.9, legX:0.105, shoulder:[0.157,1.35], spread:0.218, upper:0.248, lower:0.222,
    hem:0.35, solid:0.66, belly:0.16, armpit:0.975,
    trunk:[[0.975,0.16],[1.1,0.152],[1.22,0.156],[1.3,0.152],[1.34,0.146],[1.37,0.13],[1.4,0.098],[1.43,0.066],[1.46,0.051]],
    sleeve:[[0,0.05],[0.12,0.05],[0.25,0.053],[0.33,0.05],[0.4,0.037]], cuff:[0.384,0.43,0.035],
    face:{cx:1.8,dx:9.1,eye:31.4,brow:26.6,nose:43.5,mouth:50.7,chin:61,ear:40,earX:19.5,half:16.6,
      fore:34.4,tip:40.8,lip:38.2,chinZ:37.3,earZ:9,crown:4,back:-13},
    hair:'bun', cuffTint:[96,88,86], cape:true,
  },
  tamirci:{
    hips:0.92, legX:0.118, shoulder:[0.172,1.415], spread:0.23, upper:0.262, lower:0.224,
    hem:0.225, solid:0.75, belly:0.138, armpit:1.09,
    trunk:[[1.09,0.166],[1.2,0.17],[1.3,0.174],[1.37,0.172],[1.42,0.162],[1.45,0.142],[1.48,0.112],[1.51,0.083],[1.535,0.067]],
    sleeve:[[0,0.063],[0.1,0.06],[0.2,0.057],[0.26,0.054]], cuff:[0.252,0.322,0.056],
    face:{cx:3,dx:8.9,eye:36.8,brow:32.4,nose:48.5,mouth:56,chin:66,ear:46.5,earX:20.8,half:17.5,
      fore:31.4,tip:39.6,lip:34.4,chinZ:31.5,earZ:4,crown:8,back:-22},
    hair:'curly', moustache:0.005, vest:[0.9,1.44], bandana:true, nape:1.49,
  },
};

export class Person {
  constructor(name) {
    const {scale,rows,height,views}=sheet.people[name];
    Object.assign(this,PEOPLE[name],{name,scale,rows,height});
    this.pictures=Object.fromEntries(['on','yan','arka'].map(view=>
      [view,readRGB(`${name}-${view}`,HALF*2,rows)]));
    this.views=views;
    this.spans=this.#spans();
  }

  y(row) { return this.height-row*this.scale; }

  /** Her santimetrede: sol ve sağ sınır, ön ve arka sınır, varsa bacak arası. */
  #spans() {
    const table=[];
    for(let y=0;y<=this.height;y+=0.01) {
      const row=min(this.rows-1,max(0,Math.round((this.height-y)/this.scale)));
      const front=this.views.on[row], side=this.views.yan[row];
      const pieces=front.filter(([a,b])=>b-a>0.03);
      // Kol da ayrı parça olarak görünür: bacak eksene en yakın olandır.
      const middle=pieces.find(([a,b])=>a<-0.04 && b>0.04);
      const left=pieces.filter(([a,b])=>b<=0.04 && a<-0.06).at(-1), right=pieces.find(([a,b])=>a>=-0.04 && b>0.06);
      const depth=side.length?[min(...side.map(s=>s[0])),max(...side.map(s=>s[1]))]:null;
      table.push({x:middle ?? (left&&right?[left[0],right[1]]:null), gap:!middle&&left&&right?[left[1],right[0]]:null, z:depth});
    }
    for(const key of ['x','z']) this.#mend(table,key);
    return table;
  }

  // Silueti kesen boş satırları komşularından tamamla, piksel basamaklarını yumuşat.
  #mend(table,key) {
    const known=table.map((r,i)=>r[key]?i:-1).filter(i=>i>=0);
    const values=table.map((_,i)=>{
      const lo=known.findLast(k=>k<=i)??known[0], hi=known.find(k=>k>=i)??known.at(-1);
      const t=hi===lo?0:(i-lo)/(hi-lo);
      return [0,1].map(j=>mix(table[lo][key][j],table[hi][key][j],t));
    });
    table.forEach((r,i)=>{
      const near=values.slice(max(0,i-2),i+3);
      r[key]=[0,1].map(j=>near.reduce((n,v)=>n+v[j],0)/near.length);
    });
  }

  span(y) {
    const t=max(0,min(this.spans.length-1.001,y*100)), i=floor(t), a=this.spans[i], b=this.spans[i+1];
    const lerp=key=>[0,1].map(j=>mix(a[key][j],b[key][j],t-i));
    const z=lerp('z');
    // Yan görünüşte kalçanın önüne düşen fener gövdeye katılmasın.
    if(this.belly) z[0]=max(z[0],-this.belly);
    return {x:lerp('x'),z,gap:a.gap&&b.gap?lerp('gap'):null};
  }

  /** Çizimin rengi. Kübik süzgeç, yakından bakınca pikselleri belli etmez. */
  colour(view,u,y,out=[0,0,0]) {
    const data=this.pictures[view], w=HALF*2;
    const px=max(1,min(w-3,HALF+u/this.scale-0.5)), py=max(1,min(this.rows-3,(this.height-y)/this.scale-0.5));
    const ix=floor(px), iy=floor(py), fx=px-ix, fy=py-iy;
    const wx=cubic(fx), wy=cubic(fy);
    out.fill(0);
    for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
      const k=3*((iy+j-1)*w+ix+i-1), f=wx[i]*wy[j];
      out[0]+=data[k]*f; out[1]+=data[k+1]*f; out[2]+=data[k+2]*f;
    }
    return out;
  }
}

function cubic(t) {
  const a=-0.5, b=1-t;
  const near=x=>(a+2)*x**3-(a+3)*x*x+1, far=x=>a*x**3-5*a*x*x+8*a*x-4*a;
  return [far(1+t),near(t),near(b),far(1+b)];
}
