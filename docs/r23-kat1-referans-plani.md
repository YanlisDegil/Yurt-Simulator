# r23 — 1. kat referans planına göre yeniden kurulum

Bu sürüm, kullanıcının verdiği **1. kat plan görselini** (`image-7.png`) bina veri
modeline işler: oda sırası, yön, işlevler ve oda içi donanım görseldeki gibi
kurulur. Tek doğruluk kaynağı yine `src/data/building.js` → `LEVEL1`'dir; plan
(`src/world/plan.js`), mobilya (`src/world/furniture-layout.js`), NPC rotası
(`src/data/npc-rota.js`, `src/game/npc-system.js`) ve oturma noktaları
(`src/data/room-seats.js`, üretilmiş) bu kaynaktan türetilir.

Kanıt görseli: `docs/onizleme/kat1-plan-r23.png` (üstten plan çizimi,
`node tools/preview/render-plan-r23.mjs`).

---

## 1. Referans düzeni

Plan görselinde iki oda sırası ve ikisinin arasında tek bir koridor var.

| Sıra | Odalar (batıdan doğuya) |
|---|---|
| Kuzey | Tuvalet ve Banyo · Merdivenler · Tuvalet ve Banyo · 106 · 105 · 104 · Boş Oda · Tuvalet ve Banyo |
| Güney | Tenis / Çamaşır Odası · Öğretmen Odası · 101 · 102 · 103 · Mescit |

Oda içi kabul kriterleri: 101–103 çift duvarda yataklar, 104–106 yatak + masa ve
sandalye, mescit yeşil halılı; kapılar koridordan odalara **içeri** açılır,
odalar dış cepheye pencerelidir.

## 2. Bina gövdesine oturtma — KALDIRILAN KARAR (r25)

> **Bu bölümün eski hâli geçersizdir.** r23'te referans plan "saat yönünde 90°
> döndürülerek gövdeye yerleştirildi" diye bir karar yazılmıştı. **Kullanıcı bu
> kararı reddetti** (r25): onaylı plan döndürülmeyecek, koridor **doğu-batı
> (yatay)** olacak. Karar metinden kaldırıldı; yerine durum tespiti yazıldı.

Bugünkü durum (ölçülmüş):

- Uygulanan 1. kat **dikey** koridorlu (`level-1-corridor`: x ∈ [−1.15, 1.15],
  z ∈ [−9.2, 14.0]). Onaylı planla uyuşmuyor.
- Onaylı sıra (kuzey: WC · Merdiven · WC · 106 · 105 · 104 · 107 · WC; güney:
  Tenis · Öğretmen · 101 · 102 · 103 · Mescit) **bina gövdesine sığmıyor**:
  kuzey sırası üç ıslak hacim bloğu (3 × 3.6 m), merdiven (4.8 m) ve dört oda
  (4 × 3.3 m) ile ≈ 29.5 m cephe ister; gövde bugün **23.2 m**.
- Bu yüzden çözüm "katı döndürmek" değil, **gövdeyi doğu-batı yönünde ≈ 6 m
  büyütmek**. Ayrıntılı kanıt, plan ve sıra: `docs/denetim-r25.md` §2 ve §5.

Islak hacim programı bu sürümde (r25) zaten onaylı programa çekildi: üç blokta da
**3 duş + 3 alaturka tuvalet + 3 lavabo**, ortada geçiş şeridi, klozet yok.

## 3. Oda bantları (uygulanan ölçüler)

`L1_STUDENT_DEPTH = 3.25 m` → öğrenci odaları 6.25 × 3.25 ≈ **20.3 m²**.

