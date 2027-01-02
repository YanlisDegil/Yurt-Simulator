# Mimari varsayımlar

Bu belge, **doğrulanmamış** ölçü ve işlevleri listeler. Bunlar gerçek binanın kesin ölçüsü
olarak değerlendirilmemelidir. Kodda `provisional: true` veya yorum satırıyla işaretlidir.

## Sabit kabuller (kodda tek kaynak: `src/config.js`)

| Kimlik | Varsayım | Değer | Nerede | Nasıl doğrulanır |
|---|---|---|---|---|
| A-01 | Kat yüksekliği (bitmiş zemin kotları arası) | 3.20 m | `BUILDING.floorHeight` | Yerinde ölçüm / mimari kesit |
| A-02 | Döşeme kalınlığı | 0.22 m | `BUILDING.slabThickness` | Mimari detay |
| A-03 | İç duvar kalınlığı | 0.12 m | `BUILDING.wallThickness.interior` | Yerinde ölçüm |
| A-04 | Dış duvar kalınlığı | 0.32 m | `BUILDING.wallThickness.exterior` | Yerinde ölçüm |
| A-05 | Koridor genişliği | 2.30 m | `BUILDING.corridorWidth` | Kullanıcı tarifi + ölçüm |
| A-06 | Tek kapı genişliği / yüksekliği | 0.95 / 2.10 m | `BUILDING.doorWidth`, `doorHeight` | Yerinde ölçüm |
| A-07 | Çift kapı (yemekhane) | 1.70 m | `BUILDING.doubleDoorWidth` | Yerinde ölçüm |
| A-08 | Pencere: eşik / yükseklik / genişlik | 0.95 / 1.50 / 1.60 m | `BUILDING.window` | Cephe fotoğrafı + ölçüm |
| A-09 | Merdiven: 16 rıht × 0.20 m, basamak 0.28 m, kol genişliği 2.2 m | türetilmiş | `BUILDING.stair`, `plan.js` | Merdiven ölçümü |
| A-10 | Sahanlık derinliği / sahanlık öncesi düz şerit | 1.20 / 1.00 m | `BUILDING.stair` | Yerinde ölçüm |
| A-11 | Bina ayak izi (**r25'te ölçüldü**) | gövde 14.8 × 23.2 m; giriş holü dahil 14.8 × 24.6 m; site (merdiven uçları dahil) 14.8 × 29.4 m | `data/building.js` `SITE` | Kod ölçümü — **provisional**; eski "28.0" değeri kaynaksızdı ve hiçbir ölçümle uyuşmuyor |
| A-12 | Göz yüksekliği / oyuncu boyu / yarıçap | 1.62 / 1.76 / 0.28 m | `CAMERA`, `PLAYER` | Ürün kararı |

## İşlev ve yerleşim varsayımları

| Kimlik | Varsayım | Durum |
|---|---|---|
| B-01 | Uzun, dar giriş koridoru; yemekhane sağda, tuvalet/lavabo ve müdür/personel solda | Kullanıcı tarifine dayalı, doğrulanmadı |
| B-02 | Bodrumda 4 oda (2 depo, 2 teknik alan) + merdiven | **Geçici** — işlevler doğrulanmadı |
| B-03 | Üst katlarda 10 (1. kat) ve 8 (2. kat) yatakhane odası, numaralar 101–110 / 201–206 | **Geçici** |
| B-04 | Tek ana merdiven kuyusu (kuzey blok) + bodrum merdiveni | **Geçici** |
| B-05 | 2. katta banyo + etüt salonu | **Geçici** |
| B-06 | Oda kapıları **içeri** (odaya) açılır — gerçek yurttaki gibi; kanat koridoru daraltmaz | Kullanıcı tarifi; yangın yönetmeliği için yerinde doğrulanmalı |
| B-07 | Mobilya ölçüleri (ranza 2.00 × 1.08 m, masa 1.20–1.70 m vb.) | Tipik ölçüler; envanterle doğrulanmalı |

## Neden önemli

- **A-05** koridor genişliği, iki kişinin yan yana geçişini ve kapı açılma payını belirler.
- **A-09/A-10** merdiven rıht/basamak değerleri güvenlik ve erişilebilirlik açısından kritiktir.
- **B-02/B-03** oda sayısı ve işlevi doğrudan HUD etiketlerini ve mobilya yerleşimini etkiler.
- **B-06** içe açılma mobilya yerleşimini belirler: kapının süpürme yayı (kanat genişliği +
  0.35 m, en az 1.15 m) oda içinde boş bırakılır. `swing: 'b'` kapının `b` hücresine,
  yani odaya doğru açıldığını söyler; `door.swingNormal` bu yönü taşır, kaplama (kanat)
  ve collider aynı normalden türetilir. Islak hacim kapıları da içeri açılır.

## Doğrulama yöntemi (öneri)

1. Kullanıcıdan kat planı (ölçekli) veya 3–4 adet ölçülü fotoğraf alınır.
2. `src/data/building.js` içindeki hücre ölçüleri güncellenir; `src/config.js` sabitleri güncellenir.
3. `npm test` çalıştırılır: `tests/unit/plan.test.mjs` alan/kot/merdiven tutarlılığını,
   `tests/integration/world.test.mjs` mobilya yerleşimini (0 uyarı) doğrular.
4. `provisional` işaretleri kaldırılır ve bu belgedeki satır "doğrulandı" olarak işaretlenir.

## Karar kaydı — kat sayısı ve "3. Kat" ifadesi (ALAN 04)

- **Karar:** Ana seviye sayısı **dört**tür: `basement`, `ground`, `level-1`, `level-2`
  (kotlar −3.2 / 0 / 3.2 / 6.4 m). Tek kaynak `src/data/floors.js` (`FLOOR_CONTRACT`).
- **Belirsizlik:** Kullanıcı bir noktada "3. Kat" ifadesini kullandı. Bu, beşinci bir tam
  kat olarak yorumlanmadı; 12. sınıf alanı `grade-12-wing` alt bölgesi olarak 2. kata
  bağlandı. `raisesFloorCount: false`.
- **Neden:** Beşinci kat eklemek merdiven kuyusu, döşeme deliği, yangın kaçışı ve kot
  zincirini değiştirir; doğrulanmamış bir sözlü ifade için bu yapısal risk alınmaz.
- **Doğrulama:** `tests/unit/floor-contract.test.mjs` — dört kat, sözleşme etiketleri,
  haritada yalnız dört düğme, aynı X/Z'de kat ayrımı, alt bölgenin kat sayısını
  artırmadığı.
- **Geri alma:** Kullanıcı "3. Kat" için gerçek plan verirse `floors.js`'e beşinci kayıt
  eklenir; `validateFloors` ve harita düğmeleri otomatik güncellenir, ancak merdiven ve
  döşeme deliği ayrıca ölçülmelidir.

## Dolaşım omurgası denetimi (ALAN 05)

**Bulgu (P0, düzeltildi):** `src/world/plan.js` duvarları, hücre sınırı çizgilerini
tarayarak üretiyordu. Bir çizginin iki yanındaki *doluluk sayısı* 2 ise duvar
ekleniyordu; ancak bu iki taraf **aynı hücre** olabilir. Koridor tek hücre olduğu için
her oda bölme çizgisi (z = −1.84 / 2.12 / 6.08 / 10.04) koridorun içinden geçen tam
genişlikte (14.8 m) bir duvar üretiyordu. Sonuç: 1. ve 2. katta koridor her ~4 metrede
kapanıyor, güneydeki odalara yürüyerek geçilemiyordu.

**Düzeltme:** duvar yalnızca iki **farklı** hücre arasında üretilir
(`a.id !== b.id`); aynı hücrenin iki yanı duvar üretmez. Dış duvar kuralı, bir tarafta
hücre olmaması olarak korunur.

**Etki:**
- Duvar parçası sayısı 64 → 71 (koridor üstünden geçen birleşik koşular, iki ayrı oda
  duvarına bölündü; koridorda duvar kalmadı).
- Süpürgelik 305 parça sabit; z-fighting 0 çift.
- Dört katta da giriş/merdiven portalından **bütün kapılara** yürüyüş var.

**Kanıt:** `tests/unit/circulation.test.mjs` (9 test) — yürünebilirlik ızgarası
(`src/world/circulation.js`), 0.2 m hücre, 0.28 m oyuncu payı, duvar kalınlığı bandı,
kapı açıklıklarında kesme; "hiçbir duvar aynı hücrenin iki yanını kapatmaz" ve
"girişten her kata ve her kapıya kesintisiz yürüyüş var" testleri.

## Bodrum, yemekhane ve ofis içerik kararları (ALAN 06–09)

| Karar | Gerekçe | Kanıt |
|---|---|---|
| Bodrumda **oda/bölme uydurulmaz**: hol + kısa koridor + bölünmemiş tek açık alan (`b-open`, etiket `BODRUM`) | Kullanıcı kuralı: yalnız mimari bağlantı ve temel geometri; "depo/kazan/sığınak" gibi işlev iddiası yanlış bilgi olurdu | `tests/unit/basement.test.mjs` |
| Bodrum eşyası yalnız nötr güvenlik/oturma donanımı (bank, yangın söndürücü) | Su deposu, örtülü eşya ve raf dizisi işlev iddiası taşıyordu | aynı test: `bodrum eşyaları nötr` |
| Bodrum ışığı üst katların ~%55'i, menzili %15 daha uzun | Kısıtlı ama oynanabilir; tek noktada karanlık kalmaz | `FLOOR_LIGHT_PROFILE` + test |
| Bodrum yön levhaları: `MERDİVEN ↑` (3 adet) | Karanlıkta okunabilir yön; levhalar ışıksız materyal | `buildWayfindingSigns` + test |
| Yemekhane: 8 masa, 48 sandalye, 16 sofra donanımı, servis bankosu, tepsi kızağı, sebil, çöp kutusu | ALAN 08 yoğunluk hedefi | `tests/unit/ground-floor.test.mjs` |
| Sefa durağı (5.95, −4.92) servis tarafına taşındı | Önceki durak (5.6, 1.6) **bir masanın içine** düşüyordu; NPC masanın içinde duruyordu | aynı test: `Sefa masanın içinde duruyor` |
| Müdür odası: masa, 3 sandalye, evrak rafı, dolap, isimlik, duvar saati; personel odası: 3 masa, dolap, askılık, duvar saati | İki oda ayrı kimlik taşımalı | aynı test: `09 — …` |
| Girişte `YEMEKHANE →` ve `← YÖNETİM` levhaları | Sağ/sol okunabilirliği metinle desteklenir | `07 — girişte yön levhaları` |

## Üst kat düzeni (ALAN 10–16)

### 1. kat — gerçek program (TAMAM)

Gerçek yurt planı netleşti: 1. kat odaları **101–107** arasındadır, sol tarafta
108 yoktur (o alanı etüt salonu kaplar). Harf etiketleri (`Oda A … Oda J`)
kaldırıldı. Bant tablosu ve derinlik kararı `docs/building-program.md` içindedir.

| Blok | Sıra (merdivenden güneye) | Kimlik |
|---|---|---|
| Sağ (batı) | Ortak banyo → tenis → öğretmen odası → 101 → 102 → 103 → 104 → 105 | `l1-wet`, `l1-tennis`, `l1-teacher`, `l1-room-101…105` |
| Sol (doğu) | Etüt salonu → 106 → 107 | `l1-study`, `l1-room-106`, `l1-room-107` |

- Oyuncunun odası ve doğuş noktası 1. kata taşındı:
  `SPAWN = level-1 / l1-room-102 / [−4.7, 3.2, 6.95]`, kapıya (doğuya) bakar.
- Eski kayıtlar `src/data/room-migration.js` ile göç eder (`LEGACY_ROOM_MAP`,
  28 eşleme: 101–110 numaraları ve eski harf kimlikleri yeni kimliklere).
  Bilinmeyen kimlikte oyuncu kat koridoruna düşürülür — oyun kilitlenmez.

### 2. kat — kullanıcı sıralaması (TAMAM, ölçüler geçici)

| Blok | Sıra (merdivenden güneye) | Kimlik |
|---|---|---|
| Sağ (batı) | Ortak banyo → etüt salonu → bir oda | `l2-wet`, `l2-study`, `l2-room-101` |
| Sol (doğu) | 12. sınıf bölümü (tek oda) | `l2-g12` |

- Banyo düzeni ve dikey hat 1. katla aynıdır; koridor Z 6.2'de biter, güneyi
  mühürlü (kullanılmayan) alandır.
- Oda numarası verilmedi: `l2-room-101` numarasız (`label: null`, `provisional`).
- 12. sınıf alanı hâlâ `grade-12-wing` alt bölgesidir (haritada "12. Sınıf
  Bölümü (geçici konum)" etiketi, kesikli çerçeve); **beşinci kat yoktur**.

### Ölçü durumu

Oda bandı genişlikleri 14.8 × 28 m blokout varsayımından türetilmiştir; kapı
konumları, kanat sınırları ve tenis odası ölçüleri **geçici**dir.

## Fizik ve yerleşim kararları (ALAN 21–22)

- **Merkezi parametreler:** kapsül yarıçapı/yüksekliği, göz kotu, basamak yüksekliği ve
  yerçekimi `src/config.js` içindeki `PLAYER` üzerinden sürülür; başka dosyada sabit
  değer tutulmaz.
- **Güvenli düşme kurtarma:** `src/physics/safety.js` dünya dışına düşen oyuncuyu son
  güvenli noktaya, orası kapalıysa çevredeki en yakın uygun noktaya taşır. Bozuk save
  veya eksik döşeme oyuncuyu kilitlemez.
- **NPC itmez:** NPC'ler için statik collider üretilmez; oyuncu NPC gövdesine takılmaz
  ama NPC de oyuncuyu sertçe itmez (test: `npc` etiketli collider yok).
- **Mobilya çarpışması:** tür başına tek AABB kullanılır (döndürülmüş ayak izinin çevrel
  kutusu). Parça bazlı çarpışma denenmedi çünkü bacak aralarını açmak görünmez duvar
  hissini artırıyordu; ayak izinden büyük collider üretilmediği testle doğrulanır.
- **Dolaşım:** her odada kapıdan yatak/masa/etüt masasına ızgara BFS ile rota aranır;
  rota yoksa yerleşim reddedilir. Bu test iki gerçek hatayı yakaladı: öğretmen odasında
  masa kapının önündeydi ve etüt salonunda iki masa bloğu birleşip salonu ikiye bölüyordu.

## 2. kat son yerleşim (kullanıcı tarifi, ALAN 10–22 revizyonu)

- Merdiven **koridorun kuzey başında**; koridor tek ve ince (2.3 m).
- **Merdivenin hemen sağı: banyo bloğu** (`l2-wet`, kapı etiketi BANYO). Tek kapının
  arkasında duşlar, WC kabinleri, lavabo+ayna ve paspas musluğu birlikte. Kapı önü aksi boş.
- **Sağ sıra:** BANYO → TENİS → ÖĞRETMEN → 101 → 102 (102 oyuncunun odası).
- **Sol sıra:** ETÜT (merdivenden çıkınca ilk sol oda) → 12-A → 12-B → 12-C.
- Oda sayısı: **1. kat 10, 2. kat 5** (tuvaletler hariç). Beşinci kat yok.
- Dar odalarda mobilya aralıkları oda derinliğinden hesaplanır; masa/ranza/yastık sabit
  koordinat kullanmaz. Kapı önünde mobilya bulunmaz.

## PBR malzeme kataloğu (ALAN 27)

Malzemelerin renk / pürüzlülük / metaliklik / saydamlık / kaplama ve çift yüz kararları
`src/render/material-catalog.js` içinde tek yerde tutulur; `src/render/materials.js` bu
tabloyu uygular. Dokular prosedürel üretilir (harici dosya yok), kalite profili çözünürlüğü
128²–512² arasında değiştirir.

- Pencere camı iki yüzlü (içeriden ve dışarıdan görünür), mobilya camı tek yüzlü.
- Değerler **sanat yönetimi kararıdır**, fotogrametriyle ölçülmedi → provisional.
- Katalogda eksik/geçersiz değer oyunu çökertmez; tek uyarı bırakır ve malzeme
  varsayılanıyla çalışmaya devam eder.
