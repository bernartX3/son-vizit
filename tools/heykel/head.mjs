import { Sculpt,oval,capsule,box,relief,sweep,sat } from './lib/sdf.mjs';
import { turn } from './lib/mesh.mjs';

const {sin,cos,abs,exp}=Math;

function skull(m,transform) {
  const s=new Sculpt();
  const bone='head';
  const skin=(f,k=0.008)=>s.add(bone,'face',f,k);
  skin(oval([0,0.052,0.018],[0.105,0.117,0.122]));
  skin(oval([0,0.005,-0.036],[0.09,0.085,0.079]),0.023);
  skin(oval([0,-0.051,-0.084],[0.055,0.036,0.046]),0.01);
  for(const k of [-1,1]){
    skin(capsule([k*0.076,-0.017,-0.064],[k*0.044,-0.026,-0.102],0.025,0.013));
    skin(capsule([k*0.086,-0.006,-0.038],[k*0.061,-0.09,-0.07],0.015,0.01));
    skin(capsule([k*0.029,-0.033,-0.114],[k*0.047,-0.073,-0.103],0.009,0.006),0.003);
    skin(capsule([k*0.014,0.031,-0.108],[k*0.066,0.042,-0.08],0.015,0.016));
    skin(oval([k*0.102,-0.018,0.001],[0.018,0.038,0.024]),0.003);
    s.add(bone,'socket',oval([k*0.118,-0.015,-0.016],[0.012,0.024,0.016]),0.004,true);
    s.add(bone,'socket',oval([k*0.042,0.009,-0.106],[0.03,0.0235,0.031]),0.006,true);
  }
  for(const k of [-1,1]) {
    skin(capsule([k*0.107,0.002,-0.013],[k*0.111,-0.024,-0.006],0.004,0.006),0.001);
    skin(capsule([k*0.103,-0.026,-0.017],[k*0.111,-0.032,-0.006],0.005,0.007),0.002);
  }
  skin(capsule([0,0.026,-0.101],[0,-0.033,-0.135],0.011,0.016));
  for(const k of [-1,1]){
    skin(oval([k*0.014,-0.034,-0.123],[0.012,0.011,0.016]),0.004);
    s.add(bone,'socket',oval([k*0.013,-0.041,-0.136],[0.006,0.006,0.01]),0.002,true);
  }
  s.add(bone,'gum',oval([0,-0.091,-0.117],[0.053,0.024,0.068]),0.003,true);
  s.add(bone,'mouth',oval([0,-0.082,-0.058],[0.057,0.041,0.034]),0.006);
  const fine=relief(s.distance,(x,y,z)=>0.00065*sin(445*y+24*sin(x*17)+z*79)*sin(x*103+z*41)
    +0.00048*sin(380*x+y*70+sin(z*81))*sat(-z*10));
  m.sculpt(s,[-0.13,-0.14,-0.16],[0.13,0.18,0.15],0.002,4850,{transform,density:2.65,field:fine,cavity:0.005});
  const eye=new Sculpt();
  eye.add(bone,'eye',oval([-0.042,0.009,-0.094],[0.018,0.015,0.017]));
  for(const k of [-1,1]){
    const path=[];
    for(let i=0;i<=6;i++) {
      const a=i*Math.PI/6;
      path.push([-0.042+0.019*cos(a),0.009+k*0.008*sin(a)+0.002*cos(a),-0.096-0.006*sin(a)-0.004*cos(a)]);
    }
    eye.add(bone,'lid',sweep(path,0.0044));
  }
  m.sculpt(eye,[-0.07,-0.02,-0.12],[-0.012,0.033,-0.066],0.00125,760,{transform,density:4});
}

