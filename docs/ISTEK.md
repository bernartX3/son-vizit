# Son Vizit: istenen oyun

Kullanıcının isteğinin özeti. Bir şey bununla çelişirse bu dosya geçerlidir.

- 1-4 kişilik, tarayıcıda çalışan co-op survival horror. Link atınca Chrome, Firefox, Edge'den girilir. Maç 12-20 dakika.
- Oyun motoru yok. Vanilla JS + Three.js, Socket.io (Node), Howler.js + Web Audio API, özel çarpışma, Vite. Vercel + Railway/Render'a kolay yayın.
- Korku: atmosferik baskı, iyi zamanlanmış jump-scare, ses odaklı.

## Zorunlu
1. **Çok oyunculu:** 1-4 oyuncu, oda koduyla lobi, konum/dönüş/animasyon eşitlemesi, düşük gecikme. Sesli sohbet yok; 3D konumsal ayak sesi ve sesler var.
2. **Karakter:** birinci şahıs, WASD + fare, çömelme, dayanıklılıkla koşma, E ile etkileşim, pili biten fener.
3. **Harita:** 3 katlı eski akıl hastanesi + bodrum/yeraltı + çatı. Dar koridorlar, geniş salonlar, gizli odalar, yüksek dikeylik, saklanma yerleri, riskli alanlar. Modüler ama el yapımı hissi. Sis, hacimsel ışık, toz.
4. **Ses (çok kritik):** katmanlı ortam (uzak çığlık, metal, rüzgâr, elektrik), yüzeye göre ayak sesi, yaratık yaklaştıkça yükselen tehdit müziği, 3D konumsal ses, kısa ve etkili jump-scare sesleri.
5. **Oynanış:** ortak görevler (jeneratör çalıştırma, kapı açma, eşya bulma), yapay zekâ yaratık (Patrol, Investigate, Hunt, Attack), akıl sağlığı (düşükken halüsinasyon + ses bozulması), kaçış.
6. **Optimizasyon:** az draw call, LOD, frustum + oda tabanlı eleme, doku sıkıştırma, orta seviye laptopta 60 FPS.

## Çalışma biçimi
Claude: mimari, sistem tasarımı, inceleme, birleştirme. Codex: kod yazımı. Çalışır, temiz, okunabilir kod; yarım iş yok.
