// Çizim hattı: sahne (HDR + derinlik) -> hacimsel ışık (düşük çözünürlük) -> onun
// yumuşatılması -> son görüntü.

import * as THREE from 'three';

import { AdaptiveScale } from './AdaptiveScale.js';

export const QUALITY = Object.freeze({
  dusuk: { label: 'Düşük', maxPixelRatio: 0.8, samples: 0, volumeSteps: 8, volumeScale: 1 / 3, flashShadow: 512, dust: 500 },
  orta: { label: 'Orta', maxPixelRatio: 1, samples: 2, volumeSteps: 14, volumeScale: 0.42, flashShadow: 1024, dust: 1100 },
  yuksek: { label: 'Yüksek', maxPixelRatio: 1.5, samples: 4, volumeSteps: 24, volumeScale: 1 / 2, flashShadow: 1024, dust: 1600 },
});

// 32 bitlik kayan renk: yarı bant genişliği. Alfa kullanılmıyor, son görüntünün
// greni yuvarlama basamaklarını zaten örtüyor.
const HDR = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };

const FULLSCREEN = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const unit = (n) => Math.max(0, Math.min(1, Number(n) || 0));

export function moodUniforms() {
  return {
    uMood: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBurst: { value: 0 },
    uMotion: { value: 1 },
    uPulse: { value: 0 },
  };
}

