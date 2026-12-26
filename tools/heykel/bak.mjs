import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { LampChannels } from '../../client/src/world/lampLight.js';
import { EntityView } from '../../client/src/world/actors/EntityView.js';
import { setBodyData } from '../../client/src/world/actors/body.js';
import { readRGB,saveRGB } from './lib/io.mjs';
import { render } from './lib/render.mjs';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const args=process.argv.slice(2);
const arg=(name,def)=>args.includes('--'+name)?args[args.indexOf('--'+name)+1]:def;
const mode=arg('pose','dormant'),flash=args.includes('--fener'),view=arg('view','body');
const time=Number(arg('time',mode==='attack'?0.55:0.63));
const speed=({hunt:3.7,patrol:1.25,investigate:1.9,retreat:1.48})[mode]??0;
setBodyData('bashekim',readFileSync('../../client/public/modeller/bashekim.bin'));
const entity=new EntityView(new LampChannels());
const state={mode,x:0,y:0,z:0,yaw:0,speed};
const steps=Math.ceil(time*60);
for(let i=0;i<=steps;i++){
  state.z=steps?speed*time*(1-i/steps):0;
  entity.update(i?time/steps:0,state);
}
entity.root.updateMatrixWorld(true);
function meshData(mesh){
  const geo=mesh.geometry,attr=geo.attributes,vertices=[];
  const size=mesh.name==='cart'?1024:2048;
  const maps=mesh.isSkinnedMesh?['renk','normal','orm'].map(key=>readRGB('bashekim-'+mesh.name+'-'+key+'.webp',size,size)):null;
  for(let i=0;i<attr.position.count;i++){
    const p=new THREE.Vector3();
    mesh.getVertexPosition(i,p);
    p.applyMatrix4(mesh.matrixWorld);
    const vec=attribute=>{
      const d=new THREE.Vector4().fromBufferAttribute(attribute,i);
      d.w=0;
      if(mesh.isSkinnedMesh) mesh.applyBoneTransform(i,d);
      d.applyMatrix4(mesh.matrixWorld).normalize();
      return [d.x,d.y,d.z];
    };
    const t=maps?vec(attr.tangent):[];
    if(maps) t.push(attr.tangent.getW(i));
    vertices.push({p:p.toArray(),n:vec(attr.normal),t,uv:[attr.uv.getX(i),attr.uv.getY(i)]});
  }
  return {vertices,index:geo.index.array,size,maps};
}
const cart=view==='cart',face=view==='face';
const parts=cart?[meshData(entity.cart.mesh)]:[meshData(entity.rig.mesh),meshData(entity.rig.mirror)];
if(!cart && entity.cart.mesh.visible) parts.push(meshData(entity.cart.mesh));
const center=entity.rig.head.getWorldPosition(new THREE.Vector3()).toArray();
const aim=cart?[0,0.59,entity.cart.mesh.position.z]:face?center:[0,1.065,-0.222];
const angle=Number(arg('angle',cart?31:0))*Math.PI/180;
const distance=Number(arg('dist',face?1.08:cart?2.15:4.53));
const eye=[aim[0]+distance*Math.sin(angle),Number(arg('eye',flash?1.62:face?aim[1]:cart?1.16:1.41)),aim[2]-distance*Math.cos(angle)];
const height=Number(arg('height',face?0.49:cart?1.42:2.36));
const h=Number(arg('h',960)),w=Number(arg('w',face||cart?h:Math.round(h*0.75)));
const rgb=render(parts,{w,h,eye,aim,flash,height});
saveRGB('bakis/'+arg('out',view)+'.png',w,h,rgb);
