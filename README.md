# Son Vizit

[English](README.en.md)

Tarayıcıda oynanan, 1-4 kişilik korku oyunu. Karaçam Asabiye Hastanesi'nde gece nöbetindesiniz; Başhekim yıllardır ölü ama vizitini hâlâ yapıyor. Oyun motoru yok: Vanilla JS, Three.js, Socket.io, Howler + Web Audio.

![Ana menü: Son Vizit tabelası ve gece hastane](docs/ekran/menu.jpg)

<table>
<tr><td width="50%"><img src="docs/ekran/hastane.jpg" alt="Hastanenin kapısı, üst pencerede bir silüet"></td><td width="50%"><img src="docs/ekran/yol.jpg" alt="Gece orman yolunda araba kullanırken"></td></tr>
<tr><td><img src="docs/ekran/vizit.jpg" alt="Koridorun ucunda ilaç arabasını iten Başhekim"></td><td><img src="docs/ekran/bashekim.jpg" alt="Elinde testereyle yaklaşan Başhekim"></td></tr>
</table>

![Anfi: ameliyat masası ve iskelet](docs/ekran/anfi.jpg)

## Oynamak

Windows 10 ve 11 için hazır program: [SonVizit.exe](https://github.com/bernartX3/son-vizit/releases/latest). İndirip çift tıklayın; oyun kendini kurar ve açılır. Arkadaşlarınızla oynarken herkeste aynı sürüm olsun. Program imzasızdır; Windows uyarırsa **Ek bilgi**, **Yine de çalıştır** seçilir.

## Koddan çalıştırma

Node 22.12 veya üstü gerekir.

```powershell
npm install
npm run dev
```

Oyun `http://localhost:5180` adresinde açılır. Kulaklıkla oynayın.

Aynı ağdaki arkadaşlarla oynamak için `npm run dev` açıksa kapatın, yayın halini çalıştırın ve onlara `http://<bilgisayarının IP adresi>:3100` adresini verin. Windows güvenlik duvarı sorarsa özel ağlara izin verin:

```powershell
npm run build
npm start
```

## Sizin eklemeniz gerekenler

Aşağıdakiler depoda bilerek yoktur. Oyun bunlar olmadan da `npm run dev` ile çalışır; her biri yalnız yanındaki iş için gerekir.

| Ne | Nereye | Ne için |
| --- | --- | --- |
| Discord Application ID | `tools/exe/discord.txt` (örneği `discord.example.txt`) | Profilde "oynuyor" görünmesi. Dosya yoksa özellik kapalıdır. [Nasıl alınır](#discordda-oynuyor) |
| `cloudflared.exe` | `tools/exe/indirilen/` | Yalnız `npm run exe`: arkadaşların kodla bağlanması. [Nereden inilir](#derleme) |
| Rust araç takımı ve MinGW-w64 | Bilgisayarınıza kurulur | Yalnız `npm run exe` |
| Ham ses kayıtları | `tools/ses/cikti/` (betikler üretir) | Yalnız sesleri yeniden işlemek ve ses testleri. Oyunun kullandığı sesler depodadır |
| `VITE_SERVER_URL`, `CLIENT_ORIGIN` | Yayın servisinin ortam değişkenleri (örneği `.env.example`) | Yalnız oyun ile sunucu ayrı yerlerde yayınlanırsa |

Bunları ve `.env` dosyalarını depoya yüklemeyin; `.gitignore` hepsini dışarıda tutar.

## Diller

Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Portekizce (Brezilya), Felemenkçe, Lehçe, Azerbaycanca, Rusça, Ukraynaca, Japonca, Korece ve Çince (basit). İlk açılışta bilgisayarın dili seçilir; ana menüden ya da Ayarlar, Oyun bölümünden değiştirilir. Tabelalar, görevler, hikâye ve radyo da çevrilir. Aynı odadaki oyuncular ayrı dillerde oynayabilir.

Yeni dil eklemek için `shared/i18n/sozluk/en.js` kopyalanıp çevrilir, dil `shared/i18n/translate.js` ile `shared/i18n/words.js` dosyalarına yazılır. `npm test` eksik cümleleri gösterir. Yalnız yazılar çevrilir, sesler her dilde aynıdır.

## Tuşlar

Hepsi Ayarlar, Tuşlar bölümünden değiştirilir; farenin sağ, orta ve yan tuşları da atanabilir. Varsayılanlar:

| Tuş | İş |
| --- | --- |
| W A S D, fare | Yürü, bak |
| Shift / C | Koş / çömel |
| E, E basılı | Aç, al, saklan / çalıştır, arkadaşını kaldır |
| F / R / Q | Fener / pil değiştir / ilaç iç |
| V basılı | Konuş (mikrofon açıksa) |
| Arabada W S, A D | Gaz ve fren, direksiyon (yalnız sürücü) |
| Enter | Hikâyeyi ya da ara sahneyi geç (yarıdan fazlası isteyince) |
| F3 | Kare süresi, çizim sayısı, çözünürlük (yalnız FPS için: Ayarlar, "Saniyedeki kareyi göster") |

## Sesli sohbet

Lobide **Mikrofonu aç** denir, konuşmak için **V** basılı tutulur.

- **Ayarlar, Mikrofon:** Kapalı, Bas konuş ya da Otomatik; mikrofon seçimi, sesi ve duyarlığı. Düzey çubuğundaki turuncu çizgi, sesin konuşma sayıldığı sınırdır. "Kendi sesimi duyayım" açıkken ses arkadaşlara gitmez.
- **Ayarlar, Ses:** kulaklık ya da hoparlör seçimi. Oyunun ve arkadaşların sesi oradan çıkar; aygıt çıkarılırsa Windows'ta seçili olana döner. Listenin dolması için bir kez mikrofon izni gerekir.

Maçta ses arkadaşın bulunduğu yerden gelir: 9 metreye kadar tam, 27 metrede susar, duvar arkasında boğuklaşır. Ayarlar'daki "Maçta yalnız yakındakiler duyulsun" kapatılırsa herkes her yerden duyulur. Ölen ya da kaçan oyuncular oynayanları duyar, kendi seslerini yalnız birbirlerine duyurur.

Başhekim de duyar: olağan konuşma 9, bağırış 14 metreye kadar gider; duvar, kapı ve kat farkı kısar. Fısıltıya ve kısık sese gelmez. Ekranın altındaki gösterge sesin az mı çok mu olduğunu gösterir: yeşilken güvendesin, turuncuda sese gelir. Dolapta konuşanın yerini yakından seçer. V basılıyken susmak ses sayılmaz.

Ses, odayı kuranın sunucusundan geçer, kaydedilmez. Tarayıcı mikrofonu yalnız `https` ve `localhost` adreslerinde verir; yerel ağda `http://192.168...` ile girenler sesli sohbeti kullanamaz.

## Arkadaşlara tek dosya göndermek

```powershell
npm run exe
```

`paylas/SonVizit.exe` üretilir, o dosya açıksa yanına `SonVizit-yeni.exe` (yaklaşık 70 MB, Windows 10 ve 11). Çift tıklanınca oyun `%LOCALAPPDATA%\SonVizit` içine kurulur, masaüstüne kısayol koyar ve kendi penceresinde tam ekran açılır; tarayıcı açılmaz. F11 ya da Alt+Enter pencereye geçirir, son hâli hatırlanır. Windows Ayarlar, Uygulamalar'dan kaldırılır.

1. Biri **Oda kur** der. Sunucu onun bilgisayarında açılır, modem ya da güvenlik duvarı ayarı gerekmez.
2. Odanın dört harfli kodunu arkadaşlarına söyler (örneğin `TUVM`); koda tıklayınca kopyalanır.
3. Arkadaşları **Oyna** bölümüne kodu yazıp **Katıl** der. Kod rehberine ulaşılamazsa lobide uzun davet bağlantısı da çıkar.

Kod, internette kısa süreliğine [ntfy.sh](https://ntfy.sh) üzerinden bulunur: oraya yalnız kodla şifrelenmiş sunucu adresi yazılır; oyuncu adı ya da ses gitmez.

Odayı kuran oyunu kapatırsa herkesin maçı biter. Dışarıdan bağlantı Cloudflare'ın hesapsız tünelinden geçer; bu ücretsiz hizmetlerin çalışma güvencesi yoktur ve kullanan Cloudflare'ın koşullarını kabul etmiş sayılır.

Exe imzalı değildir. Windows "bilgisayarınızı korudu" derse **Ek bilgi**, **Yine de çalıştır** seçilir. Oyunu değiştirince herkese yeni exe gönderin: iki tarafın sürümü aynı olmalı.

### Discord'da "oynuyor"

Oynayanın bilgisayarında Discord açıksa profilinde oyunun adı, görev aşaması, süre ve kişi sayısı görünür. Oda kodu ve adlar gönderilmez. Ayarlar, Oyun bölümünden kapatılır. Yalnız exe'de çalışır.

Discord uygulamanızı bir kez tanıtmanız gerekir:

1. [discord.com/developers/applications](https://discord.com/developers/applications) sayfasında **New Application** denir, ad olarak **Son Vizit** yazılır. Discord bu adı gösterir.
2. **Application ID** kopyalanıp `tools/exe/discord.txt` dosyasına yazılır. Bu numara gizli değildir ama uygulama size aittir.
   Karttaki resimler `tools/exe/discord/` içindedir. Uygulamanın **Rich Presence**, **Art Assets** bölümüne aynı adlarla yüklenir (`kapak`, `nobetci1`-`nobetci4`), `kapak.png` ayrıca **App Icon** olur.
3. `npm run exe` yeniden çalıştırılır.

### Derleme

Program Rust ile yazılıdır (`tools/exe/program/`). Derlemek için şunlar gerekir:

- `stable-x86_64-pc-windows-gnu` Rust araç takımı: `rustup toolchain install stable-x86_64-pc-windows-gnu`
- `PATH` içinde MinGW-w64 (`windres`)
- `tools/exe/indirilen/cloudflared.exe`: [cloudflared sürümleri](https://github.com/cloudflare/cloudflared/releases), `cloudflared-windows-amd64.exe`

Oynayanın bilgisayarında bunların hiçbiri gerekmez. Yalnız Microsoft WebView2 gerekir; Windows 11'de ve güncel Windows 10'da hazır gelir, yoksa oyun indirme sayfasını önerir.

## İnternete açma

**Tek servis (önerilen).** Depoyu Render'a (`render.yaml`) ya da Railway'e (`railway.json`) bağlayın. Tek servis hem oyunu sunar hem odaları çalıştırır, ayar gerekmez. Render'ın ücretsiz planı boştayken uyur, ilk açılış bir dakikayı bulabilir.

**Ayrı yayın.** Oyun Vercel'de, sunucu Railway veya Render'da durabilir. İki ortam değişkeni gerekir, örnekleri `.env.example` içinde:

- Vercel'de `VITE_SERVER_URL`: sunucunun adresi, derlemeden önce
- Sunucuda `CLIENT_ORIGIN`: oyunun adresi

Odalar sunucunun belleğinde durur: tek örnek çalıştırın. Yeniden başlatma süren maçları bitirir.

## Test

```powershell
npm test
```

Ses testleri ham kayıtları ister; `tools/ses/cikti/` yoksa atlanır (`tools/ses/README.md`).

Botlarla gerçek haritada tam maçlar (maç sayısı, oyuncu sayıları):

```powershell
node tools/deneme/oyna.js 6 1,2,4
```

`npm run dev` açıkken `http://localhost:5180/atolye.html` modelleri tek tek gösterir; yayına girmez.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `shared/` | Harita, çarpışma, kurallar, yaratığın aklı. Tarayıcıda ve sunucuda aynı kod |
| `server/` | Odalar, yeniden bağlanma, konuşma aktarımı, dosya sunumu |
| `client/src/voice/` | Sesli sohbet |
| `client/src/world/outside/` | Çatıdan görülen cephe, bahçe ve orman |
| `client/` | Çizim, ses, arayüz |
| `tools/heykel/`, `tools/ses/`, `tools/esya/` | Modellerin, seslerin ve dokuların üretildiği betikler |
| `tools/exe/` | SonVizit.exe'yi üreten betik ve Windows başlatıcısı |
| `docs/` | `ISTEK.md` hedef, `MIMARI.md` parçaların sınırları |

Sesler: Joseph Sardin, [BigSoundBank](https://bigsoundbank.com), CC0. Kullanılan kayıtlar `tools/ses/KAYNAKLAR.md` içinde.