export class RenderPipeline {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x000000, 1);

    this.onResize = () => {}; // uyarlanır çözünürlük de değişince çağrılır
    this.quality = QUALITY.orta;
    this.refresh = undefined; // ms: ekranın adımı, biliniyorsa
    this.scale = new AdaptiveScale();
    this.reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.motion = true;
    this.flashAt = -Infinity;
    this.flashPeak = 0;
    this.flashInput = 0;

    this.sceneTarget = null;
    this.volumeTarget = new THREE.WebGLRenderTarget(1, 1, { ...HDR, depthBuffer: false });
    this.smoothTarget = new THREE.WebGLRenderTarget(1, 1, { ...HDR, depthBuffer: false });

    // Toz da aynı uniform nesnelerini kullanır.
    this.volumeUniforms = {
      uTime: { value: 0 },
      uEye: { value: new THREE.Vector3() },
      uMoonShadow: { value: null },
      uMoonMatrix: { value: new THREE.Matrix4() },
      uMoonColor: { value: new THREE.Color() },
      uFlashShadow: { value: null },
      uFlashMatrix: { value: new THREE.Matrix4() },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
      uFlashColor: { value: new THREE.Color() },
      uFlashInner: { value: Math.cos(0.2) },
      uFlashOuter: { value: Math.cos(0.5) },
    };
    this.volumeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.volumeUniforms,
        uDepth: { value: null },
        uInverse: { value: new THREE.Matrix4() },
        uSky: { value: 0 },
        uHaze: { value: 1 },
        uRemote: { value: false },
        uRemotePos: { value: new Float32Array(12) },
        uRemoteDir: { value: new Float32Array(9) },
      },
      defines: { STEPS: 14 },
      vertexShader: FULLSCREEN,
      fragmentShader: VOLUME_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.smoothMaterial = new THREE.ShaderMaterial({
      uniforms: { uVolume: { value: this.volumeTarget.texture } },
      vertexShader: FULLSCREEN,
      fragmentShader: SMOOTH_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.finalMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null },
        uVolume: { value: this.smoothTarget.texture },
        uTime: this.volumeUniforms.uTime,
        uExposure: { value: 1 },
        uFade: { value: 1 },
        ...moodUniforms(),
      },
      vertexShader: FULLSCREEN,
      fragmentShader: FINAL_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finalMaterial);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad);
    this.quadCamera = new THREE.Camera();
  }

  setQuality(name) {
    this.quality = QUALITY[name] ?? QUALITY.orta;
    this.volumeMaterial.defines.STEPS = this.quality.volumeSteps;
    this.volumeMaterial.needsUpdate = true;
    this.scale = new AdaptiveScale(this.refresh);
    this.sceneTarget?.dispose();
    this.sceneTarget?.depthTexture?.dispose();
    this.sceneTarget = null;
    this.resize();
  }

  /** @param {number|undefined} ms */
  setRefresh(ms) {
    this.refresh = ms;
    this.scale = new AdaptiveScale(ms);
  }

  setBrightness(value) {
    this.finalMaterial.uniforms.uExposure.value = value;
  }

  setMotion(enabled) {
    this.motion = enabled;
  }

  setMood({ sanity = 1, threat = 0, hurt = 0, hidden = false, flash = 0 } = {}) {
    const u = this.finalMaterial.uniforms;
    u.uMood.value.set(unit(1 - sanity / 0.55), unit(threat), unit(hurt), hidden ? 1 : 0);
    this.flashInput = unit(flash);
  }

  updateMood(time) {
    const u = this.finalMaterial.uniforms;
    const motion = this.motion && !this.reducedMotion?.matches;
    u.uMotion.value = motion ? 1 : 0;
    u.uPulse.value = motion ? 0.5 - 0.5 * Math.cos(time * 2 * Math.PI * 1.08) : 0.5;
    // Tek karelik istek de tek bir sönüm üretir. Basılı tutmak tekrar tetiklemez.
    if (this.flashInput > 0 && !this.flashing && time - this.flashAt >= 1.12) {
      this.flashAt = time;
      this.flashPeak = this.flashInput;
    }
    this.flashing = this.flashInput > 0;
    const tail = unit(1 - (time - this.flashAt) / 0.42);
    u.uBurst.value = this.flashPeak * tail * tail * (motion ? 1 : 0.32);
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height, false);
    const ratio = Math.min(window.devicePixelRatio, this.quality.maxPixelRatio) * this.scale.value;
    const w = Math.max(2, Math.round(width * ratio));
    const h = Math.max(2, Math.round(height * ratio));

    if (!this.sceneTarget) {
      this.sceneTarget = new THREE.WebGLRenderTarget(w, h, {
        ...HDR, samples: this.quality.samples, depthTexture: new THREE.DepthTexture(w, h),
      });
    } else {
      this.sceneTarget.setSize(w, h);
    }
    const vw = Math.max(2, Math.round(w * this.quality.volumeScale));
    const vh = Math.max(2, Math.round(h * this.quality.volumeScale));
    this.volumeTarget.setSize(vw, vh);
    this.smoothTarget.setSize(vw, vh);
    this.finalMaterial.uniforms.uScene.value = this.sceneTarget.texture;
    this.volumeMaterial.uniforms.uDepth.value = this.sceneTarget.depthTexture;
    this.internalSize = [w, h];
    this.onResize();
  }

  /** Kare süresi bütçeyi aşarsa iç çözünürlüğü düşürür, uzun süre rahatsa geri açar. */
  /** @param {number} limit ms: oyuncunun seçtiği kare süresi, 0 ise sınır yok */
  adapt(frameMs, limit = 0) {
    if (this.scale.frame(frameMs, limit)) this.resize();
  }

  /**
   * Bütün programları sürücüde yan yana derletir. Program çizilecek hedefe
   * bağlıdır: hedef seçili değilken derlenen, ilk çizimde bir daha derlenir.
   */
  async compile(scene, camera) {
    const { renderer } = this;
    const passes = [[this.sceneTarget, scene, camera]];
    for (const [target, material] of [[this.volumeTarget, this.volumeMaterial], [this.smoothTarget, this.smoothMaterial], [null, this.finalMaterial]]) {
      passes.push([target, new THREE.Mesh(this.quad.geometry, material), this.quadCamera]);
    }
    const jobs = passes.map(([target, object, eye]) => {
      renderer.setRenderTarget(target);
      return renderer.compileAsync(object, eye);
    });
    renderer.setRenderTarget(null);
    await Promise.all(jobs);
  }

  /** @param {{sky:boolean, haze:number}} air haze: kapalı mekân tozu, açık havada azalır */
  render(scene, camera, { time, moon, flashlight, air }) {
    const { renderer } = this;
    const u = this.volumeUniforms;
    renderer.info.reset();

    u.uTime.value = time;
    this.updateMood(time);
    const remote = scene.userData.remoteFlashlights;
    const volume = this.volumeMaterial.uniforms;
    volume.uSky.value = air.sky ? 1 : 0;
    volume.uHaze.value = air.haze;
    volume.uRemote.value = !!remote && (remote.origins[3] + remote.origins[7] + remote.origins[11] > 0);
    if (remote) {
      volume.uRemotePos.value = remote.origins;
      volume.uRemoteDir.value = remote.directions;
    }
    u.uEye.value.copy(camera.position);
    u.uMoonColor.value.copy(moon.color).multiplyScalar(moon.intensity);
    u.uFlashPos.value.copy(flashlight.light.position);
    u.uFlashDir.value.copy(flashlight.direction);
    u.uFlashColor.value.copy(flashlight.light.color).multiplyScalar(flashlight.light.intensity);

    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(scene, camera);

    // Gölge haritaları ilk çizimden sonra var olur.
    u.uMoonShadow.value = moon.shadow.map.depthTexture;
    u.uMoonMatrix.value.copy(moon.shadow.matrix);
    u.uFlashShadow.value = flashlight.light.shadow.map?.depthTexture ?? null;
    u.uFlashMatrix.value.copy(flashlight.light.shadow.matrix);
    this.volumeMaterial.uniforms.uInverse.value
      .multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);

    this.#fill(this.volumeTarget, this.volumeMaterial);
    this.#fill(this.smoothTarget, this.smoothMaterial);
    this.#fill(null, this.finalMaterial);
  }

  #fill(target, material) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }
}

