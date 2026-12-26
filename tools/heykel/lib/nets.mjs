import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;

export function surface(field,lo,hi,h,target) {
  const [nx,ny,nz]=hi.map((v,i)=>Math.ceil((v-lo[i])/h)+1);
  const n=nx*ny*nz, grid=new Float32Array(n).fill(NaN), ids=new Uint32Array(n);
  const stride=[1,nx,nx*ny], corner=[];
  for(let i=0;i<8;i++) corner.push((i&1)+(i>>1&1)*nx+(i>>2)*nx*ny);
  const verts=[], faces=[], B=6;
  const active=[];
  // Bloğun köşeleri aynı işaretli olsa bile ince kumaşı merkez uzaklığıyla yakala.
  for(let z=0;z<nz-1;z+=B) for(let y=0;y<ny-1;y+=B) for(let x=0;x<nx-1;x+=B) {
    if(Math.abs(field(lo[0]+(x+B/2)*h,lo[1]+(y+B/2)*h,lo[2]+(z+B/2)*h))>h*B*1.45) continue;
    for(let k=z;k<=Math.min(nz-1,z+B);k++) for(let j=y;j<=Math.min(ny-1,y+B);j++) {
      for(let i=x;i<=Math.min(nx-1,x+B);i++) {
        const id=i+nx*(j+ny*k);
        if(Number.isNaN(grid[id])) grid[id]=field(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);
      }
    }
    for(let k=z;k<Math.min(nz-1,z+B);k++) for(let j=y;j<Math.min(ny-1,y+B);j++) {
      for(let i=x;i<Math.min(nx-1,x+B);i++) {
        const id=i+nx*(j+ny*k);
        let mask=0;
        for(let c=0;c<8;c++) if(grid[id+corner[c]]<0) mask|=1<<c;
        if(!mask || mask===255) continue;
        let sx=0,sy=0,sz=0,count=0;
        for(let c=0;c<7;c++) for(let a=0;a<3;a++) {
          const bit=1<<a;
          if((c&bit) || !((mask>>c ^ mask>>(c+bit))&1)) continue;
          const idx=id+corner[c], u=grid[idx], t=u/(u-grid[idx+stride[a]]);
          sx+=(c&1)+(a===0?t:0); sy+=(c>>1&1)+(a===1?t:0); sz+=(c>>2)+(a===2?t:0);
          count++;
        }
        ids[id]=verts.length/3+1;
        verts.push(lo[0]+h*(i+sx/count),lo[1]+h*(j+sy/count),lo[2]+h*(k+sz/count));
        active.push(id);
      }
    }
  }
  for(const id of active) for(let a=0;a<3;a++){
    if((grid[id]<0)===(grid[id+stride[a]]<0)) continue;
    const u=stride[(a+1)%3],v=stride[(a+2)%3];
    const i=ids[id]-1,j=ids[id-u]-1,k=ids[id-u-v]-1,l=ids[id-v]-1;
    if(Math.min(j,k,l)<0) {
      const at=[id%nx,Math.floor(id/nx)%ny,Math.floor(id/nx/ny)].map((v,i)=>(lo[i]+v*h).toFixed(3));
      throw Error(`Yüzey ${at} noktasında kopuyor (hacim ${lo} … ${hi}): ya sınır dar ya da alan uzaklığı abartıyor`);
    }
    if(grid[id]<0) faces.push(i,j,k,i,k,l);
    else faces.push(i,l,k,i,k,j);
  }
  if(!faces.length) throw Error('Boş alan: '+lo);
  const [indices]=MeshoptSimplifier.simplify(new Uint32Array(faces),new Float32Array(verts),3,
    Math.min(faces.length,3*target),1);
  const remap=new Map(), points=[], triangles=[];
  for(const id of indices){
    if(!remap.has(id)) remap.set(id,points.push(verts.slice(id*3,id*3+3))-1);
    triangles.push(remap.get(id));
  }
  return {points,triangles};
}
