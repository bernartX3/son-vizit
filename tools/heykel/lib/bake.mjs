import { add,sub,mul,dot,cross,unit,identity } from './mesh.mjs';
import { sat,gradient } from './sdf.mjs';
import { saveRGB } from './io.mjs';

export function triplanar(bytes,size) {
  const half=size/2, span=half-16;
  const coord=t=>8+Math.floor(Math.abs(t-2*Math.floor((t+1)/2))*span);
  return (tile,scale,p,n)=>{
    const x=coord(p[0]*scale),y=coord(-p[1]*scale),z=coord(p[2]*scale);
    const offset=3*((tile%2)*half+(tile>>1)*half*size);
    const i=offset+3*(y*size+z), j=offset+3*(z*size+x), k=offset+3*(y*size+x);
    const a=n[0]**4,b=n[1]**4,c=n[2]**4;
    const value=d=>(a*bytes[i+d]+b*bytes[j+d]+c*bytes[k+d])/(a+b+c||1);
    return [value(0),value(1),value(2)];
  };
}

// Parçalar arası gölgeyi bağlama duruşunda, küçük kıvrımları kendi alanında ölç.
function occlusion(list,h) {
  const occupied=new Set();
  const id=(x,y,z)=>Math.floor(x/h)+1024*Math.floor(y/h)+1048576*Math.floor(z/h);
  for(const {vertices,indices,part} of list){
    const pts=vertices.map(v=>(part.transform??identity)(v.p));
    for(let i=0;i<indices.length;i+=3){
      const a=pts[indices[i]],b=sub(pts[indices[i+1]],a),c=sub(pts[indices[i+2]],a);
      const count=Math.ceil(Math.max(Math.hypot(...b),Math.hypot(...c))/h*1.4)||1;
      for(let u=0;u<=count;u++) for(let v=0;v<=count-u;v++) {
        occupied.add(id(a[0]+(u*b[0]+v*c[0])/count,a[1]+(u*b[1]+v*c[1])/count,a[2]+(u*b[2]+v*c[2])/count));
      }
    }
  }
  return (p,n,t,b)=>{
    let amount=0;
    for(let r=0;r<7;r++){
      const angle=r*2.39996, x=Math.sin(angle)*1.15,y=Math.cos(angle)*1.15;
      const u=n[0]+t[0]*x+b[0]*y,v=n[1]+t[1]*x+b[1]*y,w=n[2]+t[2]*x+b[2]*y;
      for(let d=1.65;d<10;d+=1.55) {
        const l=d*h;
        if(occupied.has(id(p[0]+u*l,p[1]+v*l,p[2]+w*l))){
          amount+=(11-d)/75;
          break;
        }
      }
    }
    return amount;
  };
}

function shade(part,p,n,t,sign,ao,paint) {
  const {field,mat,transform=identity}=part;
  const hit={mat};
  let high=n,dirt=0,edge=0;
  if(field){
    for(let j=0;j<2;j++){
      const distance=field(...p,hit);
      high=gradient(field,...p);
      if(dot(n,high)<0.16) {high=n;break;}
      p=sub(p,mul(high,Math.max(-0.008,Math.min(0.008,distance))));
    }
    const h=part.cavity??0.009;
    // Alan gerçek uzaklığı küçük gösterebilir (yassı kesitlerde): eğimine bölerek ölç.
    const here=field(...p), e=0.001;
    const slope=Math.max(0.25,Math.min(1.2,(field(...add(p,mul(high,e)))-field(...sub(p,mul(high,e))))/(2*e)));
    dirt=sat(1-(field(...add(p,mul(high,h)))-here)/(h*slope));
    edge=sat(1+(field(...sub(p,mul(high,h)))-here)/(h*slope));
  }
  t=unit(sub(t,mul(n,dot(t,n))));
  const b=mul(cross(n,t),sign), origin=transform([0,0,0]);
  const orient=q=>sub(transform(q),origin);
  const world=transform(p);
  const shadow=ao(world,orient(n),orient(t),orient(b));
  const occ=part.occlusion??Math.max(0.18,1-0.86*shadow-0.6*dirt);
  const {rgb,rough,metal=0,dx=0,dy=0}=paint(hit.mat,p,high,world,dirt,edge,part);
  const normal=unit([dot(t,high)+dx,dot(b,high)+dy,Math.max(0.12,dot(n,high))]);
  return [...mul(rgb,occ**0.52),...normal.map(f=>128+127*f),255*occ,rough,metal];
}

/** Dokuz kanallı ham resim: renk, normal, kuytu-pürüz-metal. */
export function bakePixels({size,list,cell=size===2048?0.009:0.006},paint,pad) {
  const pixel=new Uint8ClampedArray(size*size*9);
  const valid=new Uint8Array(size*size);
  const ao=occlusion(list,cell);
  for(const chart of list){
    const {vertices,indices,part}=chart;
    for(let i=0;i<indices.length;i+=3) {
      const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
      const u=b.u-a.u,v=b.v-a.v,w=c.u-a.u,h=c.v-a.v,det=u*h-w*v;
      if(!det) continue;
      const x1=Math.max(a.u,b.u,c.u),y1=Math.max(a.v,b.v,c.v);
      for(let y=Math.floor(Math.min(a.v,b.v,c.v));y<y1;y++) for(let x=Math.floor(Math.min(a.u,b.u,c.u));x<x1;x++){
        const s=x+0.5-a.u,t=y+0.5-a.v,l=(s*h-t*w)/det,m=(t*u-s*v)/det;
        if(Math.min(l,m,1-l-m)<-1e-6) continue;
        const k=x+y*size;
        const blend=key=>add(mul(a[key],1-l-m),add(mul(b[key],l),mul(c[key],m)));
        pixel.set(shade(part,blend('p'),unit(blend('n')),blend('t'),a.sign,ao,paint),9*k);
        valid[k]=1;
      }
    }
    // Tek pikselden dar üçgenler de en az bir renk örneği bırakmalı.
    for(const o of vertices){
      const k=Math.floor(o.u)+Math.floor(o.v)*size;
      if(valid[k]) continue;
      pixel.set(shade(part,o.p,o.n,o.t,o.sign,ao,paint),9*k);
      valid[k]=1;
    }
  }
  const offsets=[1,-1,size,-size,1+size,1-size,size-1,-1-size];
  for(let r=1;r<=pad+1;r++) for(let i=0;i<valid.length;i++){
    if(valid[i]!==r) continue;
    for(const d of offsets){
      const k=i+d;
      if(valid[k]!==0) continue;
      pixel.copyWithin(k*9,i*9,i*9+9);
      valid[k]=r+1;
    }
  }
  return pixel;
}

export function savePixels(pixel,size,base,quality) {
  for(const [j,key] of ['renk','normal','orm'].entries()){
    const bytes=Buffer.alloc(size*size*3);
    for(let k=0;k<size*size;k++) {
      const src=k*9+j*3;
      for(let i=0;i<3;i++) bytes[k*3+i]=pixel[src+i];
    }
    saveRGB(base+'-'+key+'.webp',size,size,bytes,quality[j]);
  }
}

export function bake(item,base,paint,pad,quality) {
  savePixels(bakePixels(item,paint,pad),item.size,base,quality);
}
