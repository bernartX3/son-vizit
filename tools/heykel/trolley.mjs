import { Model } from './lib/mesh.mjs';
import { Sculpt,box } from './lib/sdf.mjs';

const {sin,cos,PI}=Math;
const frame='frame';
function metalwork(m) {
  let i=0;
  for(const x of [-0.244,0.244]){
    for(const z of [-0.205,0.205]){
      const wheel=m.bone(i?'wheel'+i:'caster',frame,[x,0.074,z]);
      i++;
      const transform=([u,v,w])=>[x+v,0.074-u,z+w];
      m.lathe(wheel,'rubber',[0,0,0],[[0.05,-0.014],[0.069,-0.014],[0.074,0],[0.069,0.014],[0.05,0.014]],16,{transform});
      for(const s of [-1,1]){
        m.lathe(wheel,'rust',[0,0,0],[[0.054,0.012*s],[0.044,0.008*s],[0.021,0.008*s],[0.014,0.018*s],[0.001,0.018*s]],12,{transform});
        for(let j=0;j<5;j++){
          const a=j*PI*0.4;
          const x0=0.031*sin(a),z0=0.031*cos(a);
          m.tube(wheel,'steel',[[x0,s*0.007,z0],[x0,s*0.012,z0],[x0,s*0.014,z0]],[0.004,0.004,0.0005],5,{transform});
        }
        m.tube(frame,'steel',[[x+0.026*s,0.074,z],[x+0.023*s,0.144,z+0.022],[x,0.168,z]],0.009,6);
      }
      m.tube(frame,'steel',[[x-0.036,0.074,z],[x+0.036,0.074,z]],0.011,6);
      for(const s of [-1,1]){
        m.tube(frame,'rust',[[x+0.029*s,0.074,z],[x+0.037*s,0.074,z],[x+0.039*s,0.074,z]],
          [0.016,0.016,0.001],6);
      }
      m.lathe(frame,'rust',[x,0.159,z],[[0.02,0],[0.023,0.011],[0.021,0.042],[0.018,0.054]],9);
    }
    m.tube(frame,'paint',[[x,0.179,-0.205],[x,0.95,-0.205],[x,0.988,-0.201],
      [x,1.004,-0.182],[x,1.005,0.136],[x,1.019,0.198],[x,1.056,0.268],[x,1.056,0.32]],0.015,10);
    m.tube(frame,'paint',[[x,0.18,0.205],[x,1.021,0.205]],0.015,10);
    for(const y of [0.221,0.56,0.91]) for(const z of [-0.205,0.205])
      m.tube(frame,'rust',[[x,y-0.021,z],[x,y+0.021,z]],0.019,7);
  }
  m.tube(frame,'steel',[[-0.259,1.056,0.32],[0.259,1.056,0.32]],0.015,10);
  for(const s of [-1,1]) m.tube(frame,'rubber',[[0.234*s,1.056,0.32],[0.096*s,1.056,0.32]],0.02,12);
  for(const y of [0.221,0.56,0.91]){
    m.bar(frame,'paint',[0,y,0],[0.493,0.019,0.418]);
    for(const s of [-1,1]){
      m.bar(frame,'paint',[0,y+0.012,0.211*s],[0.488,0.044,0.009]);
      m.bar(frame,'paint',[0.243*s,y+0.012,0],[0.009,0.044,0.419]);
      m.tube(frame,'steel',[[-0.24,y+0.036,0.213*s],[0.24,y+0.036,0.213*s]],0.0045,6);
    }
  }
  m.bar(frame,'paint',[0,0.833,0],[0.447,0.125,0.397]);
  m.bar(frame,'drawer',[0,0.831,-0.211],[0.436,0.11,0.032]);
  m.bar(frame,'rust',[0,0.85,-0.229],[0.152,0.041,0.006]);
  m.bar(frame,'paper',[0,0.85,-0.233],[0.136,0.029,0.004]);
  m.tube(frame,'steel',[[-0.091,0.809,-0.222],[-0.091,0.809,-0.25],[-0.079,0.809,-0.263],
    [0.079,0.809,-0.263],[0.091,0.809,-0.25],[0.091,0.809,-0.222]],0.008,9);
}

function flask(m,x,y,z,r,h,j) {
  const base=[x,y,z];
  const profile=[[0.83,0],[1,0.046],[1,0.59],[0.94,0.67],[0.55,0.73],[0.46,0.77],
    [0.46,0.884],[0.55,0.902],[0.54,0.956],[0.27,0.957]];
  m.lathe(frame,j===2?'green':'amber',base,profile.map(([a,b])=>[a*r,b*h]),14);
  m.lathe(frame,j===2?'green':'amber',[x,y,z],[[0.982*r,0.645*h],[0.978*r,0.666*h],[0.92*r,0.674*h]],14);
  m.lathe(frame,j%2?'belt':'cork',base,[[r*0.413,0.925*h],[r*0.454,h*1.024],[0.001,h*1.024]],10);
  m.grid(frame,'label',10,3,(u,v)=>{
    const a=(u-0.5)*3.98+sin(7*j)*0.67;
    return [x+sin(a)*(r+0.001),y+h*(0.152+0.35*v+0.041*u),z-cos(a)*(r+0.001)];
  },[r*4,0.36*h],{density:1.65});
  for(const v of [0.178,0.473]){
    m.grid(frame,'ink',12,1,(u,t)=>{
      const a=(u-0.5)*3.92+sin(7*j)*0.67;
      return [x+sin(a)*(r+0.002),y+h*(v+0.016*t+0.041*u),z-cos(a)*(r+0.002)];
    },[r*4,0.004]);
  }
}

