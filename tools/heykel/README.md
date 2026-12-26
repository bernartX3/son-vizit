# Yontma

Başhekim ve dört nöbetçi burada kodla yontulur: gövde bir uzaklık alanı olarak tanımlanır, yüzeyi ızgaraya çevrilir, kemiklere bağlanır, boyanır ve tek dosyaya paketlenir. Üç boyutlu modelleme programı gerekmez; Python'da `numpy` ve `Pillow` olmalı.

## Nöbetçiler (`oyuncu/`)

`kavram/dortlu.png` dört kişiyi önden, yandan ve arkadan gösterir. Siluet ve renk bu çizimden okunur.

```powershell
python tools/heykel/oyuncu/kavram.py
bash tools/heykel/oyuncu/gor.sh
```

İlk komut çizimi `bakis/` içine açar, yalnız çizim değişince gerekir. İkincisi yontar, boyar, `client/public/modeller/oyuncu*` dosyalarını yazar ve dört önizleme çıkarır (yaklaşık 30 sn).

| Dosya | İş |
| --- | --- |
| `kisi.mjs` | dört kişinin ölçüleri; siluetin genişliği ve rengi |
| `govde.mjs` | gövde, giysi, kollar, eller, bacaklar |
| `kafa.mjs` | yüz, saç, kep, bıyık, göz |
| `boya.mjs` | çizimin rengi, kumaş dokusu, kir |
| `yont.mjs` | dört işçide pişirme, ortak 2048'lik doku sayfası |
| `bak.mjs` | önizleme: `--kisi bekci --aci 145 --yuz --fener --uzak` |

Oda renginin hangi kişi olduğunu `client/src/world/actors/crew.js` içindeki `CREW` sırası belirler; giysideki renkli parça lobideki renkle aynı olmalı.

## Başhekim

```powershell
python tools/heykel/resim.py oku
node tools/heykel/yont.mjs
python tools/heykel/resim.py yaz
node tools/heykel/bak.mjs --pose attack --fener
```

`head.mjs` baş, `coat.mjs` önlük, `limbs.mjs` kollar ve bacaklar, `trolley.mjs` vizit arabası, `paint.mjs` boya, `olc.mjs` ölçü denetimi.

## `lib/`

`sdf` uzaklık alanları, `nets` alandan ızgara, `atlas` doku yerleşimi, `bake` ayrıntıyı dokuya pişirme, `pack` sıkıştırma ve uzak ağ, `render` önizleme.

`bakis/` klasörleri ara üründür, silinirse yeniden oluşur. Bütçeleri `tests/heykel.test.js` ve `tests/avatar.test.js` denetler.
