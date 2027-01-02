# Kanıt standardı (ALAN 03)

Bir işin "bitti" sayılması için hangi kanıt sınıfına dayandığı yazılı olmalıdır. Bu
depoda dört sınıf vardır ve bunlar birbirinin yerine geçmez.

| Sınıf | Ne kanıtlar | Nerede üretilir | Neyi kanıtlamaz |
|---|---|---|---|
| `KOD-TESTLİ` | Davranışın kod düzeyinde doğruluğu | `npm test`, `npm run smoke`, `npm run assets:validate` | Görsel kalite, FPS, dokunmatik his |
| `TARAYICI-TESTLİ` | Sayfanın gerçekten açıldığı, HUD'un çizildiği | Chromium (Playwright) + ekran görüntüsü | Telefon performansı |
| `CİHAZ-TESTLİ` | Gerçek telefonda akıcılık, ısınma, dokunmatik | Fiziksel Android/iOS cihaz notu | Otomatik regresyon |
| `DOĞRULANMAMIŞ` | Yalnız tasarım niyeti | — | Hiçbir şey |

**Kural:** `TARAYICI-TESTLİ` veya `CİHAZ-TESTLİ` etiketi, `docs/evidence/screenshots/`
altında gerçek bir dosya ya da `docs/evidence/device-notes.md` içinde tarihli bir not
olmadan kullanılamaz. `scripts/evidence-report.mjs --check` bunu denetler.

## Bu oturumun ortam sınırı (dürüst beyan)

Ajanın çalıştığı ortamda **tarayıcı ve GPU yoktur**; WebGL bağlamı açılamaz. Bu yüzden
bu oturumda üretilen tüm görsel/performans iddiaları `DOĞRULANMAMIŞ` sınıfındadır.
Kod testleri gerçekten koşulur ve sayıları rapora yazılır.

## Zorunlu ekran görüntüsü listesi

Aşağıdaki yedi görüntü, ALAN 03 kabul kapısıdır. Dosya adı sabittir; üretildiğinde
`docs/evidence/screenshots/` altına konur ve tablodaki durum `VAR` olur.

| # | Sahne | Dosya | Durum | Not |
|---|---|---|---|---|
| 1 | Giriş / lobi | `01-giris.png` | YOK | — |
| 2 | Yemekhane | `02-yemekhane.png` | YOK | — |
| 3 | 2. kat koridoru | `03-kat2-koridor.png` | YOK | — |
| 4 | Etüt salonu | `04-etut.png` | YOK | — |
| 5 | Oda 102 | `05-oda-102.png` | YOK | — |
| 6 | Bodrum | `06-bodrum.png` | YOK | — |
| 7 | NPC konuşması | `07-diyalog.png` | YOK | — |

## r25 — ıslak hacim + tenis odası (kanıt sınıfı)

- **Sınıf:** `KOD-TESTLİ` (487 test) + `YAZILIMSAL-PLAN` (üstten çizim).
- **Görsel:** `docs/onizleme/kat1-plan-r23.png` — üç ıslak hacim bloğunda 3 duş +
  3 kabin (alaturka tekne) + 3 lavabo; tenis odasında tek masa. Bu bir **yerleşim
  kanıtıdır**, oyun içi ekran görüntüsü değildir.
- **Açık:** klozet/duş modellerinin gözle onayı ve tarayıcı testi yok (TD-02).

## r27 — 1. kat referans planı (kanıt sınıfı)

- **Sınıf:** `KOD-TESTLİ` (492 test; 1. kat sırası, bitiş kapısı, ıslak hacim
  programı, yürünebilirlik) + `PLAN-GÖRSELİ` (üstten plan çizimi) +
  `YAZILIMSAL-PERSPEKTİF`.
- **Görsel:** `docs/onizleme/kat1-plan-r23.png` (güncel 1. kat planı),
  `docs/onizleme/koridor-ucu-r27.png`, `docs/onizleme/tuvalet-holu-r27.png`.
- **Açık:** gerçek tarayıcı ekran görüntüsü yok (TD-02); canlı deneme linki.

## r26 — koridorun sonu kapı (kanıt sınıfı)

- **Sınıf:** `KOD-TESTLİ` (5 entegrasyon testi: geometri, çarpışma, etkileşim)
  + `YAZILIMSAL-PERSPEKTİF` (CPU rasterizer, oyun kamerası yüksekliği).
- **Görsel:** `docs/onizleme/koridor-ucu-r26.png` — üç panel; kapı her panelde
  karşıda ve ortada.
- **Açık:** gerçek tarayıcı ekran görüntüsü yok (TD-02). Canlı deneme linki
  `npm run serve` ile verilir.

## Kanıt sınıfı beyanı (teslim paketleri)

| Tarih | Paket | Sınıf | Kanıt | Sınır |
|---|---|---|---|---|
| 2026-12-30 | r8 (Tur E) | KOD-TESTLİ | `npm test` 164/164, `smoke` 181/181, `verify` OK | Görsel/FPS doğrulanmadı |
| 2026-12-30 | ALAN 01–03 | KOD-TESTLİ | `npm test`, `npm run plan`, `repo-integrity --check` | Tarayıcı ve cihaz yok |

## Sürüm kayıtları

| Sürüm | Commit | Workflow run | URL | Tarayıcı | Cihaz | Test özeti |
|---|---|---|---|---|---|---|
| r8 | d5c76ab | 52824056379 | https://yanlisdegil.github.io/Yurt-Simulator/ | yok | yok | test 164/164 · smoke 181/181 |

`scripts/evidence-report.mjs`, her satırda commit, run ve test özeti alanlarının dolu
olmasını; tarayıcı/cihaz sütunu "var" ise kanıt dosyasının gerçekten bulunmasını ister.

## Dağıtım kanıtı

- Pages iş akışı: `.github/workflows/pages.yml` — `verify` işi test+smoke+build çalıştırır,
  `deploy` işi yayınlar, ardından yayın sonrası HTTP kontrolü yapar.
- Yayın sonrası HTTP kontrolü **yalnız durum kodunu** doğrular (200). Sayfanın çizildiğini
  veya WebGL bağlamının açıldığını kanıtlamaz; bu ayrım burada kayıtlıdır.
- Canlı adres: <https://yanlisdegil.github.io/Yurt-Simulator/> — sürüm etiketi HUD'da
  görünür (`Sürüm 2026.12.30-r8`), kaynak `src/config.js` `VERSION` alanıdır.
