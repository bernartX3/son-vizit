import { Sculpt,capsule,oval,sat,relief,mix } from './lib/sdf.mjs';

const {abs,sin,cos,exp,PI}=Math;
export const hips=1.115, shoulder=0.67, spread=0.61, width=0.204;
export const pivot=[0,1.969,-0.254];

function trunk(m) {
  const s=new Sculpt();
  const cloth=(f,k=0.035)=>s.add('spine','linen',f,k);
  cloth(oval([0,1.55,0],[0.183,0.331,0.128]));
  cloth(oval([0,1.708,0],[0.218,0.195,0.146]));
  cloth(oval([0,1.278,0],[0.145,0.249,0.111]));
  cloth(oval([0,1.808,0.044],[0.129,0.118,0.11]));
  s.add('hips','linen',oval([0,1.096,0],[0.187,0.173,0.138]),0.042);
  for(const side of [-1,1]){
    cloth(capsule([side*0.048,1.826,0.01],[side*width,hips+shoulder,-0.025],0.091,0.066));
    s.add('arm'+side,'linen',capsule([side*0.192,1.789,-0.025],[side*0.38,1.532,-0.025],0.074,0.056),0.034);
    s.add('hips','linen',oval([side*0.136,1.151,-0.047],[0.048,0.075,0.057]),0.018);
  }
  const folds=(x,y,z)=>{
    const d=abs(y-1.317),a=Math.atan2(x,z);
    const f=sin(a*15+sin(y*12)+y*3)+0.54*sin(a*24-y*6+2*cos(a*3+y*7));
    const spine=z>0?exp(-x*x*1260)*sat((y-1.36)*4)*(0.015+0.011*cos(y*102)):0;
    const arm=abs(x)-width;
    const r=y+arm*0.71, crease=sin(r*93+z*31+sin(50*x))*exp(-110*(r-1.68)**2);
    return spine+(arm>0?0.004*crease:0)+0.0045*f*(0.48+exp(-d*6));
  };
  const fine=relief(s.distance,folds);
  const sculpt={distance:fine,weights:(...args)=>s.weights(...args)};
  m.sculpt(sculpt,[-0.47,0.89,-0.2],[0.47,1.97,0.205],0.005,5250,{blend:0.031,limit:2,
    field:relief(fine,(x,y,z)=>0.0016*sin(159*x+y*33+8*sin(y*9+18*z))*cos(42*y+29*z))});
  const neck=new Sculpt();
  neck.add('spine','skin',capsule([0,1.831,-0.04],[0,1.913,-0.21],0.087,0.064));
  for(const k of [-1,1]) neck.add('head','skin',capsule([0.058*k,1.84,-0.093],[0.069*k,1.933,-0.236],0.023,0.009),0.009);
  m.sculpt(neck,[-0.11,1.725,-0.3],[0.11,2,0.065],0.004,670,{blend:0.05,density:1.35});
}

function tailoring(m) {
  const front=t=>-0.138-0.028*sin(PI*t*0.78)+0.009*cos(t*PI*3);
  m.grid('spine','vest',10,13,(u,v)=>{
    const x=(u-0.5)*(0.062+v*0.148);
    return [x,1.294+v*0.529,front(v)+x*x*1.36];
  },[0.22,0.54]);
  m.ribbon('spine','tie',t=>[-0.027+0.011*t,1.48+t*0.299,front(0.35+t*0.56)-0.011],
    t=>[0.027-0.011*t,1.48+t*0.299,front(0.35+t*0.56)-0.011],7,[0,0,0.012]);
  m.lathe('spine','tie',[0,1.713,-0.165],[[0.014,0],[0.031,0.046],[0.016,0.052]],12);
  for(const s of [-1,1]){
    m.ribbon('spine','shirt',t=>[s*(0.063-0.047*t),1.655+0.139*t,-0.163-0.013*t],
      t=>[s*(0.064+0.037*t),1.643+0.177*t,-0.16+0.043*t],5,[0,0,0.012]);
    const inner=t=>[s*(0.014+t*0.075),1.309+t*0.494,front(t)-0.012];
    const outer=t=>[s*(0.02+t*0.14+0.061*sin(t*PI)),1.31+t*0.47,front(t)+0.044*t];
    m.ribbon('spine','lapel',inner,outer,14,[0,0,0.011]);
    m.ribbon('spine','lapel',t=>[s*(0.116-0.054*t),1.692+0.182*t,-0.146+0.032*t],
      t=>[s*(0.171-0.069*t),1.745+0.123*t,-0.143+0.164*t],6,[0,0.002,0.012]);
    m.tube('spine','seam',Array.from({length:13},(_,i)=>inner(i/12)),0.0028,5);
  }
  m.grid('spine','sash',44,6,(u,v)=>{
    const a=u*PI*2,r=0.004*cos(v*10+0.9*sin(4*a))+0.004*sin(3*a+v);
    return [(0.171+r)*sin(a),1.282+v*0.058+0.014*sin(a+0.23),-(0.148+r)*cos(a)];
  },[1,0.059],{loop:true});
  m.ribbon('spine','sash',t=>[-0.07+0.011*sin(t*8),1.33-t*0.325,-0.158-0.086*t],
    t=>[-0.014+0.018*sin(6*t),1.31-t*0.278,-0.157-0.087*t],10,[0,0,0.008]);
}

