import { add,sub,unit,cross,dot,mul } from './mesh.mjs';

function* charts(part) {
  const {points,triangles,uv,loop}=part;
  const faces=[],adj=points.map(()=>[]),normals=points.map(()=>[0,0,0]);
  for(let i=0;i<triangles.length;i+=3){
    const ids=triangles.slice(i,i+3), [a,b,c]=ids.map(k=>points[k]);
    const area=cross(sub(b,a),sub(c,a)), face={ids,n:unit(area),area:dot(area,area)};
    faces.push(face);
    for(const k of ids) {
      adj[k].push(face);
      normals[k]=add(normals[k],area);
    }
  }
  if(loop) {
    const stride=uv.findIndex(p=>p[1]>0);
    for(let i=0;i<points.length;i+=stride)
      normals[i]=normals[i+stride-1]=add(normals[i],normals[i+stride-1]);
  }
  part.normals=normals.map(unit);
  if(uv) {
    yield {part,uv,faces};
    return;
  }
  // Geniş düzlemlerden başla. Ortak kenarı olmayan yüzleri aynı adaya taşımıyoruz.
  faces.sort((a,b)=>b.area-a.area);
  for(const seed of faces) {
    if(seed.used) continue;
    const {n}=seed, group=[seed], coords=new Map();
    const u=unit(cross(Math.abs(n[1])<0.88?[0,1,0]:[1,0,0],n)),v=cross(n,u);
    seed.used=true;
    for(const f of group) for(const i of f.ids){
      if(!coords.has(i)) coords.set(i,[dot(u,points[i]),dot(v,points[i])]);
      for(const g of adj[i]){
        if(g.used || dot(g.n,n)<0.48 || dot(f.n,g.n)<0.4) continue;
        if(!g.ids.some(j=>j!==i && f.ids.includes(j))) continue;
        g.used=true;
        group.push(g);
      }
    }
    yield {part,uv:coords,faces:group};
  }
}

function prepare(chart) {
  const {uv,part}=chart;
  const vertices=[],indices=[],ids=new Map();
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const {ids:face} of chart.faces) for(const k of face){
    if(!ids.has(k)){
      const [x,y]=uv.get?.(k)??uv[k];
      x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
      ids.set(k,vertices.push({p:part.points[k],n:part.normals[k],u:x,v:y,t:[0,0,0],b:[0,0,0]})-1);
    }
    indices.push(ids.get(k));
  }
  const w=x1-x0,h=y1-y0,density=part.density??1;
  for(const o of vertices){
    const x=(o.u-x0)/(w||1),y=(o.v-y0)/(h||1);
    o.u=w<h?x:y; o.v=w<h?y:x;
  }
  return {vertices,indices,part,width:Math.min(w,h)*density,height:Math.max(w,h)*density};
}

function place(list,size,pad,scale) {
  const rows=new Uint16Array(size);
  for(const c of list){
    c.w=Math.max(2,Math.ceil(c.width*scale));
    c.h=Math.max(2,Math.ceil(c.height*scale));
    const width=c.w+pad*2+1,height=c.h+pad*2+1;
    let best=size,x=0;
    for(let i=0;i<=size-width;){
      let y=0,jump=i+1;
      for(let j=i;j<i+width;j++) {
        if(rows[j]>=y){y=rows[j];jump=j+1;}
        if(y>=best) break;
      }
      if(y<best){best=y;x=i;}
      if(!best) break;
      i=jump;
    }
    if(best+height>size) return false;
    rows.fill(best+height,x,x+width);
    c.x=x+pad+0.5; c.y=best+pad+0.5;
  }
  return true;
}

function tangents({vertices,indices}) {
  for(let i=0;i<indices.length;i+=3){
    const tri=indices.slice(i,i+3).map(k=>vertices[k]), [a,b,c]=tri;
    const e=sub(b.p,a.p),f=sub(c.p,a.p);
    const d=Math.sign((b.u-a.u)*(c.v-a.v)-(c.u-a.u)*(b.v-a.v));
    const t=unit(sub(mul(e,d*(c.v-a.v)),mul(f,d*(b.v-a.v))));
    const bit=unit(sub(mul(f,d*(b.u-a.u)),mul(e,d*(c.u-a.u))));
    for(const o of tri) {o.t=add(o.t,t);o.b=add(o.b,bit);}
  }
  for(const o of vertices){
    if(!dot(o.n,o.n)) o.n=[0,1,0];
    o.t=unit(sub(o.t,mul(o.n,dot(o.n,o.t))));
    if(dot(o.t,o.t)<0.9) o.t=unit(cross(o.n,Math.abs(o.n[0])<0.9?[1,0,0]:[0,1,0]));
    o.sign=dot(cross(o.n,o.t),o.b)<0?-1:1;
  }
}

export function atlas(model,size,pad) {
  const list=model.parts.flatMap(part=>Array.from(charts(part),prepare)).sort((a,b)=>b.height-a.height);
  let lo=0,hi=size*6;
  for(let i=0;i<14;i++){
    const mid=(lo+hi)/2;
    if(place(list,size,pad,mid)) lo=mid;
    else hi=mid;
  }
  if(!place(list,size,pad,lo)) throw Error('Atlas doldu');
  for(const c of list){
    for(const o of c.vertices){
      o.u=c.x+c.w*o.u; o.v=c.y+c.h*o.v;
    }
    tangents(c);
  }
  console.log(list.length,'ada,',Math.floor(lo),'piksel/m');
  return list;
}
