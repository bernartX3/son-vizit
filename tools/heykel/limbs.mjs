import { Sculpt,oval,capsule,box,relief,sat } from './lib/sdf.mjs';
import { turn } from './lib/mesh.mjs';
import { hips,shoulder,width,spread } from './coat.mjs';

const {sin,cos,abs,exp}=Math;
const upper=0.397,lower=0.464,wrist=upper+lower;

function leg(m,k) {
  const x=k*0.105;
  const thigh=m.bone('thigh'+k,'hips',[x,0,0]);
  const knee=m.bone('knee'+k,thigh,[0,-0.515,0]);
  const foot=m.bone('foot'+k,knee,[0,-0.515,0]);
  m.bone('hem'+k,'hips',[x,0,0]);
  m.bone('tail'+k,'hem'+k,[0,-0.515,0]);
  const s=new Sculpt();
  s.add(thigh,'wool',capsule([x,1.072,0],[x,0.61,-0.008],0.093,0.068));
  s.add(knee,'wool',capsule([x,0.58,0],[x,0.159,0],0.066,0.054),0.017);
  s.add(knee,'wool',oval([x,0.39,0.012],[0.065,0.177,0.064]),0.021);
  const folds=relief(s.distance,(a,y,z)=>0.006*sin(y*92+z*34+3*sin(12*y)+32*a)*cos(45*y+12*a));
  m.sculpt({distance:folds,weights:(...a)=>s.weights(...a)},[x-0.12,0.08,-0.108],[x+0.12,1.18,0.108],0.006,1050,{density:0.78});
  const boot=new Sculpt();
  boot.add(foot,'boot',box([x,0.02,-0.063],[0.066,0.02,0.148],0.017));
  boot.add(foot,'boot',oval([x,0.057,-0.099],[0.069,0.05,0.117]),0.014);
  boot.add(foot,'boot',capsule([x,0.074,-0.031],[x,0.207,0],0.076,0.064),0.018);
  const sole=(a,y,z)=>Math.max(-y,boot.distance(a,y,z));
  m.sculpt({distance:sole,weights:()=>[[foot,1]]},[x-0.09,-0.015,-0.23],[x+0.09,0.292,0.093],0.004,850,{mat:'boot'});
  for(let i=0;i<5;i++) m.tube(foot,'seam',[[x-0.036,0.091+0.016*i,-0.089+i*0.007],
    [x,0.103+0.014*i,-0.109+0.008*i],[x+0.036,0.112+0.015*i,-0.081+0.006*i]],0.003,4);
}

function sleeve(m,k,transform) {
  const arm='arm'+k,elbow='elbow'+k;
  const s=new Sculpt();
  s.add(arm,'linen',capsule([0,-0.259,0],[0,-0.386,0.006],0.057,0.059));
  s.add(elbow,'linen',capsule([0,-0.422,0],[0,-0.568,0],0.057,0.061),0.014);
  s.add(elbow,'linen',box([0,-0.693,0],[0.15,0.103,0.15],0.014),0.004,true);
  const field=relief(s.distance,(x,y,z)=>{
    const a=Math.atan2(x,z);
    return 0.004*sin(7*a+y*9)+0.006*sin(98*y+sin(a*3)+a*2)*exp(-72*(y+0.406)**2)
      +0.0035*cos(y*149+x*43+2*sin(28*y)+z*25);
  });
  m.sculpt({distance:field,weights:(...a)=>s.weights(...a)},[-0.09,-0.626,-0.091],[0.09,-0.18,0.091],0.004,1330,
    {transform,blend:0.043,field:relief(field,(x,y,z)=>0.0019*sin(y*243+x*39+sin(z*85)))});
  m.grid(elbow,'cuff',33,4,(u,v)=>{
    const a=u*6.2831853,r=0.069+0.005*sin(a*7+v)+0.006*v;
    return [r*sin(a),-0.541-0.087*v-0.015*sin(3*a)-v**4*0.014*cos(16*a),r*cos(a)];
  },[0.426,0.108],{transform,loop:true});
  const skin=new Sculpt();
  skin.add(elbow,'skin',capsule([0,-0.563,0],[0,-wrist,0],0.041,0.025));
  skin.add(elbow,'skin',capsule([k*0.017,-0.56,0.013],[k*0.019,-wrist+0.012,0.009],0.022,0.013),0.007);
  const field2=relief(skin.distance,(x,y,z)=>0.002*sin(6*Math.atan2(x,z)+4*y)+0.001*exp(-((z+0.009*sin(32*y))**2)*40000));
  m.sculpt(skin,[-0.069,-0.91,-0.058],[0.069,-0.49,0.058],0.003,670,{transform,density:1.5,field:field2});
}

