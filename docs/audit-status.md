# Denetim bulgularının durumu

Kaynak: `denetim/index.html` (Teknik Denetim 04, 29.12.2026). Bu sayfa **başlangıç kaynağı**
olarak alındı; her bulgu kod üzerinden yeniden doğrulandı. Kimlikler değiştirilmedi.

Durum kodları: **KAPANDI** (kod + test kanıtı), **KISMEN** (bir kısmı kapandı, kalanı
belgelendi), **AÇIK** (bu sürümde ele alınmadı).

| Kimlik | Bulgu | Durum | Kanıt |
|---|---|---|---|
| YS-04-01 | Bodrum + 3 kat mimarisi kodda yok | **KAPANDI** | `src/data/building.js` (4 kat), `src/world/plan.js`, `tests/unit/plan.test.mjs` (kat/kot/alan) |
| YS-04-02 | Oyuncu dikey hareket edemiyor | **KAPANDI** | `src/physics/collision.js` (kapsül + yerçekimi + basamak), `tests/integration/physics.test.mjs` (1. kat, 2. kat, bodrum) |
| YS-04-03 | Mevcut çarpışma çok katlı fizik için yetersiz | **KAPANDI** | Uzamsal ızgara, tavan kontrolü, basamak tırmanma/iniş, hareketli kapı kutuları; aynı test dosyası |
| YS-04-04 | Alan/kat etiketi yalnızca X'e bağlı | **KAPANDI** | `src/world/locate.js` (kat = kot aralığı, oda = dikdörtgen testi), `tests/integration/locate.test.mjs` |
| YS-04-05 | Kapı süpürme kontrolü çevredeki mimariyi test etmiyor | **KISMEN** | Kanat yayı çarpışması ve kapı çarpışma kutusu var (`door-geometry.js`, `doors.js`); mobilya kapı yayına girmiyor (`furniture-layout.js` yay bölgesi kontrolü). Kapının *duvar nişi* ile çakışması ayrı test edilmiyor (TD-02). |
| YS-04-06 | CI başarılı, fakat gerçek tarayıcı testi yok | **KISMEN** | CI artık statik + birim + entegrasyon + derleme + dağıtım sonrası HTTP kontrolü çalıştırıyor. **Tarayıcı içi otomatik test hâlâ yok** (ortamda tarayıcı bulunmuyor); manuel liste `docs/testing.md` M-01…M-09. |
| YS-04-07 | İki GLB kontrol ediliyor ama sahnede yüklenmiyor | **TAMAM** | Tur C: kit GLB hattı (10 nesne, instancing). r16: Quaternius CC0 modelleri çalışma zamanında yükleniyor — kapı/pencere/ayna/lavabo yerleşimleri GLB'den, yedek yol prosedürel (`docs/asset-pipeline.md` §6d, TD-04). Ranza ve koltuk modeli kullanılmıyor (oda kuralı / yerleşim yok). |
| YS-04-08 | Koridor oranı gerçek bina ölçüsüyle doğrulanmalı | **AÇIK** | 2.30 m değeri blokout; `docs/architecture-assumptions.md` A-05. Doğrulama verisi yok. |
| YS-04-09 | Kalite profili sabit; cihaz yüküne göre uyarlanmıyor | **KAPANDI** | `src/config.js` profilleri, `src/render/createRenderer.js`, `src/app/main.js` otomatik kalite (histerezis 7 s, en fazla 2 yükseltme), `tests` + `docs/performance.md` |

## Notlar

- YS-04-05 ve YS-04-06 "kısmen"dir; kapanış için sırasıyla kapı-duvar nişi testi ve
  gerçek tarayıcı testi (Playwright/Selenium) gerekir.
- YS-04-07 ve YS-04-08 için gerekli veri/karar kullanıcıdan gelmelidir (varlık hattı önceliği,
  koridor ölçümü).
- `denetim/index.html` bu sürümde tarihsel kayıt olarak korunur; durum tablosu bu dosyadadır.

## Teknik Denetim 05 (29.12.2026) — P0 kapanış tablosu

Kaynak: `Yurt_Simulator_Teknik_Denetim_05.pdf` (24 sayfa, YS-05-01…16). Kod kanıtı ve
otomatik test ile kapatılanlar; cihaz testi gerektirenler ayrıca işaretlendi.

