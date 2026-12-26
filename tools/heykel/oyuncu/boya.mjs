// Renk: kavram çizimi önden, arkadan ve (başta) yandan yansır; dokunuş taramalardan gelir.
import { triplanar } from '../lib/bake.mjs';
import { sat,mix } from '../lib/sdf.mjs';
import { readRGB } from '../lib/io.mjs';
import { landmarks } from './kafa.mjs';

const { sin,cos,abs,max,hypot }=Math;
const step=(a,b,x)=>{ const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
const scan=triplanar(readRGB('doku.png',1254,1254),1254);
const MEAN=[143,132,133,44];
const split=hex=>[hex>>16,(hex>>8)&255,hex&255];

const SKIN={ hastabakici:0xab8468,bekci:0xa2785f,hemsire:0xc29c84,tamirci:0xae876c };
const HAIR={ hastabakici:0x2a221d,bekci:0x8b8882,hemsire:0x3a291f,tamirci:0x5a3220 };
const BROW={ hastabakici:0x211a16,bekci:0x77736c,hemsire:0x3b2a21,tamirci:0x4a2c1d };
const IRIS={ hastabakici:0x3e2718,bekci:0x57483a,hemsire:0x4a3a24,tamirci:0x5c6a5e };

// Çizimden alınan kumaşlar: tarama karosu, ölçek, karonun payı, pürüz.
const CLOTH={
  cloth:[0,3.9,0.55,214],wool:[0,4.6,0.7,228],cuff:[0,4.2,0.5,212],cape:[0,4.6,0.6,226],knit:[0,5.2,0.6,232],
  scarf:[0,4.4,0.5,206],hat:[0,5.6,0.8,230],leather:[3,4.2,0.6,150],boot:[3,4.8,0.7,142],
};
// Çizimde yeri olmayan parçalar.
const SOLID={
  band:[0,0x64302a,214,0],lace:[3,0x241d19,200,0],nail:[1,0xc59d86,120,0],torch:[2,0x7d7f7c,92,205],
  steel:[2,0x9b9d9b,88,214],brass:[2,0xa27b3c,96,208],handle:[3,0x7a4a26,150,0],
  lid:null,lip:null,nostril:[1,0x3a1c16,170,0],mouth:[1,0x2c100e,150,0],ear:null,
};
const LINING=split(0x9a6a2a);

function grain(x,y,z) {
  return (sin(x*527+sin(y*471))+sin(y*611+sin(z*441))+sin(z*573+sin(x*498)))/3;
}
function cloud(x,y,z) {
  return (sin(x*23+sin(y*19))+sin(y*17+sin(z*29))+sin(z*21+cos(x*18)))/3;
}

const a=[0,0,0],b=[0,0,0],c=[0,0,0];
/** Yüzün baktığı görünüşten renk. Yandan yalnız baş okunur: gövdede kol öne düşüyor. */
function projected(person,[x,y,z],n,side) {
  const front=step(-0.22,0.22,-n[2]);
  // Yan yüzler çizimin kenarına denk gelir: zemini değil, bir parmak içerideki kumaşı oku.
  if(!side) x-=n[0]*0.022*step(0.3,0.95,abs(n[0]));
  person.colour('on',-x,y,a);
  person.colour('arka',x,y,b);
  for(let i=0;i<3;i++) c[i]=mix(b[i],a[i],front);
  if(side) {
    const t=step(0.5,0.86,abs(n[0]));
    if(t>0) {
      person.colour('yan',-z,y,a);
      for(let i=0;i<3;i++) c[i]=mix(c[i],a[i],t);
    }
  }
  return c.slice();
}

function fabric(key,person,p,n,world,dirt,edge,part) {
  const [tile,scale,gain,rough]=CLOTH[key];
  const [r,g,blue]=scan(tile,scale,world,n);
  const value=(r+g+blue)/3/MEAN[tile]-1;
  const f=grain(...world), slow=cloud(...world);
  // Ensede çizim boynu gösterir. Kumaşın orada kendi rengi sürsün.
  const seen=person.nape&&n[2]>-0.1&&key!=='hat'?[world[0],Math.min(world[1],person.nape),world[2]]:world;
  let rgb=projected(person,seen,n,key==='hat'||key==='knit'||key==='scarf');
  if(part.tint) {
    // Çizimdeki yerinden kayan parçalar komşusunun rengini almasın: yalnız açıklığı oku.
    const own=(part.tint[0]+part.tint[1]+part.tint[2])/3, l=Math.max(0.62,Math.min(1.16,(rgb[0]+rgb[1]+rgb[2])/3/own));
    rgb=rgb.map((v,i)=>mix(v,part.tint[i]*l,0.86));
  }
  const inside=key==='cape'&&world[1]<1.36&&n[0]*world[0]+n[2]*(world[2]+0.01)<0;
  if(inside) rgb=LINING.slice();
  // Çizimdeki ışık zaten koyu: kumaş fenerde siyaha gömülmesin.
  const light=1.2*(1+gain*value+0.06*f+0.05*slow+0.1*edge-0.2*dirt);
  rgb=rgb.map(v=>(v+4)*light);
  const weave=key==='leather'||key==='boot'?0.03:0.04;
  return { rgb,metal:0,rough:rough-value*26+f*8-edge*(key==='boot'||key==='leather'?26:0),
    dx:weave*(sin(1335*world[0]+1171*world[2]+2*f)+1.6*f),dy:weave*(sin(1262*world[1]+638*world[2]+2*f)+1.3*f) };
}

function flesh(key,person,p,n,world) {
  const o=person.marks??=landmarks(person);
  const [x,y,z]=world, tone=split(SKIN[person.name]);
  const f=grain(...world), slow=cloud(...world);
  const [r,g,blue]=scan(1,6.4,world,n);
  const value=(r+g+blue)/3/MEAN[1]-1;
  let rgb=tone.map((v,i)=>v*[0.95,0.96,0.97][i]*(1+0.05*slow));
  let rough=138;
  if(key==='face'||key==='lid'||key==='lip'||key==='ear') {
    const picture=projected(person,world,n,true).map(v=>v*1.24);
    // Çene altı ve ense çizimde yaka gölgesinde: orada ten rengi konuşur.
    const light=v=>v[0]+v[1]+v[2], dark=light(picture)/light(tone);
    const hairy=y>o.brow+0.012||abs(x-o.x)>o.half*0.86?step(0.4,0.66,dark):1;
    const trust=step(o.chin-0.008,o.chin+0.012,y)*(n[2]>0.35?0:1)*hairy
      *(1-0.75*Math.exp(-((x-o.x)**2+(y-o.nose)**2)*5200)*step(o.tip+0.03,o.tip+0.012,z));
    rgb=rgb.map((v,i)=>mix(v*0.86,picture[i],0.9*trust));
    if(key==='lip') { rgb=rgb.map((v,i)=>mix(v,[150,84,72][i],0.42)); rough=112; }
    if(key==='lid') rgb=rgb.map((v,i)=>mix(v,tone[i]*[0.8,0.66,0.6][i],0.55));
    if(key==='ear') rgb=rgb.map((v,i)=>v*[0.72,0.6,0.56][i]);
    const nose=Math.exp(-((x-o.x)**2+(y-o.nose-0.008)**2+(z-o.tip)**2)*2600);
    const cheek=Math.exp(-((abs(x-o.x)-o.dx*1.2)**2+(y-o.nose-0.008)**2)*2300)*step(0,-0.4,n[2]);
    rgb=rgb.map((v,i)=>v*(1+[0.03,-0.035,-0.035][i]*(nose+cheek*0.6)));
    rough-=24*nose;
  } else {
    // El: boğum ve avuç kenarı kan rengine, kir çizgileri koyuya kayar.
    const red=sat(0.4+0.6*slow);
    rgb=rgb.map((v,i)=>v*mix(1,[0.98,0.84,0.8][i],red)*(1-0.12*sat(-value*3)));
  }
  rgb=rgb.map(v=>v*(1+0.1*value+0.045*f));
  return { rgb,metal:0,rough:rough+f*9,dx:0.05*f,dy:0.05*sin(870*y+510*x+3*f) };
}

function strands(key,person,p,n,world,dirt,edge) {
  const [x,y,z]=world, o=person.marks??=landmarks(person), base=split((key==='brow'?BROW:HAIR)[person.name]);
  const f=grain(...world);
  const line=sin(x*1450+y*700+5*sin(y*90+z*70))*0.5+sin(z*1700-y*820+x*400)*0.5;
  let rgb=base;
  if(key==='hair') {
    const picture=projected(person,world,n,true);
    rgb=base.map((v,i)=>mix(v,picture[i]*1.12,y>o.chin?0.62:0));
  }
  const light=1+0.2*line+0.1*f+0.4*edge-0.45*dirt;
  return { rgb:rgb.map(v=>v*light),metal:0,rough:132+20*line,dx:0.17*line,dy:0.05*f };
}

function eyeball(person,p) {
  const r=hypot(p[0],p[2]), iris=split(IRIS[person.name]);
  const ring=step(0.0063,0.0055,r), pupil=step(0.0027,0.0022,r);
  const ray=0.8+0.3*sin(Math.atan2(p[0],p[2])*17)*step(0.002,0.005,r)-0.35*step(0.0048,0.006,r);
  const white=[196,186,176].map((v,i)=>v*(1-step(0.007,0.0128,r)*[0.3,0.44,0.46][i]));
  return { rgb:white.map((v,i)=>mix(mix(v,iris[i]*ray*1.5,ring),7,pupil)),metal:0,rough:36 };
}

export function paint(key,p,n,world,dirt,edge,part) {
  const { person }=part;
  if(key==='eye') return eyeball(person,p);
  if(key==='hair'||key==='brow') return strands(key,person,p,n,world,dirt,edge);
  if(CLOTH[key]) return fabric(key,person,p,n,world,dirt,edge,part);
  if(key==='face'||key==='skin'||key==='lid'||key==='lip'||key==='ear') return flesh(key,person,p,n,world);
  const [tile,color,rough,metal]=SOLID[key];
  const [r,g,blue]=scan(tile,4.4,world,n);
  const value=(r+g+blue)/3/MEAN[tile]-1, f=grain(...world);
  let rgb=split(color).map(v=>v*(1+(tile===2?0.5:0.6)*value+0.05*f+0.14*edge-0.2*dirt));
  if(key==='torch') {
    // Cam ağzın içinde: dışarıdan bakınca sönükken bile soluk parlar.
    if(p[1]>0.106&&hypot(p[0],p[2])<0.0285) return { rgb:[226,214,178],metal:0,rough:58 };
    if(p[1]<0.05&&p[1]>-0.07) rgb=rgb.map((v,i)=>mix(v,[34,33,31][i],0.72)*(1-0.4*step(0.2,1,sin(p[1]*620))));
  }
  return { rgb,metal,rough:rough+f*8-value*22,dx:0.04*f,dy:0.04*sin(world[1]*900) };
}
