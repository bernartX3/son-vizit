// Boyundan aşağısı: gövde, giysi, kollar, bacaklar, eller ve sağ elin kavradığı fener.
import { Sculpt,box,capsule,mix,oval,relief,sat,soft,sweep } from '../lib/sdf.mjs';
import { turn } from '../lib/mesh.mjs';

const { abs,sin,cos,max,min,sqrt,exp,atan2,PI }=Math;
const step=(a,b,x)=>{ const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };

// Kesiti yuvarlatılmış dikdörtgen: ceket ne boru ne kutu.
function section(x,z,[x0,x1],[z0,z1],n) {
  const w=(x1-x0)/2, d=(z1-z0)/2;
  const u=abs(x-(x0+x1)/2)/w, v=abs(z-(z0+z1)/2)/d;
  return ((u**n+v**n)**(1/n)-1)*min(w,d);
}

function table(rows,y) {
  if(y<=rows[0][0]) return rows[0][1];
  for(let i=1;i<rows.length;i++) if(y<=rows[i][0]) {
    const t=(y-rows[i-1][0])/(rows[i][0]-rows[i-1][0]);
    return rows[i-1][1]+(rows[i][1]-rows[i-1][1])*t;
  }
  return rows.at(-1)[1];
}

/** Çizimdeki koyu çizgi (dikiş, cep ağzı, kırışık) yüzeyde de çukurdur. */
export function engraved(person,field,depth=0.0035,transform=p=>p) {
  const a=[0,0,0],b=[0,0,0];
  return relief(field,(x,y,z)=>{
    const p=transform([x,y,z]), view=p[2]<0.01?'on':'arka', u=view==='on'?-p[0]:p[0];
    const near=person.colour(view,u,p[1],a), l=near[0]+near[1]+near[2];
    let wide=0;
    for(const [i,j] of [[-0.013,0],[0.013,0],[0,-0.013],[0,0.013]]) {
      const c=person.colour(view,u+i,p[1]+j,b);
      wide+=(c[0]+c[1]+c[2])/4;
    }
    return depth*max(-1,min(1,(l-wide)/(wide+45)*1.9));
  });
}

function trunkWeights(person) {
  const {hips,shoulder,legX}=person, knee=(hips-0.085)/2+0.085;
  return ([x,y])=>{
    const side=x<0?-1:1, out=[];
    const spine=step(hips+0.01,hips+0.2,y), leg=step(hips+0.03,hips-0.2,y)*0.94;
    const arm=step(shoulder[0]-0.05,shoulder[0]+0.06,abs(x))*step(shoulder[1]-0.24,shoulder[1]-0.08,y)*0.8;
    out.push(['spine',spine*(1-arm)],['arm'+side,spine*arm],['hips',(1-spine)*(1-leg)]);
    const share=step(-legX*0.7,legX*0.7,x), bend=step(knee+0.07,knee-0.07,y);
    for(const [k,w] of [[1,share],[-1,1-share]]) {
      const v=(1-spine)*leg*w;
      out.push(['thigh'+k,v*(1-bend)],['knee'+k,v*bend]);
    }
    return out;
  };
}

/** Giysinin altındaki gövde. Yelek ve pelerin de bunun üstüne oturur. */
export function torso(person) {
  const {hem,armpit,trunk:rows,shoulder}=person;
  const top=rows.at(-1)[0], chest=1.3*person.height/1.8, free=armpit-0.08;
  return (x,y,z)=>{
    // Etek ucunda ve koltuk altında siluet başka parçaya geçer: orada ölçüyü sabitle.
    const s=person.span(max(y,hem>0.5?hem+0.035:0));
    if(y>free) {
      const t=step(free,armpit,y), w=table(rows,y), low=person.span(free).x;
      s.x=[low[0]*(1-t)-w*t,low[1]*(1-t)+w*t];
    }
    if(y>chest) {
      // Omuz üstünde yan görünüş kolu gösterir: göğüs boyuna doğru elle daralır.
      const t=step(chest,top,y);
      s.z=[s.z[0]*(1-t)-0.055*t,s.z[1]*(1-t)+0.062*t];
    }
    let d=section(x,z,s.x,s.z,2.5);
    for(const k of [-1,1]) d=soft(d,capsule([k*0.07,shoulder[1]+0.045,0.012],[k*(shoulder[0]-0.012),shoulder[1]-0.006,0.008],0.05,0.056)(x,y,z),0.045);
    return d;
  };
}

