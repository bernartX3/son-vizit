import { alongX, alongZ, box, corners, half, iron, mint, panel, place, repeat, rod, sides, strip } from './parts.js';
import { bottle, pull } from './hardware.js';

function hinges(x,z,h) {
  return [.22,h/2,h-.22].map(y => rod('brass',.014,.112,[x,y,z],.53,null,6));
}

export function locker({ random }) {
  const angle = random()*.041;
  const slats = (y, n, step) => repeat(n, i => strip('enamel',[.602,.029,.061],
    [0,y+i*step,.007], .64,[.49,0,0]));
  return [
    strip('enamel',[.939,1.936,.034],[0,1.02,-.371],.34),
    ...sides.map(s => box('enamel',[.044,1.948,.761],[s*.458,1.021,0],mint)),
    ...[.061,1.979].map(y => box('enamel',[.954,.087,.775],[0,y,0],mint)),
    ...corners(.409,.321).map(([x,z]) => strip('metal',[.072,.067,.067],[x,.033,z],iron)),
    strip('enamel',[.87,.028,.646],[0,1.713,-.02],.54),
    rod('metal',.014,.876,[0,1.657,-.08],.53,alongX),
    ...hinges(-.427,.377,2),
    ...sides.map(s=>strip('metal',[.049,1.587,.009],[s*.318,.987,-.389],.56)),
    ...place([
      ...[[.111,.266],[.476,1.293],[1.612,1.924]].map(([a,b]) =>
        box('enamel',[.852,b-a,.033],[0,(a+b)/2,0],mint)),
      ...sides.flatMap(s => [strip('enamel',[.127,.327,.033],[s*.361,1.452,0],mint),
        strip('enamel',[.127,.215,.033],[s*.361,.371,0],mint)]),
      ...slats(1.313,3,.059), ...slats(1.54,2,.059), ...slats(.287,5,.042),
      strip('metal',[.288,.127,.018],[0,1.773,.023],iron),
      panel('chart',.249,.094,[0,1.77,.033],.97,[0,0,.019]),
      strip('metal',[.066,.25,.015],[.352,.968,.021],iron),
      ...pull(.352,1.004,.029,.137,true),
      rod('black',.014,.013,[.352,.886,.032],1,alongZ),
    ],[-.427+.427*Math.cos(angle),0,.357+.427*Math.sin(angle)],[0,-angle,0]),
  ];
}

export function cabinet({ random }) {
  return [
    strip('metal',[.87,1.794,.027],[0,.987,-.203],iron),
    ...sides.map(s => box('enamel',[.036,1.754,.388],[s*.426,.987,-.008])),
    ...[.125,1.871].map(y => box('enamel',[.9,.058,.44],[0,y,0],.85)),
    ...corners(.399,.165).map(([x,z]) => rod('metal',.031,.121,[x,.06,z],iron)),
    ...[.731,1.094,1.442].map(y => strip('enamel',[.836,.025,.37],[0,y,-.003],.66)),
    ...sides.flatMap(s => {
      const a = s>0 ? random()*.158 : random()*.055;
      return [
        ...hinges(s*.409,.19,1.9),
        ...place([
          box('enamel',[.408,.589,.033],[0,.447,0],.91),
          box('enamel',[.407,.076,.036],[0,1.799,0],.94),
          ...sides.map(t => strip('enamel',[.042,1.04,.035],[t*.183,1.251,0],.9)),
          panel('glass',.33,1.047,[0,1.248,-.003], [.45,.59,.56]),
          ...[1.093,1.445].map(y => strip('enamel',[.356,.018,.024],[0,y,.006])),
          ...pull(-s*.176,.876,.012,.153,true),
          panel('label',.144,.111,[0,.522,.018],.97,[0,0,random()*.12-.06]),
        ],[s*(.413-.206*Math.cos(a)),0,.177+.206*Math.sin(a)],[0,s*a,0]),
      ];
    }),
    ...bottle(.27,1.107,.083,.225), ...bottle(-.079,.744,.041,.217),
  ];
}

export function drawers({ random }) {
  const loose = Math.floor(9*random());
  return [
    box('enamel',[2.838,2.366,1.913],[0,1.183,-.122],.7),
    strip('black',[2.764,2.293,.048],[0,1.183,.849]),
    ...sides.map(s=>panel('grill',.96,.217,[s*1.42,.39,-.152],.68,[0,s*half,0])),
    ...[.065,2.311].map(y => box('metal',[2.816,.109,2.021],[0,y,-.043],iron)),
    ...repeat(9,i => {
      const x = (i%3-1)*.914, y = .454+Math.floor(i/3)*.734;
      const z = loose===i ? 1.046 : .969;
      return [
        strip('metal',[.867,.686,z-.846],[x,y,(z+.846)/2],iron),
        box('enamel',[.86,.681,.046],[x,y,z],i===loose ? .37 : .59+random()*.31),
        strip('metal',[.263,.127,.017],[x,y+.124,z+.028],iron),
        panel('chart',.224,.088,[x,y+.124,z+.037],.92,[0,0,random()*.061-.031]),
        ...pull(x,y-.104,z+.022,.279),
        ...sides.map(s => rod('metal',.021,.105,[x-.413,y+s*.214,z+.02],.41,null,6)),
      ];
    }),
  ];
}

export function shelf({ random }) {
  const parts = [
    ...corners(1.569,.19).map(([x,z]) => box('metal',[.049,2.1,.045],[x,1.05,z],iron)),
    ...sides.map(s => strip('metal',[.026,3.63,.015],[0,1.053,-.203],.44,[0,0,s*1.02])),
  ];
  for (const y of [.12,.608,1.097,1.586,2.073]) {
    parts.push(box('wood',[3.155,.038,.421],[0,y,0],.83));
    for (const s of sides) parts.push(rod('brass',.015,.012,[s*1.568,y,.214],.63,alongZ,6));
    if (y>2) break;
    for (let x=-1.52; x<1.177; x+=.383) {
      if (random()<.18) continue;
      const w = .287+random()*.082, h = .275+random()*.115, z = .129+random()*.055;
      const t = .5+random()*.45;
      if (random()<.65) {
        const split = random() < .5 ? 2 : 3;
        for (const [first,last] of [[0,split],[split,5]]) {
          const span = w*(last-first)/5-.003;
          const cx = x+w*(first+last)/10, depth = z+random()*.032;
          const height = h-.042*random(), cy = y+.02+height/2;
          const files = panel('files',span,height,[cx,cy,depth+.001],[t,t*.91,t*.83]);
          const [u,,r] = files.uv;
          files.uv[0] = u+(r-u)*first/5;
          files.uv[2] = u+(r-u)*last/5;
          const back = panel('files',span,height,[cx,cy,depth-.303],.67,[0,Math.PI,0]);
          back.uv = files.uv;
          parts.push(strip('card',[span,height,.302],[cx,cy,depth-.151],t*.53),files,back);
        }
      } else {
        parts.push(strip('card',[w,h*.69,.303],[x+w/2,y+.02+h*.345,z-.151],t),
          strip('card',[w+.012,.039,.314],[x+w/2,y+.033+h*.69,z-.151],t*.84),
          panel('chart',.135,.069,[x+w/2,y+.129,z+.002],1,[0,0,.075]));
      }
    }
  }
  return parts;
}
