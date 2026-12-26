// Tarayıcıda çalışır: PCM → Opus paketleri → en küçük geçerli WebM → geri çözüp karşılaştırma.
const RATE = 48000;
const FRAME = 960;
const WRAP = 2400;

function wav(bytes) {
  const channels = new DataView(bytes).getUint16(22, true);
  const pcm = new Int16Array(bytes, 44);
  return Array.from({ length: channels }, (_, c) =>
    Float32Array.from({ length: pcm.length / channels }, (_, i) => pcm[i * channels + c] / 32768));
}

const join = (...parts) => {
  const flat = parts.flat(Infinity).map((p) => (typeof p === 'number' ? Uint8Array.of(p) : p));
  const out = new Uint8Array(flat.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of flat) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const uint = (value) => {
  const out = [];
  do out.unshift(value % 256); while ((value = Math.floor(value / 256)) > 0);
  return Uint8Array.from(out);
};
const float = (value) => new Uint8Array(new Float32Array([value]).buffer).reverse();
const text = (value) => new TextEncoder().encode(value);

function element(id, ...body) {
  const content = join(...body);
  const size = content.length;
  const length = [0x10 | (size >>> 24), (size >>> 16) & 255, (size >>> 8) & 255, size & 255];
  return join(uint(id), Uint8Array.from(length), content);
}

function webm(packets, head, channels, frames) {
  const skip = new DataView(head.buffer, head.byteOffset).getUint16(10, true);
  const delay = Math.round(skip * 1e9 / RATE);
  const clusters = [];
  // Blok zamanı 16 bitlik milisaniye: her küme en çok 20 saniye taşır.
  for (let i = 0; i < packets.length; i += 1000) {
    clusters.push(element(0x1f43b675, element(0xe7, uint(i * 20)),
      ...packets.slice(i, i + 1000).map((data, k) => element(0xa3, 0x81, (k * 20) >> 8, (k * 20) & 255, 0x80, data))));
  }
  return join(
    element(0x1a45dfa3, element(0x4286, 1), element(0x42f7, 1), element(0x42f2, 4), element(0x42f3, 8),
      element(0x4282, text('webm')), element(0x4287, 4), element(0x4285, 2)),
    element(0x18538067,
      element(0x1549a966, element(0x2ad7b1, uint(1000000)), element(0x4489, float((frames + skip) / RATE * 1000)),
        element(0x4d80, text('SonVizit')), element(0x5741, text('SonVizit'))),
      element(0x1654ae6b, element(0xae, element(0xd7, 1), element(0x73c5, 1), element(0x83, 2), element(0x86, text('A_OPUS')),
        element(0x56aa, uint(delay)), element(0x56bb, uint(80000000)), element(0x63a2, head),
        element(0xe1, element(0xb5, float(RATE)), element(0x9f, channels)))),
      ...clusters));
}

async function encode(channels, bitrate) {
  const frames = channels[0].length;
  const packets = [];
  let head;
  let failure;
  const encoder = new AudioEncoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push(data);
      if (meta?.decoderConfig?.description) head ??= new Uint8Array(meta.decoderConfig.description.slice(0));
    },
    error(error) { failure = error; },
  });
  encoder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: channels.length, bitrate,
    opus: { frameDuration: 20000, application: 'audio', complexity: 10 } });
  // Son çerçevenin gerisi ve kodlayıcı gecikmesi sessizlikle itilir, kuyruk kesilmez.
  const total = Math.ceil((frames + 700) / FRAME) * FRAME;
  const data = new Float32Array(total * channels.length);
  channels.forEach((x, c) => data.set(x, c * total));
  encoder.encode(new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: total,
    numberOfChannels: channels.length, timestamp: 0, data }));
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  return webm(packets, head, channels.length, total);
}

// Çözücünün ne kadar kaydırdığını ve Opus'un ne kadar kaybettiğini ölç.
function compare(source, decoded) {
  const n = Math.min(source.length, 48000);
  let lag = 0;
  let best = -Infinity;
  const score = (shift) => {
    let sum = 0;
    for (let i = Math.max(0, -shift); i < n; i++) sum += source[i] * (decoded[i + shift] ?? 0);
    return sum;
  };
  for (let shift = -720; shift <= 720; shift++) {
    const value = score(shift);
    if (value > best) [best, lag] = [value, shift];
  }
  let error = 0;
  let energy = 0;
  for (let i = Math.max(0, -lag); i < source.length; i++) {
    error += (source[i] - (decoded[i + lag] ?? 0)) ** 2;
    energy += source[i] ** 2;
  }
  return { lag, error: 10 * Math.log10(error / energy) };
}

async function convert(name, entry) {
  let channels = wav(await (await fetch('/' + name)).arrayBuffer());
  let loop = null;
  if (entry.dongu) {
    const from = Math.round(entry.donguBas * RATE);
    const length = Math.round(entry.donguSon * RATE) - from;
    // Uçları döngünün kendisiyle uzat: çözücü birkaç milisaniye kaydırsa da dikiş duyulmaz.
    channels = channels.map((x) => Float32Array.from({ length: length + 2 * WRAP },
      (_, i) => x[from + (i - WRAP + length) % length]));
    loop = [WRAP / RATE, (WRAP + length) / RATE];
  }
  const bytes = await encode(channels, channels.length === 2 ? 104000 : 72000);
  const ctx = new OfflineAudioContext(channels.length, 1, RATE);
  const decoded = await ctx.decodeAudioData(bytes.slice().buffer);
  if (decoded.numberOfChannels !== channels.length || decoded.length < channels[0].length) throw Error(name + ' kısa çözüldü');
  await fetch('/' + name, { method: 'POST', body: bytes });
  return { name, loop, ...compare(channels[0], decoded.getChannelData(0)) };
}

try {
  const entries = Object.entries(await (await fetch('/banka.json')).json());
  const report = new Array(entries.length);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < entries.length) {
      const i = next++;
      report[i] = await convert(...entries[i]);
    }
  }));
  await fetch('/bitti', { method: 'POST', body: JSON.stringify({ report }) });
} catch (error) {
  await fetch('/bitti', { method: 'POST', body: JSON.stringify({ error: String(error?.stack ?? error) }) });
}
