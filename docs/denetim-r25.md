# r25 — Kapsamlı teknik denetim ve mimari düzeltme

**Denetim başlangıcı:** kullanıcının verdiği başlangıç commit'i `7b40541` (r23 belge
commit'i). **Denetim anındaki HEAD:** `095347c` (r24 — renk derecelendirme onun
üstünde). Aradaki fark bu raporda ayrıca belirtilir: r24 kodu (renk boru hattı)
denetim kapsamına girdi ama davranışını değiştirecek bir bulgu yok.

Bu belge şu sorunun **tek doğruluk kaynağıdır**: hangi madde gerçekten düzeltildi,
hangisi yalnızca tespit edildi, hangisi açık. Bir şey yapılmadıysa "TAMAM"
yazılmaz.

---

## 0. Yönetici özeti

| Durum | Adet | Ne demek |
|---|---|---|
| **Bu turda kodda düzeltildi** | 5 | Islak hacim programı, alaturka tuvalet, tenis odası, kapı–şerit hizası, doğrulayıcı + testler |
| **Denetlendi, zaten doğru** | 9 | Merdiven kapısızlığı/ayakkabılıksızlığı, E/ESC önceliği, fare ilk-delta koruması, NPC duvar geçmeme, oda kimlikleri/NPC atamaları, 107 boşluğu, görev/para/kayıt, mobil düzen, oda standardı |
| **Açık — P0 (mimari)** | 1 | 1. kat koridorunun yatay olması: bina gövdesinin yeniden boyutlandırılması gerekir |
| **Açık — P1+** | 8 | Tuvalet giriş holü, mescit genişletmesi + kapı hizası, tenis kapısının merdiven karşısına alınması, NPC yeniden dağıtımı, Playwright, oyun içi ekran görüntüleri, belge ölçü çelişkisi, dış cephe yeniden düzeni |

