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
| YS-04-07 | İki GLB kontrol ediliyor ama sahnede yüklenmiyor | **AÇIK** | Bu sürümde mobilya tamamen prosedürel üretiliyor; GLB yükleme hattı kaldırıldı. Lisans dosyası korunuyor. Yeniden bağlanması TD-04. |
| YS-04-08 | Koridor oranı gerçek bina ölçüsüyle doğrulanmalı | **AÇIK** | 2.30 m değeri blokout; `docs/architecture-assumptions.md` A-05. Doğrulama verisi yok. |
| YS-04-09 | Kalite profili sabit; cihaz yüküne göre uyarlanmıyor | **KAPANDI** | `src/config.js` profilleri, `src/render/createRenderer.js`, `src/app/main.js` otomatik kalite (histerezis 7 s, en fazla 2 yükseltme), `tests` + `docs/performance.md` |

## Notlar

- YS-04-05 ve YS-04-06 "kısmen"dir; kapanış için sırasıyla kapı-duvar nişi testi ve
  gerçek tarayıcı testi (Playwright/Selenium) gerekir.
- YS-04-07 ve YS-04-08 için gerekli veri/karar kullanıcıdan gelmelidir (varlık hattı önceliği,
  koridor ölçümü).
- `denetim/index.html` bu sürümde tarihsel kayıt olarak korunur; durum tablosu bu dosyadadır.
