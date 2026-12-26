from functools import lru_cache
import numpy as np
from incele import RAW, SR, read


def frames(t):
    return round(t * SR)


@lru_cache(maxsize=12)
def source(number):
    return read(RAW / f'{number:04}.wav')


def fade(x, attack=.004, release=.024):
    y = x.copy()
    for side, seconds in ((y, attack), (y[::-1], release)):
        n = min(len(x), frames(seconds))
        side[:n] *= (.5 - .5 * np.cos(np.linspace(0, np.pi, n)))
    return y


def eq(x, low=40, high=12000, curve=()):
    # Boşluk, süzgecin sönümünün diğer uca sarılmasını önler.
    n = len(x) + 4800
    f = np.fft.rfftfreq(n, 1/SR)
    gain = ((1+(low/np.maximum(.01,f))**6) * (1+(f/high)**8))**-.5
    if curve:
        hz, db = zip(*curve)
        gain *= 10**(np.interp(np.log1p(f), np.log1p(hz), db) / 20)
    gain[0] = 0
    return np.fft.irfft(np.fft.rfft(x, n)*gain, n)[:len(x)]


def clean(x, amount=.72):
    # Sabit dip sesinin tahmini için sessiz karelerin alt yüzdeliği yeterli.
    n = 1024
    step = n//4
    window = np.hanning(n)
    y = np.pad(x, (n, n))
    z = np.lib.stride_tricks.sliding_window_view(y, n)[::step]
    spec = np.fft.rfft(z * window)
    p = abs(spec)**2
    floor = np.quantile(p, .17, axis=0)
    ratio = 1 - amount * np.minimum(1, 1.7*floor/(p+1e-12))
    ratio[1:-1] = .25*(ratio[:-2]+2*ratio[1:-1]+ratio[2:])
    out = np.zeros_like(y)
    for i, v in enumerate(np.fft.irfft(spec*ratio)*window):
        out[i*step:i*step+n] += v
    return out[n:n+len(x)] / 1.5


def stretch(x, scale):
    # WSOLA ile soluk uzarken gırtlak perdesi sabit kalır.
    n, hop, search = 2400, 1200, 384
    length = round(len(x)*scale)
    y = np.zeros(length+n)
    buf = np.pad(x, (search, n+search))
    a = np.linspace(0, 1, hop)
    y[:n] = x[:n]
    for i in range(hop, length, hop):
        k = round(i/scale)
        tail = y[i:i+hop]
        seg = buf[k:k+hop+search*2]
        conv = np.correlate(seg, tail)
        energy = np.r_[0, np.cumsum(seg**2)]
        j = k + np.argmax(conv/(1e-10+energy[hop:]-energy[:-hop])**.5)
        tail[:] = tail*(1-a) + buf[j:j+hop]*a
        y[i+hop:i+n] = buf[j+hop:j+n]
    return y[:length]


def transient(x, db, decay=.035):
    return x * (1 + (10**(db/20)-1) * np.exp(np.arange(len(x))/(-SR*decay)))


def cut(number, start, duration, rate=1, low=50, high=9800, *, channel=None,
        gate=False, reverse=False, scale=1, attack=.003, release=.024, curve=()):
    n = frames(duration)
    speed = np.linspace(*rate, n) if isinstance(rate, tuple) else np.full(n, rate)
    pos = (np.cumsum(speed)-speed) / scale
    raw = source(number)[frames(start):frames(start)+int(pos[-1])+3]
    x = raw.mean(axis=1) if channel is None else raw[:, channel]
    if gate:
        x = clean(x)
    if speed.max() > 1.05:
        x = eq(x, 25, 16500/speed.max())
    if scale != 1:
        x = stretch(x, scale)
        pos *= scale
    y = np.interp(pos, np.arange(len(x)), x, right=0)
    if reverse:
        y = y[::-1]
    return fade(eq(y, low, high, curve), attack, release)


def hit(number, at, duration, *args, **kw):
    return cut(number, max(0, at-.006), duration, *args, **kw)


def unit(x):
    # Eşit tepe yerine kısa etkin sesin enerjisi, sivri kliklerin kaybolmasını önler.
    k = min(480, len(x))
    rms = np.sqrt(np.mean(x[:len(x)//k*k].reshape(-1, k)**2, axis=1))
    ref = np.mean(np.sort(rms)[-max(1, len(rms)//5):])
    if ref < 1e-8:
        raise ValueError('Boş kesit')
    return x/ref


def mix(duration, *layers):
    y = np.zeros(frames(duration))
    for start, db, x in layers:
        i = frames(start)
        n = min(len(x), len(y)-i)
        if n > 0:
            y[i:i+n] += unit(x)[:n]*10**(db/20)
    return y


def echo(x, decay=.55, wet=.22):
    # Darbe ile gövde arasındaki boşluk mesafe izlenimini korur.
    n = frames(decay)
    rng = np.random.default_rng(91)
    ir = np.zeros(n)
    for t, a in ((.038, .55), (.063, -.39), (.097, .3), (.145, -.16)):
        ir[frames(t)] = a
    t = np.arange(n)/SR
    tail = rng.normal(size=n) * np.exp(-6*t/decay)
    ir += eq(tail, 90, 2350)*np.clip((t-.045)*19, 0, 1)*.22
    size = len(x)+n
    v = np.fft.irfft(np.fft.rfft(x,size)*np.fft.rfft(ir,size),size)[:len(x)]
    return x + wet*unit(v)*np.max(abs(x))/4


def texture(number, start, duration, rate, seed, low=60, high=7000, spread=.62):
    rng = np.random.default_rng(seed)
    y = np.zeros(frames(duration))
    for i in range(-frames(.6), len(y), frames(.16)):
        grain = cut(number, start+rng.uniform(0,spread), .61, rate*rng.uniform(.96,1.04),
                    low, high, reverse=rng.random() < .35, attack=.28, release=.32)
        j = max(0,i)
        end = min(len(y), i+len(grain))
        y[j:end] += grain[j-i:end-i]
    return y