export function trunk(m,person) {
  const {hem,solid,trunk:rows,hips}=person;
  const top=rows.at(-1)[0], weights=trunkWeights(person), inner=torso(person);
  // Pantolonlu gövde kalçada bacakların içine kaybolur, dikiş yeri basamak yapmaz.
  const sink=y=>hem<0.5?0.03*step(solid+0.13,solid,y):0;
  // Önde boyun açık kalır: yaka düz bir tepsi gibi bitmesin.
  const throat=(x,z)=>0.058*step(0.03,-0.035,z)*(1-min(1,abs(x)/0.075));
  const body=(x,y,z)=>max(inner(x,y,z)+sink(y),(y-top+throat(x,z))*0.7,solid-y);
  const folds=relief(body,(x,y,z)=>{
    const a=atan2(x,-z);
    const drape=sin(a*9+2*sin(y*5+a))+0.6*sin(a*17-y*4);
    return 0.0042*drape*step(hips+0.12,hem,y)+0.0024*sin(y*61+8*sin(a*2)+z*20)*exp(-90*(y-hips-0.1)**2);
  });
  const wide=max(...person.spans.slice(60,115).map(s=>max(abs(s.x[0]),abs(s.x[1])))),deep=0.3;
  const count=person.name==='bekci'?3300:2900;
  m.sculpt({distance:folds,weights},[-wide-0.06,solid-0.03,-deep],[wide+0.06,top+0.03,deep],0.0062,count,
    {mat:person.name==='bekci'?'wool':'cloth',weights,field:engraved(person,folds),cavity:0.012});
}

export function legs(m,person) {
  const {solid,hips,legX}=person, weights=trunkWeights(person);
  const long=person.hem<0.5, bottom=long?person.hem:0.2;
  for(const k of [-1,1]) {
    const cloth=(x,y,z)=>{
      // Paltonun altında bacak, etek ucunun hemen altındaki kalınlığıyla sürer.
      const s=person.span(long?y:min(y,person.hem-0.06)), gap=s.gap ?? [-0.004,0.004];
      const shin=y<bottom;
      const span=k<0?[s.x[0],min(-0.003,gap[0])]:[max(0.003,gap[1]),s.x[1]];
      const squash=mix(person.name==='hemsire'?0.88:0.8,0.98,step(solid-0.12,solid+0.08,y));
      // Çizimde bacak hafif öne basıyor. Kemik düz indiği için paça da düz iner.
      const mid=(s.z[0]+s.z[1])/2*step(0.5,0.85,y)+0.012*step(0.5,0.2,y), d=(s.z[1]-s.z[0])/2*squash;
      const own=section(x,z,span,[mid-d,mid+d],shin?2:2.3);
      const join=long?step(solid-0.1,solid+0.06,y):0;
      return join?max(mix(own,section(x,z,s.x,s.z,2.5),join),-k*x-0.012):own;
    };
    const top=long?solid+0.12:hips-0.02;
    const cone=relief(cloth,(x,y,z)=>0.0022*sin(y*57+atan2(x-k*legX,z)*2+3*sin(y*11))*step(0.62,0.36,y)+0.0008*sin(y*131+z*40+x*60));
    const field=(x,y,z)=>max(cone(x,y,z),bottom-y,y-top);
    m.sculpt({distance:field,weights},[k<0?-0.32:-0.03,bottom-0.02,-0.24],[k<0?0.03:0.32,top+0.02,0.24],0.006,person.name==='hemsire'?1150:900,
      {mat:'wool',weights,field:engraved(person,field,0.004)});
    if(long && person.name==='hemsire') {
      const x0=k*(legX+0.002), calf=capsule([x0,0.13,0.016],[x0,bottom+0.02,0.004],0.043,0.055);
      const shin=relief(calf,(x,y,z)=>0.0012*sin(y*190+x*60));
      m.sculpt({distance:shin},[x0-0.08,0.06,-0.09],[x0+0.08,bottom+0.1,0.09],0.005,260,
        {mat:'wool',weights:()=>[['knee'+k,1]]});
    }
    boot(m,person,k);
  }
}

