import { alongX, alongZ, box, corners, disc, iron, lathe, repeat, ring, rod, sides, strip, tube } from './parts.js';

export function caster(x, z, r = .055) {
  return [
    rod('black', r, .033, [x,r,z], 1, alongX, 10),
    rod('metal', r*.65, .036, [x,r,z], .72, alongX, 9),
    rod('brass', .011, .065, [x,r,z], .77, alongX, 6, true),
    ...sides.map(s => strip('metal', [.009,r*1.42,.032], [x+s*.023,r*1.56,z-.012], .55, [.3,0,0])),
    rod('metal', .03, .034, [x,r*2.32,z-.023], iron, null, 7),
  ];
}

export function trolley(x, z, h, r = .055) {
  return corners(x,z).flatMap(([a,b]) => [
    ...caster(a,b+.023,r),
    rod('enamel', .019, h-r*2.35, [a,(h+r*2.35)/2,b], .82, null, 7, true),
    rod('brass', .024, .038, [a,h-.048,b], .67, null, 7, true),
  ]);
}

export function bottle(x,y,z,h, fallen = false) {
  const r = h * .212;
  const rot = fallen ? alongX : null;
  const at = t => fallen ? [x+t*h,y+r,z] : [x,y+t*h,z];
  return [
    lathe('amber', [...(fallen ? [[0,0]] : []),[r*.88,0],[r,h*.05],[r,h*.59],[r*.92,h*.66],[.46*r,h*.75],[.46*r,h*.92]],
      at(0), .73, rot, 9),
    rod('label', r*1.06, h*.39, at(.335), 1, fallen ? [Math.PI,0,-Math.PI/2] : [0,Math.PI,0], 10, true),
    rod('card', r*.53, h*.15, at(.925), .63, rot, 8),
  ];
}

export function dial(x, y, z, r, twist = 0) {
  return [
    rod('black', r*1.07, .044, [x,y,z], 1, alongZ, 16),
    ring('brass', r, .008, [x,y,z+.023], .88, null, 16, 4),
    disc('dial', r, [x,y,z+.024], 1, [0,0,twist]),
  ];
}

export function valve(x,y,z,r) {
  return [
    rod('brass', r*.24, .09, [x,y,z-.032], .7, alongZ),
    ring('enamel', r, r*.102, [x,y,z], [.68,.09,.055], null, 18),
    ...repeat(3, i => rod('metal', r*.05, 2*r, [x,y,z], .6, [0,0,i*Math.PI/3], 5, true)),
  ];
}

export function pull(x,y,z,w,vertical = false) {
  const p = (u,d) => vertical ? [x,y+u,z+d] : [x+u,y,z+d];
  return [
    tube('brass', .012, [p(-w/2,0),p(-w/2,.033),p(-w/2+.016,.049),
      p(w/2-.016,.049),p(w/2,.033),p(w/2,0)], .68),
    ...sides.map(s => rod('metal', .026, .011, p(s*w/2,.005), iron, alongZ, 6)),
  ];
}

export function straps(xs, y, z, drop) {
  return xs.flatMap(x => [
    strip('leather',[.062,.2,.014],[x,y-.1,-z-.004],.76),
    ...sides.map(s=>strip('leather',[.062,.014,.052],[x,y-.005,s*(z+.002)],.68,[s*.32,0,0])),
    strip('leather', [.063,.012,z*2-.036], [x,y,0],.67),
    strip('leather', [.062,drop,.014], [x,y-drop/2,z+.026],.69),
    strip('brass',[.089,.017,.084],[x,y+.008,.092],1),
    strip('leather',[.063,.012,.058],[x,y+.013,.092],.7),
    box('brass', [.085,.062,.019], [x,y-.086,z+.032]),
    strip('leather', [.056,.032,.008], [x,y-.086,z+.041]),
    ...[.14,.17,.2].filter(d => d < drop).map(d => disc('black', .005,[x,y-d,z+.034],1,null,6)),
  ]);
}