| Bant | Oda | z aralığı (m) | İşlev / etiket |
|---|---|---|---|
| Batı | `l1-wet-a` | −9.2 … −6.0 | TUVALET (kabin ağırlıklı) |
| Batı | `l1-tennis` | −6.0 … −1.6 | ÇAMAŞIR (masa tenisi + makineler) |
| Batı | `l1-teacher` | −1.6 … 1.3 | ÖĞRETMEN |
| Batı | `l1-room-101` | 1.3 … 4.55 | 101 |
| Batı | `l1-room-102` | 4.55 … 7.8 | 102 (oyuncunun odası) |
| Batı | `l1-room-103` | 7.8 … 11.05 | 103 |
| Batı | `l1-mescit` | 11.05 … 14.0 | MESCİT |
| Doğu | `l1-stair-head` | −9.2 … −7.9 | sahanlık (eşyasız) |
| Doğu | `l1-wet-b` | −7.9 … −4.3 | TUVALET (duş ağırlıklı) |
| Doğu | `l1-room-106` | −4.3 … −1.05 | 106 |
| Doğu | `l1-room-105` | −1.05 … 2.2 | 105 |
| Doğu | `l1-room-104` | 2.2 … 5.45 | 104 |
| Doğu | `l1-room-107` | 5.45 … 8.7 | Boş Oda (eşyasız) |
| Doğu | `l1-wet-c` | 8.7 … 14.0 | TUVALET (duş ağırlıklı) |

Ölçülen (1. kat): **17 hücre / 16 oda**, **15 kapı**, **15 pencere**
(tüm bina: 4 kat, 33 kapı, 36 pencere); mobilya yerleşimi **0 uyarı**.

## 4. Oda içi donanım

| Oda | Donanım |
|---|---|
| 101 · 102 · 103 · 104 · 105 · 106 | 4 tek kişilik yatak (iki uzun duvarda 2+2), 2 dolap, 1 masa, 1 çöp — ranza yok, dekor yok |
| 107 (Boş Oda) | **hiç eşya yok** (r20 kuralı: 107 boş kalır) |
| Öğretmen odası | yatak, komodin, masa, gardırop, saat — kişisel belge yok |
| Tenis / Çamaşır | r25: **yalnız masa tenisi masası** (çamaşır makinesi, kurutmalık, tezgâh, bank, çöp, raketlik kaldırıldı) |
| Mescit | yeşil halı, ahşap raf (ayakkabı), kitaplık, seccade nişi; ayakkabılık kapı yayı dışında |
| Tuvalet ve Banyo ×3 | r25: üçü de **aynı program** — 3 duş + 3 kabin içinde 3 alaturka tuvalet + 3 lavabo/ayna, ortada geçiş şeridi; klozet yok |

Islak hacimlerde düzen kapıya ve dış duvara göre kurulur (`WET_PROGRAM` sabiti);
mobilya yerleşimi **0 uyarı** verir, kapı yayı ve armatür çakışması yoktur.

## 5. Kat geçişi ve NPC rotası

Referans planda 1. katta **etüt salonu yok**; tek salon 2. kattadır (`l2-study`).
Bu yüzden NPC rotası artık **katlar arası** çalışır:

- `src/game/npc-system.js`: `floorOfRoom`, `stairAccess`, `stairWaypoints`,
  `stairPath`, `legFromRoom`, `legToRoom`, `sameFloorRoute` ve yeni
  `planRoute(plan, fromFloorId, from, to, toFloorId)`.
- NPC durumu `floorId` / `targetFloorId` / `onStair` alanlarıyla izlenir; yürürken
  kot yumuşatılır, varışta kat kotuna oturtulur (`3.2 / 6.4`).
- Başlangıç kotu artık **durağın** katından alınır (etüt 2. katta, kahvaltı giriş
  katında olabilir).
- `src/data/npc-rota.js`: `studyRoomId` yalnız `l2-study` (kaldırılan `l1-study`
  kimliği yok sayılır), `STANDING_SPOTS` yeni salon noktaları.
