import numpy as np
from kurgu import cut, eq, hit, mix, transient
from master import save

CONCRETE = [.429, 1.134, 1.452, 2.526, 3.222, 4.653, 5.352, 6.807, 7.539, 8.259, 8.991, 9.831]
STAIR = [.375, .711, 1.536, 2.31, 3.081, 3.813, 5.97, 6.771, 7.563, 8.301, 9.102, 10.695]
WOOD = [1.119, 1.746, 2.346, 2.97, 3.585, 4.218, 4.86, 5.574, 6.144, 6.819, 7.491, 8.133]
RUN = [.543, .933, 2.445, 4.014, 5.556, 5.946, 6.333, 7.536, 8.313, 8.688, 9.099, 9.486]
RUB = [1.161, 1.788, 2.157, 3.369, 4.575, 5.406, 6.087, 6.888, 7.512, 8.448, 9.249, 9.828]
GRIT = [.405, 1.203, 2.292, 3.339, 5.016, 5.166, 6.096, 6.717, 7.671, 8.487, 8.631, 9.399]
WET = [.6, 1.317, 1.557, 2.076, 2.655, 3.363, 4.074, 4.839, 5.319, 6.627, 7.23, 7.995]
CREAK = [.504, 1.755, 2.244, 4.041, 4.962, 5.772, 6.636, 7.551, 8.34, 9.069, 9.948, 10.887]
GLASS = [.159, .876, 2.4, 3.111, 3.474, 4.713, 5.853, 6.18, 7.158, 8.229, 8.541, 9.666]
FLOORS = dict(tile=4550, wood=2450, terrazzo=3650, concrete=3000, metal=4800, water=4300, plaster=3800, gravel=4700)


def material(floor, i, speed, soft):
    j = i % 6
    if floor == 'tile':
        return [(-16, hit(487, GLASS[i], .096, 1.18*speed, 1500, 6500)),
                (-8, hit(495, WET[i], .142, speed, 380, 4500))]
    if floor == 'metal':
        no, t = [(1771,.066),(1773,.057),(1775,.036),(1772,.08),(1778,.09),(1777,.08)][j]
        return [(-5, hit(no, t, .202, speed*.72, 260, 5400))]
    if floor == 'water':
        return [(1, hit(1529+j, [.147,.12,.096,.054,.024,.03][j], .218, speed, 310, 7600))]
    if floor == 'plaster':
        return [(-3, hit(510, GRIT[i], .15, speed, 460, 5100)),
                (-9, cut(785, 1.72+j, .14, .76, 900, 6000))]
    if floor == 'gravel':  # iki kez kayan irili ufaklı taş
        return [(1, cut(510, GRIT[i]-.02, .26, speed*.92, 260, 6200, attack=.01, release=.12)),
                (-3, hit(510, GRIT[(i+5)%12], .2, speed*.74, 180, 4200, release=.1))]
    if floor == 'wood':
        return [(-11, hit(518, CREAK[i], .131, speed*.81, 210, 2800))]
    if floor == 'terrazzo':
        return [(-5, hit(606, STAIR[i], .15, speed*1.11, 410, 5500)),
                (-14, hit(214, [.057,2.655,5.577,8.238,11.367,2.655][j], .1, speed, 900))]
    return [(-9 if soft else -14, hit(510, GRIT[i], .124, speed*.85, 300, 3200))]


def step(floor, gait, i, variant, duration):
    soft = gait == 'crouch'
    fast = gait == 'sprint'
    speed = [.96, 1.016, .925, .991, 1.04, .949][variant]
    toe = [.068, .081, .057, .093, .074, .086][variant] * (.68 if fast else 1)
    if soft:
        # Taban kaymasının arkasında yalnız ön ayak basıncı kalır.
        layers = [(0, 0, cut(180, RUB[i]-.037, .27, .91*speed, 110, 2600, attack=.05, release=.12)),
                  (toe, -5, cut(514, CONCRETE[i]+.053, .17, .92, 125, 2200, attack=.012, release=.09))]
    else:
        src, t = (165, WOOD[i]) if floor == 'wood' else (514, CONCRETE[i])
        heel = hit(src, t, .3, speed*(.88 if fast else 1), 70, 5100, gate=True, release=.14)
        layers = [(0, 0, transient(heel, 2.5 if fast else -1.5)),
                  (toe, -4, hit(606, STAIR[(i+3)%12], .24, speed, 145, 4100, attack=.006, release=.13))]
        if fast:
            layers += [(0, -2, hit(1319, RUN[i], .16, speed*.85, 57, 820)),
                       (.035, -7, hit(510, GRIT[(i+2)%12], .133, speed, 400, 5100))]
    for n, (db, layer) in enumerate(material(floor, i, speed, soft)):
        layers.append((.035 if soft else .013+n*toe*.6, db-(4 if soft else 0), layer))
    x = mix(duration, *layers)
    x = 2.9*np.tanh(x/2.9)
    return eq(x, 62, FLOORS[floor]*(.68 if soft else 1), [(80,-1),(320,3),(1200,2),(3600,-1),(6000,-6)])


def render():
    for offset, floor in enumerate(FLOORS):
        for gait,count,seconds,lu,skip in [('walk',6,.36,-27,0), ('crouch',4,.31,-32,6), ('sprint',4,.32,-23,8)]:
            for v in range(count):
                i = (offset*5+v+skip)%12
                save(f'step_{floor}_{gait}_{v+1}', step(floor,gait,i,v,seconds), lu, release=.09)
    for v in range(6):
        i = 2*v
        x = mix(.95,
            (0, 0, hit(165, WOOD[i], .5, .58, 38, 2200, release=.25)),
            (.019, -4, hit(514, CONCRETE[i], .31, .72, 55, 1500)),
            (.106, -6, hit(518, CREAK[i], .31, (.75,.54), 130, 3800)),
            (.15+v*.018, -7, hit(180, RUB[i+1], .26, .79, 140, 3900)),
            (.284, -10, cut(1159, .5+v*.16, .6, .78, 220, 3800, attack=.1, release=.3)))
        save(f'entity_step_{v+1}', 6*np.tanh(x/6), -20, release=.2)
    for i, at in enumerate([1.662, 4.014, 7.509, 9.843]):
        x = mix(.62,
            (0, -4, hit(2517, at, .06, .89, 95, 720, release=.037)),
            (0, 0, hit(806, [.084,1.116,2.178,3.216][i], .052, .78, 130, 3400, release=.026)),
            (.065, -1, hit(214, [.057,2.655,5.577,8.238][i], .136, .72, 140, 3100)),
            (.103, -4, cut(2519, [.39,1.5,2.32,4.42][i], .46, (.95,.78), 420, 5600, attack=.03, release=.2)),
            (.162+i*.022, -8, hit(487, GLASS[i+2], .118, 1.12, 920, 6200)))
        save(f'wheel_{i+1}', x, -19)
