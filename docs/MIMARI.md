# Son Vizit: mimari sözleşme

Bu dosya iki geliştiricinin (Claude ve Codex) aynı anda çalışabilmesi için parçaların sınırını çizer. Bir arayüzü değiştirmen gerekiyorsa değiştirme; işinin sonunda "sözleşme önerisi" olarak yaz.

## Kurallar

- Vanilla JS (ES modülleri), `three` 0.188. Yeni bağımlılık ekleme (Howler ses parçası için kurulu).
- Birim: metre, saniye, radyan. +Y yukarı. `yaw = 0` iken ileri **-Z**; yön vektörü `(-sin yaw, 0, -cos yaw)`.
- `shared/` tarayıcıda ve Node'da aynı çalışır: DOM, Three.js, `node:` modülü yok. Rastgelelik dışarıdan `random()` ile gelir; `Math.random`, `Date.now` kullanma.
- Kimlikler İngilizce/ASCII, oyuncuya görünen metin ve yorumlar Türkçe. Yorum yalnız nedeni açıklar.
- Oyuncuya görünen metin kodda düz Türkçe cümledir ve çevirinin anahtarıdır; değişken varsa `['Araba {n} saniye sonra kalkıyor.', { n }]`. Cümle parçalardan toplanmaz. Ayrıntı: "Diller".
- Dosyalar küçük ve tek işli. Modeller kodla yontulur (`tools/heykel/`), dokular kodla ya da kendi ürettiğimiz görselden gelir (`tools/esya/`). Tek dış kaynak sesler: CC0 kayıtlardan kurgulanır (`tools/ses/`). Yeni dosya indirmek kullanıcı iznine bağlıdır.
- Test: `node --test`, `tests/*.test.js`. Kendi parçanın testini yaz ve bütün testleri çalıştır.
- Başkasının dosyasına dokunma. `ORTAK-DURUM.md` dosyasına yazma. Git kullanma. Sunucu başlatma, port açma.
- Direct3D 11 tuzağı: `sampler2DShadow` köşe gölgelendiricisinde kullanılamaz. Işık sayısını çalışırken değiştirme (`visible` ile açıp kapatma): her malzeme yeniden derlenir. `intensity = 0` kullan.

## Otorite

Bir oda = bir `Room` (`shared/game/room.js`). Çok oyunculuda sunucuda, tek başına oynarken tarayıcıda çalışır. Kapılar, eşyalar, görevler, yaratık, sağlık ve akıl sağlığı yalnız `Room` içinde değişir. İstemci kendi hareketini `stepPlayer` ile tahmin eder.

Simülasyon 60 Hz, yaratık ve kurallar 20 Hz, anlık görüntü yayını 20 Hz.

## Dosya sahipliği

| Parça | Dosyalar | Yazan |
|---|---|---|
| Çekirdek, oda, ağ, lobi, HUD, birleştirme | `shared/{collision,player,world,nav,protocol,constants}.js`, `shared/game/{room,objectives}.js`, `server/`, `client/src/{core,net,ui,main.js}`, `client/src/world/{WorldView,geometryBatch,lightBaker,lampLight,textureForge,signs,Dust}.js`, `client/src/render/AdaptiveScale.js` | Claude |
| Sesli sohbet, dışarısı | `client/src/voice/`, `shared/voice.js`, `client/src/world/outside/`, `tests/{voice,outside}.test.js` | Claude |
| Ses | `client/src/audio/`, `tools/ses/`, `client/public/sesler/`, `tests/audio.test.js` | Codex, Claude |
| Harita ve eşya | `shared/level/`, `client/src/world/{props.js,props/}`, `tools/esya/`, `client/src/world/visibility.js`, `tests/level.test.js` | Codex B |
| Yaratık aklı | `shared/game/{entity,senses,director}.js`, `tests/entity.test.js` | Codex C |
| Görünür varlıklar ve algı | `client/src/world/actors/`, `client/src/render/RenderPipeline.js`, `client/src/player/Flashlight.js`, `tools/heykel/`, `client/public/modeller/`, `tests/{actors,avatar,heykel}.test.js` | Codex D, Claude |

## Maçın akışı