function hand(m,k,transform) {
  const palm='hand'+k;
  const s=new Sculpt();
  s.add(palm,'skin',oval([0,-0.057,0],[0.03,0.076,0.052]));
  s.add(palm,'skin',capsule([0,0.025,0],[0,-0.032,0],0.026,0.03),0.009);
  for(let i=0;i<5;i++){
    const thumb=i===4;
    const z=thumb?-0.037:(i-1.5)*0.026;
    const finger=m.bone('finger'+i+'_'+k,palm,[0,thumb?-0.043:-0.099,z]);
    if(thumb){
      s.add(finger,'skin',capsule([0,-0.037,z],[-k*0.033,-0.085,-0.072],0.019,0.015),0.008);
      s.add(finger,'skin',capsule([-k*0.033,-0.085,-0.072],[-k*0.058,-0.143,-0.051],0.014,0.01),0.004);
      continue;
    }
    const l=[0.14,0.161,0.146,0.119][i];
    const a=[0.011*k,-0.101,z],b=[0.019*k,-0.103-l*0.42,z*1.23],c=[-0.003*k,-0.099-l*0.77,z*1.38];
    const d=[(-0.029-i*0.005)*k,-0.097-l*0.95,z*1.36];
    const tipBone=m.bone('tip'+i+'_'+k,finger,[b[0],b[1]+0.099,b[2]-z]);
    s.add(palm,'skin',capsule([0.018*k,-0.009,z*0.39],a,0.008,0.015),0.005);
    s.add(finger,'skin',capsule(a,b,0.011,0.0095),0.004);
    s.add(finger,'skin',oval(b,[0.014,0.016,0.012]),0.002);
    s.add(tipBone,'skin',capsule(b,c,0.009,0.008),0.002);
    s.add(tipBone,'skin',capsule(c,d,0.01,0.008),0.003);
    const tip=[d[0]-0.006*k,d[1]-0.009+sin(4*i)*0.005,d[2]];
    s.add(tipBone,'nail',capsule([d[0]+0.013*k,d[1]+0.003,d[2]],tip,0.007,0.004));
  }
  m.sculpt(s,[-0.084,-0.285,-0.097],[0.084,0.064,0.079],0.002,2680,{transform,blend:0.008,limit:2,density:2.12,cavity:0.004});
}

function saw(m) {
  const b=m.bone('saw','hand1',[-0.031,-0.125,0]);
  const transform=turn(spread,[width+(wrist+0.125)*sin(spread)-0.031*cos(spread),
    hips+shoulder-(wrist+0.125)*cos(spread)-0.031*sin(spread),-0.025]);
  const opts={transform,density:1.2};
  m.tube(b,'belt',[[-0.154,0,0],[-0.138,0,0],[0.046,0,0],[0.058,0,0]],[0.024,0.017,0.017,0.022],10,opts);
  m.tube(b,'rust',[[0.048,0,0],[0.06,-0.023,0.027],[0.06,-0.053,0.078],
    [0.06,-0.091,0.087],[0.06,-0.472,0.087],[0.06,-0.506,0.064],[0.06,-0.51,-0.029]],0.009,7,opts);
  m.bar(b,'rust',[0.06,-0.03,0],[0.018,0.113,0.022],opts);
  m.grid(b,'blade',82,2,(u,v,i)=>[0.06,-0.07-u*0.436,0.027-0.047*v-(i%2)*0.01*v**6],[0.44,0.055],opts);
  for(const y of [-0.071,-0.508])
    m.tube(b,'steel',[[0.045,y,0],[0.077,y,0]],0.011,8,opts);
}

export function limbs(m) {
  for(const k of [-1,1]){
    leg(m,k);
    const p=[k*width,hips+shoulder,-0.025];
    const arm=m.bone('arm'+k,'spine',[p[0],shoulder,p[2]],k*spread);
    const elbow=m.bone('elbow'+k,arm,[0,-upper,0]);
    m.bone('hand'+k,elbow,[0,-lower,0]);
    const transform=turn(k*spread,p);
    sleeve(m,k,transform);
    hand(m,k,turn(k*spread,transform([0,-wrist,0])));
  }
  saw(m);
}
