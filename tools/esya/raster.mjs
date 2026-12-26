import { Vector3 } from 'three';

const fract = x => x-Math.floor(x);
const norm = (x,y,z) => new Vector3(x,y,z).normalize();
const color = { metal:[144,137,122], wood:[138,96,65], concrete:[126,122,114], wall:[164,154,131],
  terrazzo:[125,113,98], plaster:[191,184,166], item:[255,255,255] };

function project(meshes, dir, width, height) {
  const right = norm(dir.z,0,-dir.x);
  const up = dir.clone().cross(right);
  const points = meshes.map(mesh => mesh.vertices.map(p => new Vector3(right.dot(p),-up.dot(p),dir.dot(p))));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for (const group of points) for (const {x,y} of group) {
    x0=Math.min(x,x0); x1=Math.max(x,x1); y0=Math.min(y,y0); y1=Math.max(y,y1);
  }
  const k = Math.min(.89*width/(x1-x0),.832*height/(y1-y0));
  const ox = width/2-k*(x0+x1)/2, oy = height*.479-k*(y0+y1)/2;
  for (const group of points) for (const p of group) {
    p.x=p.x*k+ox; p.y=p.y*k+oy;
  }
  return {points,k,ox,oy,right,up,dir,width,height,depth:new Float32Array(width*height).fill(-Infinity)};
}

function draw(meshes, camera, shade) {
  const {points,width,height,depth} = camera;
  for (const [m,mesh] of meshes.entries()) {
    const v=points[m], ids=mesh.index;
    for (let i=0;i<ids.length;i+=3) {
      const a=ids[i], b=ids[i+1], c=ids[i+2];
      const A=v[a], B=v[b], C=v[c];
      const x0=Math.floor(Math.min(A.x,B.x,C.x)), x1=Math.ceil(Math.max(A.x,B.x,C.x));
      const y0=Math.floor(Math.min(A.y,B.y,C.y)), y1=Math.ceil(Math.max(A.y,B.y,C.y));
      const dx=B.x-A.x, dy=B.y-A.y, ex=C.x-A.x, ey=C.y-A.y;
      const det=dx*ey-dy*ex;
      if (det>=-1e-7) continue;
      if (shade) {
        const [p,q,r]=[a,b,c].map(j=>mesh.vertices[j]);
        const [du,dv]=[0,1].map(j=>mesh.uv[b*2+j]-mesh.uv[a*2+j]);
        const [eu,ev]=[0,1].map(j=>mesh.uv[c*2+j]-mesh.uv[a*2+j]);
        const sign=Math.sign(du*ev-dv*eu);
        const e=q.clone().sub(p), f=r.clone().sub(p);
        mesh.tangent=e.clone().multiplyScalar(ev*sign).addScaledVector(f,-dv*sign).normalize();
        mesh.bitangent=f.multiplyScalar(du*sign).addScaledVector(e,-eu*sign).normalize();
      }
      for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) {
        const u=((x-A.x)*ey-(y-A.y)*ex)/det, w=(dx*(y-A.y)-dy*(x-A.x))/det;
        if (u<0 || w<0 || u+w>1) continue;
        const z=A.z*(1-u-w)+B.z*u+C.z*w, id=y*width+x;
        if (z<=depth[id]) continue;
        depth[id]=z;
        if (shade) shade(mesh,a,b,c,1-u-w,u,w,x,y,id);
      }
    }
  }
}

function shadow(p,l) {
  const x=Math.round(l.right.dot(p)*l.k+l.ox), y=Math.round(-l.up.dot(p)*l.k+l.oy);
  if (x<1 || x>=l.width-1 || y<1 || y>=l.height-1) return 1;
  let s=0;
  const z=l.dir.dot(p)+2/l.k;
  for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) if (l.depth[(y+i)*l.width+x+j]<z) s++;
  return .1+s*.1;
}

export function render(meshes, maps, pixels, tile, w, h, cols, yaw, pitch, torch) {
  for (const m of meshes) m.vertices=Array.from({length:m.position.length/3},(_,i)=>new Vector3().fromArray(m.position,i*3));
  const eye=norm(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  const cam=project(meshes,eye,w,h);
  const lightDir=torch ? eye.clone().add(norm(-.2,.4,0).multiplyScalar(.13)).normalize()
    : eye.clone().addScaledVector(cam.right,-.97).addScaledVector(cam.up,1.23).normalize();
  const light=project(meshes,lightDir,1024,1024);
  draw(meshes,light);
  const half=eye.clone().add(lightDir).normalize();
  const pos=new Vector3(), normal=new Vector3();
  const col=tile%cols*w, row=Math.floor(tile/cols)*h;
  const base=(x,y)=>((row+y)*w*cols+col+x)*3;
  const beam=(x,y)=>Math.exp(-(((x/w-.5)**2+(y/h-.47)**2)*12));
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const id=base(x,y), a=torch?13+beam(x,y)*29:39+beam(x,y)*34;
    pixels[id]=a*.89; pixels[id+1]=a*.98; pixels[id+2]=a;
  }
  draw(meshes,cam,(m,a,b,c,f,g,k,x,y)=>{
    const mix=(arr,d,i)=>arr[a*d+i]*f+arr[b*d+i]*g+arr[c*d+i]*k;
    pos.copy(m.vertices[a]).multiplyScalar(f).addScaledVector(m.vertices[b],g).addScaledVector(m.vertices[c],k);
    normal.set(mix(m.normal,4,0),mix(m.normal,4,1),mix(m.normal,4,2)).normalize();
    const u=fract(mix(m.uv,2,0)), v=fract(1-mix(m.uv,2,1));
    const map=maps[m.material];
    let albedo=color[m.material], idx=0, rough=.63, noise=1;
    if (map) {
      idx=((v*1024|0)*1024+(u*1024|0))*3;
      albedo=map[0]; rough=map[2][idx+1]/255;
      normal.addScaledVector(m.tangent,map[1][idx]/127.5-1).addScaledVector(m.bitangent,map[1][idx+1]/127.5-1).normalize();
    } else if (m.material!=='item') {
      noise=.93+.14*fract(Math.sin((u*167+v*229)*77)*4678);
      if (m.material==='wood') noise+=.067*Math.sin(u*247+Math.cos(v*15)*2)+.05*Math.sin(u*63+v*7);
      else noise+=.052*Math.sin(u*34+v*19+3*Math.sin(v*7))*Math.sin(u*23-v*71)+.049*Math.sin(u*57+v*44);
    }
    const direct=Math.max(0,normal.dot(lightDir))*shadow(pos,light)*(torch ? beam(x,y)*3.3 : 1.09);
    const highlight=Math.pow(Math.max(0,normal.dot(half)),6+(1-rough)**3*217)*direct*(1-rough)*66;
    const rim=(1-Math.abs(normal.dot(eye)))**3;
    const i=base(x,y);
    for(let j=0;j<3;j++) {
      const ambient=(torch?.033:.28)*(1+normal.y*.47)*(1+j*.14);
      const lit=ambient+direct*(1-j*(torch?.195:.068))+rim*(torch?.025:.169);
      const tint=mix(m.color,4,j)/255;
      pixels[i+j]=Math.min(255,albedo[idx+j]*noise*Math.sqrt(tint*lit)+highlight+rim*6);
    }
  });
}
