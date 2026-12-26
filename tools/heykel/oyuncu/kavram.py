"""Kavram sayfasını yontucunun okuyacağı ham verilere çevirir.

Her görünüş kesilir, zemin ayıklanır, figürün rengi dışarı doğru taşırılır: kenardan
taşan bir köşe zeminin grisini değil en yakın kumaşı alır.
"""
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = HERE / 'bakis'
# Kişi başına: ön, yan, arka görünüşün eksen sütunu, tepe ve taban satırı, boy (m).
PEOPLE = {
    'hastabakici': (175, 381, 591, 3, 479, 1.80),
    'bekci': (932, 1140, 1370, 7, 479, 1.77),
    'hemsire': (175, 372, 595, 495, 1002, 1.71),
    'tamirci': (932, 1147, 1375, 492, 1001, 1.79),
}
HALF = 124


def blur(a, r):
    k = np.exp(-np.arange(-3*r, 3*r+1)**2/(2*r*r)); k /= k.sum()
    pad = len(k)//2
    b = np.pad(a, ((pad, pad), (0, 0)), 'edge')
    a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, b)
    b = np.pad(a, ((0, 0), (pad, pad)), 'edge')
    return np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 1, b)


def figures(image):
    # Zemin yumuşak bir gri geçiş. Figür ondan renk veya parlaklıkla ayrılır.
    a = np.asarray(image, float)
    grey = a.mean(2)
    sat = a.max(2) - a.min(2)
    column = np.concatenate([grey[:, :70], grey[:, 700:760], grey[:, 1480:]], 1)
    base = np.median(column, axis=1)[:, None]
    return (np.abs(grey-base) > 13) | (sat > 13)




def fill(mask):
    """Dışarıdan ulaşılamayan boşluklar (gri cep, düğme arası) figürün parçasıdır."""
    seen = ~mask
    out = np.zeros_like(mask)
    out[0], out[:, 0], out[:, -1] = seen[0], seen[:, 0], seen[:, -1]
    while True:
        n = out.copy()
        n[1:] |= out[:-1]; n[:-1] |= out[1:]; n[:, 1:] |= out[:, :-1]; n[:, :-1] |= out[:, 1:]
        n &= seen
        if (n == out).all():
            return ~out
        out = n


def spill(rgb, mask):
    """Figürün kenar rengini zemine doğru kat kat yayar."""
    rgb, known = rgb.copy(), mask.copy()
    for _ in range(64):
        total, count = np.zeros_like(rgb), np.zeros(mask.shape)
        for axis in (0, 1):
            for step in (-1, 1):
                k = np.roll(known, step, axis)
                total += np.roll(rgb, step, axis)*k[..., None]
                count += k
        edge = ~known & (count > 0)
        rgb[edge] = total[edge]/count[edge][:, None]
        known |= edge
    return rgb


def intervals(row, axis, scale):
    on = np.flatnonzero(row)
    if not len(on):
        return []
    parts = np.split(on, np.flatnonzero(np.diff(on) > 2)+1)
    # Ön görünüşte resmin solu modelin +x yanıdır.
    return [[round((axis-g[-1]-1)*scale, 4), round((axis-g[0])*scale, 4)] for g in parts[::-1] if len(g) > 3]


def save():
    """Yontucunun ham piksellerini PNG ve WebP dosyalarına yazar."""
    for info in OUT.glob('*.rgb.json'):
        data = json.loads(info.read_text())
        raw = info.with_suffix('')
        picture = Image.frombytes('RGB', (data['w'], data['h']), raw.read_bytes())
        target = HERE/data['path']
        picture.save(target, quality=data['quality'], method=4)
        info.unlink()
        if target.suffix == '.webp':
            # Önizleme sıkışmış halini okusun: oyunda görünen de o.
            raw.write_bytes(Image.open(target).convert('RGB').tobytes())


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    if 'yaz' in sys.argv:
        save()
        sys.exit()
    # Kumaş, deri, metal ve kösele taraması Başhekim'le ortak.
    (OUT/'doku.png.rgb').write_bytes(Image.open(HERE/'../kavram/doku.png').convert('RGB').tobytes())
    image = Image.open(HERE/'kavram/dortlu.png').convert('RGB')
    mask = Image.fromarray((figures(image)*255).astype('uint8')).filter(ImageFilter.MedianFilter(5))
    mask = np.asarray(mask) > 128
    rgb = np.asarray(image, float)
    result = {}
    for name, (front, side, back, top, base, height) in PEOPLE.items():
        scale = height/(base-top)
        person = dict(scale=scale, rows=base-top+1, height=height, views={})
        for view, axis in dict(on=front, yan=side, arka=back).items():
            m = mask[top:base+1, axis-HALF:axis+HALF].copy()
            # Yer gölgesi figüre dahil değil. Komşu figürün eli de çerçeveye girebiliyor.
            m[round(-.085/scale):] = False
            if view == 'yan':
                m[:, :HALF-85] = m[:, HALF+85:] = False
            m = fill(np.pad(m, 1))[1:-1, 1:-1]
            core = np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MinFilter(5))) > 128
            colour = spill(rgb[top:base+1, axis-HALF:axis+HALF], core)
            colour.round().astype('uint8').tofile(OUT/f'{name}-{view}.rgb')
            person['views'][view] = [intervals(r, HALF, scale) for r in m]
        result[name] = person
    (OUT/'siluet.json').write_text(json.dumps(dict(width=HALF*2, people=result)))
