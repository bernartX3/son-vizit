import * as THREE from 'three';

import { body } from './body.js';
import { lathe } from './skin.js';
import { hardware } from './surfaces.js';

function mirror(lamps) {
  const mat = hardware(lamps, 0xbfc7c4, 0.16);
  mat.metalness = 0.91;
  // Spotun gölge ve cam süzgecinden geçmiş ışığını gözlemciye geri yansıt.
  const patch = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader) => {
    patch(shader);
    const lights = shader.fragmentShader.replace('#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin);
    const spots = lights.indexOf('getSpotLightInfo');
    const end = lights.indexOf('RE_Direct(', spots);
    shader.fragmentShader = lights.slice(0, end) + /* glsl */ `
        reflectedLight.directSpecular += directLight.color * 4.5
          * smoothstep(0.35, 0.95, dot(geometryNormal, directLight.direction))
          * smoothstep(0.91, 0.995, dot(geometryViewDir, directLight.direction));
      ` + lights.slice(end);
  };
  mat.customProgramCacheKey = () => 'lamp-actor-mirror';
  const disc = new THREE.Mesh(lathe([[0.008, -0.005], [0.035, -0.008], [0.054, -0.013]], 40)
    .rotateX(Math.PI/2), mat);
  disc.name = 'mirror';
  disc.position.set(0.018, 0.129, -0.16);
  disc.castShadow = disc.receiveShadow = true;
  return disc;
}

export function doctorBody(lamps) {
  const { mesh, joints } = body(lamps, 'doctor');
  const { hips, spine, head, jaw, saw } = joints;
  const mirrorDisc = mirror(lamps);
  head.add(mirrorDisc);
  const legs = [], arms = [], hems = [], tails = [];
  for (const side of [-1, 1]) {
    const thigh = joints['thigh'+side];
    legs.push({ side, thigh, x: thigh.position.x, knee: joints['knee'+side], foot: joints['foot'+side],
      planted: false, anchorX: 0, anchorZ: 0 });
    arms.push({ side, arm: joints['arm'+side], elbow: joints['elbow'+side], hand: joints['hand'+side],
      tips: Array.from({ length: 4 }, (_, i) => joints['tip'+i+'_'+side]),
      fingers: Array.from({ length: 5 }, (_, i) => joints['finger'+i+'_'+side]) });
    hems.push(joints['hem'+side]);
    tails.push(joints['tail'+side]);
  }
  return { mesh, hips, spine, head, jaw, saw, legs, arms, hems, tails, mirror: mirrorDisc,
    height: hips.position.y, length: -legs[0].knee.position.y, shoulder: arms[0].arm.position.y,
    upper: -arms[0].elbow.position.y, lower: -arms[0].hand.position.y };
}