const VOLUME_SHADER = /* glsl */ `
precision highp sampler2DShadow;
varying vec2 vUv;
uniform sampler2D uDepth;
uniform mat4 uInverse, uMoonMatrix, uFlashMatrix;
uniform sampler2DShadow uMoonShadow, uFlashShadow;
uniform vec3 uEye, uMoonColor, uFlashPos, uFlashDir, uFlashColor;
uniform float uTime, uFlashInner, uFlashOuter;
uniform bool uRemote;
uniform float uSky, uHaze;
uniform vec4 uRemotePos[3];
uniform vec3 uRemoteDir[3];

const float FAR = 24.0;

float jitter(vec2 p) {
  return fract(52.9829189 * fract(dot(p + 5.588238 * mod(floor(uTime * 60.0), 64.0), vec2(0.06711056, 0.00583715))));
}
float haze(vec3 p) {
  p += vec3(uTime * 0.07, -uTime * 0.03, uTime * 0.05);
  float a = sin(p.x * 1.7 + sin(p.z * 1.3)) * sin(p.y * 2.1 + sin(p.x * 0.9)) * sin(p.z * 1.9 + sin(p.y * 1.7));
  float b = sin(p.x * 4.3 + 1.7) * sin(p.y * 3.7 + p.x) * sin(p.z * 4.9 + p.y);
  return 0.75 + 0.55 * a + 0.25 * b;
}

void main() {
  float depth = texture2D(uDepth, vUv).r;
  vec4 far = uInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 ray = far.xyz / far.w - uEye;
  float reach = length(ray);
  ray /= reach;
  reach = min(reach, FAR);
  if (depth >= 1.0 && uSky < 0.5) reach = 0.0; // bina içinde boşluk: çizilmeyen komşu oda, gök değil

  float moonPhase = 0.35 + 0.65 * pow(0.5 + 0.5 * dot(ray, normalize(vec3(-0.72, 0.62, 0.3))), 2.0);
  bool flash = uFlashColor.r > 0.01;
  float offset = jitter(gl_FragCoord.xy);
  vec3 sum = vec3(0.0);
  float previous = 0.0;
  // Gölge haritasındaki yer ışın boyunca doğrusal değişir: matris döngüye girmez.
  vec3 moonAt = (uMoonMatrix * vec4(uEye, 1.0)).xyz;
  vec3 moonRun = (uMoonMatrix * vec4(ray, 0.0)).xyz;
  vec4 flashAt = uFlashMatrix * vec4(uEye, 1.0);
  vec4 flashRun = uFlashMatrix * vec4(ray, 0.0);
  vec3 fromFlash = uEye - uFlashPos;
  vec3 moon = uMoonColor * (moonPhase * 0.021 * uHaze);

  for (int i = 0; i < STEPS; i++) {
    // Adımlar kameraya yakın yerde sıklaşır.
    float edge = float(i + 1) / float(STEPS);
    edge = reach * edge * sqrt(edge);
    float size = edge - previous;
    float along = previous + size * offset;
    vec3 p = uEye + ray * along;
    previous = edge;

    vec3 light = p.y < -0.35 ? vec3(0.0) : moon * textureLod(uMoonShadow, moonAt + moonRun * along, 0.0);

    if (flash) {
      vec3 d = fromFlash + ray * along;
      float r = length(d);
      float cone = smoothstep(uFlashOuter, uFlashInner, dot(d / r, uFlashDir));
      if (cone > 0.0) {
        vec4 f = flashAt + flashRun * along;
        cone *= textureLod(uFlashShadow, f.xyz / f.w, 0.0);
        light += uFlashColor * (cone * smoothstep(0.2, 2.2, r) * 0.00006 / (0.35 + r * r * 0.16));
      }
    }
    if (uRemote) {
      for (int j = 0; j < 3; j++) {
        vec3 d = p - uRemotePos[j].xyz;
        float r2 = max(dot(d, d), 0.0001);
        float cone = smoothstep(uFlashOuter, uFlashInner, dot(d, uRemoteDir[j]) * inversesqrt(r2));
        float fade = 1.0 - smoothstep(100.0, 324.0, r2);
        light += vec3(1.0, 0.76, 0.46) * (uRemotePos[j].w * cone * fade * 0.000044 / (0.58 + 0.16 * r2));
      }
    }
    if (light.r + light.b > 0.0) sum += light * haze(p) * size;
  }
  gl_FragColor = vec4(sum, 1.0);
}`;

