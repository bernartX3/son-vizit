// Yüzey tarifleri: her biri renk, pürüzlülük ve yükseklik veren dikişsiz bir GLSL fonksiyonu.

export const COMMON = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform int uMode;      // 0 renk, 1 pürüzlülük, 2 normal
uniform float uTexel;
uniform float uMetres;  // dokunun kapladığı gerçek boy

struct Surface { vec3 color; float rough; float height; }; // height: metre

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }

// Periyodik değer gürültüsü: p, period aralığında kendini tekrarlar.
float noise(vec2 p, vec2 period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(mod(i, period));
  float b = hash(mod(i + vec2(1, 0), period));
  float c = hash(mod(i + vec2(0, 1), period));
  float d = hash(mod(i + vec2(1, 1), period));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 uv, vec2 freq) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amp * noise(uv * freq + float(i) * 13.0 * freq, freq);
    freq *= 2.0;
    amp *= 0.5;
  }
  return sum / 0.96875;
}
// x: en yakın hücre kenarına uzaklık, y: hücre kimliği
vec2 cells(vec2 p, vec2 period) {
  vec2 n = floor(p), f = fract(p), mg = vec2(0), mr = vec2(0);
  float md = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), k = mod(n + g, period);
    vec2 r = g + hash2(k) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = hash(k + 3.1); }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j);
    vec2 r = g + hash2(mod(n + g, period)) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec2(md, id);
}
float crack(vec2 uv, vec2 freq, float width) {
  vec2 warp = 0.35 * vec2(fbm(uv, freq * 2.0), fbm(uv + 0.5, freq * 2.0));
  return 1.0 - smoothstep(0.0, width, cells(uv * freq + warp, freq).x);
}
`;

export const MAIN = /* glsl */ `
void main() {
  Surface s = surface(vUv);
  if (uMode == 0) { gl_FragColor = vec4(clamp(s.color, 0.0, 1.0), 1.0); return; }
  if (uMode == 1) { gl_FragColor = vec4(1.0, clamp(s.rough, 0.05, 1.0), 0.0, 1.0); return; }
  float run = uTexel * uMetres;
  float hx = surface(fract(vUv + vec2(uTexel, 0.0))).height - s.height;
  float hy = surface(fract(vUv + vec2(0.0, uTexel))).height - s.height;
  gl_FragColor = vec4(normalize(vec3(-hx / run, -hy / run, 1.0)) * 0.5 + 0.5, 1.0);
}`;

// Renkler sRGB uzayında yazıldı.
/** Ham beton. Duvarda 25 cm'lik kalıp tahtası izi ve pas akıntısı var; döşemenin şapı mastarlıdır. */
const concrete = (boards) => /* glsl */ `
    Surface surface(vec2 uv) {
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.37, vec2(14.0));
      float fine = fbm(uv + 0.61, vec2(90.0));
      float row = floor(uv.y * 16.0), fy = fract(uv.y * 16.0);
      float id = hash(vec2(row, 9.0));
      float grain = noise(vec2(uv.x * 24.0 + floor(id * 24.0), uv.y * 320.0), vec2(24.0, 320.0));
      float seam = 1.0 - smoothstep(0.012, 0.05, min(fy, 1.0 - fy) + 0.03 * mid);
      if (${boards ? 'false' : 'true'}) { seam = 0.0; grain = fine; id = 0.5 + 0.4 * (broad - 0.5); }
      vec3 color = mix(vec3(0.42, 0.41, 0.375), vec3(0.29, 0.285, 0.27), mid);
      color *= (0.88 + 0.2 * id) * (0.93 + 0.14 * grain);

      // Kalıpta kalan hava kabarcıkları.
      vec2 bubble = cells(uv * 170.0, vec2(170.0));
      float pit = step(0.9, bubble.y) * smoothstep(0.24, 0.4, bubble.x);
      color *= 1.0 - 0.55 * pit;
      color *= 1.0 - 0.35 * seam;

      float run = noise(vec2(uv.x * 26.0, uv.y * 2.0), vec2(26.0, 2.0)) * noise(vec2(uv.x * 7.0, uv.y), vec2(7.0, 1.0));
      float bleed = ${boards ? '1.0' : '0.0'} * smoothstep(0.36, 0.62, run) * smoothstep(0.42, 0.6, fbm(uv + 0.83, vec2(4.0)));
      color = mix(color, vec3(0.30, 0.165, 0.085), bleed * 0.62);
      float damp = smoothstep(0.50, 0.64, broad * 0.75 + mid * 0.25);
      float rim = smoothstep(0.46, 0.50, broad * 0.75 + mid * 0.25) * (1.0 - damp);
      color = mix(color, color * vec3(0.44, 0.47, 0.45), damp);
      color = mix(color, vec3(0.50, 0.49, 0.45), rim * 0.22); // kuruyan suyun tuzu
      float split = crack(uv, vec2(4.0), 0.006) * smoothstep(0.52, 0.62, fbm(uv + 0.19, vec2(3.0)));
      color *= (1.0 - 0.65 * split) * (0.88 + 0.24 * fine);

      Surface s;
      s.color = color;
      s.rough = mix(0.90, 0.30 + 0.25 * fine, damp);
      s.height = 0.0022 * (1.0 - seam) + 0.0007 * grain + 0.0014 * mid + 0.0006 * fine - 0.0032 * pit - 0.004 * split;
      return s;
    }`;

export const SURFACES = {
  // 4 m x 4 m: altta 1,45 m yeşil yağlı boya kuşağı, üstte badana. Kat yüksekliğiyle hizalı.
  wall: {
    metres: 4,
    size: 1024,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float y = uv.y * 4.0;
      float broad = fbm(uv, vec2(4.0));
      float mid = fbm(uv + 0.31, vec2(16.0));
      float fine = fbm(uv + 0.77, vec2(96.0));

      float oil = 1.0 - smoothstep(1.448, 1.452, y);
      float stripe = smoothstep(1.448, 1.452, y) * (1.0 - smoothstep(1.495, 1.5, y));
      vec3 lime = mix(vec3(0.63, 0.60, 0.50), vec3(0.50, 0.49, 0.41), broad);
      vec3 paint = mix(vec3(0.24, 0.35, 0.30), vec3(0.18, 0.28, 0.25), broad);
      vec3 color = mix(lime, paint, oil);
      color = mix(color, vec3(0.16, 0.13, 0.10), stripe);

      // Kalkmış boya: altından gri sıva çıkar, kenarı açık renkli kıvrıktır.
      float p = broad * 0.62 + mid * 0.38 + 0.05 * oil;
      float bare = smoothstep(0.615, 0.622, p);
      float lip = smoothstep(0.592, 0.615, p) * (1.0 - bare);
      vec3 mortar = mix(vec3(0.42, 0.39, 0.34), vec3(0.30, 0.28, 0.25), fine);
      color = mix(color, color * 1.25 + 0.04, lip);
      color = mix(color, mortar, bare);

      float split = crack(uv, vec2(5.0), 0.0035 + 0.006 * mid) * smoothstep(0.50, 0.60, fbm(uv + 0.13, vec2(3.0)));
      color *= 1.0 - 0.6 * split;

      // Tavandan inen su izleri ve dipteki kir.
      float run = noise(vec2(uv.x * 34.0, uv.y * 2.0), vec2(34.0, 2.0)) * noise(vec2(uv.x * 9.0, uv.y * 1.0), vec2(9.0, 1.0));
      float wet = smoothstep(0.34, 0.62, run) * smoothstep(0.6, 3.2, y);
      color = mix(color, color * vec3(0.56, 0.47, 0.36), wet * 0.75);
      float grime = (1.0 - smoothstep(0.0, 0.75, y + mid * 0.5));
      color = mix(color, vec3(0.09, 0.08, 0.06), grime * 0.72);
      color *= 0.86 + 0.28 * fine;

      Surface s;
      s.color = color;
      s.rough = mix(0.88, 0.40 + 0.2 * mid, oil * (1.0 - bare)) - wet * 0.12 + grime * 0.2;
      s.height = 0.0022 * (1.0 - bare) + 0.0016 * lip + 0.0012 * mid + 0.0007 * fine * (0.4 + bare) - 0.004 * split;
      return s;
    }`,
  },

  plaster: {
    metres: 4,
    size: 512,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.2, vec2(14.0));
      float fine = fbm(uv + 0.6, vec2(64.0));
      vec3 color = mix(vec3(0.50, 0.48, 0.42), vec3(0.38, 0.37, 0.33), mid);
      // İç içe kuruma halkaları bırakan rutubet lekeleri.
      float damp = smoothstep(0.50, 0.66, broad);
      float ring = 2.0 - smoothstep(0.0, 0.035, abs(broad - 0.52)) - smoothstep(0.0, 0.02, abs(broad - 0.60));
      color = mix(color, vec3(0.31, 0.26, 0.19), damp * 0.6);
      color = mix(color, vec3(0.24, 0.17, 0.10), clamp(ring, 0.0, 1.0) * 0.45);
      float fallen = smoothstep(0.66, 0.67, broad * 0.6 + mid * 0.4 + 0.06);
      color = mix(color, vec3(0.25, 0.23, 0.21), fallen);
      float split = crack(uv, vec2(6.0), 0.008) * smoothstep(0.5, 0.6, fbm(uv + 0.7, vec2(4.0)));
      color *= (1.0 - 0.6 * split) * (0.86 + 0.28 * fine);
      Surface s;
      s.color = color;
      s.rough = 0.92 - damp * 0.15;
      s.height = 0.006 * (1.0 - fallen) + 0.002 * mid + 0.001 * fine - 0.004 * split;
      return s;
    }`,
  },

  // 2 m x 2 m: 25 cm'lik iki renk karo.
  tile: {
    metres: 2,
    size: 1024,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      vec2 g = uv * 8.0, cell = floor(g), f = fract(g);
      float id = hash(cell + 5.0);
      float dark = mod(cell.x + cell.y, 2.0);
      float mid = fbm(uv, vec2(10.0));
      float fine = fbm(uv + 0.4, vec2(80.0));
      float broad = fbm(uv + 0.1, vec2(3.0));

      vec3 color = mix(vec3(0.60, 0.57, 0.48), vec3(0.13, 0.16, 0.145), dark);
      color *= 0.84 + 0.3 * id;
      color = mix(color, color.gbr, 0.05 * fine);

      float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) - 0.012 * fine;
      float grout = 1.0 - smoothstep(0.008, 0.018, edge);
      float broken = step(0.80, id) * crack(uv + id, vec2(18.0), 0.035);
      float dirt = smoothstep(0.38, 0.72, broad * 0.6 + mid * 0.4);

      color = mix(color, vec3(0.10, 0.09, 0.075), max(grout, broken) * 0.85);
      color = mix(color, vec3(0.15, 0.125, 0.09), dirt * 0.62);
      color = mix(color, vec3(0.11, 0.10, 0.08), (1.0 - smoothstep(0.0, 0.10, edge)) * 0.4);

      Surface s;
      s.color = color * (0.9 + 0.2 * fine);
      s.rough = mix(0.26, 0.74, dirt) + 0.18 * fine * (1.0 - dirt) + grout * 0.3;
      s.height = 0.0016 * (1.0 - grout) + 0.0010 * (id - 0.5) - 0.0016 * broken + 0.0003 * fine;
      return s;
    }`,
  },

  terrazzo: {
    metres: 1,
    size: 512,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      vec2 big = cells(uv * 26.0, vec2(26.0));
      vec2 small = cells(uv * 60.0 + 7.0, vec2(60.0));
      float mid = fbm(uv, vec2(5.0));
      float fine = fbm(uv, vec2(60.0));
      vec3 color = vec3(0.35, 0.34, 0.31);
      vec3 chip = mix(vec3(0.56, 0.53, 0.46), vec3(0.20, 0.19, 0.18), step(0.55, big.y));
      chip = mix(chip, vec3(0.40, 0.25, 0.19), step(0.86, big.y));
      color = mix(color, chip, step(0.4, big.y) * smoothstep(0.06, 0.12, big.x));
      color = mix(color, vec3(0.52, 0.50, 0.44), step(0.7, small.y) * smoothstep(0.1, 0.16, small.x) * 0.6);
      float dirt = smoothstep(0.35, 0.75, mid);
      color = mix(color, vec3(0.13, 0.11, 0.085), dirt * 0.6);
      Surface s;
      s.color = color * (0.88 + 0.24 * fine);
      s.rough = mix(0.36, 0.8, dirt);
      s.height = 0.0006 * mid + 0.0003 * fine;
      return s;
    }`,
  },

  // Damarı V ekseni boyunca, 20 cm'lik tahtalar.
  wood: {
    metres: 1,
    size: 512,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float board = floor(uv.x * 5.0), fx = fract(uv.x * 5.0);
      float id = hash(vec2(board, 4.0));
      vec2 q = vec2(uv.x, uv.y + id);
      float warp = fbm(q, vec2(4.0, 2.0));
      float grain = noise(vec2(q.x * 60.0 + warp * 7.0, q.y * 3.0), vec2(1000.0, 3.0));
      float fibre = noise(vec2(q.x * 220.0, q.y * 9.0), vec2(220.0, 9.0));
      vec3 color = mix(vec3(0.33, 0.22, 0.135), vec3(0.17, 0.105, 0.065), grain * 0.75 + fibre * 0.25);
      color *= 0.78 + 0.4 * id;
      float worn = smoothstep(0.55, 0.75, fbm(uv + 0.3, vec2(6.0)));
      color = mix(color, vec3(0.38, 0.33, 0.27), worn * 0.4);
      float gap = 1.0 - smoothstep(0.01, 0.035, min(fx, 1.0 - fx));
      color *= 1.0 - 0.8 * gap;
      Surface s;
      s.color = color;
      s.rough = 0.48 + 0.32 * worn + 0.15 * fibre;
      s.height = 0.0012 * (1.0 - gap) - 0.0004 * grain - 0.0002 * fibre;
      return s;
    }`,
  },

  // Fırın boyalı sac: kapılar, karyolalar, dolaplar.
  metal: {
    metres: 2,
    size: 1024,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.5, vec2(22.0));
      float fine = fbm(uv + 0.1, vec2(90.0));
      vec3 color = mix(vec3(0.58, 0.60, 0.53), vec3(0.44, 0.47, 0.42), broad);
      // Pas geniş lekelerin içinde kümelenir ve aşağı akar.
      float patchy = smoothstep(0.54, 0.70, broad);
      float p = mid + patchy * 0.16;
      float chip = smoothstep(0.665, 0.68, p);
      float halo = smoothstep(0.57, 0.67, p);
      float run = noise(vec2(uv.x * 46.0, uv.y * 3.0), vec2(46.0, 3.0));
      float streak = smoothstep(0.62, 0.95, run) * (0.25 + 0.75 * patchy);
      vec3 rust = mix(vec3(0.29, 0.155, 0.085), vec3(0.14, 0.08, 0.055), fine);
      color = mix(color, color * vec3(0.66, 0.50, 0.37), max(halo * 0.6, streak * 0.7));
      color = mix(color, rust, chip);
      float grease = fbm(uv + 0.8, vec2(7.0));
      color *= 0.72 + 0.42 * (1.0 - grease);
      Surface s;
      s.color = color * (0.92 + 0.16 * fine);
      s.rough = mix(0.34 + 0.25 * grease, 0.92, chip);
      s.height = 0.0009 * (1.0 - chip) + 0.0007 * fine * chip;
      return s;
    }`,
  },

  // Çizgili yatak kılıfı.
  fabric: {
    metres: 1,
    size: 512,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float fx = fract(uv.x * 12.0);
      float stripe = smoothstep(0.30, 0.33, fx) * (1.0 - smoothstep(0.47, 0.50, fx))
                   + smoothstep(0.58, 0.60, fx) * (1.0 - smoothstep(0.64, 0.66, fx));
      vec3 color = mix(vec3(0.58, 0.55, 0.46), vec3(0.20, 0.25, 0.34), stripe);
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.4, vec2(9.0));
      float stain = smoothstep(0.52, 0.66, broad);
      color = mix(color, vec3(0.25, 0.17, 0.10), stain * 0.75);
      float weave = noise(uv * vec2(180.0), vec2(180.0));
      Surface s;
      s.color = color * (0.8 + 0.2 * weave) * (0.85 + 0.3 * mid);
      s.rough = 0.95;
      s.height = 0.010 * mid + 0.0004 * weave;
      return s;
    }`,
  },

  concrete: { metres: 4, size: 1024, glsl: concrete(true) },
  screed: { metres: 4, size: 1024, glsl: concrete(false) },

  // Yerde duran sığ, kirli su.
  water: {
    metres: 4,
    size: 512,
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.27, vec2(9.0));
      float scum = smoothstep(0.54, 0.68, broad * 0.6 + mid * 0.4);
      vec3 color = mix(vec3(0.045, 0.062, 0.052), vec3(0.022, 0.034, 0.031), mid);
      color = mix(color, vec3(0.115, 0.115, 0.085), scum * 0.5);
      Surface s;
      s.color = color;
      s.rough = 0.05 + 0.07 * mid + 0.3 * scum;
      s.height = 0.006 * broad + 0.0022 * mid;
      return s;
    }`,
  },

  // Arkasından ay vuran kirli buzlu cam.
  glass: {
    metres: 2,
    size: 512,
    only: ['map'],
    glsl: /* glsl */ `
    Surface surface(vec2 uv) {
      float broad = fbm(uv, vec2(3.0));
      float mid = fbm(uv + 0.3, vec2(12.0));
      float run = noise(vec2(uv.x * 40.0, uv.y * 3.0), vec2(40.0, 3.0));
      float clean = (1.0 - smoothstep(0.3, 0.75, broad * 0.6 + mid * 0.4)) * (0.7 + 0.3 * run);
      Surface s;
      s.color = mix(vec3(0.10, 0.12, 0.13), vec3(0.62, 0.74, 0.86), clean);
      s.rough = 0.5;
      s.height = 0.0;
      return s;
    }`,
  },
};
