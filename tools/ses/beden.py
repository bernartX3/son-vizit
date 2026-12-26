import numpy as np
from kurgu import cut, echo, eq, fade, hit, mix, transient
from master import save

# 2195: soluk alış ve verişlerin yeri (başlangıç, süre).
BREATHS = [((22.62, 1.0), (23.95, 1.3)), ((26.42, 1.0), (27.75, 1.25)),
           ((34.15, 1.0), (35.35, 1.3)), ((41.75, 1.15), (43.25, 1.2))]
GROANS = [(2106, 1.0, 1.05), (2107, 1.92, 1.35), (2110, 0, 1.2), (2109, 1.26, .86)]
CLICKS = [(1640, 2.04), (1639, .84), (1640, 4.893), (1639, 1.848)]


def doctor():
    # Bir vizit soluğu: göğse zor dolan hava, kısa duruş, gırtlakta kaynayan veriş.
    for i, (((a, al), (b, bl)), (no, t, gl), (cn, ct)) in enumerate(zip(BREATHS, GROANS, CLICKS)):
        full = al/.76
        out = full + .16
        x = mix(4.1,
            (0, -5, cut(2195, a, full, .76, 90, 5200, gate=True, attack=.28, release=.2)),
            (out, 0, cut(2195, b, bl/.66, .66, 70, 4300, gate=True, attack=.09, release=.7)),
            (out+.08, -2, cut(no, t, gl/.57, (.61, .53), 46, 1500, attack=.24, release=.55)),
            (out-.13, -9, hit(cn, ct, .34, .74, 150, 3600, release=.1)),
            (out+1.0+.1*i, -13, hit(1640, [5.349, 6.8, 7.45, 8.358][i], .4, .7, 150, 3200, release=.1)))
        save(f'patrol_{i+1}', echo(x, .9, .12), -20, release=.5)
    # Duydu: burundan keskin çekiş, tutulan nefes, birbirine sürten dişler.
    for i, t in enumerate([2.05, 3.45, 6.25]):
        x = mix(2.0,
            (0, 0, cut(1103, t, .86, (.74, .92), 130, 6300, gate=True, attack=.2, release=.05)),
            (.88, -7, cut(605, [.2, 2.45, 4.4][i], .92, (.78, .62), 260, 4600, attack=.03, release=.4)),
            (.93, -8, hit(3060, [.306, .654, 1.029][i], .3, .72, 300, 4100, release=.1)),
            (1.34, -11, hit(1640, [.3, 2.55, 3.5][i], .36, .8, 130, 3400, release=.1)))
        save(f'suspect_{i+1}', echo(x, .7, .1), -19, release=.3)
    # Gördü: alçaktan yükselir, boğazda yırtılır, hırıltıyla düşer.
    for i, (no, t, length) in enumerate([(2106, 6.1, 1.08), (2107, 8.86, 1.02), (2108, 6.04, .84)]):
        tear = length/.66
        x = mix(3.6,
            (0, -5, cut(2109, 1.25, 1.45, (.4, .76), 42, 1700, attack=.55, release=.25)),
            (.62, 0, cut(no, t, tear, (.6, .72), 58, 4600, attack=.12, release=.4)),
            (.66, -4, cut(1881, 0, 1.95, (.42, .56), 90, 3300, attack=.3, release=.7)),
            (.7, -3, cut(486, [2.05, 5.72, 9.0][i], 1.9, (.62, .44), 44, 950, attack=.25, release=.6)),
            (.8, -9, hit(1640, [.078, 4.893, 5.349][i], .6, .72, 130, 4900, release=.2)),
            (2.2, -8, cut(2195, 39.3, 1.35, .84, 90, 4200, gate=True, attack=.2, release=.6)))
        x = np.tanh(x/2.1)
        save(f'roar_{i+1}', echo(x, 1.7, .3), -15, release=.5)
    for i, (no, t, length) in enumerate([(2111, 0, 1.2), (2112, 0, 1.3), (2108, 4.33, .62)]):
        x = mix(1.7,
            (0, -8, cut(17, [2.91, 5.3, 7.4][i], .32, (1.25, .9), 700, 7200, attack=.09, release=.06)),
            (.05, 0, cut(no, t, min(1.3, length/.74), .74, 60, 4300, attack=.01, release=.4)),
            (.03, -4, hit(1640, [1.194, 5.349, 2.55][i], .5, .68, 170, 3700, release=.1)),
            (.2, 0, hit(806, [1.116, 4.407, 2.178][i], .5, .58, 42, 3400, release=.2)),
            (.215, -6, hit(597, [.294, 2.064, 4.1][i], .24, .7, 420, 4700, release=.08)),
            (.24, -9, hit(18, .6, .5, .9, 500, 5200, release=.2)))
        save(f'attack_{i+1}', echo(np.tanh(x/2.6), 1.1, .16), -15, release=.4)
    # Kaybetti: uzun, düşen, neredeyse üzgün bir veriş.
    for i in range(2):
        x = mix(4.2,
            (0, 0, cut(1405, 1.97, 3.5, (.94, .66), 80, 4200, attack=.05, release=1.2)),
            (.1, -3, cut([2107, 2110][i], 0, 2.05, (.64, .46), 48, 1500, attack=.25, release=.9)),
            (1.9, -9, cut(486, [4.0, 9.0][i], 1.6, (.62, .48), 60, 1500, attack=.3, release=.6)),
            (2.5, -14, hit(1639, 1.848, .4, .7, 170, 3000, release=.1)))
        save(f'lost_{i+1}', echo(x, 1.5, .18), -20, release=.8)
    # Kovalama soluğu: her 1,09 saniyede bir veriş ve altında hırıltı.
    beat = 1.4*.74/.95
    pant = cut(1103, 1.3, beat*7+.8, .95, 75, 5000, scale=.74, gate=True)
    growls = [(2106, 4.75, .5), (2107, 4.55, .45), (2108, 1.55, .35), (2106, 7.65, .6), (2107, 5.42, .45), (2108, 5.25, .35), (2106, 10.62, .5), (2107, 4.55, .45)]
    layers = [(max(0, .1+k*beat), -2 if k % 2 else -4,
               cut(no, t, length/.76, (.8, .7), 55, 2600, attack=.05, release=.18))
              for k, (no, t, length) in enumerate(growls)]
    save('pursuit', mix(beat*7+.8, (0, 0, pant), *layers), -19, loop=beat*7)