/** Tam texel aralıklı 3x3 ortalama: adım titreşiminin deseni kendini götürür. */
const SMOOTH_SHADER = /* glsl */ `
uniform sampler2D uVolume;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 last = textureSize(uVolume, 0) - 1;
  vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    sum += texelFetch(uVolume, clamp(at + ivec2(x, y), ivec2(0), last), 0).rgb;
  }
  gl_FragColor = vec4(sum / 9.0, 1.0);
}`;

const FINAL_SHADER = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene, uVolume;
uniform float uTime, uExposure, uFade;
uniform vec4 uMood;
uniform float uMotion, uPulse, uBurst;
// Okumalar hep textureLod: türev isteyen okuma, kapalı efektin dalını da çalıştırtır.

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// Parlak uç yumuşar, gölgeler doğrusal kalır: karanlıkta ayrıntı ezilmez.
vec3 tone(vec3 x) {
  return clamp(x * (1.0 + x / 12.0) / (1.0 + x), 0.0, 1.0);
}
vec3 encode(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 c = vUv - 0.5;
  float low = uMood.x;
  float threat = uMood.y;
  float wound = uMood.z;
  float edge = smoothstep(0.045, 0.36, dot(c, c));
  vec2 uv = vUv;
  if (low > 0.0 && uMotion > 0.0) {
    float breath = sin(uTime * 2.24 + c.y * 3.0);
    uv += low * (0.008 * breath * c + 0.002 * edge * vec2(sin(7.0*c.y + uTime*1.6), breath));
  }
  vec3 surface = textureLod(uScene, uv, 0.0).rgb;
  if (low > 0.0) {
    vec2 split = c * (0.006 * low * edge);
    surface.r = textureLod(uScene, uv + split, 0.0).r;
    surface.b = textureLod(uScene, uv - split, 0.0).b;
  }
  if (wound > 0.0 && uMotion > 0.0) {
    vec2 blur = (0.0004 + 0.0033 * uPulse * uPulse) * (0.4 + edge) * vec2(0.64, 1.0);
    vec3 blurred = textureLod(uScene, uv + blur, 0.0).rgb + textureLod(uScene, uv - blur, 0.0).rgb
                 + textureLod(uScene, uv + vec2(blur.x, -blur.y), 0.0).rgb
                 + textureLod(uScene, uv + vec2(-blur.x, blur.y), 0.0).rgb;
    surface = mix(surface, blurred * 0.25, wound * (0.19 + 0.47 * uPulse));
  }
  vec3 color = surface + textureLod(uVolume, uv, 0.0).rgb;

  color *= 1.0 - smoothstep(0.12, 0.72, dot(c, c) * 1.55) * 0.78;
  color = encode(tone(color * uExposure));
  if (low > 0.0) {
    float grey = dot(color, vec3(0.27, 0.65, 0.08));
    color = mix(color, vec3(grey), 0.59 * low);
    float drift = 0.24 * sin(uTime * 1.3 + c.x * 5.6);
    float shape = smoothstep(0.31, 0.5, abs(c.x)) * (1.0 - smoothstep(0.02, 0.18, abs(c.y - drift)));
    color *= 1.0 - 0.39 * shape * low * uMotion;
  }
  if (threat > 0.0) color *= 1.0 - threat * edge * (0.31 + 0.105 * uPulse);
  if (wound > 0.0) {
    float blood = edge * edge * wound * (0.57 + 0.12 * uPulse);
    color = mix(color, vec3(0.196, 0.016, 0.012) + color * vec3(0.21, 0.03, 0.02), blood);
  }
  if (uBurst > 0.0) color = mix(color, vec3(0.88, 0.81, 0.68), uBurst * 0.72);
  if (uMood.w > 0.0) {
    float slit = abs(c.y + 0.029 * c.x) + c.x * c.x * 0.25;
    color *= 1.0 - smoothstep(0.128, 0.205, slit);
  }

  // Film greni; karanlık geçişlerdeki bantlaşmayı da kırar.
  float seed = mod(floor(uTime * 24.0), 97.0);
  float grain = hash(gl_FragCoord.xy + seed * 17.0) + hash(gl_FragCoord.xy + seed * 31.0 + 7.0) - 1.0;
  float luma = dot(color, vec3(0.3, 0.59, 0.11));
  color += grain * mix(0.022, 0.012, luma);
  gl_FragColor = vec4(color * uFade, 1.0);
}`;
