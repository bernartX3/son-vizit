import json
import wave
from functools import lru_cache
import numpy as np
from incele import OUT, SR
from kurgu import fade, frames

INDEX = {}
STATS = {}
PAD = frames(.012)


@lru_cache(maxsize=32)
def k_response(n):
    # 48 kHz K ağırlığı, iki IIR kademesinin frekans cevabı.
    z = np.exp(-2j*np.pi*np.fft.rfftfreq(n))
    shelf = (1.53512486 - 2.69169619*z + 1.19839281*z*z)/(1 - 1.69065929*z + .73248077*z*z)
    return shelf * (1-z)**2 / (1 - 1.99004745*z + .99007225*z*z)


def loudness(x):
    n = len(x)+4800
    y = np.fft.irfft(np.fft.rfft(x, n, axis=0)*k_response(n)[:,None], n, axis=0)[:len(x)]
    energy = np.sum(y*y, axis=1)
    size = min(len(x), frames(.4))
    blocks = np.lib.stride_tricks.sliding_window_view(energy, size)[::frames(.1)].mean(axis=1)
    keep = blocks >= max(1e-12, blocks.mean()*.1)
    return -.691 + 10*np.log10(blocks[keep].mean())


def seam(x, seconds):
    n = frames(seconds)
    cross = len(x)-n
    assert n >= SR*6 and 0 < cross < n
    a = np.linspace(0, np.pi/2, cross)[:,None]
    y = x[:n].copy()
    y[:cross] = x[:cross]*np.sin(a) + x[n:]*np.cos(a)
    y -= y.mean(axis=0)
    # Dikişi düşük eğimli bir sıfır geçişine getir. Kodlayıcının uçları döngüye girmez.
    probe = y[:frames(.16)]
    best = np.argmin(np.sum(abs(probe[1:])+abs(probe[:-1]), axis=1))+1
    y = np.roll(y, -best, axis=0)
    return np.pad(y, ((PAD,PAD),(0,0)), mode='wrap')


def save(name, x, lu, loop=None, release=.035):
    if x.ndim == 1:
        x = x[:,None]
    if loop:
        x = seam(x, loop)
        release = PAD/SR
    window = fade(np.ones(len(x)), PAD/SR if loop else .002, release)[:,None]
    x = (x-x.mean(axis=0))*window
    gain = 10**((lu-loudness(x))/20)
    # Yalnız tepe payını aşan geçiciler yumuşatılır.
    for _ in range(8):
        y = x*gain
        y = np.sign(y) * (np.minimum(.54, abs(y)) + .34*np.tanh(np.maximum(0, abs(y)-.54)/.34))
        y -= window*y.sum(axis=0)/window.sum()
        diff = lu-loudness(y)
        if abs(diff) < .018:
            break
        gain *= 10**(diff/20)
    q = np.rint(y*32768).astype('<i2')
    assert abs(q).max() <= 29203 and abs(diff)<.05, name
    with wave.open(str(OUT/f'{name}.wav'), 'wb') as f:
        f.setparams((q.shape[1], 2, SR, len(q), 'NONE', ''))
        f.writeframes(q.tobytes())
    INDEX[name] = dict(dongu=bool(loop), donguBas=PAD/SR if loop else 0,
                       donguSon=(len(q)-PAD)/SR if loop else len(q)/SR, kanal=q.shape[1])
    STATS[name] = (q.size/SR, lu, round(loudness(q/32768.), 3), round(20*np.log10(abs(q).max()/32768), 3))


def finish():
    cost = sum(d[0] for d in STATS.values())
    assert cost <= 530
    assert {p.stem for p in OUT.glob('*.wav')} == set(INDEX)
    print(len(STATS), round(cost,3), max(s[3] for s in STATS.values()))
    (OUT/'banka.json').write_text(json.dumps(INDEX, indent=2), encoding='utf8')
    rows = [f'{name}\t{sec:.3f}\t{target}\t{lu:.3f}\t{peak:.3f}' for name,(sec,target,lu,peak) in STATS.items()]
    (OUT.parent/'olcum.tsv').write_text('ad\tmonoSn\thedef\tLU\tdBFS\n'+'\n'.join(rows)+'\n', encoding='utf8')