| Kimlik | Öncelik | Bulgu | Durum | Kanıt |
|---|---|---|---|---|
| YS-05-01 | P0 | Kalite değişimi GPU bağlamını zorla kaybettiriyor | **KAPANDI (kod)** | `forceContextLoss` tüm normal akıştan kaldırıldı; tek renderer; statik kontrol `scripts/smoke-test.mjs` (çağrı = 0) |
| YS-05-02 | P0 | Bağlam kaybı için kurtarma akışı yok | **KAPANDI (kod)** | `src/render/lifecycle.js` + `main.js` `webglcontextlost/restored`, yeniden dene / düşük kalite düğmeleri; `tests/unit/lifecycle.test.mjs` |
| YS-05-03 | P0 | Menü açıkken tam render + kalite ölçümü | **KAPANDI** | `main.js` `playable` koşulu; menüde tek kare; `src/game/quality-controller.js` (`active:false` → pencere sıfır); `tests/unit/quality-controller.test.mjs` |
| YS-05-04 | P1 | Resize dinleyicisi dispose'da kaldırılmıyor | **KAPANDI** | `createRenderer.dispose()` → `removeEventListener` |
| YS-05-05 | P1 | PMREM render target referansı kayboluyor | **KAPANDI** | `createEnvironment()` `{texture, target}` döndürür, `disposeEnvironment()` target'ı bırakır; **r17:** HDRI yolunda kaynak eşlenik küre doku da bırakılır, sahne alanları geri yüklenir (`tests/unit/environment.test.mjs`) |
| YS-05-06 | P1 | Remount eski çalışan sahneyi önce yok ediyor | **KAPANDI** | `applyVisualProfile()`: önce kur, başarılıysa bırak; hata → mevcut sahne korunur |
| YS-05-07 | P1 | `applyProfile` kullanılmıyor, strateji çelişkili | **KAPANDI** | Tek strateji: renderer sabit, `applyProfile` runtime ayarları uygular; antialias değişmez olarak belgelendi (`docs/render-lifecycle.md`) |
| YS-05-08 | P1 | Kapı kapanırken oyuncu kontrolü | **KAPANDI (kod)** | `doors.update()` her iki yönde `leafHitsCircle` ile test eder; engelde durur, 0.35 s sonra tersine döner (`resolveBlockedSwing`); `tests/unit/door-geometry.test.mjs` |
| YS-05-09 | P1 | Kapı nişi/mobilya süpürme | **KISMEN** | Mobilya yay bölgesi temizliği (`doorClearZones`) + montaj yüksekliği düzeltmesi (duvar eşyaları artık yerde değil); gerçek OBB süpürme Tur C |
| YS-05-10 | P2 | Kapı seçimi görüş hattı | **AÇIK** | Tur 2 |
| YS-05-11 | P1 | Kat/sektör culling yok | **KAPANDI (kod)** | `src/render/instancing.js`: `kat|sektör|geometri|malzeme|gölge` anahtarı; profil başına öbek bütçesi (49/257/403); `tests/unit/instancing.test.mjs` |
| YS-05-12 | P1 | Gölge her karede güncelleniyor | **KAPANDI (kod)** | `createRenderer`: `shadowMap.autoUpdate = false`; `requestShadowUpdate()` kapı hareketi/sahne kurulumunda; statik kontrol `scripts/smoke-test.mjs` |
| YS-05-13 | P1 | "Gerçek ölçekli" iddiası | **KAPANDI (metin)** | `index.html` meta/menü metni: "1 birim = 1 m tasarım ölçeği, ölçüler doğrulanmamış blockout" |
| YS-05-14 | P2 | Oda sayısı belge-kod uyuşmazlığı | **AÇIK** | Tur 3 (belge koddan üretilecek) |
| YS-05-15 | P2 | Node sürümü CI/belge farkı | **AÇIK** | Tur 3 (`.nvmrc` + CI sabitleme) |
| YS-05-16 | P2 | Performans tablosu "ölçülen" izlenimi | **KAPANDI (metin)** | `docs/performance.md` §1: "kod sayımı, cihazda ölçülmedi" ibaresi + cihaz ölçümü yapılmadığı açıkça yazıldı |

## Tur D kaydı (NPC + diyalog + gün programı)

Bu tur denetim bulgusu kapatmaz; yeni işlevsellik ekler. Yeni gereksinimler
`docs/testing.md` içinde **NPC-001…NPC-007** olarak izlenir (NPC-007 cihaz testi
gerektirir). TD-04'ün kalan kısmı (Quaternius modelleri) aynen açıktır; NPC GLB hattı
bu boşluğun ikinci gerçek ürünüdür (`public/models/npc/*.glb`). Yeni teknik borç:
`docs/known-gaps.md` TD-09 (iskelet/skinning yok), TD-10 (NPC mobilya çarpışması +
diyalog cihaz testi).

**Cihaz testi gerektirenler:** WEBGL-001/003, AUTO-003, MOB-001 — kod + otomatik test var,
gerçek telefon doğrulaması yapılmadı. Bu sürüm için "telefonda doğrulandı" denmez.