def player():
    for i, t in enumerate([.966, 4.548]):
        save(f'heart_{i+1}', hit(218, t, .46, 1, 32, 420, release=.12), -24)
    # Koşu soluğu tam çevrim: alış + veriş. Yarım soluk kesik kesik duyuluyordu.
    for i, t in enumerate([.72, 3.5, 7.7, 12.0]):
        save(f'tired_{i+1}', cut(1103, t, 1.3, 1.04, 120, 5600, gate=True, attack=.1, release=.2), -26, release=.15)
    # Dolapta: titrek alış, uzun duruş, burundan sızan veriş.
    save('held', mix(3.1,
        (0, 0, cut(1405, .5, 1.2, 1.02, 160, 5200, attack=.35, release=.12)),
        (1.16, -14, hit(1639, .84, .22, .9, 200, 2600)),
        (1.62, -4, cut(1405, 2.5, 1.45, 1.08, 200, 3600, attack=.25, release=.7))), -28, release=.4)
    save('hurt', mix(1.5,
        (0, -2, hit(2460, .078, .4, .8, 50, 3200, release=.15)),
        (.05, 0, cut(2361, .02, .64, .9, 95, 4700, attack=.02, release=.12)),
        (.72, -9, cut(1103, 4.3, .75, 1, 120, 5000, gate=True, attack=.12, release=.25))), -19, release=.2)
    save('drag', mix(1.9,
        (0, 0, hit(1704, 2.739, .6, .8, 60, 4200, release=.2)),
        (.18, -3, cut(1159, .5, 1.3, .74, 80, 3600, attack=.1, release=.4)),
        (.3, -5, cut(180, 1.1, 1.3, .8, 110, 3000, attack=.1, release=.3)),
        (.1, -6, cut(2361, .02, .6, .82, 110, 3000))), -19, release=.3)
    # Yankı önce, ters çevirme sonra: söz, kaynağından önce duyulur.
    for i, (no, t) in enumerate([(3255, 12.1), (3256, 6.1), (3255, 22.0), (3256, 13.3)]):
        x = np.tanh((v := cut(no, t, 1.9, .9, 190, 6800, gate=True, attack=.05, release=.1)) / (np.std(v)*3.2))
        x = echo(mix(2.9, (0, 0, x)), 1.1, .5)[::-1]
        save(f'whisper_{i+1}', fade(eq(x, 200, 6200), .5, .1), -25, release=.12)
    save('ring', fade(cut(3195, .14, 3.4, 1.26, 1900, 8200), .012, 2.9), -31, release=.6)


def scares():
    blows = [(1778, .09), (2460, .078), (1776, .063), (1108, .213), (3589, .135), (773, 1.02)]
    beasts = [(1662, .4, (.62, .4)), (2112, 0, (.8, .5)), (1882, .1, (.7, .42)),
              (683, 6.95, (.7, .5)), (1662, .9, (.8, .55)), (616, .1, (.85, .6))]
    for i, ((n, t), (b, s, r)) in enumerate(zip(blows, beasts)):
        bow = [cut(1559, 1.2+i*2.1, 1.15, k, 300, 6500, attack=.004, release=.7) for k in (1.41, 1.5, 1.59)]
        x = mix(2.9,
            (0, 1, transient(hit(n, t, 1.0, .8, 70, 7600, release=.5), 6)),
            (.004, 0, hit(806, [.084, 1.116, 2.178, 3.216, 4.407, 1.116][i], .5, .42, 34, 1500, release=.25)),
            (.01, -5, cut(3115, 1.15+.5*i, 2.1, .62, 32, 260, attack=.01, release=1.4)),
            *[(.012, -9, v) for v in bow],
            (.02, -4, cut(b, s, .95, r, 160, 5200, attack=.008, release=.55)))
        save(f'scare_{i+1}', fade(transient(echo(np.tanh(x/3.6), 1.9, .3), 5, .05), .001, 1.2), -16, release=.6)


def render():
    doctor()
    player()
    scares()
