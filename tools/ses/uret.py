from concurrent.futures import ProcessPoolExecutor
import os

from incele import OUT, report
import adim
import beden
import bina
import esya
import master
import yol

JOBS = [adim.render, beden.doctor, beden.player, beden.scares, esya.doors, esya.small, esya.machine,
        bina.beds, bina.tension, bina.far, yol.render]


def run(index):
    master.INDEX.clear()
    master.STATS.clear()
    JOBS[index]()
    return master.INDEX, master.STATS


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    with ProcessPoolExecutor(min(5, max(1, (os.cpu_count() or 2) // 2))) as pool:
        # map sırası korur: banka.json her üretimde aynı düzende yazılır.
        for index, stats in pool.map(run, range(len(JOBS))):
            master.INDEX.update(index)
            master.STATS.update(stats)
    master.finish()
    report()
