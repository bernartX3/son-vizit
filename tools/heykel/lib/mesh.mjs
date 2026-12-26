import { surface } from './nets.mjs';
import { mix } from './sdf.mjs';

export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const mul=(a,f)=>a.map(x=>x*f);
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const unit=a=>mul(a,1/(Math.sqrt(dot(a,a))||1));
export const normal=(a,b,c)=>unit(cross(sub(b,a),sub(c,a)));
export const identity=p=>p;
export const turn=(a,p)=> ([x,y,z])=>add(p,[x*Math.cos(a)-y*Math.sin(a),y*Math.cos(a)+x*Math.sin(a),z]);

export class Model {
  bones=[];
  parents={};
  parts=[];
  bone(name,parent,position,z=0) {
    this.bones.push({name,parent,position,z});
    this.parents[name]=parent;
    return name;
  }

  sculpt(s,lo,hi,step,count,options={}) {
    const mesh=surface(s.distance,lo,hi,step,count);
    const weights=p=>s.weights(p,this.parents,options.blend,options.limit);
    this.parts.push({...mesh,field:s.distance,weights,...options});
  }

  grid(bone,mat,n,m,sample,size,options={}) {
    const points=[],uv=[],triangles=[];
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++){
      const u=i/n,v=j/m;
      points.push(sample(u,v,i,j));
      uv.push([size[0]*u,size[1]*v]);
      if(i && j){
        const k=points.length-1;
        triangles.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
      }
    }
    this.parts.push({bone,mat,points,triangles,uv,...options});
  }

  tube(bone,mat,path,r,n=7,options={}) {
    const axes=[],lengths=[0];
    for(let j=0;j<path.length;j++){
      const axis=unit(sub(path[Math.min(j+1,path.length-1)],path[Math.max(j-1,0)]));
      const ref=j ? axes[j-1][1] : Math.abs(axis[0])<0.9?[1,0,0]:[0,1,0];
      const u=unit(cross(ref,axis));
      axes.push([u,cross(axis,u)]);
      if(j) lengths.push(lengths[j-1]+Math.hypot(...sub(path[j],path[j-1])));
    }
    this.grid(bone,mat,n,path.length-1,(t,v,i,j)=>{
      const [u,w]=axes[j], a=2*Math.PI*t, radius=Array.isArray(r)?r[j]:r;
      return add(path[j],add(mul(u,Math.cos(a)*radius),mul(w,Math.sin(a)*radius)));
    },[Math.PI*2*(Array.isArray(r)?Math.max(...r):r),lengths.at(-1)],{loop:true,...options});
  }

  bar(bone,mat,p,size,options={}) {
    for(let a=0;a<3;a++) for(const s of [-1,1]) {
      const b=(a+1)%3,c=(a+2)%3;
      this.grid(bone,mat,1,1,(u,v)=>{
        const q=p.slice();
        q[a]+=s*size[a]/2; q[b]+=s*(u-0.5)*size[b]; q[c]+=(v-0.5)*size[c];
        return q;
      },[size[b],size[c]],options);
    }
  }

  lathe(bone,mat,[x,y,z],profile,n=12,options={}) {
    const radius=Math.max(...profile.map(p=>p[0]));
    let h=0;
    for(let j=1;j<profile.length;j++) h+=Math.hypot(...sub(profile[j],profile[j-1]));
    this.grid(bone,mat,n,profile.length-1,(t,v,i,j)=>{
      const [r,d]=profile[j],a=t*2*Math.PI;
      return [x+r*Math.sin(a),y+d,z+r*Math.cos(a)];
    },[2*Math.PI*radius,h],{loop:true,...options});
  }

  ribbon(bone,mat,left,right,n,depth,options={}) {
    const at=(u,v,d)=>add(left(v).map((x,i)=>mix(x,right(v)[i],u)),mul(depth,d));
    const w=Math.hypot(...sub(right(0.5),left(0.5))), h=Math.hypot(...sub(left(1),left(0)));
    this.grid(bone,mat,2,n,(u,v)=>at(u,v,0),[w,h],options);
    for(let s=0;s<=1;s++)
      this.grid(bone,mat,1,n,(u,v)=>at(s,v,u),[Math.hypot(...depth),h],options);
  }
}
