import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Matrix4 } from 'three';
import { buildHospital } from '../../shared/level/hastane.js';
import { GeometryBatch } from '../../client/src/world/geometryBatch.js';
import { MODEL_TYPES, modelParts, itemParts, doorParts, chainParts, partGeometry } from '../../client/src/world/props.js';
import { render } from './raster.mjs';

const py = fileURLToPath(new URL('png.py',import.meta.url));
function png(args, input) {
  const file = new URL('bakis/pixels-' + process.pid + '.bin',import.meta.url);
  const fd = openSync(file,'wx+');
  try {
    if (input) writeFileSync(file,input);
    execFileSync('python',[py,...args],{stdio:input?[fd,'inherit','inherit']:['inherit',fd,'inherit']});
    if (!input) return readFileSync(file);
  } finally {
    closeSync(fd);
    unlinkSync(file);
  }
}
const args=process.argv.slice(2);
const opt=(key,fallback)=>args.find(s=>s.startsWith('--'+key+'='))?.split('=')[1] ?? fallback;
const metres={bedding:1.08,enamel:.87,sheet:1,metal:2};
const maps={};
for (const name of ['bedding','enamel','sheet']) {
  const files=['','-n','-r'].map(s=>fileURLToPath(new URL('../../client/public/dokular/'+name+s+'.webp',import.meta.url)));
  const buf=png(['maps',...files]);
  maps[name]=[0,1,2].map(i=>buf.subarray(i*3*1024**2,(i+1)*3*1024**2));
}
const names=args.filter(s=>!s.startsWith('--'));
if (!names.length) names.push(...MODEL_TYPES,'door','chain','key:kat1','key:bodrum','fuse','cutter','battery','pills');
const cols=Number(opt('cols',Math.min(5,names.length))), rows=Math.ceil(names.length/cols);
const w=2*Number(opt('size',names.length===1?920:362)), h=2*Math.round(w*.4);
const pixels=Buffer.alloc(w*h*cols*rows*3);
const seed=Number(opt('seed',3));
const labels=[];
const level = args.includes('--takili') ? buildHospital() : null;

function mounted(name, batch) {
  function add(parts, transform) {
    for (const p of parts) {
      const {geometry,matrix} = partGeometry(p);
      batch.addPart({zone:'',material:p.m,geometry,matrix:matrix.premultiply(transform),tint:p.tint,floorY:name==='chain'?-1.1:0});
    }
  }
  if (name==='fusebox') {
    const prop = level.props.find(p=>p.type==='fusebox');
    const ref = level.stations.find(s=>s.type==='fusebox');
    for (const dx of [-.25,0,.25]) {
      add(itemParts('fuse'),new Matrix4().makeRotationZ(Math.PI/2).multiply(new Matrix4().makeScale(2.4,2.4,2.4))
        .setPosition(ref.x-prop.x+dx,ref.y-prop.y,ref.z-prop.z));
    }
  }
  if (name==='chain') {
    const ref = level.stations.find(s=>s.type==='chain');
    for (const d of level.doors.filter(d=>d.lock==='chain')) {
      add(doorParts(d),new Matrix4().makeRotationY(d.dir===1?0:Math.PI).setPosition(d.hinge-ref.x,d.y-ref.y,d.at-ref.z));
    }
  }
}
for (const [i,name] of names.entries()) {
  const batch=new GeometryBatch({lamps(){}},m=>metres[m]??1);
  const extras=!args.includes('--sade');
  const options={seed,meal:extras,sheet:extras,shroud:extras,dead:args.includes('--asili')?'hanging':null};
  const parts=name==='door'?doorParts({width:1.24,height:2.3,thickness:.05}):name==='chain'?chainParts():
    itemParts(name)??modelParts(name,options);
  for (const p of parts) {
    batch.addPart({zone:'',material:p.m,...partGeometry(p),tint:p.tint,floorY:itemParts(name)||name==='chain'?-1:0,
      longAxis:p.size?.indexOf(Math.max(...p.size))});
  }
  if (level) mounted(name,batch);
  const meshes=batch.pack();
  const count=meshes.reduce((s,m)=>s+m.index.length/3,0);
  const low=['deskBody','tubeBody','surgicalLight','pendant','bulbBody'].includes(name);
  const flat=['papers','rubble','cutter','battery','fuse','key:kat1','key:bodrum'].includes(name);
  const pitch=Number(opt('pitch',level ? .1 : flat ? 1.014:low?-.546:.344));
  const yaw=Number(opt('yaw',level && name==='chain'?3.03:.487));
  render(meshes,maps,pixels,i,w,h,cols,yaw,pitch,args.includes('--fener'));
  labels.push(name+'   '+count+' / '+meshes.length);
}
png([opt('out','levha'),w,h,cols,rows,...labels],pixels);
