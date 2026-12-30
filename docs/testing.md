# Testler

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm test` | Birim + entegrasyon testleri (Node test runner) |
| `npm run test:unit` | Saf mantık: matematik, plan, mobilya, kapı geometrisi |
| `npm run test:integration` | Dünya montajı, fizik, konum çözümleme |
| `npm run smoke` | Statik sözleşmeler: dosya/import/CACHE_TAG/HTML/CSS |
| `npm run build` | `dist/` yayın derlemesi ve damgalama |
| `npm run verify` | check + build + kontrol |

Son çalıştırma sonuçları (bu sürüm): **109/109 test geçti**, **131/131 statik kontrol geçti**.
Ortam: Node v22.22.3, tarayıcı yok.

## Otomatik kapsam

| Test dosyası | Kapsam |
|---|---|
| `tests/unit/math.test.mjs` | Dikdörtgen çıkarma, kesişim, doğru parçası, PRNG determinizmi |
| `tests/unit/plan.test.mjs` | 4 kat/kotlar, oda çakışmazlığı, açıklıklar, merdiven rıht/basamak, determinizm |
| `tests/unit/furniture.test.mjs` | 31 mobilya türü, malzeme anahtarları, ayak izi taşmazlığı |
| `tests/unit/door-geometry.test.mjs` | 0/25/50/75/100 % açılma, kanat kutusu, yay içi çarpışma |
| `tests/integration/world.test.mjs` | Parça/malzeme bütünlüğü, 0 yerleşim uyarısı, oda içinde kalma |
| `tests/integration/physics.test.mjs` | Merdiven çıkış/iniş, bodrum, duvar, tavan, korkuluk, hareketli kapı |
| `tests/integration/locate.test.mjs` | Aynı X/Z → farklı kat, Türkçe oda adı, bina dışı |

## Test kimliği matrisi

| Kimlik | Gereksinim | Otomatik mi? | Karşılık |
|---|---|---|---|
| BOOT-001 | Sayfa hatasız açılır | Kısmen (statik) | `smoke-test.mjs` gerekli dosyalar |
| BOOT-002 | 4 kat yüklenir | Evet | `plan.test.mjs` |
| BOOT-003 | Sürüm/etiket tutarlı | Evet | `smoke-test.mjs` CACHE_TAG |
| BOOT-004 | Yükleme ekranı kaybolur | Hayır (tarayıcı) | Manuel M-01 |
| MOB-001 | Ayrı işaretçi kimlikleri | Kod incelemesi | `input.js` + M-02 |
| MOB-002 | Büyük bakış alanı | Kod + statik | `MOVE_ZONE_RATIO` |
| MOB-003 | E düğmesi bakışa sızmaz | Kod + statik | `smoke-test.mjs` düğme kontrolleri |
| MOB-004 | Parmağı kaldırınca kamera durur | Kod | `input.js` `endPointer` |
| MOB-005 | Zoom kilidi yok | Evet | `smoke-test.mjs` viewport kontrolü |
| MOB-006 | Yatay/dikey düzen | Kısmen | CSS + M-03 |
| DESK-001 | Fare kilidi kullanıcı hareketiyle | Kod | `input.js requestPointerLock` |
| DESK-002 | Menü oyun tuşlarını izole eder | Kod | `setEnabled(false)` |
| ARCH-001 | Odalar çakışmaz | Evet | `plan.test.mjs` |
| ARCH-002 | Duvarlar/açıklıklar tutarlı | Evet | `plan.test.mjs` açıklık testi |
| ARCH-003 | Pencere ölçüleri | Evet | `plan.test.mjs` |
| ARCH-004 | Determinizm | Evet | `plan.test.mjs`, `world.test.mjs` |
| DOOR-001 | E ile aç/kapat | Kısmen | `door-geometry.test.mjs` + M-05 |
| DOOR-002 | Kanat oyuncudan geçmez | Evet | `door-geometry.test.mjs` |
| DOOR-003 | Aynı anda çok kapı | Kod | `doors.js` bağımsız durum + M-06 |
| DOOR-004 | Görsel = çarpışma | Evet | aynı `leafBox()` çıktısı |
| FLOOR-001 | Aynı X/Z → farklı kat | Evet | `locate.test.mjs` |
| FLOOR-002 | Kat kotları | Evet | `plan.test.mjs` |
| FLOOR-003 | Oda adları Türkçe | Evet | `locate.test.mjs` |
| FLOOR-004 | Bina dışı | Evet | `locate.test.mjs` |
| STAIR-001 | Işınlanma yok | Evet | `physics.test.mjs` (tek tik Δy ≤ 0.34) |
| STAIR-002 | Titreme/yavaşlama yok | Evet | aynı test (adım inişi yapışır) |
| STAIR-003 | Baş açıklığı | Evet | `physics.test.mjs` |
| STAIR-004 | Kuyu ağzı koruması | Evet | `physics.test.mjs` korkuluk testi |
| PHYS-001 | Duvardan geçilmez | Evet | `physics.test.mjs` |
| PHYS-002 | Zemine gömülmez | Evet | `physics.test.mjs` (minY ≥ −0.02) |
| PHYS-003 | Kapı kutusu geçişi kapatır | Evet | `physics.test.mjs` hareketli kutu |
| UI-001 | HUD kat/oda | Kısmen | `locate` + M-07 |
| UI-002 | Harita ve kat düğmeleri | Kod + statik | `ui/map.js`, `smoke-test.mjs` |
| UI-003 | Bildirim/ipucu | Kod | `ui/hud.js` |
| PERF-001 | Kalite profilleri fark yaratır | Evet (kod) | `render/` profil alanları + M-08 |
| PERF-002 | Otomatik kalite titremez | Kod | `AUTO_QUALITY.minChangeInterval` |
| PERF-003 | Ağır rota ölçümü | Hayır | `docs/performance.md` protokolü |
| DEPLOY-001 | Alt yol uyumluluğu | Evet | göreli yollar + `smoke-test.mjs` |
| DEPLOY-002 | Etiket tutarlılığı | Evet | `dist/` kontrolü |
| DEPLOY-003 | Dağıtım sonrası durum kodları | CI | `pages.yml` post-deploy curl |

## Manuel tarayıcı kontrol listesi

| # | Adım | Beklenen |
|---|---|---|
| M-01 | Şehir sayfasını aç | Yükleme kaybolur, menü görünür, konsol hatasız |
| M-02 | Telefonda sol başparmak + sağ başparmak | Aynı anda yürüme + bakış, sıçrama yok |
| M-03 | Telefonu döndür | Düzen bozulmaz, düğmeler güvenli alanda |
| M-04 | Masaüstünde "Başla" | Fare kilitlenir; `Esc` menüyü açar, tuşlar oyunu oynatmaz |
| M-05 | Bir kapıya yaklaş, E | Kanat açılır, içinden geçilir, tekrar E ile kapanır |
| M-06 | İki kapıyı arka arkaya aç | İkisi bağımsız animasyon oynatır |
| M-07 | Merdivenle 2. kata çık | HUD "2. Kat" gösterir; oda adı doğru |
| M-08 | Kaliteyi düşük ↔ yüksek yap | DPR/gölge/doku farkı görülür, siyah kare olmaz |
| M-09 | 5 dakika dolaş | FPS düşmez, bellek şişmez (DevTools) |

## Headless sahne testi (Tur C)

`tests/integration/scene.test.mjs` gerçek Three.js ile sahne kurar: materyaller,
parça instancing'i, **kit nesneleri** (geometri + materyal grubu + instance sayısı),
tabelalar ve dispose yolu. Tarayıcı olmadığı için canvas 2D sahtelenir; GPU çizimi
kapsam dışıdır. `three` çıplak import'u Node'da `tests/support/three-hooks.mjs`
çözümleme kancasıyla `vendor/three/` altına yönlendirilir (tarayıcıda bu işi
`index.html` import map'i yapar).
