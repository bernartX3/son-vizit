import numpy as np
from kurgu import cut, echo, eq, fade, frames, hit, mix, texture
from master import save

# Alt gövde iki kanalda ortak. Karşı duvarın sesi ayrı bir zaman kesitinden geliyor.
ROOMS = {
    'hol':     ((3598,8,.72,42,1200), (1714,12,.83,93,3600), (174,6,.64,170,2300)),
    'koridor': ((174,5,.91,67,2400), (1032,3,.62,106,3000), (1159,.44,.54,380,1700)),
    'oda':     ((174,17,.66,90,2100), (1714,64,.78,128,1800), (3441,5,.63,125,2200)),
    'islak':   ((1032,4,.91,60,2400), (1219,24,.88,140,5200), (2136,21,.81,510,4800)),
    'bodrum':  ((957,3,.69,43,930), (3598,39,.61,78,1700), (1219,11,.72,230,2000)),
    'tunel':   ((3598,16,.54,35,550), (2136,32,.66,75,2650), (580,1,.47,74,1200)),
    'cati':    ((1714,40,.96,62,3200), (146,45,.82,103,5800), (124,7,.91,280,7200)),
}


def beds():
    for i,(room,(base,side,grain)) in enumerate(ROOMS.items()):
        n = 11.5
        body = cut(*base[:2],n,*base[2:])
        out = []
        for c in range(2):
            no,t,*shape = side
            stereo = no in (1714,2136,3598)
            air = cut(no,t if stereo else t+1.91*c,n,*shape,channel=c if stereo else None)
            speck = texture(*grain[:2],n,grain[2],i*10+c,*grain[3:],spread=1.15)
            if room in ('islak','tunel'):
                air = np.tanh(air/(3*air.std()))
                speck = np.tanh(speck/(3*speck.std()))
            t = np.arange(frames(n))/48000
            sway = .68 + .28*np.sin(2.33*t+i+c) + .12*np.sin(t*4.1)
            out.append(mix(n, (0,0,body), (0,-2 if i in (3,5,6) else -5,air),
                           (0,-13 if i in (1,2) else -8,speck*sway)))
        save(f'bed_{room}',np.column_stack(out),-32,loop=10+i*.03)


def tension():
    length = 11.7
    low = []
    high = []
    for c in range(2):
        cloud = cut(3552,18,length,.68,37,1200,channel=c)
        steel = texture(1775,.08,length,.29,71+c,80,1450)
        brass = texture(3195,.19,length,.23,38+c,78,840)
        t = np.arange(len(cloud)) / 48000
        brass *= .62 + .45*np.cos(1.6*t)
        bowing = .65 + .31*np.sin(2.4*t+c) + .18*np.cos(3.2*t)
        low.append(mix(length,(0,0,cloud),(0,-11,brass),(0,-8,steel)))
        # Yayın tek tel sürtünmesinde kal, ikinci notaya geçme.
        bow = texture(1559,.19,length,.47,33+c,124,3300)
        rasp = texture(1560,2.38,length,.36,80+c,110,2300)
        shimmer = cut(2314,.5,length,.68,870,6100,reverse=True)
        high.append(mix(length,(0,0,bow*bowing),(0,-4,rasp*(1.4-bowing)),(0,-9,shimmer)))
    save('drone',np.column_stack(low),-25,loop=10.11)
    save('bow',np.column_stack(high),-25,loop=10.37)
    body = hit(218,1.851,.305,.76,39,210)
    pulse = [mix(.314,(0,0,body),(.025+c*.006,-7,hit(1771,.066,.27,.37,66,590))) for c in range(2)]
    save('pulse',np.column_stack(pulse),-23,release=.12)


