import { alongZ, box, half, iron, lathe, panel, repeat, rod, sides, strip, tube } from './parts.js';

export function doorParts({ width:w, height:h, thickness:d = .05, lock, dir = 1 }) {
  const m = 'metal', paint = [.47,.571,.5], brass = [.746,.473,.201];
  const x = w-.11, c = w/2, glass = h*.695;
  return [
    box(m,[w,h,d],[c,h/2,0],paint,null,.005),
    ...(lock === 'chain' ? [
      box(m,[.092,.162,.021],[.5,1.19,-dir*(d/2+.009)],iron),
      tube(m,.013,[[.5,1.19,-dir*.041],[.5,1.19,-dir*.136],[.5,1.204,-dir*.152],
        [.5,1.238,-dir*.152],[.5,1.251,-dir*.135],[.5,1.251,-dir*.034]],brass,8),
      rod(m,.011,.021,[.5,1.139,-dir*.047],brass,alongZ,6),
    ] : []),
    ...[.256,h/2,h-.256].map(y=>rod(m,.021,.178,[.004,y,0],.44)),
    ...sides.flatMap(s=>{
      const z = depth=>s*(d/2+depth);
      const rot = [0,s>0?0:Math.PI,0];
      return [
        box(m,[w-.066,.292,.012],[c,.184,z(.005)],iron),
        ...[.059,w-.059].flatMap(a=>[.068,.299].map(y=>rod(m,.009,.01,[a,y,z(.012)],brass,alongZ,6))),
        ...[.256,h/2,h-.256].map(y=>strip(m,[.085,.114,.012],[.046,y,z(.005)],.59)),
        ...[.373,h-.072].map(y=>strip(m,[w-.124,.033,.013],[c,y,z(.006)],paint)),
        ...sides.map(t=>strip(m,[.031,h-.451,.013],[c+t*(c-.079),h/2+.152,z(.006)],paint)),
        ...sides.flatMap(t=>sides.map(v=>rod(m,.008,.014,[c+t*.191,glass+v*.229,z(.026)],.74,alongZ,6))),
        box(m,[.414,.493,.027],[c,glass,z(.011)],iron),
        panel(m,.36,.437,[c,glass,z(.026)],[.304,.421,.455],rot),
        ...repeat(9,i=>panel(m,.004,.434,[c+(i-4)*.039,glass,z(.027)],.075,rot)),
        ...repeat(11,i=>panel(m,.36,.004,[c,glass+(i-5)*.039,z(.0275)],.075,rot)),
        box(m,[.141,.427,.012],[x,1.113,z(.005)],brass),
        ...[.924,1.302].flatMap(y=>sides.map(t=>rod(m,.006,.009,[x+.049*t,y,z(.013)],.25,alongZ,6))),
        rod(m,.042,.026,[x,1.064,z(.022)],iron,alongZ,12),
        rod(m,.016,.069,[x,1.064,z(.048)],brass,alongZ),
        lathe(m,[[0,-.012],[.018,-.012],[.021,.014],[.016,.039],[.014,.139],[.022,.158],[.011,.176],[0,.179]],
          [x,1.064,z(.081)],brass,[0,0,half],9),
        rod(m,.012,.008,[x,.967,z(.014)],.041,alongZ),
        strip(m,[.014,.027,.006],[x,.948,z(.015)],.043),
      ];
    }),
  ];
}
