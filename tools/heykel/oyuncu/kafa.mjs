// Baş: yüz çizimdeki işaret noktalarına oturur, böylece önden yansıtılan renk yerini bulur.
import { Sculpt,capsule,oval,relief,sat,soft,sweep } from '../lib/sdf.mjs';

const { abs,sin,cos,max,min,sqrt,atan2,PI,hypot }=Math;
const step=(a,b,x)=>{ const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
const golden=2.399963;

/** Çizim satırlarından metreye: yüzün bütün ölçüleri tek yerde. */
export function landmarks(person) {
  const { face:f,scale:s }=person;
  return {
    x:-f.cx*s, dx:f.dx*s, half:f.half*s, earX:f.earX*s,
    eye:person.y(f.eye), brow:person.y(f.brow), nose:person.y(f.nose), mouth:person.y(f.mouth),
    chin:person.y(f.chin), ear:person.y(f.ear), crown:person.y(f.crown),
    front:-f.fore*s, tip:-f.tip*s, lip:-f.lip*s, chinZ:-f.chinZ*s, earZ:-f.earZ*s, back:-f.back*s,
  };
}

function cranium(o,grow=0) {
  const y=o.brow+0.016;
  return oval([o.x,y,(o.front+o.back)/2+0.005],[o.half*1.09+grow,o.crown-y+grow,(o.back-o.front)/2-0.001+grow]);
}

function face(m,person,o) {
  const s=new Sculpt(), woman=person.hair==='bun', heavy=person.name==='bekci';
  const { x,dx,half,eye,brow,nose,mouth,chin,ear,front,tip,lip,chinZ,earZ,earX }=o;
  const at=(a,y,z)=>[x+a,y,z];
  const skin=(field,k=0.01)=>s.add('head','face',field,k);
  skin(cranium(o));
  skin(oval(at(0,(eye+mouth)/2+0.003,front+0.055),[half*(heavy?0.95:0.89),(brow-chin)*0.49,0.056]),0.02);
  skin(oval(at(0,mouth-0.004,(earZ+chinZ)/2),[half*(woman?0.58:0.68),0.03,(earZ-chinZ)*0.48]),0.02);
  skin(oval(at(0,mouth+0.002,lip+0.032),[0.031,0.023,0.028]),0.014);
  for(const k of [-1,1]) {
    const jaw=[k*half*(woman?0.56:heavy?0.76:0.66),mouth-0.004,earZ-0.032];
    skin(capsule(at(k*half*0.84,ear-0.012,earZ-0.01),at(...jaw),0.013,0.014),0.02);
    skin(capsule(at(...jaw),at(k*0.012,chin+0.015,chinZ+0.018),0.014,0.0145),0.02);
    skin(capsule(at(k*half*0.8,eye-0.017,front+0.052),at(k*dx*1.08,(eye+nose)/2-0.001,front+0.023),0.0145,0.0125),0.02);
    skin(capsule(at(k*0.009,brow-0.004,front+0.0085),at(k*dx*1.5,brow-0.003,front+0.027),woman?0.0065:0.0085,0.008),0.012);
  }
  skin(oval(at(0,chin+0.013,chinZ+0.0155),[woman?0.015:0.019,0.0135,0.0155]),0.012);
  if(heavy) skin(oval(at(0,chin+0.002,(earZ+chinZ)/2-0.01),[half*0.62,0.022,0.042]),0.02);
  // Göz çukuru, göz kapakları.
  for(const k of [-1,1]) s.add('head','face',oval(at(k*dx,eye+0.001,front+0.0005),[0.0185,0.0115,0.0145]),0.012,true);
  const ball=k=>at(k*dx,eye,front+0.0175);
  for(const k of [-1,1]) {
    const c=ball(k);
    for(const [lift,r] of [[0.0052,0.0031],[-0.0047,0.0026]]) {
      const path=Array.from({length:9},(_,i)=>{
        const a=i/8*PI, px=0.0148*cos(a), py=lift*sin(a)+k*px*0.06;
        return [c[0]+px,c[1]+py,c[2]-sqrt(max(0,0.0138**2-px*px*0.72-py*py)),r];
      });
      s.add('head','lid',sweep(path,r),0.004);
    }
  }
  skin(capsule(at(0,brow-0.007,front+0.005),at(0,nose+0.009,tip+0.0115),0.0072,woman?0.0082:0.0098),0.009);
  skin(oval(at(0,nose+0.006,tip+(woman?0.0098:0.0115)),woman?[0.0093,0.0082,0.0098]:[0.0115,0.0095,0.0115]),0.004);
  for(const k of [-1,1]) {
    skin(oval(at(k*(woman?0.0098:0.0128),nose+0.0045,tip+0.0215),[0.0068,0.0072,0.0105]),0.004);
    s.add('head','nostril',oval(at(k*0.0064,nose-0.0042,tip+0.0185),[0.0031,0.0034,0.0052]),0.001,true);
  }
  const wide=woman?0.0235:0.0255;
  const lips=(y,r,z)=>sweep(Array.from({length:7},(_,i)=>{
    const t=i/3-1;
    return [x+t*wide,mouth+y*(1-t*t*0.8)+(woman?0.0004:-0.0012*t*t),lip+z+0.0125*t*t,r*(1-0.62*t*t)+0.0008];
  }),r);
  s.add('head','lip',lips(0.0042,0.0048,0.0062),0.003);
  s.add('head','lip',lips(-0.0052,0.0062,0.0066),0.003);
  s.add('head','mouth',lips(-0.0002,0.0009,0.0007),0.0014,true);
  // Kulak: dışa dönük ince kepçe, kıvrım ve çukur.
  for(const k of [-1,1]) {
    const c=at(k*(earX-0.0095),ear,earZ);
    skin(capsule([c[0]-k*0.012,ear+0.004,earZ-0.007],[c[0]-k*0.01,ear-0.012,earZ-0.008],0.011,0.01),0.004);
    skin(oval([c[0],ear+0.002,earZ+0.003],[0.0075,0.0285,0.0165]),0.003);
    const rim=Array.from({length:12},(_,i)=>{
      const a=-0.75+i/11*4.35;
      return [c[0]+k*(0.0045+0.003*sin(a*0.7)),ear+0.003+0.0265*cos(a)-0.003*sin(a),earZ+0.004+0.0145*sin(a),0.0031];
    });
    skin(sweep(rim,0.0031),0.002);
    s.add('head','ear',oval([c[0]+k*0.0072,ear-0.001,earZ+0.0005],[0.0052,0.015,0.0085]),0.003,true);
  }
  neck(s,person,o,woman);
  const base=person.trunk.at(-1)[0]-0.05;
  const fine=relief((a,y,z,hit)=>max(s.distance(a,y,z,hit),base-y),(a,y,z)=>
    0.00012*sin(a*930+3*sin(y*410))*sin(y*880+2*sin(z*390)+z*510)
    +(heavy?0.0007:0.0002)*sin(y*330+18*a*a*90)*step(front+0.04,front,z)*step(brow,brow+0.012,y));
  const pivot=o.chin;
  const weights=([,y])=>{
    const t=step(pivot-0.075,pivot+0.012,y);
    return [['head',t],['spine',1-t]];
  };
  m.sculpt({distance:(a,y,z)=>max(s.distance(a,y,z),base-y)},[x-0.12,base-0.01,o.tip-0.02],[x+0.12,o.crown+0.02,o.back+0.05],
    0.0021,person.hair==='cap'?3000:3100,{mat:'face',weights,field:fine,density:1.95,cavity:0.004});
  for(const k of [-1,1]) {
    const c=ball(k);
    m.lathe('head','eye',[0,0,0],[[0.0128,0.0005],[0.0115,0.006],[0.0085,0.0099],[0.0045,0.01235],[0.0002,0.0131]],12,
      {transform:([a,y,z])=>[c[0]+a,c[1]+z,c[2]-y],density:3.4,occlusion:0.82});
  }
}

function neck(s,person,o,woman) {
  const { x,mouth,chin,front,back }=o, top=person.trunk.at(-1)[0];
  const r=woman?0.0445:person.name==='bekci'?0.062:0.0535, high=[x*0.8,mouth+0.006,(front+back)/2+0.026];
  s.add('head','face',capsule(high,[0,top-0.06,0.012],r-0.002,r+0.004),0.016);
  for(const k of [-1,1])
    s.add('head','face',capsule([x+k*o.half*0.82,mouth+0.012,o.earZ+0.014],[k*0.014,top-0.045,-r+0.014],0.0085,0.0075),0.014);
  if(!woman) s.add('head','face',oval([x*0.5,(chin+top)/2-0.012,-r+0.0125],[0.009,0.014,0.0095]),0.014);
}

const noise=(i,k)=>{ const v=sin(i*127.1+k*311.7)*43758.5453; return v-Math.floor(v); };

/** Alın çizgisi: önde yüksek, şakakta iner, kulağın ardında enseye varır. */
function hairline(o,{ peak,temple,nape },x,z) {
  const t=step(o.front+0.015,o.earZ-0.012,z), back=step(o.earZ-0.004,o.earZ+0.03,z);
  const side=step(o.half*0.35,o.half*0.95,abs(x-o.x));
  return (peak-side*0.012)*(1-t)+(temple*(1-back)+nape*back)*t;
}

function shell(o,grow,line) {
  const bulk=cranium(o,grow);
  return (x,y,z)=>{
    // Kafatası oval, ense aşağı uzar: saç kulak hizasından aşağı boyna doğru iner.
    const d=y<o.brow&&z>o.earZ?soft(bulk(x,y,z),capsule([o.x,o.brow,o.back-0.052],[o.x*0.9,line.nape+0.012,o.back-0.055],0.05+grow,0.045+grow)(x,y,z),0.03):bulk(x,y,z);
    const over=y-hairline(o,line,x,z);
    return max((d+grow*0.85*(1-step(0,0.024,over)))*0.5,-over*0.4);
  };
}

function wavy(m,person,o) {
  const line={peak:o.brow+0.043,temple:o.ear-0.004,nape:o.mouth-0.006};
  const s=new Sculpt(), cz=(o.front+o.back)/2;
  s.add('head','hair',shell(o,0.007,line));
  for(let i=0;i<64;i++) {
    // Ayrım solda. Tutamlar ayrımdan dışa ve geriye savrulur.
    const a=i*golden, spread=sqrt((i+0.5)/64), path=[];
    const lift=0.0085+0.004*noise(i,1), start=spread*1.12;
    for(let j=0;j<=6;j++) {
      const t=j/6, q=start+t*(0.55+0.2*noise(i,2)), turnBy=a+0.42*sin(t*5+i)*0.5+t*0.35*cos(a);
      const dir=[sin(turnBy)*sin(q),cos(q),-cos(turnBy)*sin(q)];
      const wave=0.0022*sin(t*8+i*1.7);
      const p=[o.x+dir[0]*(o.half*1.09+lift+wave),o.brow+0.016+dir[1]*(o.crown-o.brow-0.016+lift+wave),cz+0.005+dir[2]*((o.back-o.front)/2+lift+wave)];
      if(p[1]<hairline(o,line,p[0],p[2])+0.004) break;
      path.push([...p,(0.0088-0.0052*t)*(0.8+0.4*noise(i,3))]);
    }
    if(path.length>2) s.add('head','hair',sweep(path,0.006),0.0025);
  }
  // Alna düşen iki tutam.
  for(const [a,b,k] of [[0.012,-0.006,1],[-0.018,-0.034,-1]])
    s.add('head','hair',sweep([[o.x+a,o.crown-0.006,o.front+0.026,0.0095],[o.x+a+0.002,o.brow+0.06,o.front-0.003,0.0085],[o.x+(a+b)/2,o.brow+0.046,o.front-0.0045,0.006],[o.x+b,o.brow+0.036,o.front-0.001+0.003*k,0.0022]],0.006),0.002);
  finish(m,person,o,s,2300,(x,y,z)=>0.0011*sin(atan2(x-o.x,-(z-cz))*46+y*150+6*sin(y*60+z*40)));
}

function curly(m,person,o) {
  const line={peak:o.brow+0.038,temple:o.ear-0.004,nape:o.chin+0.008};
  const s=new Sculpt(), cz=(o.front+o.back)/2, cy=o.brow+0.016;
  s.add('head','hair',shell(o,0.013,line));
  const count=170, blobs=[];
  for(let i=0;i<count;i++) {
    const h=1-1.62*(i+0.5)/count, q=i*golden, w=sqrt(max(0,1-h*h)), grow=0.012+0.011*noise(i,1);
    const p=[o.x+sin(q)*w*(o.half*1.09+grow),cy+h*(o.crown-cy+grow),cz+0.005-cos(q)*w*((o.back-o.front)/2+grow)];
    if(p[1]<hairline(o,line,p[0],p[2])+0.002) continue;
    const r=0.0085+0.0065*noise(i,2);
    blobs.push([...p,noise(i,4)*6]);
    s.add('head','hair',oval(p,[r*(0.85+0.4*noise(i,5)),r,r*(0.85+0.4*noise(i,6))]),0.0035);
    if(i%2) continue;
    // Yığından kaçan ince bukleler dış çizgiyi bozar.
    const out=0.006+0.006*noise(i,7), n=[sin(q)*w,h,-cos(q)*w], t=noise(i,8)*6, small=0.0048+0.002*noise(i,9);
    s.add('head','hair',oval([p[0]+n[0]*out+0.006*sin(t),p[1]+n[1]*out+0.006*cos(t),p[2]+n[2]*out],[small,small*1.2,small]),0.003);
  }
  // Bukle: her yumrunun üstünde kendi içine dönen ince teller.
  finish(m,person,o,s,2900,(x,y,z)=>{
    let best=1, b=blobs[0];
    for(const c of blobs) {
      const d=(x-c[0])**2+(y-c[1])**2+(z-c[2])**2;
      if(d<best) { best=d; b=c; }
    }
    // Yumrunun dışa bakan yüzünde sarmal: açı bükülerek yarıçapa eklenir.
    const side=abs(x-o.x)>0.045, u=side?z-b[2]:x-b[0], v=y-b[1];
    return 0.0019*sin(atan2(u,v)+hypot(u,v)*980+b[3])+0.0006*sin(1500*x+900*y+700*z);
  });
}

function bun(m,person,o) {
  const line={peak:o.brow+0.05,temple:o.ear-0.004,nape:o.mouth-0.004};
  const s=new Sculpt(), cz=(o.front+o.back)/2, px=person.scale;
  const knot=[o.x*0.6,person.y(40),18*px];
  s.add('head','hair',shell(o,0.0095,line));
  // Kulağın üstünden topuza çekilen iki dolgun kanat.
  for(const k of [-1,1])
    s.add('head','hair',sweep([[o.x+k*0.012,o.crown-0.004,o.front+0.034,0.014],[o.x+k*(o.half+0.001),o.brow+0.012,o.front+0.05,0.0155],[o.x+k*(o.half+0.004),o.ear+0.018,o.earZ+0.004,0.015],[knot[0]+k*0.03,knot[1]+0.004,knot[2]-0.024,0.02]],0.015),0.014);
  s.add('head','hair',oval(knot,[0.052,0.052,0.036]),0.004);
  const strands=(x,y,z)=>{
    const near=step(0.075,0.05,hypot(x-knot[0],y-knot[1]))*step(knot[2]-0.03,knot[2]-0.008,z);
    const r=hypot(x-knot[0],y-knot[1]), a=atan2(x-knot[0],y-knot[1]);
    const coil=0.0032*sin(a*2+r*150)+0.0011*sin(a*9+r*330);
    const flow=atan2(x-o.x,y-knot[1])*17+(z-cz)*30*(x<o.x?-1:1);
    return near*coil+(1-near)*(0.0007*sin(flow)+0.0006*sin(flow*3.3+y*40)-0.0035*Math.exp(-((x-o.x)**2)*60000)*step(knot[2]-0.03,o.front,z));
  };
  finish(m,person,o,s,2300,strands);
  for(const [k,z,len,bend] of [[1,-0.012,0.095,1],[-1,-0.01,0.085,-1],[1,0.012,0.06,-1],[-1,0.016,0.066,1]]) {
    const x=o.x+k*(o.half+0.006), y=o.ear+0.012;
    m.tube('head','hair',Array.from({length:8},(_,i)=>{
      const t=i/7;
      return [x+k*(0.009*sin(t*4)*bend+0.005*t),y-len*t,o.earZ-0.022+z+0.008*sin(t*5+k)];
    }),Array.from({length:8},(_,i)=>0.0022-0.0017*i/7),4,{density:0.6});
  }
}

function cap(m,person,o) {
  const line={peak:o.brow+0.06,temple:o.ear-0.002,nape:o.mouth+0.004};
  const s=new Sculpt(), px=person.scale;
  s.add('head','hair',(x,y,z)=>max(shell(o,0.0075,line)(x,y,z),y-o.brow-0.045));
  finish(m,person,o,s,650,(x,y,z)=>0.0012*sin(y*420+8*sin(z*90)+z*200));
  // Kasket: arkaya yatık sekiz dilim, önde sert siper.
  const tilt=0.32, c=[o.x*0.5,person.y(18.5),0.004];
  const local=(x,y,z)=>{
    y-=c[1]; z-=c[2];
    return [x-c[0],y*cos(tilt)+z*sin(tilt),z*cos(tilt)-y*sin(tilt)];
  };
  const crown=oval([0,0.004,0.002],[29*px,0.057,0.124]), band=oval([0,-0.03,-0.006],[0.0905,0.034,0.111]);
  const bodyField=(x,y,z)=>{
    const p=local(x,y,z);
    const d=soft(crown(...p),band(...p),0.012);
    return max(d,-0.042-p[1]);
  };
  const hollow=oval([0,-0.052,-0.004],[0.082,0.05,0.102]);
  const capField=(x,y,z)=>max(bodyField(x,y,z),-hollow(...local(x,y,z)));
  const seams=relief(capField,(x,y,z)=>{
    const p=local(x,y,z), a=atan2(p[0],-p[2]);
    return -0.0024*max(0,1-abs(sin(a*4))*p[1]*0-abs(sin(a*4))*9)*step(-0.01,0.012,p[1])+0.0016*sin(a*11+p[1]*70)*step(0.03,-0.02,p[1]);
  });
  const hat=()=>[['head',1]];
  m.sculpt({distance:seams},[c[0]-0.13,c[1]-0.1,-0.15],[c[0]+0.13,c[1]+0.09,0.16],0.0036,1500,{mat:'hat',weights:hat,field:seams,density:1.1});
  const brim=(x,y,z)=>{
    const p=local(x,y,z), r=hypot(p[0]/0.083,(p[2]+0.066)/0.094);
    const height=-0.024-0.028*(p[0]/0.083)**2-0.16*max(0,-p[2]-0.1);
    return max(abs(p[1]-height)-0.0032,(r-1)*0.08,p[2]+0.075);
  };
  m.sculpt({distance:brim},[c[0]-0.1,c[1]-0.12,-0.19],[c[0]+0.1,c[1]+0.04,-0.04],0.0028,520,{mat:'hat',weights:hat,density:1.1});
  m.sculpt({distance:oval([c[0],person.y(1.6),0.004],[0.0105,0.006,0.0105])},[c[0]-0.02,person.y(1.6)-0.02,-0.01],[c[0]+0.02,person.y(1.6)+0.02,0.034],0.0025,60,{mat:'hat',weights:hat});
}

function finish(m,person,o,s,count,strands) {
  const field=relief(s.distance,strands);
  const reach=0.064;
  m.sculpt(s,[o.x-o.half-reach,o.chin-0.035,o.front-0.035],[o.x+o.half+reach,o.crown+0.05,max(o.back+0.064,person.hair==='bun'?0.125:0)],0.0029,count,
    {mat:'hair',weights:()=>[['head',1]],field,density:1.25,cavity:0.006});
}

function whiskers(m,person,o) {
  const s=new Sculpt(), woman=person.hair==='bun';
  for(const k of [-1,1]) {
    const r=woman?0.0019:person.name==='bekci'?0.0036:0.0031;
    const y=o.brow+(woman?0.001:-0.001);
    s.add('head','brow',sweep([[o.x+k*0.0095,y-0.002,o.front-0.001,r*0.9],[o.x+k*o.dx*0.75,y+0.0022,o.front+0.0035,r],[o.x+k*o.dx*1.2,y+0.002,o.front+0.0115,r*0.9],[o.x+k*o.dx*1.52,y-0.0035,o.front+0.0225,r*0.45]],r),0.001);
  }
  const box3=[[o.x-0.07,o.brow-0.02,o.front-0.015],[o.x+0.07,o.brow+0.016,o.front+0.04]];
  const hairs=(x,y,z)=>0.0008*sin(x*1500+y*900)+0.0005*sin(x*2300-y*1200+z*600);
  m.sculpt(s,...box3,0.0016,woman?140:220,{mat:'brow',weights:()=>[['head',1]],field:relief(s.distance,hairs),density:1.7});
  if(!person.moustache) return;
  const r=person.moustache, big=r>0.008, lip=new Sculpt();
  for(const k of [-1,1]) {
    const y=o.mouth+(big?0.0115:0.0098), z=o.lip+(big?0.0035:0.0045);
    const path=big
      ? [[0.001,y+0.002,z,0.0072],[0.014,y,z+0.001,0.0094],[0.03,y-0.008,z+0.0095,0.0082],[0.041,y-0.021,z+0.0195,0.0042],[0.0435,y-0.028,z+0.0225,0.0018]]
      : [[0.0015,y+0.0005,z,0.003],[0.013,y,z+0.0025,0.0045],[0.025,y-0.0055,z+0.0098,0.0035],[0.0305,y-0.0125,z+0.0145,0.0015]];
    lip.add('head','brow',sweep(path.map(([a,...rest])=>[o.x+k*a,...rest]),r),0.003);
  }
  const comb=(x,y,z)=>0.0011*sin((x-o.x)*900+(y-o.mouth)*500*(x<o.x?-1:1))+0.0004*sin(x*2100+z*900);
  m.sculpt(lip,[o.x-0.06,o.mouth-0.03,o.lip-0.02],[o.x+0.06,o.mouth+0.03,o.lip+0.045],0.0018,big?420:260,
    {mat:'brow',weights:()=>[['head',1]],field:relief(lip.distance,comb),density:1.8});
}

const HAIR={ wavy,curly,bun,cap };

export function head(m,person) {
  const o=landmarks(person);
  m.bone('head','spine',[o.x*0.7,o.chin-0.012-person.hips,0.006]);
  face(m,person,o);
  HAIR[person.hair](m,person,o);
  whiskers(m,person,o);
}
