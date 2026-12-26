// Doku sıkıştırma: mip zinciri ve 4x4 blok kodlayıcılar. Saf JS, worker'da çalışır.
//
// BC1: iki RGB565 uç renk + piksel başına 2 bit (8:1). BC5: iki kanal, her biri
// iki 8 bit uç + piksel başına 3 bit (normal haritasının XY'si, 4:1).

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const TO_SRGB = Uint8Array.from({ length: 4097 }, (_, i) => {
  const c = i / 4096;
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
});

/** Bir alt mip. kind: renk doğrusal uzayda ortalanır, normal yeniden birim boya getirilir. */
function halve(source, size, kind) {
  const half = size >> 1;
  const out = new Uint8Array(half * half * 4);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const a = (y * 2 * size + x * 2) * 4;
      const at = [a, a + 4, a + size * 4, a + size * 4 + 4];
      const o = (y * half + x) * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      for (const i of at) {
        r += kind === 'color' ? TO_LINEAR[source[i]] : source[i];
        g += kind === 'color' ? TO_LINEAR[source[i + 1]] : source[i + 1];
        b += kind === 'color' ? TO_LINEAR[source[i + 2]] : source[i + 2];
      }
      if (kind === 'color') {
        out[o] = TO_SRGB[Math.round(r * 1024)];
        out[o + 1] = TO_SRGB[Math.round(g * 1024)];
        out[o + 2] = TO_SRGB[Math.round(b * 1024)];
      } else if (kind === 'normal') {
        const nx = r / 510 - 1;
        const ny = g / 510 - 1;
        const nz = b / 510 - 1;
        const scale = 127.5 / Math.hypot(nx, ny, nz);
        out[o] = Math.round(nx * scale + 127.5);
        out[o + 1] = Math.round(ny * scale + 127.5);
        out[o + 2] = Math.round(nz * scale + 127.5);
      } else {
        out[o] = Math.round(r / 4);
        out[o + 1] = Math.round(g / 4);
        out[o + 2] = Math.round(b / 4);
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

/** @returns {{data:Uint8Array, width:number, height:number}[]} tam çözünürlükten 1x1'e */
export function mipChain(pixels, size, kind) {
  const levels = [{ data: pixels, width: size, height: size }];
  while (size > 1) {
    pixels = halve(pixels, size, kind);
    size >>= 1;
    levels.push({ data: pixels, width: size, height: size });
  }
  return levels;
}

/** Bloğu okur; 4'ten küçük mip'lerde kenar pikselini tekrarlar. */
function readBlock({ data, width, height }, bx, by, block) {
  for (let y = 0; y < 4; y++) {
    const row = Math.min(by * 4 + y, height - 1) * width;
    for (let x = 0; x < 4; x++) {
      const i = (row + Math.min(bx * 4 + x, width - 1)) * 4;
      const o = (y * 4 + x) * 3;
      block[o] = data[i];
      block[o + 1] = data[i + 1];
      block[o + 2] = data[i + 2];
    }
  }
}

function eachBlock(level, bytes, encode) {
  const columns = Math.max(1, Math.ceil(level.width / 4));
  const rows = Math.max(1, Math.ceil(level.height / 4));
  const out = new Uint8Array(columns * rows * bytes);
  const block = new Uint8Array(48);
  for (let by = 0, at = 0; by < rows; by++) {
    for (let bx = 0; bx < columns; bx++, at += bytes) {
      readBlock(level, bx, by, block);
      encode(block, out, at);
    }
  }
  return { data: out, width: level.width, height: level.height };
}

const to565 = (r, g, b) => (Math.round((r * 31) / 255) << 11) | (Math.round((g * 63) / 255) << 5) | Math.round((b * 31) / 255);
const clamp255 = (v) => Math.min(255, Math.max(0, v));

/** Blok renklerini en uzun eksenlerine izdüşürüp uçları oradan seçer. */
function encodeColorBlock(block, out, at) {
  let mr = 0;
  let mg = 0;
  let mb = 0;
  for (let i = 0; i < 48; i += 3) {
    mr += block[i];
    mg += block[i + 1];
    mb += block[i + 2];
  }
  mr /= 16;
  mg /= 16;
  mb /= 16;
  let rr = 0;
  let rg = 0;
  let rb = 0;
  let gg = 0;
  let gb = 0;
  let bb = 0;
  for (let i = 0; i < 48; i += 3) {
    const r = block[i] - mr;
    const g = block[i + 1] - mg;
    const b = block[i + 2] - mb;
    rr += r * r;
    rg += r * g;
    rb += r * b;
    gg += g * g;
    gb += g * b;
    bb += b * b;
  }
  let ax = 1;
  let ay = 1;
  let az = 1;
  for (let i = 0; i < 4; i++) {
    const x = ax * rr + ay * rg + az * rb;
    const y = ax * rg + ay * gg + az * gb;
    const z = ax * rb + ay * gb + az * bb;
    const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    if (m < 1e-6) break;
    ax = x / m;
    ay = y / m;
    az = z / m;
  }
  const length = Math.hypot(ax, ay, az);
  ax /= length;
  ay /= length;
  az /= length;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 48; i += 3) {
    const d = (block[i] - mr) * ax + (block[i + 1] - mg) * ay + (block[i + 2] - mb) * az;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  // Uçları az içeri al: tek aykırı piksel bütün bloğun basamaklarını açmasın.
  const inset = (hi - lo) / 24;
  lo += inset;
  hi -= inset;
  let c0 = to565(clamp255(mr + ax * hi), clamp255(mg + ay * hi), clamp255(mb + az * hi));
  let c1 = to565(clamp255(mr + ax * lo), clamp255(mg + ay * lo), clamp255(mb + az * lo));
  if (c0 < c1) [c0, c1] = [c1, c0]; // c0 > c1: dört renkli kip
  out[at] = c0 & 255;
  out[at + 1] = c0 >> 8;
  out[at + 2] = c1 & 255;
  out[at + 3] = c1 >> 8;
  if (c0 === c1) return;

  const [r0, g0, b0] = from565(c0);
  const [r1, g1, b1] = from565(c1);
  const dr = r1 - r0;
  const dg = g1 - g0;
  const db = b1 - b0;
  const scale = 3 / (dr * dr + dg * dg + db * db);
  for (let y = 0; y < 4; y++) {
    let bits = 0;
    for (let x = 3; x >= 0; x--) {
      const i = (y * 4 + x) * 3;
      const t = ((block[i] - r0) * dr + (block[i + 1] - g0) * dg + (block[i + 2] - b0) * db) * scale;
      const step = t < 0.5 ? 0 : t < 1.5 ? 1 : t < 2.5 ? 2 : 3; // c0'dan c1'e
      bits = (bits << 2) | COLOR_CODE[step];
    }
    out[at + 4 + y] = bits;
  }
}
const COLOR_CODE = [0, 2, 3, 1];

function from565(c) {
  const r = c >> 11;
  const g = (c >> 5) & 63;
  const b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

/** Tek kanal (BC4 düzeni): 8 basamaklı ara değerleme. */
function encodeChannel(block, channel, out, at) {
  let lo = 255;
  let hi = 0;
  for (let i = channel; i < 48; i += 3) {
    if (block[i] < lo) lo = block[i];
    if (block[i] > hi) hi = block[i];
  }
  out[at] = hi;
  out[at + 1] = lo;
  if (hi === lo) return;
  const scale = 7 / (hi - lo);
  // 48 bitlik kod, 24 bitlik iki yarı olarak yazılır.
  for (let half = 0; half < 2; half++) {
    let bits = 0;
    for (let k = 7; k >= 0; k--) {
      const step = Math.round((hi - block[(half * 8 + k) * 3 + channel]) * scale); // 0: hi, 7: lo
      bits = (bits << 3) | (step === 0 ? 0 : step === 7 ? 1 : step + 1);
    }
    out[at + 2 + half * 3] = bits & 255;
    out[at + 3 + half * 3] = (bits >> 8) & 255;
    out[at + 4 + half * 3] = (bits >> 16) & 255;
  }
}

export function encodeBC1(level) {
  return eachBlock(level, 8, encodeColorBlock);
}

export function encodeBC5(level) {
  return eachBlock(level, 16, (block, out, at) => {
    encodeChannel(block, 0, out, at);
    encodeChannel(block, 1, out, at + 8);
  });
}

/** Bir haritanın yüklemeye hazır mip'leri. */
export function prepareTexture({ pixels, size, kind, compress }) {
  const levels = mipChain(pixels, size, kind);
  if (!compress) return levels;
  return levels.map(kind === 'normal' ? encodeBC5 : encodeBC1);
}