function boot(m,person,k) {
  const x=k*(person.legX+(person.name==='hemsire'?0.002:0.006)), foot='foot'+k;
  const s=new Sculpt();
  // Taban: topukta dar, tarakta geniş bir iz.
  const print=capsule([x,0,0.052],[x+k*0.004,0,-0.142],0.037,0.0485);
  s.add(foot,'boot',(a,y,z)=>max(print(a,0,z),abs(y-0.013)-0.013));
  s.add(foot,'boot',oval([x,0.047,-0.098],[0.05,0.044,0.09]),0.02);
  s.add(foot,'boot',capsule([x,0.06,-0.03],[x,0.215,0.03],0.052,0.057),0.035);
  s.add(foot,'boot',oval([x,0.05,0.045],[0.042,0.05,0.048]),0.02);
  s.add(foot,'boot',box([x,0.009,-0.012],[0.06,0.0035,0.026],0.002),0.002,true);
  const flat=(a,y,z)=>max(s.distance(a,y,z),-y,y-0.232-0.006*sin(a*70));
  const fine=relief(flat,(a,y,z)=>0.0016*sin(y*160+z*60)*step(0.05,0.1,y)+(abs(y-0.026)<0.0024?-0.0022:0));
  m.sculpt({distance:flat},[x-0.09,-0.015,-0.215],[x+0.09,0.25,0.12],0.0045,780,
    {mat:'boot',weights:([,y])=>[[foot,1-step(0.13,0.23,y)*0.7],['knee'+k,step(0.13,0.23,y)*0.7]],field:fine,density:1.1});
  for(let i=0;i<5;i++) m.tube(foot,'lace',[[x-0.022,0.092+0.022*i,-0.098+i*0.012],[x,0.1+0.022*i,-0.108+i*0.012],[x+0.022,0.092+0.022*i,-0.098+i*0.012]],0.0032,4,{density:0.7});
}

export function arms(m,person) {
  const {shoulder,hips,spread,upper,lower}=person;
  for(const k of [-1,1]) {
    const at=[k*shoulder[0],shoulder[1],0.008];
    const arm=m.bone('arm'+k,'spine',[at[0],shoulder[1]-hips,at[2]],k*spread);
    const elbow=m.bone('elbow'+k,arm,[0,-upper,0]);
    m.bone('hand'+k,elbow,[0,-lower,0]);
    const transform=turn(k*spread,at);
    sleeve(m,person,k,transform);
    const wrist=turn(k*spread,transform([0,-upper-lower,0]));
    if(k>0) grip(m,wrist);
    else relaxed(m,k,wrist);
  }
  // Oyun camı ve ışığı buraya koyar, bileği bu eğime göre büker.
  m.marks={ lens:LENS,torch:TORCH };
}

function bendWeights(k,upper) {
  return ([,y])=>{
    const t=step(-upper+0.05,-upper-0.05,y);
    return [['arm'+k,1-t],['elbow'+k,t]];
  };
}