function skirt(m) {
  for(const s of [-1,1]){
    const hem='hem'+s;
    const point=(u,v,pad=0)=>{
      const a=u*PI, b=0.033+0.251*v+0.047*sin(3.4*v);
      const theta=a+(1-u)*b;
      const tear=0.046*sin(15*a+s)+0.033*cos(33*a)+0.115*abs(sin(5*a+0.67*s))**18;
      const y=1.302-v*1.073+tear*v**8;
      const fold=sin(8*a+2*v+s)+0.62*sin(16*a-1.67*v+sin(6*a))+0.44*cos(25*a+v*4);
      const r=pad+(0.007+v*0.012)*fold+0.026*sin(v*PI)+0.024*exp(-((v-0.233)**2)*30);
      return [s*(0.146+0.096*v+0.024*sin(4*v)+r)*sin(theta),
        y,-(0.123+0.115*v+0.039*sin(3*v)+r)*cos(theta)+v*0.032];
    };
    const weights=([x,y,z])=>{
      const a=sat((1.28-y)/0.19);
      const t=sat((1.104-y)*5.9);
      const q=sat((0.692-y)*5.42);
      if (y>1.09) return [['hips',a],['spine',1-a]];
      return q>0?[[hem,1-q],['tail'+s,q]]:[['hips',1-t],[hem,t]];
    };
    const opts={weights};
    m.grid(hem,'skirt',58,21,pointSafe,[0.715,1.08],opts);
    function pointSafe(u,v){return point(u,v);}
    for(const a of [0,1])
      m.grid(hem,'lapel',2,21,(u,v)=>point(a,v,-u*0.009),[0.011,1],opts);
    m.grid(hem,'wet',58,1,(u,v)=>point(u,1,-v*0.008),[0.715,0.009],opts);
    m.grid(hem,'pocket',7,5,(u,v)=>point(0.184+u*0.202,0.144+v*0.17,0.013+0.007*(1-v)),[0.135,0.17],opts);
    m.tube(hem,'lapel',Array.from({length:10},(_,j)=>point(0.184+j*0.0224,0.144,0.019)),0.006,6,opts);
    if(s===1) for(let j=0;j<6;j++){
      const p=point(0.045,0.064+j*0.098,0.005);
      m.lathe(hem,'button',[0,0,0],[[0.012,0],[0.011,0.006],[0.004,0.007],[0.001,0.005]],9,
        {transform:([x,y,z])=>[x+p[0],z+p[1],p[2]-y],weights:()=>weights(p)});
    }
  }
}

function scope(m) {
  m.tube('spine','rubber',[[-0.107,1.506,-0.193],[-0.134,1.529,-0.189],[-0.147,1.667,-0.179],
    [-0.121,1.818,-0.155],[-0.092,1.886,-0.076],[0,1.908,0.023],[0.115,1.884,-0.068],
    [0.153,1.801,-0.115],[0.174,1.737,-0.139],[0.16,1.624,-0.163],[0.121,1.494,-0.182],
    [0.092,1.468,-0.192]],0.008,9);
  for(const s of [-1,1]){
    m.tube('spine','steel',[[-0.107,1.506,-0.193],[-0.11+0.031*s,1.478,-0.19],
      [-0.11+0.045*s,1.382,-0.177],[-0.104+0.032*s,1.361,-0.178],[-0.104+0.018*s,1.373,-0.184]],0.004,6);
    m.tube('spine','rubber',[[-0.104+0.023*s,1.367,-0.181],[-0.104+0.014*s,1.383,-0.19]],0.008,6);
  }
  const transform=([x,y,z])=>[x+0.087,1.458+z,-0.192-y];
  m.lathe('spine','steel',[0,0,0],[[0.009,-0.013],[0.029,0],[0.031,0.009],[0.026,0.012],[0.022,0.009]],20,{transform});
  m.lathe('spine','rubber',[0,0,0],[[0.024,0.008],[0.001,0.009]],20,{transform});
}

export function coat(m){
  trunk(m);
  tailoring(m);
  skirt(m);
  scope(m);
}
