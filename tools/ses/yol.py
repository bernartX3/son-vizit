import numpy as np
from incele import SR
from kurgu import cut, echo, eq, fade, hit, mix, texture
from master import save


def engine():
    # Marş iki kez döner, tutar, devri bir kez yükselip rölantiye iner.
    save('car_start', mix(3.6,
         (0, -3, hit(761, 3.111, .8, 1.02, 60, 5200, release=.2)),
         (.55, -3, hit(761, 6.135, .8, .98, 60, 5200, release=.25)),
         (1.05, 0, cut(1146, 10.7, .8, (.5, .95), 34, 3600, attack=.06, release=.3)),
         (1.6, -1, cut(1145, 6, 2.0, (.95, .6), 30, 2600, attack=.25, release=1.1))), -19, release=.9)
    save('car_run', mix(8.9,
         (0, 0, cut(1145, 5, 8.9, .6, 28, 1900)),
         (0, -9, cut(967, 14, 8.9, 1.32, 60, 1500))), -23, loop=8.1)
    # Lastiğin altında ezilen çakıl ve gövdenin tıngırtısı.
    road = texture(510, 1.1, 7.8, .8, 5, 90, 3800, spread=8)
    rattle = texture(619, 2, 7.8, .7, 8, 180, 2600, spread=12)
    save('car_road', mix(7.8, (0, 0, road), (0, -13, rattle)), -25, loop=7.1)
    save('car_stop', mix(2.2,
         (0, 0, cut(1145, 9, 1.3, (.6, .24), 24, 1700, attack=.02, release=.4)),
         (.95, -7, hit(792, 8.085, .7, .7, 40, 1600, release=.3)),
         (1.4, -14, hit(26, 1.887, .25, 1.2, 600, 6000))), -24, release=.3)


def body():
    for i, (n, at) in enumerate([(1704, 2.739), (1706, 4.107)]):
        latch = hit(37, [.156, 1.884][i], .3, .8, 140, 6000, release=.1)
        slam = hit(n, at, .8, .76, 48, 3600, release=.35)
        sheet = hit(792, 8.085, .7, .92, 90, 4200, release=.4)
        creak = cut(616, [18.2, 39.4][i], .55, 1.15, 240, 5200, attack=.08, release=.2)
        save(f'car_door_{i+1}', mix(1.75, (0, -3, latch), (.06, -11, creak), (.72, 0, slam), (.725, -7, sheet), (.75, -5, latch)), -20, release=.3)
        thud = hit(773, [1.02, 5.85][i], .7, .62, 38, 1800, release=.3)
        save(f'car_bump_{i+1}', mix(.95, (0, 0, thud), (.02, -7, sheet),
             (.05, -9, cut(619, [2., 9.][i], .7, .85, 200, 4200, release=.4)),
             (.03, -8, hit(518, [1.755, 5.772][i], .3, .7, 160, 2600))), -19, release=.3)
    # Paslı menteşe uzun uzun öter, kanat taşa dayanır.
    save('gate_open', echo(mix(3.9,
         (0, -6, cut(359, 1.6, .8, .95, 150, 6500, release=.4)),
         (.35, 0, cut(683, 2.0, 1.6, .7, 90, 4300, attack=.12, release=.5)),
         (1.3, -2, cut(616, .1, 2.0, .62, 90, 3900, attack=.3, release=.7)),
         (2.95, -3, hit(773, 5.85, .8, .7, 45, 2600, release=.4))), 1.4, .16), -19, release=.6)


def radio():
    # İstasyon arayan eski araba radyosu: hışırtı, ıslık, uzaktan gelen anlaşılmaz ses.
    random = np.random.default_rng(1961)
    n = round(3.6*SR)
    t = np.arange(n)/SR
    hiss = eq(random.standard_normal(n), 420, 3400)
    crackle = np.interp(t, np.linspace(0, 3.6, 90), random.random(90)**3)
    whistle = np.sin(2*np.pi*np.cumsum(620+1500*np.exp(-t*3.1)+35*np.sin(t*7))/SR)*np.exp(-t*1.5)
    murmur = eq(np.sign(np.sin(2*np.pi*np.cumsum(118+22*np.sin(t*5.1)+9*np.sin(t*13))/SR)), 380, 1900)
    speech = np.interp(t, np.linspace(0, 3.6, 38), random.random(38)**1.6)*np.clip((t-.7)/.5, 0, 1)
    save('radyo', fade(hiss*(.16+.5*crackle)+.16*whistle+.34*murmur*speech, .05, .7), -27, release=.6)


def lullaby():
    # Müzik kutusu: kendi yazdığımız sekiz ölçülük ninni, la minörden do majöre çözülür.
    beat = .56
    tune = [(0,76,2),(2,72,1),(3,74,2),(5,71,1),(6,72,2),(8,69,1),(9,71,3),
            (12,76,2),(14,79,1),(15,77,2),(17,74,1),(18,76,1),(19,74,1),(20,71,1),(21,72,3)]
    bass = [(0,57),(3,55),(6,53),(9,52),(12,48),(15,50),(18,55),(21,48)]
    n = round(13.8*SR)
    out = np.zeros(n)
    def pluck(at, note, gain, long):
        start = round((at*beat+.05+.012*np.sin(at*7))*SR)
        t = np.arange(min(n-start, round(long*SR)))/SR
        f = 440*2**((note-69)/12)
        x = sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*d) for k, a, d in ((1,1,2.1),(2.001,.32,3.6),(4.02,.2,7),(6.1,.09,12)))
        out[start:start+len(t)] += gain*fade(x, .0015, .2)
    for at, note, _ in tune:
        pluck(at, note, 1, 2.6)
    for at, note in bass:
        pluck(at, note, .55, 3)
        pluck(at+1, note+12, .26, 2)
        pluck(at+2, note+(15 if note in (57, 52, 50) else 16), .26, 2)
    save('ninni', fade(echo(out, 1.6, .2)[:n], .01, 1.4), -25, release=1.2)


def bed():
    creak = cut(3205, .1, .9, .7, 90, 3600, attack=.1, release=.4)
    random = np.random.default_rng(7)
    n = round(1.1*SR)
    t = np.arange(n)/SR
    cloth = eq(random.standard_normal(n), 300, 4200)*np.exp(-((t-.32)/.2)**2)+.5*eq(random.standard_normal(n), 200, 2600)*np.exp(-((t-.72)/.16)**2)
    save('yatak', mix(1.4, (0, -4, cloth/abs(cloth).max()*.5), (.2, -5, creak)), -26, release=.3)


def render():
    engine()
    body()
    radio()
    lullaby()
    bed()