function sleeve(m,person,k,transform) {
  const {upper,lower,cuff:[a,b,r]}=person, wrist=upper+lower;
  const weights=bendWeights(k,upper), end=-(a+b)/2;
  const rows=person.sleeve.map(([t,w])=>[t,w]);
  const tube=(x,y,z)=>{
    const t=max(0,-y), w=table(rows,t);
    const d=y>0?sqrt(x*x+y*y*(person.name==='bekci'?1.25:1.9)+z*z)-w:sqrt(x*x*1.06+z*z*0.94)-w;
    return max(d,end-y);
  };
  const folded=relief(tube,(x,y,z)=>{
    const q=atan2(x,z);
    return 0.0055*sin(97*y+2*sin(q*2)+q)*exp(-130*(y+upper-0.01)**2)+0.0015*sin(y*71+3*sin(3*q)+z*30)*step(0.02,-0.06,y);
  });
  const mat=person.name==='bekci'?'wool':'cloth';
  m.sculpt({distance:folded,weights},[-0.1,end-0.02,-0.1],[0.1,0.1,0.1],0.0052,820,
    {mat,weights,transform,field:engraved(person,folded,0.0028,transform)});
  m.grid('elbow'+k,'cuff',22,5,(u,v)=>{
    const q=-u*2*PI, bulge=0.006*sin(v*PI)+0.0016*sin(5*q+k);
    return [(r+bulge)*sin(q),-a-(b-a)*v-0.004*sin(2*q),(r+bulge)*cos(q)];
  },[2*PI*r,b-a],{weights,transform,loop:true,tint:person.cuffTint});
  m.grid('elbow'+k,'cuff',22,1,(u,v)=>{
    const q=-u*2*PI, w=r-0.012*v;
    return [w*sin(q),-b-0.004*sin(2*q)+0.004*v,w*cos(q)];
  },[2*PI*r,0.012],{weights,transform,loop:true});
  const skin=new Sculpt();
  skin.add('elbow'+k,'skin',capsule([0,-min(b,wrist-0.05)+0.03,0],[0,-wrist+0.004,0],b<wrist-0.1?0.041:0.031,0.0265));
  if(b<wrist-0.1) skin.add('elbow'+k,'skin',capsule([k*0.01,-b-0.03,0.005],[k*0.006,-wrist+0.07,0],0.036,0.024),0.02);
  m.sculpt(skin,[-0.07,-wrist-0.04,-0.07],[0.07,-min(b,wrist-0.05)+0.09,0.07],0.0045,b<wrist-0.1?360:140,
    {mat:'skin',transform,density:1.3});
}

// Fenerin ekseni ön kola göre eğik durur: dirsek bükülünce ışık yatay çıkar, bilek kırılmaz.
const TORCH=0.86;
const axis=[0,-cos(TORCH),-sin(TORCH)], across=[0,-sin(TORCH),cos(TORCH)];
const centre=[-0.031,-0.081,0.002];
const LENS=centre.map((c,i)=>c+axis[i]*0.142);
const around=(angle,radius,along)=>centre.map((c,i)=>c+(i===0?cos(angle)*radius:across[i]*sin(angle)*radius)+axis[i]*along);

function palm(s,k) {
  s.add('hand'+k,'skin',capsule([0,0.02,0],[0,-0.03,0],0.026,0.027));
  s.add('hand'+k,'skin',box([0.004*k,-0.07,0.001],[0.0135,0.045,0.04],0.013),0.018);
}

