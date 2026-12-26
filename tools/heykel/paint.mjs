import { triplanar } from './lib/bake.mjs';
import { sat,mix } from './lib/sdf.mjs';
import { readRGB } from './lib/io.mjs';

const sample=triplanar(readRGB('kavram/doku.png',1254,1254),1254);
const portrait=readRGB('kavram/bashekim.png',1774,887);
const {sin,cos,exp,abs,max}=Math;
const swatches={
  ash:[3,0x69645b,205],hair:[3,0x3b322e,207],shirt:[0,0x777772,203], linen:[0,0xaab2b7,213], skirt:[0,0x98a1a8,208], wet:[0,0x36312f,138],
  cuff:[0,0x868786,197], pocket:[0,0x9fa29e,216], lapel:[0,0xadb6bb,214],
  sash:[0,0x83847e,222], seam:[0,0x666964,203], gauze:[0,0xaaa9a5,219],
  skin:[1,0x857e73,151], chin:[1,0x817a6b,150], face:[1,0x84817b,162],
  lid:[1,0x65463e,146], socket:[1,0x44302b,161], mouth:[1,0x180c11,157],
  gum:[1,0x64352f,142], eye:[1,0xc6d2c9,49], tooth:[1,0xc9b58c,118],
  nail:[3,0x342622,96], belt:[3,0x3c302c,166], vest:[3,0x484443,222],
  tie:[3,0x1e1b1c,183], boot:[3,0x322d29,149], wool:[3,0x3a3632,220],
  rubber:[3,0x1f1e1f,133], button:[2,0x7a6446,129,95], steel:[2,0x969795,95,186],
  rust:[2,0x745443,169,128], blade:[2,0xa6a6a2,107,160],
  paint:[2,0x9caba3,134,44], drawer:[2,0x869793,149,52], amber:[3,0x501d0d,32,38],
  ink:[3,0x5b2719,188],green:[3,0x313d2a,34,35], paper:[0,0xc4b594,228], label:[0,0xbeb08f,201],
  folder:[3,0x7f5035,191], file:[3,0x41483e,206], cork:[1,0x815737,218],towel:[0,0xb1b2ac,197]
};

function noise(x,y,z){
  return (sin(x+sin(1.25*y))+cos(y*1.274+sin(z+x))+sin(z*1.11+cos(x-y)))*0.333;
}

export function paint(key,p,n,world,dirt,edge) {
  const [tile,color,rough,metal]=swatches[key];
  const [x,y,z]=world;
  const scale=key==='gauze'?5.6:tile===0?1.69:tile===2?2.64:4.48;
  const [r,g,b]=sample(tile,scale,world,n);
  const l=(r+g+b)/3;
  const value=l/[143,132,133,44][tile];
  const a=noise(x*23,y*17,z*31), f=noise(x*127,y*103,z*114), fine=noise(x*527,y*471,z*441);
  const mottled=a*0.55+f*0.29+fine*0.23;
  const glass=key==='amber'||key==='green'||key==='eye';
  const gain=glass?0.13:tile===2?0.85:tile===0?1.04:0.62;
  const light=(1+gain*(value-1))*(1-0.24*dirt+0.085*edge+0.072*mottled);
  let rgb=[color>>16,(color>>8)&255,color&255].map(v=>v*light);
  let stain=0,water=0;
  if(tile===0){
    rgb[0]+=max(0,r-b-32)*0.37;
    rgb[2]-=max(0,r-b-32)*0.42;
    if(key==='skirt'||key==='pocket'||key==='wet'){
      const tide=y+0.056*a+0.062*f+0.041*fine+0.046*sin(136*x+67*z);
      water=sat((0.584-tide)*3.7);
      stain=0.32+water*0.52;
    }
    if(key==='skirt'||key==='linen'||key==='lapel'||key==='pocket'){
      if(z<-0.07) {
        const drip=0.5+0.5*sin(x*379+1.9*sin(y*18)+10*z);
        const spot=exp(-145*(x-0.094)**2-15*(y-1.37)**2);
        const streak=exp(-116*(x-0.148)**2-8*(y-0.892)**2);
        stain+=spot*1.31+streak*(0.53+0.49*drip)+0.7*exp(-200*(x+0.13)**2-40*(y-0.703)**2);
      } else stain+=0.66*exp(-432*x*x-12*(y-1.58)**2);
    }
    if(key==='cuff') stain=0.47+sat((-p[1]-0.58)*12);
    if(key==='gauze') stain=0.36+0.85*exp(-688*(p[0]-0.055)**2-1276*(p[1]-0.013)**2);
    if(key==='towel') stain=sat((0.88-y)*5.8);
    if(key==='label' && Math.abs(sin(y*310))<0.17) stain=0.83;
  }
  if(key==='face'||key==='chin'){
    const [u,v]=p;
    const ix=Math.round(1522-1435*u),iy=Math.round(284-v*1518);
    const k=(ix+iy*1774)*3;
    let blend=0.84*sat((-n[2]-0.13)*1.7)*sat((0.101-abs(u))*44)*sat((0.084-v)*48);
    if(v<-0.056 && v>-0.112 && abs(u)<0.044) blend=0;
    if(v>0 && u>0) blend*=0.18;
    rgb=rgb.map((v,i)=>mix(v,portrait[k+i]*1.19,blend));
  }
  if(key==='eye') {
    const r=Math.hypot(p[0]+0.043,p[1]-0.01);
    rgb=rgb.map(v=>v*(0.51+0.48*sat((r-0.003)*195)-0.24*sat((r-0.008)*221)));
  }
  if(key==='towel'){
    const v=abs(y-0.687-0.016*sin(51*(x+0.205)));
    if(v<0.005||abs(v-0.013)<0.002) rgb=rgb.map((c,i)=>c*[0.23,0.35,0.39][i]);
  }
  if(key==='skin') stain=0.52+0.29*sin(31*y);
  if(key==='tooth') stain=0.26+0.43*sat((abs(p[1]+0.081)-0.009)*110);
  if(key==='blade') stain=0.4-p[1];
  if(tile===2){
    const oxide=sat((0.74-value)*3.6+0.24*f);
    rgb=rgb.map((v,i)=>mix(v,[79,41,26][i],oxide*0.88));
  }
  if(stain>0){
    const t=sat((stain+mottled*0.88-0.52)*1.67);
    rgb=rgb.map((v,i)=>v*mix(1,[0.48,0.22,0.16][i],t)*(1-water*0.56));
  }
  const bump=glass?0.014:tile===0?0.095:0.068;
  return {rgb,metal,rough:rough+(1-value)*32+f*12-water*63,
    dx:bump*(sin(1335*x+1171*z)+fine),dy:bump*(sin(1262*y+638*z)+0.62*fine)};
}