Karaçam Asabiye Hastanesi, gece nöbeti. Başhekim yıllardır ölü ama **vizitini hâlâ yapıyor**: her turda zil çalar, sırayla koğuşları gezer. Oyuncular onun düzenini öğrenip aralardan çalışır.

1. Kat anahtarını bul (zemin kat), galerideki koğuş kapısını aç.
2. 1. katta ve zeminde sigortaları ve bodrum anahtarını bul.
3. Bodrumda sigortaları tak, jeneratörü çalıştır (uzun ve gürültülü).
4. Elektrik gelir: ışıklar yanar, elektrikli kilitler açılır. 2. katta ya da çatıda demir makasını bul.
5. Aradaki görevleri (`shared/game/objectives.js`) bitir, girişteki zinciri kes (uzun ve gürültülü).
6. Bahçeden arabaya koş, koltuğa bin. Araba dolunca ya da `BOARDING` süresi bitince kalkar; geride kalan kurtulamaz.

Maç süresi botlarla ölçülür (`tools/deneme/oyna.js`): tek kişi ortanca ~23 dk, dört kişi ~15 dk.

Yaratığın ilk vuruşu yaralar, ikincisi yere serer. Yerdeki oyuncuyu arkadaşı kaldırır; tek başına oynarken ikinci vuruş ölümdür. Herkes düşerse maç biter.

## Açılış (`shared/intro/`, `client/src/intro/Stage.js`, `client/src/ui/Prologue.js`)

Maçtan önce beş bölüm: `hikaye` (siyah ekran), `ev`, `yol`, `bahce`, `kilit`. Sonra `Room` bildiğimiz maça geçer.

- Kurallar `Intro.js`'tedir ve odayla birlikte çalışır: tek kişide tarayıcıda, odada sunucuda. İlk binen sürücüdür; sürücü kopar ya da ayrılırsa direksiyon el değiştirir.
- Yol dört kesimdir: `script.js` hangisini oyuncunun, hangisini oyunun sürdüğünü söyler. Araba `car.js`'te adımlanır; sürücünün ekranı tahmin eder, `IntroCopy` farkı yumuşatır.
- Açılışın kendi dünyası vardır (`roadLevel.js`). Oyuncunun o an bulunduğu yer `session.place`, bir kapının ait olduğu dünya `session.holding(id)` ile alınır; doğrudan `session.world` kullanan kod açılışta yanlış yere bakar.
- `kilit`: herkes holün ortasındadır, Başhekim kapıyı zincirler, merdivenden çıkar ve `kogus-ust` kapısını kilitler. O kapı maçta zaten kat anahtarı ister.
- Sesler ve sarsıntılar `cue` olaylarıyla gelir (`SoundDirector.#cue`).
- Botlar açılışı oynamaz: `room.start(players)` açılışsız başlatır, `{ intro: true }` ister.
- Araba ve yol görüntüsü `RoadView`, `outside/{forest,CarView,carBody,gate,entrance}.js`. Ay gölgesi yolda arabayı izler ve her karede çizilir; bu yüzden haritası 1024'tür.

## Son (`shared/intro/{Outro,Journey,parked}.js`)

Araba kalkınca `room.intro` bir `Outro` olur; bölümler `kalkis`, `donus`, `gece` (ev) ve `uyku`. Yaratık bahçeye çıkmaz, kapıda durup bakar.

- `Journey` açılışla sonun ortak tabanıdır (koltuk, sürücü, araba, radyo). `parked.js` maç sürerken bahçede bekleyen arabayı ve koltukları tanımlar.
- `homeward` araba kalkınca doğru olur. Binen herkes o andan sonra birbirini duyar; açılışta ve maçta ölünün sesi süzülmeye devam eder (`Lobby.#isGone`).
- Koltuk ve yatakta oyuncu `Outro.touch` ile taşınır, yalnız `sit` çağırmak gövdeyi yerinde bırakır.
- Uyku: `Prologue.js` göz kapaklarını kapatır, `#ending` yazıları ve `#morning` ("İyi oyunlar") gelir, sonra sonuç panosu.

## Harita verisi (`level`)

Var olanlar `shared/level/builder.js` içinde: `solids, props, doors, pickups, lamps, windows, signs, moon`. Eklenecekler:

