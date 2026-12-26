const { abs, min, max, sqrt } = Math;
export const sat = x => max(0, min(1, x));
export const mix = (a,b,t) => a+(b-a)*t;
export const soft = (a,b,k) => {
  const h = max(0,k-abs(a-b));
  return k ? min(a,b)-h*h*0.25/k : min(a,b);
};
export const cut = (a,b,k=0) => -soft(-a,b,k);

export function oval([a,b,c], [u,v,w]) {
  const r = min(u,v,w);
  return (x,y,z) => {
    x=(x-a)/u; y=(y-b)/v; z=(z-c)/w;
    const q=x*x+y*y+z*z;
    return q ? (q-sqrt(q))/sqrt((x/u)**2+(y/v)**2+(z/w)**2) : -r;
  };
}

export function box([a,b,c], [u,v,w], r=0) {
  return (x,y,z) => {
    x=abs(x-a)-u+r; y=abs(y-b)-v+r; z=abs(z-c)-w+r;
    return min(0,max(x,y,z))+sqrt(max(x,0)**2+max(y,0)**2+max(z,0)**2)-r;
  };
}

export function capsule([a,b,c],[u,v,w],r,s=r) {
  u-=a; v-=b; w-=c;
  const l=sqrt(u*u+v*v+w*w);
  if(l<=abs(r-s)) return oval(r>=s?[a,b,c]:[u+a,v+b,w+c],Array(3).fill(max(r,s)));
  const k=(r-s)/l, q=sqrt(1-k*k);
  u/=l; v/=l; w/=l;
  return (x,y,z) => {
    x-=a; y-=b; z-=c;
    const h=x*u+y*v+z*w, d=x*x+y*y+z*z;
    const p=sqrt(max(0,d-h*h)), t=h*q-p*k;
    return t<=0 ? sqrt(d)-r : t>=l*q ? sqrt(max(0,d+l*(l-2*h)))-s : p*q+h*k-r;
  };
}

export function sweep(points,r) {
  const path=points.slice(1).map((b,i)=>capsule(points[i],b,points[i][3]??r,b[3]??r));
  return (x,y,z)=>{
    let d=Infinity;
    for(let i=0;i<path.length;i++) d=min(d,path[i](x,y,z));
    return d;
  };
}

export const sheet = (height,half,edge) => (x,y,z) => max(abs(z-height(x,y))-half,edge(x,y));
export const warp = (field,move) => (x,y,z,hit) => field(...move(x,y,z),hit);
export const relief = (field,delta) => (x,y,z,hit) => field(x,y,z,hit)-delta(x,y,z);

export class Sculpt {
  shapes=[];
  add(bone,mat,field,k=0,subtract=false) {
    this.shapes.push({bone,mat,field,k,subtract});
    return this;
  }

  distance = (x,y,z,hit) => {
    let d=Infinity;
    for(let i=0;i<this.shapes.length;i++){
      const shape=this.shapes[i];
      const p=shape.field(x,y,z);
      if(hit && (shape.subtract ? -p>d : p<d)) hit.mat=shape.mat;
      d=shape.subtract ? cut(d,p,shape.k) : soft(d,p,shape.k);
    }
    return d;
  };

  weights(p,parents,width=0.024,limit=4) {
    const ds=new Map();
    for(const {field,bone,subtract} of this.shapes) {
      if(!subtract) ds.set(bone,min(ds.get(bone)??Infinity,field(...p)));
    }
    const list=[...ds].sort((a,b)=>a[1]-b[1]);
    const [nearest,d]=list[0];
    return list.filter(([b])=>b===nearest || parents[b]===nearest || parents[nearest]===b)
      .slice(0,limit).map(([b,f])=>[b,Math.exp((d-f)/width)]);
  }
}

export function gradient(field,x,y,z,e=0.00055) {
  const u=field(x+e,y,z)-field(x-e,y,z);
  const v=field(x,y+e,z)-field(x,y-e,z);
  const w=field(x,y,z+e)-field(x,y,z-e);
  const l=sqrt(u*u+v*v+w*w)||1;
  return [u/l,v/l,w/l];
}
