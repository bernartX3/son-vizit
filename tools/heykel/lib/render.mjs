import { sub,add,mul,unit,cross,dot } from './mesh.mjs';
import { sat } from './sdf.mjs';

const linear=x=>(x/255)**2.2;

function raster(parts,w,h,eye,aim,scale,draw) {
  const front=unit(sub(aim,eye)),right=unit(cross(front,[0,1,0])),up=cross(right,front);
  const depth=new Float32Array(w*h).fill(Infinity);
  const project=p=>{
    const d=sub(p,eye),z=dot(d,front),k=scale/z;
    return [w/2+dot(d,right)*k,h/2-dot(d,up)*k,1/z];
  };
  for(const part of parts){
    const {vertices,index}=part;
    const projected=vertices.map(v=>project(v.p));
    for(let i=0;i<index.length;i+=3){
      const A=index[i],B=index[i+1],C=index[i+2];
      const [x,y,a]=projected[A],[x1,y1,b]=projected[B],[x2,y2,c]=projected[C];
      if(Math.min(a,b,c)<=0) continue;
      const u=x1-x,v=y1-y,s=x2-x,t=y2-y,det=u*t-v*s;
      if(!det) continue;
      const lo=Math.max(0,Math.ceil(Math.min(x,x1,x2))),hi=Math.min(w-1,Math.max(x,x1,x2));
      const max=Math.min(h-1,Math.max(y,y1,y2));
      for(let j=Math.max(0,Math.ceil(Math.min(y,y1,y2)));j<=max;j++) for(let k=lo;k<=hi;k++) {
        const l=((k-x)*t-(j-y)*s)/det,m=((j-y)*u-(k-x)*v)/det;
        if(l<0||m<0||l+m>1) continue;
        const d=1/(a*(1-l-m)+b*l+c*m),id=j*w+k;
        if(d>=depth[id]) continue;
        depth[id]=d;
        if(draw) draw(id,part,vertices[A],vertices[B],vertices[C],a*(1-l-m)*d,b*l*d,c*m*d,det>0?-1:1);
      }
    }
  }
  return p=>{
    const [x,y,z]=project(p);
    let count=0;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++)
      if(depth[(Math.round(y)+j)*w+Math.round(x)+i]<1/z-0.004) count++;
    return 1-count/9;
  };
}

export function render(parts,{w,h,aim,eye,height,flash}) {
  const image=new Uint8ClampedArray(w*h*3);
  const dist=Math.hypot(...sub(eye,aim)),front=unit(sub(eye,aim));
  const lamp=flash?eye:add(aim,mul(unit(add(front,[-0.79,1.22,0.06])),4));
  const shadow=raster(parts,1400,1400,lamp,aim,1240*Math.hypot(...sub(lamp,aim))/height);
  if(!flash) for(let i=0;i<w*h;i++) {
    const val=22+19*Math.floor(i/w)/h;
    image.set([val-5,val,val+1],3*i);
  }
  raster(parts,w,h,eye,aim,h*dist/height,(id,part,a,b,c,i,j,k,side)=>{
    const interp=(key,d)=>a[key][d]*i+b[key][d]*j+c[key][d]*k;
    const vec=key=>[interp(key,0),interp(key,1),interp(key,2)];
    const p=vec('p'),v=unit(sub(eye,p)),l=unit(sub(lamp,p)),half=unit(add(v,l));
    let n=unit(vec('n'));
    const {maps,size}=part;
    let albedo=[184,195,191],rough=0.14,ao=1,metal=0.92;
    if(maps){
      const x=interp('uv',0)*size-0.5,y=interp('uv',1)*size-0.5;
      const u=Math.floor(x),w=Math.floor(y),s=x-u,t=y-w;
      const off=3*(u+size*w),row=size*3;
      const sample=(data,i)=>{
        const k=off+i;
        return (1-t)*((1-s)*data[k]+s*data[k+3])+t*((1-s)*data[k+row]+s*data[k+row+3]);
      };
      albedo=[sample(maps[0],0),sample(maps[0],1),sample(maps[0],2)];
      const map=maps[1],orm=maps[2];
      const tan=unit(vec('t')),bit=mul(cross(n,tan),a.t[3]);
      n=unit(add(add(mul(n,sample(map,2)-128),mul(tan,sample(map,0)-128)),mul(bit,sample(map,1)-128)));
      ao=sample(orm,0)/255; rough=sample(orm,1)/255; metal=sample(orm,2)/255;
    }
    n=mul(n,side);
    const ndl=sat(dot(n,l)),ndh=sat(dot(n,half));
    const light=shadow(add(p,mul(n,0.002)));
    const shine=(1-rough)**3*ndh**(9+170*(1-rough)**3);
    const cone=flash?sat((dot(v,front)-0.952)*28)**1.4:1;
    const strength=flash?2.47*cone:1.34;
    const ambient=flash?0.003:0.255+0.108*n[1];
    for(let q=0;q<3;q++){
      const spec=shine*(0.65+0.76*metal)+(!maps&&flash?4.5*sat((ndl-0.35)/0.6):0);
      const key=strength*light*(flash?[1,0.7,0.381][q]:[1,0.951,0.9][q]);
      const value=linear(albedo[q])*(1-0.65*metal)*(ambient*ao+ndl*key)+spec*key;
      image[id*3+q]=255*value**(1/2.2);
    }
  });
  return image;
}