```js
level.bounds  // { x0,y0,z0,x1,y1,z1 } bütün bina
level.spawns  // 4 adet { x,y,z,yaw }
level.zones   // { id, name, storey, box:{x0,y0,z0,x1,y1,z1}, ambience }
              //   ambience: 'hol'|'koridor'|'oda'|'islak'|'bodrum'|'tunel'|'cati'
              //   Bölge kutuları çakışmaz; her yürünebilir nokta tam bir bölgededir.
              //   Bütün solids/props/lamps/... `zone` alanı buradaki bir id'dir.
level.portals // { a, b, box, door:null|doorId }  iki bölge arasındaki görüş açıklığı
level.hideSpots // { id, type:'dolap'|'yatak'|'masa'|'perde', zone, enter:{x,y,z}, inside:{x,y,z}, yaw, eye }
              //   enter: oyuncunun durduğu yürünebilir nokta, inside: saklanınca kameranın yeri, eye: göz yüksekliği (inside.y üstüne)
level.itemSpots // { id, zone, x,y,z, yaw, kinds:[...] }  kinds: 'key:kat1'|'key:bodrum'|'fuse'|'cutter'|'battery'|'pills'
              //   x,y,z eşyanın durduğu yüzey noktası. Oda her tür için adaylardan rastgele seçer.
level.stations // { id, type:'fusebox'|'generator'|'chain'|'exit', zone, box:{...}, x,y,z }
level.rounds  // vizit sırası: [{ id, name, x,y,z, wait }]  yaratığın uğradığı duraklar, gezinti sırasıyla
level.entitySpawn // { x,y,z,yaw }
```

Kapı kilidi: `door.lock` = `null | 'never' | 'power' | 'chain' | 'key:kat1' | 'key:bodrum'`, `door.locked` = kilitliyken gösterilen Türkçe cümle (kilitsizde `null`).

Lamba kanalları: `'flicker' | 'emergency' | 'desk' | 'power'`. `power` jeneratör çalışınca yanar. `channel: null` yanmayan armatür.

## Yol bulma (`shared/nav.js`, hazır)

```js
const nav = new NavGrid(level);                 // radius 0.3, height 2
nav.findPath(from, to, (doorId) => cost)        // Infinity = geçilemez; [{x,y,z,door}] ya da null
nav.nearest(x,y,z, reach) ; nav.connected(a,b)
```

## Yaratık (`shared/game/entity.js`)

```js
const entity = new Entity({ level, collision, nav, random });
entity.step(dt, view)   // 20 Hz; dönen: olay dizisi
entity.hear(noise)      // { x,y,z, radius, kind, playerId }  her an çağrılabilir
entity.snapshot()       // { x,y,z,yaw, mode, speed, targetId, round }
// mode: 'dormant'|'patrol'|'investigate'|'search'|'hunt'|'attack'|'retreat'

view = {
  time,               // maç saniyesi
  stage,              // 1..5 görev aşaması
  power,              // jeneratör çalışıyor mu
  doors: Map(id -> { def, open }),
  players: [{ id, x,y,z, yaw, pitch, eye, crouched, sprinting, speed, flashlightOn, hidden: null|spotId, status, sanity }],
}             // status: 'ok'|'hurt'|'down'|'dead'|'escaped'
```

Olaylar: `{type:'bell'}`, `{type:'spotted', playerId}`, `{type:'attack', playerId}`, `{type:'door', id, open}`, `{type:'search-spot', id}`, `{type:'drag-out', playerId}`, `{type:'lost', playerId}`, `{type:'heard', playerId}` (konuşması duyuldu; yalnız ona gider), `{type:'voice', kind:'mutter'|'breath'|'roar'}`.
Kapı durumunu `Room` uygular; yaratık yalnız olay üretir. Kilitli kapılar (`lock` dolu ve açılmamış) yaratığa da kapalıdır.

## Ses (`client/src/audio/AudioEngine.js`)

```js
const audio = new AudioEngine();
await audio.load(progress)          // ses bankasını indirir ve çözer
audio.unlock()                      // kullanıcı tıklamasında
audio.setVolume(0..1)
audio.setCollision(collision)       // engel arkası sesleri boğmak için raycast
audio.play(name, position|null, { gain, rate })
audio.footstep(surface, position|null, { gait:'crouch'|'walk'|'sprint', self, entity })
audio.loop(id, name, position, { gain }) ; audio.stopLoop(id)
audio.update(dt, { listener:{x,y,z,yaw,pitch}, ambience, threat, sanity, power, hidden, hurt, entity:{x,y,z,mode}|null })
audio.stopAll()
```
`surface`: `'tile'|'wood'|'terrazzo'|'concrete'|'metal'|'water'|'plaster'`. `threat`, `sanity`: 0..1 (sanity 1 = sağlam).

