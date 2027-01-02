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

Son çalıştırma sonuçları (bu sürüm): **164/164 test geçti**, **181/181 statik kontrol geçti**.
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
| `tests/unit/npc-clock.test.mjs` | Gün programı pencereleri (etüt/teneffüs), saat sarma/duraklatma |
| `tests/unit/npc-system.test.mjs` | NPC durak seçimi, rota, varış, konuşma, yakınlık, kapı kancası |
| `tests/unit/npc-face.test.mjs` | Kafa üçgen bütçesi, 24 blendshape, bölgesellik, gövde segmentleri |
| `tests/unit/npc-glb.test.mjs` | NPC GLB yazıcı/doğrulayıcı, isim eşliği, determinizm |
| `tests/unit/ground-program.test.mjs` | Zemin kat tarifi: basamaklı giriş, çift kapı, yemekhane sağda, sol sıra (müdür→personel→lavabo→tuvalet) |
| `tests/unit/npc-movement.test.mjs` | NPC durakları mobilya içinde değil, gün boyu katı kutu ihlali yok, gövde segmentli siluet |
| `tests/unit/stair-collision.test.mjs` | Merdiven tırmanışında katıdan geçmeme, yan duvarların tutması, basamak başına >= 1.7 m baş üstü boşluğu |
| `tests/unit/npc-dialogue.test.mjs` | Diyalog ağacı kapanması, saate duyarlı metin, tek tüccar |
| `tests/unit/dialogue-ui.test.mjs` | Diyalog paneli (mini DOM taklidi): daktilo, tuşlar, düğmeler, dispose, HUD saat alanı |
| `tests/unit/zfight.test.mjs` | Aynı düzlemde örtüşen yatay yüz = 0; dış zemin/duvar kotları; merdiven katmanları |
| `tests/unit/skirting.test.mjs` | Süpürgelik: kat dağılımı, kapı kesme, zemin boşluğu, duvara gömülmeme |
| `tests/unit/shell-export.test.mjs` | Blender kabuk belgesi (bayt bayt güncel, plan uyumu, palet, sözleşme) |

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
| NPC-001 | Gün programı doğru fazı verir | Evet | `npc-clock.test.mjs` (19:00/20:00/20:15/21:30) |
| NPC-002 | NPC program durağına yürür, duvardan geçmez | Evet | `npc-system.test.mjs` (rota koridoru + kapı noktası) |
| NPC-003 | Konuşurken NPC durur ve oyuncuya döner | Evet | `npc-system.test.mjs` |
| NPC-004 | Kafa 24 blendshape, bütçe içinde | Evet | `npc-face.test.mjs`, `npc-glb.test.mjs` |
| NPC-005 | Diyalog ağacı kapanır, metin saate göre değişir | Evet | `npc-dialogue.test.mjs` |
| NPC-006 | Sadece Sefa satış yapar | Evet | `npc-dialogue.test.mjs` |
| NPC-007 | Diyalog paneli dokunmatikte çalışır | Hayır (tarayıcı) | Manuel M-10…M-13 |
| VIS-001 | Zemin parıldamaz (z-fighting yok) | Evet (sayısal) | `zfight.test.mjs` — 0 çakışan yüz |
| VIS-002 | Dış zemin bina kotunun altında | Evet | `zfight.test.mjs` |
| VIS-003 | Merdiven basamakları kaplamalı/rıhtlı/burunlu | Evet | `zfight.test.mjs` + `world.test.mjs` malzeme listesi |
| VIS-004 | Süpürgelik kapıları kesmez | Evet | `skirting.test.mjs` |
| VIS-005 | Blender kabuk belgesi güncel | Evet | `shell-export.test.mjs` |
| VIS-006 | Parıldama cihazda gözle doğrulandı | Hayır (cihaz) | Manuel M-14 |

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
| M-10 | 18:40'ta Kemal'e yaklaş, E | Diyalog açılır; metin serbest zaman metni; `1/2` tuşları ve dokunma çalışır |
| M-11 | Saati 19:00'a bekle (etüt) | HUD "Birinci etüt" olur, saat vurgusu değişir; Semih etüt salonuna yürür, kapılar açılır |
| M-12 | Teneffüste (20:00–20:15) Sefa'ya git, satın al | "Simit + çay alındı — 9 ₺" bildirimi çıkar, diyalog kapanır |
| M-13 | Diyalog açıkken Esc / × ve telefon yönü | Panel kapanır, oyun girdisi geri gelir; daktilo `Enter`/dokunmayla atlanır |
| M-14 | Giriş koridorunda yürü, zemine bak | Zemin parıldamaz; duvar dibinde titreyen şerit yok (z-fighting kapandı) |
| M-15 | Merdivene çık | Basamaklarda ahşap kaplama, açık rıht ve metal burun görünür; renkler zeminden ayrışır |

## Headless sahne testi (Tur C/D)

