import sys
import numpy as np
from incele import RAW, read, SR


def events(x, gap=.12):
    # İlk yansımaları yeni bir olay saymamak için bant enerjisindeki artışı ölç.
    hop = 144
    y = x[:len(x)//hop*hop].reshape(-1, hop)
    e = np.sqrt(np.mean(y*y, 1)) + np.std(np.diff(y), 1)
    flux = np.maximum(0, e - np.convolve(e, np.r_[np.zeros(2), np.ones(8)/8], 'full')[:len(e)])
    peaks = []
    mask = np.zeros(len(e), bool)
    stop = .038 * flux.max()
    for i in np.argsort(-flux):
        if flux[i] < stop or len(peaks) >= 64:
            break
        if mask[i]:
            continue
        mask[max(0, i-round(gap*SR/hop)):i+round(gap*SR/hop)] = True
        j = i
        while j > max(0, i-10) and e[j-1] > .1 * e[i]:
            j -= 1
        peaks.append((j*hop/SR, round(100*flux[i]/flux.max())))
    return sorted(peaks)


if __name__ == '__main__':
    for number in sys.argv[1:]:
        x = read(RAW / f"{int(number):04}.wav").mean(axis=1)
        print(number, " ".join(f"{t:g}/{p}" for t,p in events(x) if t<12))
