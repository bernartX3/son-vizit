import './node.mjs';
import { Vector3,Box3 } from 'three';
import { LampChannels } from '../../client/src/world/lampLight.js';
import { EntityView } from '../../client/src/world/actors/EntityView.js';
import { CollisionWorld } from '../../shared/collision.js';

const lamps = new LampChannels();
const wall = process.argv.includes('--wall');
lamps.collision = new CollisionWorld([
  {x0:-2,y0:-0.1,z0:-2,x1:2,y1:0,z1:2},
  {x0:-2,y0:0,z0:wall?-0.68:-2,x1:2,y1:3,z1:wall?-0.57:-1.93},
  {x0:wall?0.36:1.9,y0:0,z0:-2,x1:2,y1:3,z1:2},
]);
const v=new EntityView(lamps);
const mesh=v.rig.mesh;
const bounds=new Box3(),p=new Vector3();
for(const [mode,speed] of Object.entries({dormant:0,patrol:1.25,investigate:1.9,hunt:3.7,attack:0,search:0.6,retreat:1.48})){
  const s={mode,speed,x:0,y:0,z:0,yaw:0,stride:0};
  bounds.makeEmpty();
  let min=1,front=0,side=0;
  const skin=mesh.geometry.attributes.skinIndex;
  for(let i=0;i<72;i++){
    s.stride+=speed/60;
    v.update(1/60,s);
    if(i%3) continue;
    v.root.updateMatrixWorld(true);
    for(let j=0;j<skin.count;j++) {
      mesh.getVertexPosition(j,p);
      bounds.expandByPoint(p);
      const bone=mesh.skeleton.bones[skin.getX(j)].name;
      if(/hand|finger|saw/.test(bone)){
        min=Math.min(min,p.y); front=Math.min(front,p.z); side=Math.max(side,p.x);
      }
    }
  }
  const pretty=vec=>vec.toArray().map(v=>v.toFixed(3)).join(' ');
  console.log(mode,pretty(bounds.min),pretty(bounds.max),'el ve testere',min.toFixed(3),front.toFixed(3),side.toFixed(3));
  if(!wall){
    for(let j=0;j<1000;j++) v.update(1/60,s);
    const start=performance.now();
    for(let j=0;j<10000;j++) {
      s.stride+=speed/60;
      v.update(1/60,s);
    }
    console.log('update',((performance.now()-start)/10000).toFixed(4),'ms');
  }
}
