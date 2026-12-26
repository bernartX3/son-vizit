from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parents[1] / 'client/public/dokular'
OUT.mkdir(exist_ok=True)


def pixels(im):
    return np.asarray(im, dtype=np.float32) / 255


def image(a):
    return Image.fromarray(np.round(a.clip(0, 1) * 255).astype('uint8'))


def periodic(a):
    # Birbirinin aynası iki yarı yerine kısa bir ortak şerit.
    for axis in (0, 1):
        a = np.swapaxes(a, axis, 0).copy()
        t = np.linspace(0, 1, 49)[:, None, None]
        a[:49] = a[:49] * t + a[-49:] * (1 - t)
        a = np.swapaxes(a[:-49], axis, 0)
    return pixels(image(a).resize((1024, 1024), Image.Resampling.LANCZOS))


def maps(rgb, base, gain, paint=False):
    gray = rgb @ np.array([.26, .64, .1], np.float32)
    blur = pixels(image(gray).filter(ImageFilter.GaussianBlur(2)))
    height = (gray - blur) * gain
    if paint:
        height += (gray - .68).clip(-.26, 0) * 4
    dx, dy = [(np.roll(height, -1, a) - np.roll(height, 1, a)) * .5 for a in (1, 0)]
    n = np.stack([-dx, dy, np.ones_like(dx)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    roughness = base + np.abs(height) * .33 - height * .19
    return rgb, n * .5 + .5, roughness


def atlas(src):
    rough = [.74, .91, .78, .91, .39, .56, .76, .47, .85, .21, .93, .55, .59, .39, .46, .68]
    tiles = []
    for i in range(16):
        x, y = (i % 4) * 256 + 4, (i // 4) * 256 + 4
        tile = src.crop((x, y, x+248, y+248)).resize((232, 232), Image.Resampling.LANCZOS)
        a = pixels(tile)
        if i in (7, 9, 13, 14):
            a *= (a.mean() + .14) / (pixels(tile.filter(ImageFilter.GaussianBlur(33))).mean(2, keepdims=True) + .14)
        if i == 14:
            a *= 1.45
        tiles.append(maps(a, rough[i], 2.4 if i in (7, 10, 12, 15) else .78))
    for group in zip(*tiles):
        padded = [np.pad(t, [(12, 12)] * 2 + [(0, 0)] * (t.ndim-2), mode='edge') for t in group]
        yield np.concatenate([np.concatenate(padded[i:i+4], 1) for i in range(0, 16, 4)])


for name in ['bedding', 'enamel', 'sheet']:
    src = Image.open(HERE / 'kaynak' / (name + '.png')).convert('RGB')
    if name == 'sheet':
        data = atlas(src.resize((1024, 1024), Image.Resampling.LANCZOS))
    else:
        # 14 tam şerit aralığı dikişte de aynı yönde sürsün.
        a = periodic(pixels(src.resize((1066 if name == 'bedding' else 1073, 1073))))
        a = ((a - .67) * 1.19 + .63).clip(.03, 1)
        data = maps(a, .86, 2.3) if name == 'bedding' else maps(a, .49, 2, True)
    for part, a, quality in zip(['', '-n', '-r'], data, [90, 87, 81]):
        image(a).convert('RGB').save(OUT / (name + part + '.webp'), quality=quality, method=6)