- Oturma noktaları (üretilmiş): **61 nokta** — `l2-study` 14 · `l2-g12` 16 ·
  `l1-room-101…106` 4'er · `l1-teacher` 2 · `l1-tennis` 1.
  Yaklaşma noktaları sandalyenin **önünden**, yataklarda yatağın **orta
  hattından** seçilir; aynı odada iki nokta 0.5–0.6 m'den yakın olamaz
  (üreteç çakışmayı hata sayar).

Gün simülasyonu (yazılımsal): 08:10 kahvaltıda 10 kişi yemekhanede; 19:30'da
11 kişi 2. kattaki etüt salonunda; 23:45'te 13 kişi yatağında.

## 6. Görsel kanıt

`docs/onizleme/kat1-plan-r23.png` — 1180×1500, üstten çizim:

- oda dolguları işleve göre renkli (oda / WC / çamaşır / mescit / öğretmen /
  boş oda / koridor / merdiven) ve etiketli,
- her odanın kapısı koridora bakan duvarda; kırmızı yay kapının **içeri**
  açıldığı tarafı gösterir,
- mobilya izleri (yatak, dolap, masa, kabin, duş, halı, masa tenisi) gerçek
  yerleşimden çizilir.

Üretim: `node tools/preview/render-plan-r23.mjs` (tarayıcı/GPU yok, sıfır
bağımlılık).

Önceki sürümün kanıtı: `docs/onizleme/npc-r22-dagilim.png` (duruş/dağılım).

## 7. Doğrulama

| Komut | Sonuç |
|---|---|
| `npm test` | **465 test / 0 hata** |
| `npm run smoke` | 238 statik kontrol / 0 hata |
| `node tools/data/build-room-seats.mjs --check` | güncel (61 nokta) |
| `npm run build` | `yurt-2026-12-31-r23` |
| `npm run verify` | geçti |
| `node scripts/plan-status.mjs` | 56 alan · 22 tamam · 29 kısmen · 5 açık · %65 |

Plan testleri (`tests/unit/upper-floor.test.mjs`) r23 beklentilerine göre
yeniden yazıldı: batı/doğu bant sırası, üç ıslak hacim bloğu, boş oda, etüdün
2. kata taşınması, oda alanı eşitliği (2. kat odası 3.33 m → 3.25 m derinlik;
artık bütün öğrenci odaları 20.31 m²).

## 8. Sınırlar ve sapmalar (dürüst rapor)

1. **Koridor yönü (r25'te açık kabul edildi).** Referans görselde koridor
   doğu-batı; koddaki kat kuzey-güney. r23'ün "90° döndürme" kararı kullanıcı
   tarafından reddedildi ve belgeden kaldırıldı. Onaylı sıra gövdeye sığmıyor
   (≈ 29.5 m cephe gerekir, gövde 23.2 m) → bu bir **P0 mimari iş paketidir**;
   ayrıntı: `docs/denetim-r25.md` §2.
2. **Yatak sayısı.** Referans çiziminde 101–103'te duvar başına 3 yatak
   görünüyor (6 kişilik). Oda/karakter tablosu bu odalara **4 kişi** veriyor ve
   r20 kullanıcı kuralı "4 yatak + 2 dolap + 1 masa + 1 çöp" diyor; bu yüzden
   2+2 yatak korundu.
3. **Sandık.** Referans 101–103 için güneyde sandık gösteriyor; r20 standardı
   depolamayı iki dolaba bağladığı ve odalar 20.3 m² olduğu için sandık
   eklenmedi.
4. **Önizleme görseli** yazılımsal rasterizer çıktısıdır: gölge, doku ve
   perspektif yoktur; oyun içi görünümün birebir kanıtı değil, **yerleşim**
   kanıtıdır. Tarayıcı/GPU bu ortamda yok.
5. Referans görselin kendisi depoya kopyalanamadı (yükleme dosyası bu oturumda
   `/tmp` altında tutuluyor ve kalıcı değil); düzen yukarıdaki tablolarla ve
   üretilen plan çizimiyle belgelendi.
