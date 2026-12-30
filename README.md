# Yurt Simülatör

Abdülhamid Han Fen Lisesi Pansiyonu için tarayıcı tabanlı, birinci şahıs 3B mimari keşif simülatörü.
Dört kat (bodrum + zemin + 1. kat + 2. kat), gerçek merdivenler, kapılar ve mobilyalarla dolaşılabilir.

> **Ölçü güvenilirliği:** Kat yüksekliği, koridor genişliği, kapı/pencere ve merdiven ölçüleri
> **blokout varsayımıdır**; mimari plan, fotoğraf veya yerinde ölçümle doğrulanmamıştır.
> Varsayımların tam listesi: [`docs/architecture-assumptions.md`](docs/architecture-assumptions.md).

## Durum (bu sürüm)

| Alan | Durum |
|---|---|
| Dünya birimi | 1 birim = 1 metre (kodda ve bu belgede sabit) |
| Katlar | 4 kat, kotlar −3.2 / 0 / 3.2 / 6.4 m |
| Mimari | Tek parametrik kaynaktan mesh + çarpışma + test |
| Dikey fizik | Kapsül, basamak tırmanma/iniş, tavan kontrolü, merdivenler |
| Mobilya | Deklaratif veri; görsel parçalar ve çarpışma aynı ölçüden |
| Kapılar | Animasyonlu kanat, açı-kutu senkron çarpışma, aynı anda çok kapı |
| Kalite | Otomatik + düşük/orta/yüksek profiller (DPR, gölge, ışık, doku) |
| Blender | Kabuk (duvar/döşeme/merdiven/süpürgelik) `shell-parts.json` + bpy betikleri |
| NPC | Sefa, Semih, Kemal — program durakları, 24 blendshape kafa, GLB çıktısı |
| Diyalog | Saate duyarlı veri ağacı, Türkçe panel, klavye/dokunmatik seçenekler |
| Gün programı | Etüt 19:00–20:00, teneffüs 20:00–20:15, ikinci etüt 20:15–21:30 |
| Görsel kalite | z-fighting yok (ölçülen 0 çakışma), ahşap/rıht/burunlu merdiven, süpürgelik |
| Testler | 218 Node testi (birim + entegrasyon) + 184+ statik kontrol |

Bu sürümde **tarayıcı içi otomatik test çalıştırılmadı** (geliştirme ortamında tarayıcı yok).
Tarayıcı davranışı için `docs/testing.md` içindeki manuel kontrol listesi kullanılmalıdır.

## Çalıştırma

```bash
npm run serve      # http://0.0.0.0:4173 (statik sunucu, bağımlılık yok)
npm test           # birim + entegrasyon testleri
npm run smoke      # statik sözleşme kontrolleri
npm run build      # dist/ (yayın derlemesi, CACHE_TAG damgalı)
npm run verify     # repo + plan + evidence + check + asset doğrulama + build
npm run plan       # docs/roadmap.md: 56 alanın durumu ve kanıtı
npm run repo       # depo bütünlüğü: main SHA, sürüm etiketi, three revizyonu
npm run evidence   # kanıt defteri: sınıf, ekran görüntüsü, sürüm kaydı
```

Node 20+ gerekir. Kurulum adımı yoktur: three.js `vendor/three/` altında paketlenmiştir,
harici CDN veya `npm install` gerekmez.

## Kontroller

| Eylem | Masaüstü | Dokunmatik |
|---|---|---|
| Hareket | `W` `A` `S` `D` / ok tuşları | Sol yarıda oluşan joystick |
| Koşma | `Shift` | — |
| Bakış | Fare (tıklayınca kilitlenir) | Sağ yarıda sürükle |
| Zıplama | `Space` | `↑` düğmesi |
| Kapı aç/kapat / konuş | `E` | `E` düğmesi |
| Diyalog seçeneği | `1`…`9`, `Enter` atla | Seçenek düğmeleri |
| Harita | `M` | `M` düğmesi |
| Hata ayıklama | `F3` | — |
| Menü | `Esc` | Menü düğmesi |

Ayrıntı ve test eşlemesi: [`docs/controls.md`](docs/controls.md).

## Kaynak yapısı

```
src/
  config.js              Ölçüler, kalite profilleri, doğuş noktası, CACHE_TAG
  core/math.js           Saf matematik (dikdörtgen, doğru parçası, PRNG)
  data/building.js       Bina verisi: hücreler, odalar, kapılar, pencereler, merdivenler
  world/plan.js          Plandan geometri: duvarlar, döşemeler, açıklıklar, basamaklar, korkuluklar
  world/architecture.js  Plandan görsel parçalar + çarpışma + yürüme yüzeyleri + ışıklar
  world/furniture.js     Mobilya tür kütüphanesi (parçalar)
  world/furniture-layout.js  Oda bazlı deklaratif yerleşim + doğrulama
  world/assemble.js      Mimari + mobilya + çarpışma tek dünyada
  world/locate.js        (x, y, z) → kat + oda
  physics/collision.js   Kapsül fiziği, uzamsal ızgara, basamak, tavan
  interaction/door-geometry.js  Saf kapı matematiği (test edilebilir)
  interaction/doors.js   Kapı kanatları, animasyon, hareketli çarpışma kutuları
  controls/input.js      Klavye, fare kilidi, çoklu dokunuş (joystick + bakış + E)
  game/player.js         Birinci şahıs kontrolcü
  game/clock.js          Gün programı + oyun saati
  game/npc-system.js     NPC rota, yürüyüş, konuşma durumu
  world/npc-spec.js      Karakter tanımları, duraklar, diyalog ağacı
  world/npc-geometry.js  Kafa + 24 blendshape + gövde segmentleri
  render/                Renderer, malzemeler, instancing sahne kurucusu, NPC görselleri
  ui/                    HUD, harita, diyalog paneli
  app/main.js            Açılış, döngü, kalite yönetimi
tests/unit               Saf mantık testleri
tests/integration        Dünya, fizik, konum testleri
scripts/                 serve, build, smoke-test
vendor/three/            three.js r188 + GLTFLoader, BufferGeometryUtils, RoomEnvironment
```

## Belgeler

- [Mimari varsayımlar](docs/architecture-assumptions.md)
- [Veri modeli ve ölçüm şeması](docs/data-model.md)
- [Kontroller](docs/controls.md)
- [NPC, diyalog ve gün programı](docs/npc-system.md)
- [Görsel kalite: z-fighting, merdiven, ışık, Blender kabuğu](docs/visual-quality.md)
- [Testler ve test matrisi](docs/testing.md)
- [Performans protokolü](docs/performance.md)
- [Dağıtım](docs/deployment.md)
- [Denetim bulgularının durumu](docs/audit-status.md)
- [Varlık lisansları](docs/asset-licenses.md)
- [Bilinen boşluklar ve teknik borç](docs/known-gaps.md)

## Eski sürüm

`legacy.html` ilk prototiptir ve bilinçli olarak korunmuştur. `denetim/` klasöründeki
teknik denetim sayfası da korunur; bulgu kimlikleri (YS-04-01 … YS-04-09) değiştirilmez,
durumları `docs/audit-status.md` içinde kanıtlarıyla izlenir.