## Bedenler (`client/src/world/actors/`)

```js
await preloadEntity(pictures); await preloadCrew(pictures)   // modeller, bir kez
body(lamps, 'doctor'|'cart')      // Başhekim ve arabası (bashekim.bin)
crewBody(lamps, color)            // nöbetçi (oyuncu.bin); { mesh, near, far, lens, head, legs, arms, ... }
```
`CREW` sırası oda rengidir. Dört nöbetçi tek doku sayfasını, yakın ve uzak ağ aynı köşeleri paylaşır; uzak ağ 8 m'den sonra çizilir. Algı bozulmalarındaki siluetler ve yüz de bu bedenlerden türer.

## Masaüstü sürümü (`tools/exe/program/`, `server/{app,desktop,tunnel}.js`)

- `SonVizit.exe` Rust programıdır: `install.rs` exe'nin sonuna eklenmiş zip'i açar, `server.rs` `node.exe sunucu.mjs`'yi penceresiz çalıştırır, `window.rs` pencereyi, `web.rs` içindeki WebView2 yüzeyini, `splash.rs` açılış tabelasını yönetir. Sunucu ile yüzey yan yana hazırlanır.
- Oyunun kendisi (Three.js, kurallar) aynı JavaScript'tir; Rust onu çizmez, taşır. Kare hızını artırmak için bakılacak yer `client/src/render/`.
- Açılışta ekranda yalnız tabela durur. Yüzey tabelanın altında, görünmeyen yerde son boyunda çizilir: gizlenirse kare üretmez ve sayfa `hazir` diyemez.
- Sayfa ile program `client/src/core/shell.js` üzerinden konuşur. Tam ekranın doğrusu programdadır (`pencere.txt`); sayfa ister, sonucu geri duyar.
- Pencere kapanınca sunucunun `stdin`'i kapanır; sunucu odadakilere haber verip biter. Program çökerse Windows iş nesnesi sunucuyu ve tüneli de kapatır.
- WebView2 olaylarının içinden pencere yok edilmez, iş `LEAVE` iletisiyle kuyruğa bırakılır. `APP` içindeki `RefCell` ödünçleri WebView2 çağrısı boyunca tutulmaz.
- MinGW kendi bildirimini ekler; `build.rs` `-B` ile yerine bizimkini koyar. Bildirimde `supportedOS` ve `PerMonitorV2` kalmalı.
- Deneme: `SONVIZIT_KLASOR` başka yere kurar (kısayol ve kayıt bırakmaz), `SONVIZIT_ALAN="x y en boy"` pencereyi öne getirmeden açar, `SONVIZIT_PENCERE` WebView2'ye ek seçenek verir (`--remote-debugging-port=...`).
- İki kapı vardır, ikisi de yalnız 127.0.0.1 dinler. Sayfanın kapısı (47831) yerel uçları taşır ve dışarı açılmaz; tünel yalnız oda sunucusunu açar. Yerel uçlara yeni iş eklenirse `Host` ve `Origin` denetimi korunmalı.
- Sayfa masaüstünde olduğunu `oda-sunucusu` meta etiketinden anlar (`client/src/net/local.js`). Etiket yoksa tarayıcı sürümü değişmeden çalışır.
- Oyuncunun paylaştığı şey dört harfli koddur. `server/directory.js` tünel adresini koddan türetilen anahtarla (scrypt, AES-256-GCM) şifreleyip ntfy.sh'e yazar, katılan aynı koddan adresi çözer. Açık adres ya da ad gönderilmez.
- Rehber çalışmazsa davet = tünel adresi + oda kodu (`shared/invite.js`). Yalnız `*.trycloudflare.com` kabul edilir.
- Ağ sözleşmesi değişirse `PROTOCOL_VERSION` artırılır: eski exe'li oyuncu anlaşılır bir hata görür.