Test durumu (r25 sonrası): **487 test / 0 hata** (r24'te 480 idi; +7 yeni kural testi).

---

## 1. Yöntem

1. Kaynak okuma: `src/data/building.js`, `src/world/plan.js`, `plan-validation.js`,
   `furniture-layout.js`, `furniture.js`, `architecture.js`, `circulation.js`,
   `src/game/npc-system.js`, `src/controls/input.js`, `src/app/main.js`,
   `src/data/npc-rota.js`, `src/world/npc-spec.js`.
2. Ölçüm: `buildPlan()` + `assembleWorld()` çıktısı üzerinden hücre/oda/kapı/
   pencere/mobilya sayımları, `node scripts/plan-status.mjs`.
3. Davranış: ilgili birim/entegrasyon testlerinin iddiaları tek tek okundu;
   "test var" ile "kural uygulanmış" ayrı değerlendirildi.
4. Görsel: `node tools/preview/render-plan-r23.mjs` (yazılımsal üstten çizim).
   **Bu bir oyun içi ekran görüntüsü değildir** (bkz. §7).

---

## 2. P0 bulgu — 1. kat koridoru yatay değil, dikey

### Tespit

Kullanıcının onayladığı plan (yükleme: `image-7.png`) iki sıra odalı, arada
**doğu-batı (yatay)** koridorlu bir kat gösteriyor. Koddaki 1. kat
(`src/data/building.js` → `LEVEL1`, `L1_LEFT_BANDS` / `LEVEL1_RIGHT_BANDS`) ise
koridoru **kuzey-güney (dikey)** kuruyor: `level-1-corridor` hücresi
`x ∈ [−1.15, 1.15]`, `z ∈ [−9.2, 14.0]`.

Bu, r23 belgesinde bilinçli bir sapma olarak yazılmıştı ("referans 90°
döndürülerek gövdeye yerleştirildi"). **Kullanıcı bu kararı reddetti**; karar
`docs/r23-kat1-referans-plani.md` içinden kaldırıldı ve yerine bu bölüm kondu.

### Neden "sadece döndürme" değil — ölçülü kanıt

Bina gövdesi bugün **14.8 m (doğu-batı) × 23.2 m (kuzey-güney)**. Koridoru yatay
yapmak iki sıra odalı bir kat demek: koridor 2.30 m, iki sıra → her sıra
`(14.8 − 2.30) / 2 = 6.25 m` derinlik. Bu, bugünkü oda derinliğiyle aynı; yani
**derinlik sorun değil**. Sorun **cephe uzunluğu**:

| Sıra | Program | Gereken cephe |
|---|---|---|
| Kuzey | 3 × ıslak hacim bloğu (3 duş + 3 alaturka + 3 lavabo + geçiş şeridi) | 3 × 3.6 m = **10.8 m** |
| Kuzey | Merdiven çekirdeği (16 rıht, iki kol) | **4.8 m** |
| Kuzey | 106 · 105 · 104 · 107 | 4 × 3.3 m = **13.2 m** |
| | **Toplam** | **≈ 28.8 m** (duvar paylarıyla ≈ 29.5 m) |
| Güney | Tenis · Öğretmen · 101 · 102 · 103 · Mescit | ≈ 27–29 m |

Bugünkü gövde 23.2 m. Kullanıcının sırası (üç ıslak hacim **aynı programla**,
merdivenin iki yanında iki blok + güney ucunda bir blok, hepsi kuzey sırasında)
23.2 m'ye **sığmıyor**; en az **≈ 29.5 m** cephe gerekiyor. Bu yüzden onaylı plan
"katı 90° çevir" ile elde edilemez: **bina gövdesi doğu-batı yönünde ~6 m
büyümeli**, bu da site sınırı, giriş aksı, bodrum, merdiven çekirdeği, çatı,
cephe pencereleri, NPC rotaları ve oturma noktalarının birlikte değişmesi demek.

### Neden bu turda yapılmadı (dürüst gerekçe)

- Tek bir dosyada biten bir değişiklik değil: `building.js` (4 kat), `plan.js`
  (merdiven eksen parametresi), `furniture-layout.js` (~1400 satır; tüm oda
  yerleşimleri "kapı duvarı = doğu/batı" varsayımına bağlı), `furniture.js`,
  `architecture.js` (cephe/çatı), `npc-rota.js` + `room-seats.js` (üretilen
  koordinatlar), `npc-spec.js`, HUD haritası ve ~10 test dosyası.
- Yarım bırakılmış bir gövde = NPC'lerin duvardan geçmesi, kapıların yanlış
  duvarda kalması, kayıtların geçersizleşmesi. Kullanıcının açık kuralı: iş yarım
  bırakılmaz, testler yeşil kalır.

**Karar:** P0 ayrı bir iş paketi olarak sıradadır; bu turda onun *önkoşulu olmayan*
maddeler kapatıldı (aşağıdaki §3). P0 için uygulama sırası §5'te.

---

## 3. Bu turda kodda düzeltilenler

### 3.1 Islak hacim programı — üç blok aynı düzen (3 + 3 + 3)

Önce: `l1-wet-a` **4 kabin + 0 duş**, `l1-wet-b`/`l1-wet-c` **0 kabin + 4 duş**
(`furniture-layout.js`, `variant = 'toilets' | 'showers'`). Üç blok farklı programdaydı.

Şimdi (`layoutWetBlock`, tek program, `WET_PROGRAM` sabiti):

- kuzeyde **3 duş kabini** (cam kapı geçiş şeridine bakar),
- güneyde **3 kabin içinde 3 alaturka tuvalet**,
- dış cephe duvarında **3 lavabo + 3 ayna**,
- ortada **kesintisiz geçiş şeridi**; kapı doğrudan bu şeride bakar,
- çöp ve kağıt havlu şeridin dışında (kapı yayı ve armatür çakışması yok).

Kapı kotları programa hizalandı (`building.js`): A `0.453`, B `0.458`, C `0.472`,
2. kat `0.456`. Mobilya yerleşimi **0 uyarı** veriyor (`FURNITURE_OVERLAP` /
`FURNITURE_IN_DOOR_SWING` yok).

### 3.2 Klozet kaldırıldı — gerçek alaturka tekne

`furniture.js`: `toilet` (batı tipi klozet: kase + rezervuar + oturak) **silindi**;
yerine yeni `squatToilet` üreteci geldi: zemine gömülü seramik tekne, çevre
çerçevesi, iki yanda ayak basma kaburgası, alçak arka yükselti, arka duvarda sifon
borusu + vana. Oturak, kapak ve rezervuar kutusu **yok** — model adı
değiştirilmedi, geometri gerçekten değişti.

Denetim: `buildFurnitureItem()` çıktısında seramik gövde en fazla 0.21 m yüksek,
en yüksek parça sifon borusu (0.65 m), klozet kapağı benzeri geniş yatay plaka yok
(`tests/unit/r25-rules.test.mjs`). Zemin kat (`g-wc`) ve 2. kat (`l2-wet`) dahil
**dünyada hiçbir yerde** `toilet` türü yok.

### 3.3 Tenis odası — yalnızca masa tenisi masası

`layoutTennis` yeniden yazıldı: çamaşır makinesi ×2 (+1 üstte), kurutmalık,
katlama tezgâhı, paspas lavabosu, bank, çöp, top sepeti, raketlik ve duvar saati
kaldırıldı. Odada **tek eşya**: 2.74 × 1.52 m masa tenisi masası. Masa, 1.5 m'lik
çift kapının yayını kapatmasın diye merkezden 0.45 m dış cepheye kaydırıldı.

Yan etki (bilinçli): `l1-tennis` içindeki bank koltuk verisi üretilmiş
`room-seats.js`'ten düştü (61 → **60 nokta**); Bayram'ın "serbest" durağı
`camasir:otur` (bank) yerine masanın başındaki ayakta bekleme noktası oldu
(`tenis:ayak`, `l1-tennis-stand-1`). Oturulacak mobilya olmadığı için "otur"
kotu vermek yalan olurdu.

### 3.4 Doğrulayıcı + testler

- `plan-validation.js`: yeni `checkWetProgram(room, items)` — sayım (3/3/3),
  klozet yasağı, geçiş şeridi genişliği (≥ 0.7 m) ve şeritte zemin eşyası
  olmaması. `validatePlanData` bu denetleyiciyi ıslak hacimler için çağırıyor.
- `WET_FIXTURE_LIMITS.toilet` → `squatToilet`.
- `tests/unit/r25-rules.test.mjs` (7 test): üç blok aynı imza, şerit geometrisi,
  kapının şeride bakması, klozet yasağı + model geometrisi, denetleyicinin
  sapmayı yakalaması, tenis odası içeriği, sabit–kod uyumu.

---

## 4. Denetlendi — zaten doğru olan maddeler (kanıt)

| Madde | Kanıt |
|---|---|
| Kat geçişlerinde **kapı yok** | `p-level-1-stair-head`, `p-level-2-stair-head`, `p-g-hall-stair-*` `type: 'passage'`; `r20-rules.test.mjs` "koridor→merdiven ikinci açıklığı yok" |
| Merdivende **ayakkabılık/raf/bank yok** | `shoeCabinet` üreteci çağrılmıyor; sahanlık odalarında 0 eşya; merdiven hücrelerinde mobilya yok (test) |
| **E** tuşu: önce NPC, sonra kapı; çakışma yok | `main.js:957 interact()` sırası: `npcs.pick` → `doors.pick`; panel açıkken erken çıkış |
| **ESC**: önce diyalog, sonra duraklatma | `main.js:641` — `if (dialogue?.isOpen) return;` + `dialogue.js:122` kendi ESC'si |
| **Fare ilk delta fırlaması** | `input.js onMouseMove`: `skipLookEvents` ilk olay(lar)ı yutuyor |
| **NPC duvardan geçmiyor** | `npc-system.js`: `physics.isFree` + eksen kaydırma + 1.2 s tıkanmada durağı atlama (`blockedSeconds`) |
| **Oda kimlikleri / NPC atamaları** | 102 Ali+Hasan, 101 Ömer+Bayram+Süleyman+Mahir, 103 Sefa+Kemal+Semih+Muhammet Talha, 106 Doğukan+Zekeriya+Efe+Rıfat — `npc-spec.js` değişmedi |
| **107 boş** | `l1-room-107` için mobilya üretilmiyor (0 eşya testi) |
| **Görev/para/envanter/kayıt** | `game-state.js`, `quests.js`, `trade.js` bu turda değişmedi; 480→487 test yeşil |
| **Öğrenci odası standardı** | 4 tek yatak, ranza yok, 2 dolap, 1 masa, 1 çöp; dekor türleri yasaklı (test) |

Bu maddeler "yapıldı" sayılır çünkü kod ve test aynı şeyi söylüyor; görsel
doğrulama (tarayıcı) hâlâ yok — bkz. §7.

---

## 5. P0 uygulama planı (sıradaki iş paketi)

Amaç: onaylı plan — **yatay koridor**, kuzey sırası `WC · Merdiven · WC · 106 ·
105 · 104 · 107 · WC`, güney sırası `Tenis · Öğretmen · 101 · 102 · 103 · Mescit`.

1. **Gövde ölçüsü.** `SITE` yeni ayak izi: doğu-batı ≈ **29.5 m**, kuzey-güney
   **14.8 m** (koridor 2.3 + 2 × 6.25). `docs/architecture-assumptions.md` A-11
   güncellenir (bugün 14.8 × 28.0 yazıyor — yanlış, bkz. §6).
2. **Merdiven ekseni.** `buildStair` koşu eksenini parametre alacak (`axis: 'z' |
   'x'`); çekirdek kuzey sırasında, iki yanında ıslak hacim blokları, kapı yok.
   Çıkışta sağa dönüş doğrudan WC giriş holüne: sahanlık güney kenarı holün
   kuzey duvarıyla birleşir.
3. **Islak hacim yerleşimi (döndürülmüş oda).** Yeni `layoutWetBlock` zaten
   program-tabanlı; döndürülmüş odada şerit kapı duvarına dik olacak: lavabolar
   batı kısa duvarda, duşlar önde (güney), alaturka kabinler arkada (kuzey).
4. **Tuvalet giriş holü.** Koridordan bir parça alınarak gerçek hol: duvar +
   kapı açıklığı + collider; mevcut iç kapı korunur, ikinci kapı eklenmez.
5. **Mescit.** 103'ten kontrollü alan (103 ≥ 3.1 m cephe, 4 yatak sığar), mescit
   kapısı 107 kapısıyla aynı aksa gelir, yeşil halı korunur.
6. **Oda yerleşimleri.** `furniture-layout.js`'te `isWest` tabanlı tüm yardımcılar
   "kapı duvarı / dış duvar / yan duvarlar" eksen bağımsız hâle getirilir.
7. **Veri katmanı.** `npc-rota.js` koordinatları, `room-seats.js` (üreteç),
   `npc-spec.js` rotaları yeniden üretilir; NPC'lerin kapı önünde takılmadığı
   `npc-seating` + `npc-movement` testleriyle doğrulanır.
8. **Testler.** Bant sırası testleri yeni sıraya göre yazılır; alan eşitliği
   (18–20 m²) ve "oda başına 4 yatak" iddiaları korunur.
9. **Kanıt.** `render-plan-r23.mjs` yeni kat için çalıştırılır; gerçek tarayıcı
   görüntüsü alınamıyorsa bu açıkça yazılır (§7).

Risk: yüksek (tek commit'te tüm katlar + NPC verisi). Bu yüzden paket, kendi
testleriyle birlikte tek turda ve yeşil kapanacak şekilde planlandı.

---

## 6. Ölçü çelişkileri (uydurulmadı, işaretlendi)

| Yer | Yazılan | Kodda ölçülen | Karar |
|---|---|---|---|
| `docs/architecture-assumptions.md` A-11 | 14.8 × 28.0 m | gövde 14.8 × 23.2 m; giriş holüyle 14.8 × 24.6 m; site (merdiven uçları dahil) x −7.4…7.4, z −14.0…15.4 = **14.8 × 29.4 m** | A-11 **hatalı**; 28.0 hiçbir ölçümle uyuşmuyor. Bu turda "ölçüldü: 23.2 (gövde) / 24.6 (giriş dahil) / 29.4 (site)" olarak düzeltildi ve `provisional` işaretlendi |
| `docs/r23-kat1-referans-plani.md` §2 | "bina 14.8 × 23.2, gövde sabit" | doğru | korunur, ama **döndürme kararı kaldırıldı** |
| Kullanıcı planı | koridor yatay | kodda dikey | açık — P0 (§2, §5) |

A-11 satırındaki 28.0 değerinin nereden geldiği belgelenmemiş; tahmin
yürütülmedi, "kaynaksız" olarak işaretlendi.

---

## 7. Yapılmayanlar / açık işler

0. **Koridorun bitiş kapısı (r26/r27'de kapandı)** — koridorlar artık bitiş
   duvarındaki ortalanmış kapıyla bitiyor; 1. katta kapının arkası **Tuvalet
   Holü** (r27), 2. katta depo. Ayrıntı: `docs/r27-referans-plan-kat1.md`.
1. **Yatay koridor (P0)** — §2, §5. En büyük ve tek mimari açık.
2. **Tuvalet giriş holü** — P0 ile birlikte anlamlı; bugün 1. katta hol yok,
   blok kapıları doğrudan koridora açılıyor.
3. **Mescit genişletmesi + kapı hizası** — 103'ten alan almak P0'ın bant
   düzenine bağlı; bugün mescit 2.95 m derinlikte, kapısı 107'nin karşısında
   değil.
4. **Tenis kapısının merdivenin tam karşısına alınması** — P0 ile birlikte.
5. **NPC yeniden dağıtımı** — P0 sonrası; bugünkü rota dikey koridora göre.
6. **Playwright / tarayıcı testleri** — bu ortamda Chromium yok, npm kayıt
   defterine erişim sınırlı; `package.json`'da Playwright bağımlılığı **yok**.
   Uydurma "tarayıcı testi geçti" raporu yazılmadı. BKZ. `docs/known-gaps.md` TD-02.
7. **Gerçek oyun içi ekran görüntüleri (A–J)** — GPU/WebGL bu ortamda yok.
   Üretilen görseller yazılımsal rasterizer çıktısıdır ve **yerleşim kanıtı**
   olarak sunulur; oyun ekran görüntüsü diye etiketlenmez.
8. **Görsel doğrulama** — klozet/duş/tenis değişikliklerinin gözle onayı
   yapılmadı; ölçü ve sayım testleriyle doğrulandı.

---

## 8. Bu turun kanıtı

| Komut | Sonuç |
|---|---|
| `npm test` | **487 test / 0 hata** |
| `npm run smoke` | statik kontrol (aşağıda) |
| `node tools/data/build-room-seats.mjs --check` | güncel — **60 nokta** |
| `npm run build` | `yurt-2026-12-31-r25` |
| `npm run verify` | geçti |
| `node tools/preview/render-plan-r23.mjs` | `docs/onizleme/kat1-plan-r23.png` — 16 oda · 120 mobilya; üç ıslak hacimde 3 duş + 3 kabin + 3 lavabo, teniste tek masa |

Görsel not: plan çiziminde ıslak hacim bloklarında üst sıra duşlar, alt sıra
kabinler (içinde alaturka tekne), dış duvarda lavabo sırası görünür; tenis
odasında tek masa vardır.