function mouth(m,transform) {
  const s=new Sculpt();
  s.add('jaw','chin',oval([0,-0.124,-0.09],[0.046,0.027,0.042]));
  for(const k of [-1,1]){
    s.add('jaw','chin',capsule([0.038*k,-0.122,-0.082],[0.063*k,-0.102,-0.018],0.021,0.014),0.009);
    s.add('jaw','chin',capsule([0.063*k,-0.102,-0.018],[0.077*k,-0.031,-0.011],0.016,0.012),0.008);
  }
  s.add('jaw','gum',oval([0,-0.102,-0.094],[0.046,0.016,0.032]),0.003);
  s.add('jaw','mouth',oval([0,-0.097,-0.053],[0.043,0.02,0.046]),0.004);
  m.sculpt(s,[-0.1,-0.162,-0.15],[0.1,0,0.02],0.002,1100,{transform,density:2.3});
  for(const lower of [false,true]) for(let i=-5;i<=5;i++) {
    if(i===4 && lower) continue;
    const a=i*0.254+(lower?0.07:0);
    const h=(lower?0.017:0.021)+0.0028*sin(3.7*i+Number(lower))+(abs(i)===3?0.002:0);
    const r=0.00585-0.0011*abs(sin(i));
    const y=lower?-0.102:-0.061;
    const z=(lower?-0.097:-0.099)-0.026*cos(a);
    const tooth=[[0.002,0],[r*0.91,h*0.31],[r,h*0.77],[r*0.74,h],[0.0002,h]];
    m.lathe(lower?'jaw':'head','tooth',[0.043*sin(a)+0.0008*cos(7*i),y,z+0.0018*cos(4*i)],
      lower?tooth:tooth.map(([w,v])=>[w,-v]).reverse(),7,{transform,density:3.7});
  }
}

function gauze(m,transform) {
  for(let j=0;j<4;j++){
    m.grid('head','gauze',64,6,(u,v)=>{
      const a=u*Math.PI*2;
      const y=0.018+0.012*sat(-sin(a)*5)+0.009*j+0.038*(v-0.5)-0.068*sin(a)+0.004*sin(3*a+j)+0.0016*sin(19*a+j);
      const r=0.003*j+0.0017*sin(5*v+2*a)+0.001*sin(13*v+a*8)+0.003*(1-v)**6;
      const taper=1-4.7*Math.max(0,y-0.077);
      return [(0.107*taper+r)*sin(a),y,0.012-(0.133*taper+r)*cos(a)-0.014*exp(-22*sin(a)**2)];
    },[0.76,0.047],{transform,loop:true,density:1.65});
  }
  for(let j=0;j<3;j++){
    m.grid('head','gauze',6,15,(u,v)=>[
      0.079+0.009*j+0.009*sin(v*4+j)+0.019*(u-0.5),
      -0.014-v*(0.222-j*0.044+0.016*sin(u*23+j)),
      -0.082-0.009*j-0.04*sin(v*2)+0.008*sin(v*8+u*4)
    ],[0.022,0.2],{transform,density:1.6});
  }
  for(let j=0;j<9;j++){
    const at=t=>[0.098+0.009*sin(4*t+j*0.83)+0.002*j,
      -0.067-t*(0.105+0.011*j),-0.1-0.004*j-0.026*sin(2*t)+0.004*cos(12*t+j)];
    m.grid('head','gauze',1,10,(u,v)=>{
      const p=at(v);
      p[0]+=u*0.0021;
      return p;
    },[0.003,0.18],{transform});
  }
  for(const side of [-1,1]) for(let j=0;j<19;j++){
    const z=-0.043+j*0.008;
    const len=0.041+0.005*j+0.019*sin(1.73*j);
    m.grid('head',j%3?'ash':'hair',1,12,(u,v)=>{
      const a=v*5+j*1.84;
      const radius=0.11+0.009*sin(v*4)+0.005*cos(a)-0.17*z-0.011*v;
      return [side*(radius+0.003*sin(11*v+j)),0.094-v*len+0.006*cos(j),
        z+0.025*v+0.009*sin(a)+u*(0.004-0.003*v)];
    },[0.004,len],{transform,density:0.85});
  }
  m.grid('head','belt',52,4,(u,v)=>{
    const a=u*Math.PI*2;
    const r=0.119-0.008*v+0.001*cos(v*Math.PI*2);
    return [r*sin(a),0.082+v*0.036-0.008*sin(a),0.014-(r+0.041)*cos(a)];
  },[0.83,0.035],{transform,loop:true,density:1.6});
  m.bar('head','steel',[0.018,0.112,-0.147],[0.019,0.046,0.018],{transform});
  const disc=([x,y,z])=>transform([x+0.018,z+0.129,-y-0.16]);
  for(const k of [-1,1]) {
    m.lathe('head','steel',[k*0.055,-0.018,-0.033],[[0.005,0],[0.005,0.004],[0.001,0.006]],8,{transform:disc});
  }
  m.lathe('head','steel',[0,0,0],[[0.008,0],[0.008,0.003],[0.056,0.006],[0.059,0.012],
    [0.057,0.016],[0.053,0.015],[0.051,0.011]],40,{transform:disc,density:2});
}

export function head(m,p) {
  const transform=turn(0,p);
  m.bone('jaw','head',[0,-0.038,0]);
  skull(m,transform);
  mouth(m,transform);
  gauze(m,transform);
}