def far():
    """Koridorun ucundan gelen olaylar: kısa bir kaynak, uzun ve karanlık bir yankı."""
    # ad: (katmanlar, kaynak süresi, yankı, üst sınır)
    gust = fade(cut(146,50.4,3.4,.9,70,2600),1.2,1.4)
    events = {
        'drop':    ([(0,0,hit(1383,2.121,.5,.94,300,4200,release=.2)), (.74,-5,hit(1382,2.01,.5,.9,300,3800,release=.2))], 1.3, 2.4, 3000),
        'door':    ([(0,-8,cut(1706,1.5,1.1,.8,110,2600,attack=.3,release=.2)), (1.06,0,hit(1706,4.107,.9,.86,50,3000,release=.4))], 2.0, 2.0, 2100),
        'parquet': ([(0,0,hit(3053,.264,.85,.8,110,3000,release=.3)), (1.02,-4,hit(3051,.2,.8,.74,110,3000,release=.3))], 1.9, 1.1, 2400),
        'metal':   ([(0,0,hit(3589,.135,1.3,.52,70,2400,release=.9)), (.02,-4,hit(773,1.02,.5,.6,60,1800))], 1.5, 2.6, 1900),
        'sheet':   ([(0,0,hit(1776,.063,1.5,.7,70,3000,release=.6)), (.5,-7,hit(1774,.1,1.2,.66,80,2600,release=.6))], 1.9, 2.4, 2200),
        'drag':    ([(0,0,cut(580,4.6,2.3,.8,55,1700,attack=.25,release=.3)), (2.25,-3,hit(1499,.73,.5,.7,50,1600,release=.2))], 2.8, 1.5, 1600),
        'cough':   ([(0,0,cut(1657,.05,1.35,.84,95,2800,release=.4))], 1.5, 1.8, 1900),
        'phone':   ([(0,0,cut(3301,.224,1.9,.9,250,3600,release=.6)), (2.6,-1,cut(3301,6.5,1.9,.9,250,3600,release=.6))], 4.4, 1.7, 1800),
        'window':  ([(0,0,gust), (1.2,-4,hit(518,4.962,.5,.9)), (1.5,-7,hit(37,.468,.3,.8))], 3.5, .9, 2600),
        'ceiling': ([(0,0,cut(165,4.18,2.9,.86,45,900,release=.2)), (.08,-6,cut(376,1.743,2.6,.8,60,900,release=.3))], 3.0, .9, 750),
        'cabinet': ([(0,0,cut(773,7.3,1.5,.84,70,2800,release=.4))], 1.7, 1.8, 2100),
        'rattle':  ([(0,0,cut(359,.6,2.6,.84,180,3400,attack=.02,release=.8))], 2.7, 2.0, 2300),
        'pipe':    ([(0,0,hit(543,.4,.7,.72,90,2200,release=.4)), (.46,-3,hit(543,.4,.7,.7,90,2200,release=.4)), (.93,-1,hit(543,.4,.7,.735,90,2200,release=.4))], 1.8, 2.2, 1900),
        'bolt':    ([(0,0,hit(378,11.1,1.0,.8,80,3200,release=.4))], 1.2, 2.0, 2200),
        'scream':  ([(0,0,cut(1662,.1,2.9,(.72,.6),260,2600,attack=.5,release=.9))], 3.0, 2.8, 1500),
        'gate':    ([(0,0,cut(683,6.95,1.6,.66,110,2400,attack=.06,release=.5)), (1.9,-3,cut(683,2.3,1.3,.6,110,2400,attack=.05,release=.4))], 3.2, 2.4, 1900),
        'thunder': ([(0,0,cut(3115,1.0,5.2,.8,28,420,attack=.12,release=2.4))], 5.3, .8, 500),
        'groan':   ([(0,0,cut(2107,1.92,2.3,(.58,.5),60,1400,attack=.4,release=.8))], 2.4, 2.6, 1300),
    }
    for name,(layers,length,tail,high) in events.items():
        x = mix(length+tail*.8,*layers)
        save('far_'+name,echo(eq(x,45,high),tail,.62),-24,release=tail*.45)