function grip(m,transform) {
  const s=new Sculpt(), bone='hand1';
  palm(s,1);
  s.add(bone,'skin',capsule([0.002,-0.05,-0.028],around(-0.55,0.03,0.022),0.016,0.0135),0.012);
  for(let i=0;i<4;i++) {
    const along=0.03-i*0.0205, r=0.0098-0.0004*i;
    const path=[[0.008,-0.074-0.02*(3-i)/3,0.026-0.018*(3-i)]];
    for(let j=0;j<=7;j++) path.push(around(0.55+j*0.5,0.0255+0.0015*sin(j),along-0.004*sin(j/7*PI)));
    s.add(bone,'skin',sweep(path,r),0.004);
    s.add(bone,'skin',oval(path[2],[0.0118,0.0118,0.0118]),0.003);
    s.add(bone,'nail',oval(path.at(-1),[0.0055,0.008,0.0065]),0.0015);
  }
  const thumb=[around(-0.6,0.029,0.022),around(-1.15,0.0275,0.046),around(-1.5,0.0265,0.071)];
  s.add(bone,'skin',sweep(thumb,0.0117),0.004);
  s.add(bone,'nail',oval(thumb[2],[0.008,0.0075,0.0095]),0.002);
  m.sculpt(s,[-0.085,-0.16,-0.105],[0.055,0.06,0.09],0.0027,2100,{mat:'skin',transform,density:1.75,cavity:0.004,weights:()=>[[bone,1]]});
  const along=([x,y,z])=>transform(centre.map((c,i)=>c-(i===0?x:0)+across[i]*z+axis[i]*y));
  m.lathe(bone,'torch',[0,0,0],[[0.0005,-0.096],[0.013,-0.096],[0.0185,-0.091],[0.0195,-0.08],[0.0172,-0.077],[0.0172,-0.072],[0.0165,0.052],
    [0.0185,0.056],[0.0185,0.066],[0.0172,0.069],[0.026,0.096],[0.031,0.103],[0.0325,0.112],[0.031,0.121],[0.0325,0.126],[0.0325,0.14],[0.03,0.145],[0.028,0.142],[0.018,0.118],[0.004,0.108]],20,
    {transform:along,density:1.5});
  m.bar(bone,'torch',[-0.019,0.03,0],[0.007,0.03,0.011],{transform:along});
}

function relaxed(m,k,transform) {
  const s=new Sculpt(), bone='hand'+k;
  palm(s,k);
  s.add(bone,'skin',sweep([[0,-0.035,-0.026,0.015],[-k*0.016,-0.068,-0.052,0.0135],[-k*0.026,-0.098,-0.06,0.0105]],0.012),0.012);
  for(let i=0;i<4;i++) {
    const z=(i-1.5)*0.0205-0.001, l=[0.072,0.081,0.075,0.059][i], curl=0.3+0.13*i;
    const a=[0.004*k,-0.108,z], b=[-k*0.45*l*sin(curl*0.6),-0.108-l*0.5,z*1.08];
    const c=[b[0]-k*l*0.32*sin(curl*1.7),b[1]-l*0.3*cos(curl),z*1.1], d=[c[0]-k*l*0.3*sin(curl*2.4),c[1]-l*0.24*cos(curl*1.6),z*1.09];
    s.add(bone,'skin',sweep([[0.005*k,-0.078,z*0.85,0.0115],[...a,0.0105],[...b,0.0095],[...c,0.0087],[...d,0.0074]],0.009),0.005);
    s.add(bone,'nail',oval([d[0]+0.004*k,d[1],d[2]],[0.004,0.007,0.0055]),0.001);
  }
  m.sculpt(s,[-0.09,-0.225,-0.085],[0.09,0.06,0.07],0.0027,1500,{mat:'skin',transform,density:1.6,cavity:0.004,weights:()=>[[bone,1]]});
}

/** Gövdenin ön yüzünün derinliği: sarkan kumaş oraya yaslanır. */
function drape(inner,x,y) {
  for(let z=-0.26;z<0;z+=0.002) if(inner(x,y,z)<0) return z;
  return -0.05;
}