function instruments(m) {
  const s=new Sculpt();
  s.add(frame,'steel',box([0,0.029,0],[0.104,0.029,0.144],0.02));
  s.add(frame,'steel',box([0,0.048,0],[0.096,0.039,0.136],0.017),0.002,true);
  const transform=([x,y,z])=>[0.107+x*cos(0.14)+z*sin(0.14),0.922+y,-0.01+z*cos(0.14)-x*sin(0.14)];
  m.sculpt(s,[-0.115,-0.01,-0.155],[0.115,0.07,0.155],0.003,610,{transform,density:1.35});
  m.tube(frame,'rust',[[0.041,0.939,-0.125],[0.061,0.946,-0.055],[0.107,0.966,0.073],
    [0.111,0.976,0.09],[0.127,1.003,0.146],[0.126,1.007,0.152]],[0.001,0.007,0.005,0.01,0.01,0.002],8);
  for(let j=0;j<2;j++) for(const k of [-1,1]){
    const x=0.074+j*0.081;
    m.tube(frame,j?'steel':'rust',[[x+k*0.012,0.94,-0.108],[x-k*0.004,0.951,0.018],
      [x-k*0.021,0.986,0.124],[x-k*0.018,0.995,0.14]],0.0048,6);
    if(j===1){
      m.tube(frame,'steel',[[x-k*0.018,0.995,0.14],[x,1.021,0.172],[x,1.027,0.187]],0.005,6);
      continue;
    }
    const path=Array.from({length:13},(_,i)=>[x-k*0.019+0.015*cos(i*PI/6),
      1.002+0.009*sin(i*PI/6),0.151+0.022*sin(i*PI/6)]);
    m.tube(frame,'steel',path,0.0035,6);
  }
}

function linens(m) {
  const path=[[0.095,0.927],[0.17,0.939],[0.211,0.961],[0.232,0.949],[0.265,0.898],
    [0.285,0.815],[0.269,0.761],[0.255,0.721],[0.253,0.683],[0.254,0.634]];
  m.grid(frame,'towel',24,path.length-1,(u,v,i,j)=>{
    const [z,y]=path[j],f=sin(22*u+v*1.4+0.66*sin(9*u))+0.49*sin(u*39+sin(v*6))+0.24*cos(58*u+v*3);
    return [-0.201+0.158*u+0.023*sin(v*4),y+0.033*v*v*sin(u*8.3+0.36)+0.012*f*(1-v),
      -z-0.013*f*v-0.015*v*v*sin(7*u+v)];
  },[0.21,0.41],{density:1.56});
  for(let j=0;j<5;j++){
    const a=0.14*sin(j*3.47+1),base=0.231+j*0.035;
    const transform=([x,y,z])=>[x*cos(a)+z*sin(a)-0.023+sin(j*2)*0.02,y+base,z*cos(a)-x*sin(a)];
    m.bar(frame,'paper',[0,0.016,0],[0.321,0.028,0.241],{transform});
    m.bar(frame,j%2?'file':'folder',[0,0.033,0],[0.341,0.005,0.25],{transform});
    m.bar(frame,j%2?'file':'folder',[0,0.016,-0.123],[0.341,0.033,0.006],{transform});
    m.bar(frame,'label',[0.037*j-0.1,0.017,-0.127],[0.072,0.021,0.002],{transform});
    m.bar(frame,'seam',[0,0.031,-0.127],[0.335,0.003,0.002],{transform});
    if(j===4) {
      m.bar(frame,'label',[0.008,0.037,0],[0.218,0.002,0.151],{transform});
      m.bar(frame,'rust',[-0.122,0.038,-0.055],[0.018,0.009,0.088],{transform});
    }
    m.bar(frame,'belt',[0.067,0.018,0.126],[0.014,0.041,0.004],{transform});
    m.bar(frame,'belt',[0.067,0.018,-0.129],[0.014,0.041,0.004],{transform});
    m.bar(frame,'belt',[0.067,0.039,0],[0.014,0.003,0.259],{transform});
  }
}

export function trolley(){
  const m=new Model();
  m.bone(frame,null,[0,0,0]);
  metalwork(m);
  flask(m,-0.154,0.92,0.089,0.057,0.237,0);
  flask(m,-0.055,0.92,0.003,0.038,0.164,1);
  flask(m,-0.149,0.92,-0.061,0.043,0.185,2);
  flask(m,0.132,0.57,-0.043,0.053,0.164,3);
  flask(m,0.027,0.57,-0.079,0.041,0.132,4);
  flask(m,-0.098,0.57,0.053,0.047,0.18,5);
  instruments(m);
  linens(m);
  return m;
}
