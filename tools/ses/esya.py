import numpy as np
from kurgu import cut, echo, eq, fade, hit, mix, transient
from master import save


def doors():
    # Her kapının kendi menteşesi: gıcırtı açılış süresini (0,9 sn) biraz aşar.
    wood = [(3211,.08,1.02), (3205,.1,.92), (605,.18,.86)]
    iron = [(616,.04,.96), (683,2.3,.82), (683,6.95,.9)]
    for material, hinges in [('wood',wood), ('metal',iron)]:
        for i,(n,t,rate) in enumerate(hinges):
            metal = material == 'metal'
            latch = hit(37,[.156,1.884,.468][i],.3,.87,110,5400,release=.1)
            lock = hit(191,[2.574,8.217,1.422][i],.3,.95,110,6000,release=.1)
            leaf = cut(n,t,1.5,rate,120,4300,attack=.1,release=.5)
            panel = [(773,1.02),(773,5.85),(792,8.085)] if metal else [(1704,2.739),(1706,4.107),(3205,1.78)]
            thud = hit(*panel[i],.85,.82,46,5200,release=.45)
            x = mix(1.9, (0,0,latch), (.1,-4,leaf), (.05,-10,thud))
            save(f'{material}_open_{i+1}',echo(x,.8,.12),-22,release=.3)
            x = mix(1.5, (0,-9,fade(leaf[:14000][::-1],.05,.06)), (.24,0,thud), (.27,-5,lock))
            save(f'{material}_close_{i+1}',echo(x,1.1,.17),-20,release=.4)
            x = mix(.95, (0,0,lock), (.1,-4,latch), (.05,-6,fade(thud[:14000],.004,.2)),
                    (.34,-1,latch), (.41,-4,lock), (.37,-6,fade(thud[:14000],.004,.2)))
            save(f'{material}_locked_{i+1}',echo(x,.8,.12),-22,release=.2)


def small():
    save('key',mix(1.3,(0,0,cut(2414,1.68,.75,1,260,8800,release=.2)),(.62,-1,hit(2416,2.148,.6,1,260,8800,release=.2))),-24,release=.15)
    save('bolt',mix(1.1,(0,-2,cut(378,10.8,1.0,.92,70,6200,release=.3)),(.7,0,hit(37,.705,.35,.7,60,4800,release=.15))),-21,release=.2)
    save('fuse',mix(.75,(0,-5,cut(2414,.42,.28,1.1)),(.24,0,hit(1092,2.43,.45,.92,release=.2))),-22,release=.15)
    save('pickup',mix(.42,(0,0,hit(785,2.67,.36,.95,release=.12)),(.07,-7,hit(214,2.655,.25,.86,release=.1))),-26,release=.1)
    save('battery',mix(.8,(0,-2,hit(37,.291,.3,1.1)),(.27,-6,cut(214,5.4,.25,1.2,500,6000)),(.46,0,hit(26,1.887,.3,.85,release=.12))),-25,release=.12)
    save('flashlight',hit(36,.336,.18,.97,95,7000,release=.06),-27)
    save('pills',mix(1.7,(0,0,cut(371,.09,.62,1.18,460,7000,release=.1)),
             (.6,-6,hit(36,1.071,.13,.9)),(.86,-4,hit(1639,1.848,.4,1.15,160,3500)),
             (1.02,-6,cut(1405,2.3,.6,1.2,200,3600,attack=.1,release=.3))),-24,release=.2)
    for i in range(3):
        x = mix(1.15,(0,0,cut(17,[2.91,5.3,7.4][i],.62,.8,140,6000,attack=.05,release=.12)),
                (.2,-3,cut(619,[2.0,9.0,17.0][i],.9,.9,150,6500,release=.4)),
                (.5,-6,hit(360+(i%2),[.489,.285][i%2],.6,.86,release=.3)))
        save(f'chain_cut_{i+1}',x,-21,release=.25)
    save('chain_break',echo(mix(3.0,(0,0,hit(1108,.213,.8,.72,50,6500,release=.4)),
         (.02,-2,hit(3063,0,.6,.7)),(.08,0,cut(359,1.6,2.5,.9,120,7000,release=.8)),
         (.5,-4,cut(361,.1,1.7,.86,120,6500,release=.6))),1.6,.2),-17,release=.6)


def machine():
    for i,t in enumerate([.174,3.111,6.135]):
        save(f'crank_{i+1}',hit(761,t,1.3,.94,48,6000,release=.4),-18,release=.3)
    cough = cut(1146,10.2,1.5,(.62,.3),40,2600,attack=.08,release=.8)
    save('generator_fail',echo(mix(2.9,(0,0,hit(761,6.135,1.3,.94,48,6000,release=.4)),
         (.62,-3,cough),(1.95,-6,hit(543,.4,.7,.6,70,2500,release=.3))),1.2,.14),-19,release=.5)
    # Marş, iki tekleme, sonra devrini bulan motor. Döngü bunun kuyruğunda belirir.
    save('ignition',mix(4.4,
         (0,0,hit(761,6.135,1.3,.95,48,6000,release=.4)),
         (.6,-3,cut(1146,10.2,.5,(.5,.62),40,3800,attack=.05,release=.15)),
         (1.05,-1,cut(1146,10.7,.55,(.55,.75),40,4200,attack=.05,release=.15)),
         (1.45,1,cut(1146,11.4,2.9,(.62,.9),40,4600,attack=.2,release=1.2))),-17,release=1.0)
    save('generator_run',mix(12.9,
        (0,0,cut(967,12,12.9,.86,39,4200)),(0,-8,cut(1145,5,12.9,.88,60,2300))),-22,loop=12.05)
    # Şalter, trafonun kat kat kalkışı, koridor boyunca tutuşan floresanlar.
    flicker = [(.55,.309),(.78,1.887),(1.02,4.086),(1.42,5.739),(1.66,.309),(2.1,1.887),(2.7,4.086)]
    x = mix(4.6,
        (0,0,hit(3061,0,1.6,.72,40,5200,release=.7)),
        (.16,-3,hit(1092,6.975,.7,.74,60,5200,release=.3)),
        (.2,-7,cut(64,1,4.2,(.5,1.),60,2600,attack=1.0,release=1.8)),
        (.5,-9,cut(2118,.8,3.9,1.,90,3400,attack=.7,release=1.6)),
        *[(t,-8-i*1.4,echo(mix(.7,(0,0,hit(26,s,.3,1.08+.05*(i%3),200,6500))),.6)) for i,(t,s) in enumerate(flicker)])
    save('power', echo(x,1.8,.2), -18, release=1.2)
    # Vizit zili: duvarda çırpınan eski tokmak, uzun koridorun öbür ucu.
    x = mix(7.0,
        (0,-3,hit(3063,0,.5,.72,60,4000)),
        (.03,0,cut(3201,.04,5.6,.78,110,4300,attack=.01,release=2.4)),
        (.05,-6,cut(1269,.08,2.6,(.44,.41),80,2400,release=1.2)),
        (.06,-8,cut(3195,.05,5.2,.4,90,2000,release=2.6)))
    save('bell',echo(eq(x,75,3400),2.8,.5),-18,release=2.0)


def render():
    doors()
    small()
    machine()