`tests/integration/scene.test.mjs` gerçek Three.js ile sahne kurar: materyaller,
parça instancing'i, **kit nesneleri** (geometri + materyal grubu + instance sayısı),
tabelalar ve dispose yolu. Tur D'de aynı dosyaya NPC katmanı eklendi: 3 karakter,
24 `morphTargetInfluences`, konuşurken `jawOpen` ağırlığının artması ve `dispose()`. Tarayıcı olmadığı için canvas 2D sahtelenir; GPU çizimi
kapsam dışıdır. `three` çıplak import'u Node'da `tests/support/three-hooks.mjs`
çözümleme kancasıyla `vendor/three/` altına yönlendirilir (tarayıcıda bu işi
`index.html` import map'i yapar).

## Mini DOM taklidi (Tur D)

`tests/support/dom-stub.mjs` gerçek tarayıcı değildir: `createElement`, `textContent`,
sınırlı `innerHTML`, `classList`, `dataset`, olay ve `querySelector` yüzeyini taklit eder.
Diyalog panelinin daktilosu, seçenek düğmeleri, `1…9`/`Enter`/`Esc` yolları, `dispose()`
ve HUD saat alanı bu taklit üzerinde test edilir (`tests/unit/dialogue-ui.test.mjs`).
**Kapsam dışı:** CSS/düzen, gerçek dokunma, sanal klavye, erişilebilirlik ağacı —
bunlar M-10…M-13 manuel adımlarına bırakılmıştır.

## Dolaşım ve kanıt denetimleri (Tur F / ALAN 01–05)

| Komut | Ne yapar | Test |
|---|---|---|
| `npm run plan` | `docs/roadmap.md` 56 alanı, durum kodlarını ve kanıt zorunluluğunu denetler | `tests/unit/product-vision.test.mjs` |
| `npm run repo` | `main` SHA'sı, `VERSION`/`CACHE_TAG`, `vendor/three` revizyonu, `index.html` import map etiketi | `tests/unit/repo-integrity.test.mjs` |
| `npm run evidence` | Kanıt sınıfları, 7 zorunlu ekran görüntüsü, sürüm kayıtları; "HTTP 200 ⇒ grafik doğrulandı" kestirmesini reddeder | `tests/unit/evidence.test.mjs` |
| `npm test` (circulation) | Yürünebilirlik ızgarası: girişten her kata ve her kapıya yol, duvar bandı, oyuncu payı | `tests/unit/circulation.test.mjs` |

`tests/unit/circulation.test.mjs` gerçek bir yapı hatasını yakaladı: duvar üretimi
"aynı hücrenin iki yanı" durumunu duvar saydığı için koridor her oda bölmesinde
boydan boya kapanıyordu. Düzeltme `src/world/plan.js` içinde; ayrıntı
`docs/architecture-assumptions.md` → *Dolaşım omurgası denetimi (ALAN 05)*.

**Kapsam dışı:** Bu testler oyuncunun gerçekten *yürüdüğünü* değil, ızgarada yol
bulunduğunu kanıtlar; kapsül çarpışması ayrı test edilir (`player` testleri) ve
cihazda yürüme hissi doğrulanmamıştır.

| Komut / dosya | Kapsam | Test |
|---|---|---|
| `tests/unit/basement.test.mjs` | Bodrum: 4 geçici alan adı, nötr eşya, kısıtlı ışık profili, 3 yön levhası, dört alana yürüyüş | ALAN 06 |
| `tests/unit/ground-floor.test.mjs` | Koridor oranı, yemekhane doğu/yönetim batı, çift kanat kapı, 8 masa/48 sandalye/16 donanım, Sefa tek tüccar ve masa dışı durak, iki ofisin ayrı kimliği, kapı yayı çakışması | ALAN 07–09 |

| Dosya | Kapsam | Alan |
|---|---|---|
| `tests/unit/upper-floor.test.mjs` | 1. kat harf etiketleri + kayıt göçü, 2. kat sıralaması, oda 102 ve spawn, tenis odası ve mini oyun (3000 tik sınır testi), öğretmen odası, etüt salonu/Semih, 12. sınıf kanadı | 10–16 |
| `tests/unit/plan-integrity.test.mjs` | ıslak hacim armatür ölçüleri ve kapı önü manevra alanı, kapı kanadı 0/25/50/75/100 görsel-collider uyumu, kapı seçim menzili/görüş engeli, pencere = duvarda boşluk, cam yüz politikası, plan doğrulama (kimlik, kapısız oda, alan toplamı), determinizm | 17–20 |
| `tests/unit/player-safety.test.mjs` | güvenli duruş/kurtarma, dar kapı, köşede takılmama, eşya yüksekliği, sahanlıkta titreşim, NPC'nin itmemesi, döşeme boşluğu taraması | 21 |
| `tests/unit/furniture-rules.test.mjs` | sıfır yerleşim uyarısı, kapı yayı-mobilya çakışması (0–100°), kapıdan yatak/masaya rota, oda yoğunluğu, tohum determinizmi, collider ayak izi | 22 |