## Menü (`client/src/ui/Menu.js`, `client/index.html`)

- Solda yön levhaları (`#rail`, `data-rail`), sağında pano (`#panel`, `data-panel`). `show(ekran)` levhaları, `open(pano)` panoyu değiştirir; Ayarlar ana menüde, odada ve duraklatmada aynı panodur.
- Levhalar sola taşar ve üstüne gelince kayar. Yerleşimi `row-reverse` yapmayın: taşan yer kaydırılabilir olur, odak alan levha menüyü iter.
- Tuşlar `core/keys.js` içindedir. Ekranda tuş adı yazan her yer `data-key` taşır, atama düğmeleri `data-bind`; ikisini de `KeyPanel` doldurur. Metne sabit tuş adı yazmayın.
- Yeni ayar: `settings.js` varsayılanı, `index.html` satırı, `Menu.#bindSettings`, `Game.applySettings`. `bind` ile bağlanan her ayarı sıfırlama düğmesi de tazeler.
- Arka plan gerçek hastanedir: her panonun kamera köşesi `Game.js` içindeki `VIEWS`. Konu sağda kalmalı.

## Discord (`server/{discord,presence}.js`, `client/src/net/presence.js`)

- Sayfa durumu (`menu`, `lobby`, `match`, `solo`; kişi sayısı, aşama) `POST /yerel/durum` ile yerel programa bildirir; program Discord'un adlı borusuna yazar. İstek bilgisayardan çıkmaz.
- Metinler `presence.js` içinde. Oda kodu, davet ve oyuncu adı eklenmez: profili herkes görür.
- Resim adları (`kapak`, `nobetci1`-`4`) Discord'daki uygulamaya yüklenen dosyalarla aynı olmalı; Discord bilmediği adı sessizce atlar. Resimler atölyenin `zemin=yok` kipinden çizildi.
- Numara `tools/exe/discord.txt` dosyasından pakete girer; yoksa sayfada ayarı da görünmez.

## Dışarısı (`client/src/world/outside/`)

- `cati` ortamlı bir bölge görünürken, menüde, açılışta ve kaçışta çizilir. Maçta bahçeye ancak zincir kesilince çıkılır; yürünen yerin çarpışması `shared/intro/roadLevel.js` içindedir.
- `shell.js` cepheyi, saçakları, alt damları ve pencereleri harita bölgelerinden türetir. Oda eklenince elle iş çıkmaz; `tests/outside.test.js` dışarıdan bakan ışının odaya sızmadığını sınar.
- `plan.js` bahçenin planı (tohumlu, her açılışta aynı), `ground.js` arazi ve yol/ağaç gölgesi maskesi, `trees.js` örneklenmiş ağaçlar, `air.js` ortak sis. `HORIZON` gökyüzünün ufuk rengiyle aynı kalmalı.
- Çizim sırası hız içindir: binanın derinliği önce (`render/occluder.js`), yakın ağaçlar uzaktakilerden önce, gök (`renderOrder = 1`) en son. Yeni büyük yüzey eklerken bu sırayı koru.
- `roadside.js` yol kenarını, `Wildlife.js` geyik ve kargaları, `water.js` dereyi, `world/Storm.js` şimşeği çizer. `WEATHER.mist` vadide sisi koyulaştırır; hastane sisin içinde kaybolunca hiç çizilmez.
- Binanın gölgesi gerçek ay gölgesinden gelir; ağaç ve duvar gölgeleri maskede çizilidir.
- Bölgeye ait her görüntü o bölgenin grubunda olmalı. Tek parça ortak ağ (eski tabelalar gibi) odalar elenince havada kalır.

## Sesli sohbet (`client/src/voice/`, `shared/voice.js`, `Lobby.relayVoice`)

