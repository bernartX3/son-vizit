import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { identity,sub,unit } from './mesh.mjs';

function encodeWeights(o,part,model) {
  const pairs=(part.weights?.(o.p)??[[part.bone,1]]).filter(p=>p[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const sum=pairs.reduce((n,p)=>n+p[1],0);
  let remaining=255;
  const bones=[0,0,0,0],weights=[0,0,0,0];
  if(!sum) throw Error('Ağırlık yok');
  for(let i=0;i<pairs.length;i++){
    const [name,w]=pairs[i];
    const id=model.bones.findIndex(b=>b.name===name);
    if(id<0 || id>255) throw Error('Geçersiz kemik '+name);
    bones[i]=id;
    weights[i]=i===pairs.length-1 ? remaining : Math.min(remaining,Math.round(255*w/sum));
    remaining-=weights[i];
  }
  return [...bones,...weights];
}

// Uzak görünüş aynı köşeleri kullanır, yalnız daha az üçgenle: ikinci köşe takımı taşınmaz.
function thin(list,target) {
  const points=[],indices=[];
  for(const {part,vertices,indices:ids} of list) {
    const first=points.length/3, transform=part.transform??identity;
    for(const o of vertices) points.push(...transform(o.p));
    for(const id of ids) indices.push(first+id);
  }
  const [result,error]=MeshoptSimplifier.simplify(new Uint32Array(indices),new Float32Array(points),3,3*target,0.05);
  console.log('  uzak',result.length/3,'üçgen, hata',error.toFixed(4));
  return result;
}

/** Tek bedenin köşeleri ve üçgenleri. `x`, `y`: ortak doku sayfasındaki yerinin köşesi. */
export function encode({name,size,model,list,sheet=name,far,x=0,y=0}) {
  const count=list.reduce((n,c)=>n+c.vertices.length,0);
  const indices=list.reduce((n,c)=>n+c.indices.length,0);
  if(count>65535) throw Error('16 bit dizin sınırı');
  const distant=far?thin(list,far):[];
  const buf=Buffer.alloc(count*32+2*(indices+distant.length));
  let v=0,i=count*32;
  for(const {part,vertices,indices:ids} of list){
    const transform=part.transform??identity;
    const origin=transform([0,0,0]);
    const dir=a=>unit(sub(transform(a),origin));
    for(const id of ids) i=buf.writeUInt16LE(v/32+id,i);
    for(const o of vertices){
      for(const f of transform(o.p)) v=buf.writeInt16LE(Math.round(f*10000),v);
      for(const f of [...dir(o.n),...dir(o.t),o.sign]) v=buf.writeInt16LE(Math.round(f*32767),v);
      for(const f of [o.u+x,o.v+y]) v=buf.writeUInt16LE(Math.round(f/size*65535),v);
      for(const f of encodeWeights(o,part,model)) v=buf.writeUInt8(f,v);
    }
  }
  for(const id of distant) i=buf.writeUInt16LE(id,i);
  console.log(name,count,'köşe,',indices/3,'üçgen,',buf.length,'bayt');
  return {header:{name,count,indices,far:distant.length,size,sheet,marks:model.marks,bones:model.bones},data:buf};
}

export function write(path,items) {
  const json=Buffer.from(JSON.stringify(items.map(i=>i.header))),prefix=Buffer.alloc(8);
  prefix.write('SV01'); prefix.writeUInt32LE(json.length,4);
  writeFileSync(path,Buffer.concat([prefix,json,...items.map(i=>i.data)]));
}

export const pack=(path,items)=>write(path,items.map(encode));
