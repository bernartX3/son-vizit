# Ses bankası

Oyundaki bütün sesler gerçek kayıtlardan kurgulandı. Kaynak: Joseph SARDIN, [BigSoundBank](https://bigsoundbank.com), CC0.
Hangi kaydın nerede kullanıldığı `KAYNAKLAR.md` ve betiklerdeki dört haneli numaralardan izlenir.

| Dosya | İş |
| --- | --- |
| `kurgu.py` | kesme, süzme, gürültü ayıklama, perde, katmanlama, yankı |
| `adim.py` | sekiz zeminde yürüyüş, çömelme, koşu; yaratığın adımı ve tekeri |
| `beden.py` | Başhekim'in gırtlağı, oyuncunun nefesi ve kalbi, ani korkutmalar, fısıltılar |
| `esya.py` | kapılar, küçük eşyalar, jeneratör, zil, elektrik |
| `yol.py` | açılış ve son: araba motoru, yol, kapı, çarpma, bahçe kapısı, radyo, ninni, yatak |
| `bina.py` | yedi ortam yatağı, gerilim katmanları, uzak olaylar |
| `master.py` | K ağırlıklı gürlük eşitleme, tepe payı, döngü dikişi |
| `paketle.mjs`, `kodla.js` | Opus/WebM kodlama, geri çözüp karşılaştırma, `banka.bin` |

Yeniden üretmek için ham kayıtların 48 kHz 16 bit WAV halleri `SV_WAV` klasöründe olmalı (`0761.wav` gibi):

```powershell
$env:SV_WAV = 'D:\kayitlar'; python tools/ses/uret.py
```

`cikti/` değiştiyse oyunun okuduğu dosyayı yenile (Chrome veya Edge gerekir):

```powershell
node tools/ses/paketle.mjs
```

`rapor.png` her örneğin dalgasını ve spektrumunu gösterir. `tests/audio.test.js` gürlük, uç, döngü ve tepe sınırlarını denetler.