- Mikrofon → `worklet.js` "kulak" (40 ms) → `SpeechGate` ya da V tuşu → WebCodecs Opus → `EVENT.VOICE` → sunucu → `AudioDecoder` → "agiz" (gecikme tamponu) → `VoiceSpace` → ayrı bir `Mixer`.
- WebRTC bilerek yok: operatör NAT'ı arkasında ara sunucusuz kurulamıyor. Bedeli TCP; tampon ağ sıkışınca 60'tan 260 ms'ye büyür, geride kalınca biraz hızlı çalar.
- Kendi ses bağlamını (48 kHz) kullanır: Howler'ınki maç bitince boşaltılır, lobide ise ses gerekir.
- Paketin ikinci baytı ses düzeyidir (söz yoksa 0). `Room.speak` onu yarıçapa çevirip adım sesi gibi `entity.hear`'a verir (`kind: 'speech'`). Sunucu Opus açmadığı için düzeye güvenir: hileli istemci kendini sessiz gösterebilir.
- Saklananın sözü dolabın ağzından çıkar. 5 metreden yakındaki yaratık yeri kesin öğrenir (`Senses.betray`); ararken aynı sese yeniden yürümez, dolabı açar.
- Sunucu paketin boyunu ve hızını denetler, hattı tıkalı oyuncuda konuşmayı atlar. Ölünün sesi sunucuda süzülür.
- Çıkış aygıtı iki bağlama birden uygulanır (`audio/output.js`): Howler'ınki ve ses sohbetininki.
- `worklet.js` olduğu gibi sunulur, içe aktarma yapamaz.

## Yükleme ve takılma

- Gölgelendirici programı çizileceği hedefe bağlıdır: ön derleme yalnız `pipeline.compile(scene, camera)` ile yapılır. `renderer.compileAsync` doğrudan çağrılırsa her program ilk görünüşünde yeniden derlenir ve oyun ~100 ms donar.
- `cast.rehearse(camera)` yükleme sırasında yaratığı, bir nöbetçiyi ve algı bozulmalarını bir kez çizer. Yeni bir hareketli varlık eklenirse buraya da girmeli.
- `AdaptiveScale` çözünürlüğü 0,55-1 arasında tutar; kararı 0,7 sn'lik ortalamadan verir.

## Görünür varlıklar

```js
const view = new EntityView(lamps);  view.root (Object3D)
view.update(dt, { x,y,z,yaw,mode,speed }, camera)
const avatar = new AvatarView(lamps, { name, color });  avatar.root
avatar.update(dt, { x,y,z,yaw,pitch,crouched,speed,stride,flashlightOn,status,hidden }, camera)
const beams = new RemoteFlashlights(scene);  beams.update([{ x,y,z,yaw,pitch,on, visible }])   // hep 3 ışık
const visions = new Hallucinations(scene, lamps, collision);  visions.update(dt, { camera, sanity, zone, level })  // -> olay adları
pipeline.setMood({ sanity, threat, hurt, hidden, flash })   // son görüntü etkileri
```
Hareketli malzeme: `lamps.installActor(material)` lamba ışığını tek uniform'dan alır; `lamps.sampleActor(material, baker, x, y, z)` onu günceller (saniyede ~8 kez yeter).

## Görünürlük (`client/src/world/visibility.js`)

```js
const visibility = new Visibility(level);
visibility.update(camera, isDoorOpen)  // -> Set(zoneId): kameranın bölgesi + açık geçitlerden görülenler
```

## Diller

- `shared/i18n/translate.js` çevirir, `words.js` sözlüğü yükler, `sozluk/<dil>.js` Türkçe cümle -> çeviri. Türkçenin sözlüğü yoktur.
- Oda ve sunucu çevirmez, mesajı olduğu gibi yollar; her istemci kendi dilinde yazar (`client/src/core/language.js`). Değişkenin değeri diziyse o da çevrilir: `{ esya: ['Sigorta'] }`. Oyuncu adı düz yazıdır, çevrilmez.
- `put(öğe, mesaj)` ile yazılan metin dil değişince kendiliğinden yenilenir. `index.html` içindeki cümleler de böyledir. Her karede hesaplananlar `t()` kullanır.
- Tabela ve kâğıtlar `world/lettering.js` ile çizilir, dil değişince aynı doku yeniden boyanır. Latin dışı yazıların tipi `styles.css` içindeki `:lang()` kurallarındadır.
- Rust programının cümleleri `tools/exe/cumleler.mjs` içindedir; `npm run exe` çevirilerini programa gömer. Sayfa seçili dili `dil en` iletisiyle bildirir.
- `tests/cumleler.js` cümleleri kaynaklardan toplar; `tests/i18n.test.js` eksik, artık ve değişkeni bozuk çeviriyi yakalar.