/** Kişiye özgü parçalar: yaka, kolluk, atkı, pelerin, yelek, alet çantası. */
export function clothes(m,person) {
  const {shoulder,name,spread}=person;
  const spine=()=>[['spine',1]], inner=torso(person);
  if(name==='hastabakici') {
    const at=turn(-spread,[-shoulder[0],shoulder[1],0.008]);
    m.grid('arm-1','band',24,4,(u,v)=>{
      const q=-u*2*PI, r=0.0655+0.002*sin(4*q+v*3);
      return [r*sin(q),-0.125-v*0.075,r*cos(q)];
    },[0.4,0.075],{loop:true,transform:at});
    collar(m,person,{ y:1.582,drop:0.125,r:0.07 });
  }
  if(name==='bekci') collar(m,person,{ y:1.53,drop:0.1,r:0.105,fall:0.07 });
  if(person.scarf) {
    for(const [y,r,t,tilt] of [[1.487,0.112,0.035,0.036],[1.53,0.098,0.03,0.022]]) {
      const path=Array.from({length:25},(_,i)=>{
        const q=i/24*2*PI;
        return [r*sin(q)*1.06,y+tilt*cos(q)+0.006*sin(3*q),0.004+r*1.02*cos(q)];
      });
      wrap(m,'knit',path,t,person);
    }
    // Sarkan uç: önü ve arkası ayrı, aralarında yünün kalınlığı.
    for(const side of [1,-1]) m.grid('spine','knit',6,16,(u,v)=>{
      const across=(u-0.5)*side, x=-0.072-0.062*v+across*0.1, y=1.5-0.275*v;
      return [x,y,drape(inner,x,y)-0.004-0.022*(1-v)**3-0.006*sin(v*3.1)-(side>0?0.013*cos(across*2.9):0)];
    },[0.1,0.29],{weights:spine,tint:[62,76,76]});
  }
  if(person.bandana) {
    const path=Array.from({length:21},(_,i)=>{
      const q=i/20*2*PI;
      return [0.08*sin(q),1.53+0.016*cos(q)+0.005*sin(4*q),0.004+0.077*cos(q)];
    });
    wrap(m,'scarf',path,0.021,person);
    m.grid('spine','scarf',8,7,(u,v)=>{
      const w=(1-v*0.93)*0.077, x=-0.01+(u-0.5)*2*w;
      const y=1.532-v*0.15;
      return [x,y,Math.min(drape(inner,x,y)-0.007,-0.088+x*x*7)-0.012*sin(v*3)+0.004*sin(u*13+v*6)];
    },[0.14,0.14],{weights:spine,tint:[104,94,118]});
  }
  if(person.vest) vest(m,person);
  if(person.cape) cape(m,person);
}

function wrap(m,mat,path,r,person) {
  const s=new Sculpt();
  s.add('spine',mat,sweep(path,r));
  const flat=(x,y,z)=>s.distance(x,y,z);
  const box3=[0,1,2].map(i=>[min(...path.map(p=>p[i]))-r-0.02,max(...path.map(p=>p[i]))+r+0.02]);
  const field=relief(flat,(x,y,z)=>0.004*sin(atan2(x,z)*14+y*90)+0.002*sin(y*230+x*40));
  m.sculpt({distance:field},box3.map(b=>b[0]),box3.map(b=>b[1]),0.006,620,
    {mat,weights:()=>[['spine',1]],field:engraved(person,field,0.004),tint:mat==='knit'?[62,76,76]:[104,94,118]});
}

/** Devrik yaka: ensede dik, önde V açıklığına iner. */
function collar(m,person,{ y,drop,r,fall=0.05,reach=2.72,tint }) {
  const mat=person.name==='bekci'?'wool':'cloth';
  m.grid('spine',mat,30,5,(u,v)=>{
    const a=(0.5-u)*2*reach, front=(1-cos(a))/2;
    const over=max(0,v-0.3)/0.7, up=min(1,v/0.3);
    const w=r+0.004*up+(0.02+0.016*front)*over, h=y-drop*front**1.6-0.024*(1-up)-fall*(1+0.35*front)*over+0.006*sin(PI*over);
    return [w*1.04*sin(a),h,0.006+(w*0.94+0.022*front)*cos(a)];
  },[0.5,0.09],{weights:()=>[['spine',0.75],['head',0.25]],tint});
}

