import os
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
RAW = Path(os.getenv("SV_WAV", ROOT / "kaynak"))
OUT = ROOT / "cikti"
SR = 48000
FONT = ImageFont.load_default(size=13)


def read(path):
    with wave.open(str(path), 'rb') as f:
        assert (f.getframerate(), f.getsampwidth()) == (SR, 2)
        return np.frombuffer(f.readframes(f.getnframes()), '<i2').reshape(-1, f.getnchannels()) / 32768.


def panel(path, w=336, h=126):
    x = read(path)
    duration = len(x) / SR
    y = x.mean(axis=1)
    im = Image.new("RGB", (w, h), '#081120')
    draw = ImageDraw.Draw(im)
    draw.text((5, 0), path.stem, '#d8fafa', FONT)
    draw.text((w - 83, 0), f"{duration:.3f}s x{x.shape[1]}", '#7fe9f4', FONT)
    n = 1536 if duration > 1 else 768
    # En kısa darbeleri bile her sütunun tepe değerine kat.
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, n // 2), n)[::n // 4]
    spectrum = abs(np.fft.rfft(frames * np.hanning(n), axis=1))
    bins = np.geomspace(1, n * 0.38, h - 56).round().astype(int)
    power = np.maximum.reduceat(spectrum, bins, axis=1)[:, ::-1].T
    power = np.maximum.reduceat(power, np.linspace(0, len(frames), w, endpoint=False).astype(int), axis=1)
    db = np.clip(1 + 20 / 76 * np.log10((power + 1e-10) / power.max()), 0, 1)
    palette = np.array([[6,11,24], [16,31,63], [22,86,110], [37,177,166], [248,176,80], [255,250,204]])
    rgb = np.stack([np.interp(db*5, np.arange(6), c) for c in palette.T], axis=-1)
    im.paste(Image.fromarray(rgb.astype('uint8')), (0, 54))
    indices = np.linspace(0, len(y), w, endpoint=False).astype(int)
    upper = np.maximum.reduceat(y, indices)
    lower = np.minimum.reduceat(y, indices)
    scale = 17 / max(abs(y).max(), 1e-8)
    for i in range(w):
        draw.line((i, 35-upper[i]*scale, i, 35-lower[i]*scale), '#aaccec')
    tick = next(t for t in [.02,.05,.1,.2,.5,1,2,5,10] if t > duration/20)
    for i in range(1, int(duration/tick)+1):
        a = i*tick*w/duration
        draw.line((a, 48, a, 53), '#feaf51')
    return im


def sheet(files, target, cols=4, size=(336,126)):
    w, h = size
    im = Image.new("RGB", (cols*w, ((len(files)+cols-1)//cols)*h))
    for i, p in enumerate(files):
        im.paste(panel(p, w, h), (i%cols*w, i//cols*h))
    im.save(target)


def report():
    paths = sorted(OUT.glob("*.wav"))
    sheet(paths, ROOT/"rapor.png", 8, (284, 114))
    for i in range(0, len(paths), 32):
        sheet(paths[i:i+32], ROOT/f"detay-{i//32}.png")


if __name__ == '__main__':
    paths = sorted(RAW.glob("*.wav"))
    assert len(paths) == 184
    for i in range(0, len(paths), 32):
        sheet(paths[i:i+32], ROOT/f"ham-{i//32}.png")
