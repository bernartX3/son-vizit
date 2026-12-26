import { alongX, alongZ, box, cloth, corners, half, iron, lathe, mint, panel, repeat, ring, rod, sides, strip, tube } from './parts.js';

export function ivstand({ random }) {
  const s = random()>.5 ? 1 : -1;
  return [
    lathe('metal',[[.037,.044],[.028,.083],[.018,.104],[.014,1.114],[.01,1.117],[.01,1.803]],[0,0,0],.79,null,9),
    rod('brass',.025,.074,[0,1.113,0],.77),
    rod('black',.016,.06,[.027,1.119,0],1,alongX),
    ...repeat(4,i=>{
      const a = i*half;
      const x = .136*Math.sin(a), z = .136*Math.cos(a);
      return [tube('metal',.009,[[0,.067,0],[x,.045,z],[x,.019,z]],.55),rod('black',.017,.034,[x,.017,z])];
    }),
    tube('metal',.006,[[-.149,1.852,0],[-.137,1.803,0],[.136,1.803,0],[.149,1.852,0]],.71),
    tube('brass',.004,[[s*.069,1.713,0],[s*.112,1.813,0],[s*.152,1.713,0]],.78),
    lathe('amber',[[.018,1.536],[.018,1.58],[.046,1.602],[.047,1.726],[0,1.73]],[s*.109,0,0],.79),
    rod('label',.048,.077,[s*.109,1.665,0],1,[0,Math.PI,0],12,true),
    rod('black',.024,.035,[s*.109,1.54,0]),
    rod('glass',.012,.076,[s*.108,1.461,.012],.91),
    tube('linen',.004,[[s*.109,1.533,0],[s*.109,1.38,.02],[s*.079,1.22,.068],
      [s*.045,.791,.124],[s*.087,.616,.111],[s*.122,.582,.077],[s*.145,.644,.039],[s*.136,.952,.013]],.84,5),
  ];
}

export function screen({ random }) {
  const curtain = (w,at,rot,n) => {
    const phase = random()*6;
    return [
      cloth('linen',w,[[1.769,0],[1.598,0],[.863,0],[.264,0]],at,[.314,.623,.545],rot,
        {phase,folds:n,amp:.024,skew:.024,hem:.071}),
      ...repeat(n,i=>{
        const x = ((i+.5)/n-.5)*w;
        return ring('brass',.044,.005,[at[0]+(rot?0:x),1.805,at[2]+(rot?x:0)],.66,rot?null:[0,half,0],8,4);
      }),
    ];
  };
  return [
    ...corners(.743,.319).flatMap(([x,z])=>[
      rod('enamel',.019,1.852,[x,.926,z],.78),
      rod('black',.028,.062,[x,.032,z]),
    ]),
    rod('metal',.017,1.482,[0,1.84,-.319],.62,alongX),
    ...curtain(1.436,[0,0,-.319],null,7),
    ...sides.flatMap(s=>[
      rod('metal',.016,.641,[s*.743,1.84,0],.61,alongZ),
      ...curtain(.59,[s*.743,0,0],[0,half,0],3),
    ]),
  ];
}

export function pillar() {
  return [
    box('wall',[.388,3.67,.388],[0,1.845,0],.97,null,.024),
    ...[[.101,.202,.451],[.227,.058,.422],[3.463,.072,.417],[3.602,.193,.473]].map(([y,h,d]) =>
      box(y<1?'terrazzo':'plaster',[d,h,d],[0,y,0],.83)),
    ...sides.flatMap(s=>[
      strip('wood',[.419,.032,.419],[0,s<0?.292:3.404,0],.69),
      ...sides.map(t=>strip('metal',[.026,1.133,.022],[s*.181,.831,t*.181],iron)),
    ]),
  ];
}

export function railing({ length = 2.36, climb = 0, base = 0 }) {
  const run = Math.hypot(length,climb);
  const rot = [0,0,Math.atan2(climb,length)];
  const n = Math.min(68,Math.max(1,Math.round(length/.157)));
  return [
    box('wood',[run,.056,.081],[0,base+climb/2+.973,0],.9,rot),
    ...[.111,.806,.923].map(y=>strip('metal',[run,.022,.034],[0,base+climb/2+y,0],iron,rot)),
    ...repeat(n+1,i=>{
      const x = (i/n-.5)*length, y = base+climb*i/n;
      if (i%7 && i!==n) return strip('metal',[.016,.837,.016],[x,y+.519,0],iron);
      return [box('metal',[.047,.978,.047],[x,y+.479,0],iron),
        rod('brass',.046,.058,[x,y+.046,0],.71),
        rod('brass',.035,.057,[x,y+.842,0],.65)];
    }),
  ];
}

export function tally({ count = 19, random }) {
  return repeat(count,i=>{
    const slash = i%5===4;
    const x = Math.floor(i/5)*.29+(slash?1.5:i%5)*.054-.58;
    const y = 1.223+random()*.039;
    const angle = slash ? -1.08 : random()*.187-.05;
    const h = slash?.289:.176+random()*.043;
    return [panel('plaster',.014,h,[x,y,.002],.47,[0,0,angle]),
      panel('wood',.009,h*.954,[x+.002,y,.004],.131,[0,0,angle])];
  });
}

export function papers({ count = 12, random, radius = .74 }) {
  return repeat(count,i=>{
    const a = random()*2*Math.PI, r = Math.sqrt(random())*radius;
    return cloth(i%3?'chart':'news',.209,[ [.004,-.148],[0,-.116],[0,.115],[.013*random(),.148] ],
      [Math.cos(a)*r,.002+i*.00055,Math.sin(a)*r],.67+random()*.33,[0,random()*6,0],
      {amp:0,hem:0,n:2,reverse:false});
  });
}

export function rubble({ count = 15, random, radius = .64 }) {
  return repeat(count,i=>{
    const a = random()*2*Math.PI, r = random()*radius, s = .022+random()**3*.093;
    return lathe(i%5?'plaster':'concrete',[[s*.84,0],[s,s*.26],[s*.61,s*.54],[0,s*.72]],
      [Math.cos(a)*r,.002,Math.sin(a)*r],.52+random()*.48,[.103,random()*6,.12],5,[1.58,.53+random()*.71],.65);
  });
}