function vest(m,person) {
  const [lo,hi]=person.vest, open=0.05;
  const inner=torso(person);
  const shell=(x,y,z)=>{
    const d=inner(x,y,z);
    const front=z<0?open+0.05*(1.3-y)*(y<1.3?0.35:-0.4)-abs(x-0.004):-1;
    const holes=0.092-sqrt((y-person.shoulder[1]+0.03)**2*0.75+(z-0.005)**2);
    return max(abs(d-0.009)-0.0065,front,abs(x)>0.13?holes:-1,lo-y+0.01*cos(x*22),y-hi+abs(x)*0.18);
  };
  const weights=trunkWeights(person);
  const soften=([x,y,z])=>weights([x,y,z]).map(([b,w])=>[b.startsWith('arm')?'spine':b,w]);
  m.sculpt({distance:shell},[-0.3,lo-0.03,-0.24],[0.3,hi+0.06,0.24],0.0052,2100,
    {mat:'leather',weights:soften,field:engraved(person,shell,0.0035)});
  // Alet çantası, tokalı kemerin sol yanında.
  const s=new Sculpt();
  s.add('hips','leather',box([-0.192,0.865,-0.035],[0.026,0.07,0.056],0.012));
  s.add('hips','leather',box([-0.216,0.858,-0.035],[0.008,0.042,0.044],0.006),0.004);
  const bag=()=>[['hips',0.65],['thigh-1',0.35]];
  m.sculpt(s,[-0.24,0.77,-0.11],[-0.15,0.96,0.04],0.0045,320,{mat:'leather',weights:bag});
  for(const [z,h,c] of [[-0.066,0.055,'handle'],[-0.042,0.075,'steel'],[-0.02,0.048,'handle']])
    m.lathe('hips',c,[-0.19,0.93,z],[[0.007,0],[0.0075,h*0.6],[0.005,h],[0.0005,h+0.002]],7,{weights:bag});
}

function cape(m,person) {
  const lo=1.085,hi=1.468, inner=torso(person);
  const outer=(x,y,z)=>{
    const s=person.span(y), t=step(1.3,hi,y);
    const w=max(-s.x[0],s.x[1]), front=s.z[0]-0.022, back=s.z[1]+0.012;
    return soft(section(x,z,[-w,w],[front*(1-t)-0.058*t,back*(1-t)+0.066*t],2.05),inner(x,y,z)-0.017,0.02);
  };
  const folds=relief(outer,(x,y,z)=>{
    const a=atan2(x,-z);
    return 0.0085*sin(a*8+1.4*sin(a*3))*step(hi-0.04,lo,y);
  });
  const shell=(x,y,z)=>{
    const open=z<0?0.004+0.088*step(1.36,1.12,y)-abs(x-0.004):-1;
    const edge=mix(1.147-0.013*step(0.1,0.25,abs(x)),1.092+0.04*step(0.06,0.27,abs(x)),step(-0.05,0.05,z));
    return max(abs(folds(x,y,z)+0.005)-0.005,open,edge-y,y-hi);
  };
  const {shoulder}=person;
  const weights=([x,y])=>{
    const w=0.62*step(shoulder[0]-0.03,shoulder[0]+0.1,abs(x))*step(shoulder[1]+0.03,lo,y);
    return [['spine',1-w],['arm'+(x<0?-1:1),w]];
  };
  m.sculpt({distance:shell},[-0.33,lo-0.05,-0.24],[0.33,hi+0.03,0.24],0.0054,2700,
    {mat:'cape',weights,field:engraved(person,shell,0.0025)});
  collar(m,person,{ y:1.513,drop:0.036,r:0.0535,fall:0.014,reach:2.95,tint:[36,37,46] });
  for(const k of [-1,1]) m.lathe('spine','brass',[0,0,0],[[0.0005,-0.004],[0.011,-0.003],[0.012,0.001],[0.007,0.004],[0.0005,0.004]],10,
    {transform:([x,y,z])=>[x+0.004+k*0.014,z+1.388,-y-0.092],density:1.4});
}
