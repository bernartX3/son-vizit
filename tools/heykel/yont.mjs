import { fileURLToPath } from 'node:url';
import { Model,sub } from './lib/mesh.mjs';
import { atlas } from './lib/atlas.mjs';
import { pack } from './lib/pack.mjs';
import { bake } from './lib/bake.mjs';
import { head } from './head.mjs';
import { hips,coat,pivot } from './coat.mjs';
import { limbs } from './limbs.mjs';
import { trolley } from './trolley.mjs';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const base='../../client/public/modeller/bashekim';
function doctor(){
  const m=new Model();
  m.bone('hips',null,[0,hips,0]);
  m.bone('spine','hips',[0,0,0]);
  m.bone('head','spine',sub(pivot,[0,hips,0]));
  head(m,pivot);
  coat(m);
  limbs(m);
  return m;
}

const items=[];
for(const [name,create,size,pad] of [['doctor',doctor,2048,4],['cart',trolley,1024,3]]){
  console.time(name);
  const model=create();
  const list=atlas(model,size,pad);
  items.push({model,list,size,name,pad});
  console.timeEnd(name);
}
if(!process.argv.includes('--mesh')){
  const { paint }=await import('./paint.mjs');
  for(const item of items){
    if(process.argv.includes('--doctor') && item.name!=='doctor') continue;
    if(process.argv.includes('--cart') && item.name!=='cart') continue;
    console.time(item.name+' bake');
    bake(item,base+'-'+item.name,paint,item.pad,[74,59,47]);
    console.timeEnd(item.name+' bake');
  }
}
pack(base+'.bin',items);
