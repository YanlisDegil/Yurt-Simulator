# Bilinen boşluklar ve teknik borç

Her madde şu alanları taşır: **kimlik, etkilenen kat/oda/modül, risk, neden şimdi
kapatılamıyor, geçici çözüm, gereken veri, sahip/sonraki adım, kapatma testi.**

---

## TD-01 — Kapı ile duvar nişi (reveal) çakışması test edilmiyor

- **Etki:** Tüm katlar, tüm kapılar; `src/interaction/doors.js`, `src/world/plan.js`
- **Risk:** Kanat duvar kalınlığı içinde dönerken nişe sürtünebilir; görsel/çarpışma uyuşmazlığı.
- **Neden şimdi kapatılamıyor:** Kanat kalınlığı (0.046 m) ve duvar kalınlığı (0.12 m) için
  gerçek menteşe ekseni ölçümü yok; varsayımla test yazmak yanlış güvence verir.
- **Geçici çözüm:** Kanat açısı 93.6° ile sınırlı; kanat, kapı açıklığından 0.03 m içeride.
- **Gereken veri:** Kapı detay kesiti (menteşe konumu, niş derinliği).
- **Sahip / sonraki adım:** Mimari doğrulama sonrası `door-geometry.js`'e niş testi.
- **Kapatma testi:** `tests/unit/door-geometry.test.mjs` içinde "kanat duvar nişine girmez".

## TD-02 — Tarayıcı içi otomatik test yok

- **Etki:** Tüm uygulama; `tests/`
- **Risk:** Görsel/etkileşim hataları CI'da yakalanmaz (YS-04-06).
- **Neden şimdi kapatılamıyor:** Geliştirme ortamında tarayıcı/Playwright yok, indirilemiyor.
- **Geçici çözüm:** Statik sözleşme kontrolleri + birim/entegrasyon testleri + manuel liste
  (`docs/testing.md` M-01…M-09).
- **Gereken veri:** CI ortamında Chromium çalıştırma izni.
- **Sahip / sonraki adım:** `verify` işine Playwright adımı; ilk testler BOOT-001 ve MOB-001.
- **Kapatma testi:** `tests/e2e/boot.spec.mjs`, `tests/e2e/mobile-input.spec.mjs`.

## TD-03 — Ölçüler blokout

- **Etki:** Tüm katlar; `src/config.js`, `src/data/building.js`
- **Risk:** Oda sayısı/alanı ve merdiven oranları gerçek binadan sapabilir (YS-04-08).
- **Neden şimdi kapatılamıyor:** Kullanıcıdan ölçülü plan/fotoğraf gelmedi.
- **Geçici çözüm:** Tüm varsayımlar `provisional` işaretli ve tek dosyada toplandı.
- **Gereken veri:** Ölçekli kat planı veya 3–4 ölçülü fotoğraf.
- **Sahip / sonraki adım:** Veri gelince `building.js` hücre ölçüleri + `config.js` sabitleri.
- **Kapatma testi:** `plan.test.mjs` alan/kot testleri güncel değerlerle; `provisional` kaldırılır.

## TD-04 — GLB varlık hattı bağlı değil (Tur C'de KISMEN, r16'da KAPANDI)

- **Etki:** Dekor katmanı (P3); `src/render/`, `public/models/`
- **Risk:** Model çeşitliliği prosedürel mobilyayla sınırlı; dosyalar atıl duruyor (YS-04-07).
- **Durum (Tur C):** Kit hattı bağlandı — 10 nesne (`chair`, `desk`, `bunk`, `wardrobe`,
  `table`, `bookshelf`, `bin`, `plant`, `bench`, `waterDispenser`) artık GLB olarak
  üretiliyor, doğrulanıyor ve sahnede instancing ile çiziliyor
  (`docs/asset-pipeline.md`, `tests/unit/kit-glb.test.mjs`). 253 yerleşim kit hattında.
- **Durum (r16):** CC0 modelleri çalışma zamanında yükleniyor
  (`src/render/assets.js`: manifest + `GLTFLoader` + materyal normalizasyonu +
  yerleşim çerçevesine pişirme + instancing). Kapı, pencere, ayna ve lavabo
  yerleşimleri artık GLB'den çiziliyor; dosya yoksa prosedürel yedek devrede.
  Ayrıntı: `docs/asset-pipeline.md` §6d.
- **Kalan (dürüst):** `Bed_Bunk` oda kuralı (tek kişilik yataklar) yüzünden
  kullanılmıyor; `Couch_Medium1` için yerleşimde koltuk yok. Ölçekler mevcut
  yerleşim ölçülerine **sığdırılıyor**, bu yüzden lavaboda en-boy oranı ~1.4×
  bozuluyor. Tarayıcı/GPU doğrulaması yok: görseller GPU'suz rasterizer ile
  üretildi (`tools/preview/render-scene.mjs`, `docs/onizleme/varlik-r16-degisim.png`).
- **Geçici çözüm:** Kit hattı + prosedürel mobilya (P1) tam kapsamlı; lisans korunuyor.
- **Gereken veri:** Hangi modelin hangi mobilyayı değiştireceği kararı + tarayıcı doğrulaması.
- **Sahip / sonraki adım:** `src/render/assets.js` (manifest + refcount + lazy load) ve
  ölçek tablosu `docs/asset-licenses.md`.
- **Kapatma testi:** `tests/integration/assets.test.mjs` (manifest bütünlüğü) + M-10 görsel.

## TD-05 — Mobilya çarpışması tek AABB

- **Etki:** Tüm odalar; `src/world/assemble.js` (`itemBounds`)
- **Risk:** L biçimli/ayaklı mobilyada görünmez boşluk veya fazla blokaj.
- **Neden şimdi kapatılamıyor:** Parça başına çarpışma maliyeti ölçülmedi; erken optimizasyon.
- **Geçici çözüm:** Ayak izi (footprint) kutusu; oturma yüksekliği altındaki parçalar yok sayılır.
- **Gereken veri:** Profil ölçümü (çarpışma sorgu süresi).
- **Sahip / sonraki adım:** Yalnızca gerekli türler için çok kutulu çarpışma (`bunk`, `desk`).
- **Kapatma testi:** `world.test.mjs` içinde tür bazlı kutu sayısı + fizik regresyonu.

## TD-06 — Gölge haritası her karede güncelleniyor

- **Etki:** Performans; `src/render/createRenderer.js`
- **Risk:** Mobilde gereksiz GPU yükü (statik dünya).
- **Neden şimdi kapatılamıyor:** Kapı kanatları gölge düşürüyor; tamamen statik yapılamaz.
- **Geçici çözüm:** Yalnızca güneş ışığı gölge düşürüyor; nokta ışıkları gölgesiz.
- **Gereken veri:** Gerçek cihaz ölçümü (kare süresi).
- **Sahip / sonraki adım:** `shadowMap.autoUpdate = false` + kapı açılınca tek kare güncelleme.
- **Kapatma testi:** PERF-003 baseline'da kare süresi hedefi.

## TD-07 — Ölçüm kayıtları dosyada tutulmuyor

- **Etki:** Dokümantasyon; `docs/`
- **Risk:** Doğrulanmış ve geçici ölçüler karışabilir.
- **Neden şimdi kapatılamıyor:** Ölçüm verisi henüz yok.
- **Geçici çözüm:** `docs/architecture-assumptions.md` tablosu.
- **Gereken veri:** Ölçüm şemasına uygun kayıtlar (`docs/data-model.md` §5).
- **Sahip / sonraki adım:** `docs/measurements.json` + şema doğrulama testi.
- **Kapatma testi:** `tests/unit/measurements.test.mjs`.

## TD-08 — Kapı yayı bölgesi mobilya için yaklaşık

- **Etki:** Kapı çevresindeki mobilya; `src/world/furniture-layout.js`
- **Risk:** Kanat yayı yerine eksen hizalı bölge kullanılıyor; köşe kapılarda fazla temizlik.
- **Neden şimdi kapatılamıyor:** Daha kesin yay testi, yerleşimde gereksiz ret üretebilir;
  gerçek mobilya listesi yok.
- **Geçici çözüm:** 1.55 m derinlik + kapı genişliği/2 + 0.35 m yarım açıklık.
- **Gereken veri:** Oda bazlı mobilya envanteri.
- **Sahip / sonraki adım:** `door-geometry.js` yay testini yerleşim doğrulamasına bağla.
- **Kapatma testi:** `furniture` yerleşim testinde yay kesişimi.

## TD-09 — NPC'lerde iskelet/skinning yok

- **Etki:** Üç NPC; `src/world/npc-geometry.js`, `src/render/npc-render.js`
- **Risk:** Elle tutma (çay bardağı) ve parmak animasyonu ifade edilemiyor (oturma/yatma
  pozu r22'de eklendi);
  yürüyüş, segment mesh'lerinin döndürülmesiyle taklit ediliyor. Kol uzuvları gövdeye
  sabit açıyla bağlı olduğu için hızlı dönüşlerde hafif "robotik" görünüm olabilir.
- **Neden şimdi kapatılamıyor:** Sandbox'ta Blender yok; elle kemik/klip üretmek
  doğrulanamaz (bkz. TD-02, tarayıcı testi yok).
- **Geçici çözüm:** 14 segmentlik hiyerarşi + iki kemikli IK (bacak/kol) + sinüzoidal
  salınım; kafa 24 blendshape ile ifade edilir. **r22:** `sit` ve `lie` kotları
  eklendi — kalça koltuk/yatak yüksekliğine iner, uyluk-baldır kırılır, yatakta
  pelvis −90° döner (ayrıntı: `docs/r22-dagilim-ve-tezgah.md`). GLB'ler morph target
  taşır (skin yok).
- **Gereken veri:** Tercihen bir kare emekleme (rig) + idle/walk konuşma klipleri
  veya Blender'lı CI imajı.
- **Sahip / sonraki adım:** `tools/blender/` altına `rig_npc.py`; GLB'ye `skins`
  eklenmesi `validate-npc.mjs` bütçesine girer.
- **Kapatma testi:** `tests/unit/npc-glb.test.mjs` içinde `skins.length === 3` ve
  klip süresi kontrolü; sahnede `SkinnedMesh` sayısı testi.

## TD-10 — NPC mobilya çarpışması ve diyalog cihaz testi

- **Etki:** Üç NPC; `src/game/npc-system.js`, `src/ui/dialogue.js`
- **Risk:** (a) Rota yalnızca koridor/kapı iskeletini kullanır; masa/sandalye
  çevresinden dolanma yok, NPC eşyanın içinden geçebilir. (b) Diyalog panelinin
  dokunmatik davranışı (daktilo süresi, seçenek düğmesi boyutu, klavye açılınca
  panelin kayması) gerçek telefonda denenmedi.
- **Neden şimdi kapatılamıyor:** (a) NPC başına çarpışma sorgusu maliyeti ölçülmedi;
  (b) ortamda tarayıcı/cihaz yok.
- **Geçici çözüm:** **r22:** oturma/yatma noktaları artık elle seçilmiyor —
  `tools/data/build-room-seats.mjs` mobilya yerleşiminden üretiyor, yaklaşma noktası
  `physics.isFree` ile doğrulanıyor ve `tests/unit/npc-seating.test.mjs` her noktayı
  yeniden denetliyor; gövde koltuğa çizim katmanında taşınıyor. Kalan risk: dinamik
  engel kaçınma (yürüyen NPC'nin anlık itmesi) yok. Panel `pointer-events: auto`
  yalnız kartta, arka plan oyunu engellemiyor ve `safe-area-inset-bottom` kullanıyor.
- **Gereken veri:** (a) kare süresi ölçümü, (b) en az bir Android/iOS cihaz testi.
- **Sahip / sonraki adım:** (a) `pick` benzeri ızgara sorgusuyla 0.4 m yarıçap
  itmesi, (b) `docs/testing.md` M-10…M-13'ün gerçek cihazda işaretlenmesi.
- **Kapatma testi:** (a) `npc-system.test.mjs` "NPC mobilya kutusuna girmez",
  (b) M-13 işaretli ekran görüntüsü.

## TD-11 — Görsel düzeltmeler cihazda gözle doğrulanmadı

- **Etki:** Tüm katlar; `src/world/architecture.js`, `src/render/materials.js`, `src/render/scene.js`
- **Risk:** Z-fighting sayısal olarak sıfırlandı (`tests/unit/zfight.test.mjs`), ancak
  GPU'da gerçekten parıldamadığı, gölge akmasının tamamen gittiği ve yeni dokuların
  mobilde 60 FPS koruduğu **ölçülmedi**. Gölge bias değerleri donanıma göre ince ayar
  isteyebilir.
- **Neden şimdi kapatılamıyor:** Geliştirme ortamında tarayıcı/GPU ve cihaz yok;
  ekran görüntüsü alınamıyor.
- **Geçici çözüm:** Yatay yüzler en az 1 mm ayrıldı (`SURFACE_EPS`), kamera `near`
  0.1'e çekildi, gölge kamerası sıkılaştırıldı; malzeme dokuları kalite profiline bağlı.
- **Gereken veri:** Telefon/masaüstü ekran kaydı + FPS ölçümü.
- **Sahip / sonraki adım:** `docs/testing.md` M-14/M-15'in işaretlenmesi; gerekirse
  `sun.shadow.bias` profil başına ayarlanabilir hâle getirilir.
- **Kapatma testi:** M-14/M-15 kaydı + PERF-003 baseline.
- **r18 eki (PBR haritaları):** normal/ORM haritaları sayısal olarak doğrulandı
  (birim normal, +Z, AO oyuk/tepe ilişkisi, dikişsizlik, determinizm) ve GPU'suz
  önizlemede çizildi (`docs/onizleme/pbr-r18-malzemeler.png`), ancak gerçek
  `MeshStandardMaterial` + ACES + gölge altında **gözle** doğrulanmadı. Yansıma
  şiddeti (`envMapIntensity`) ve kabartma şiddeti (`normalScale`) cihazda ince ayar
  isteyebilir.

## TD-12 — HDRI ortam haritası tarayıcıda doğrulanmadı, günün saatine bağlı değil

- **Etki:** Tüm iç mekân aydınlatması/yansımaları; `src/render/environment.js`,
  `src/config.js` (`ENVIRONMENT`), `public/models/hdri/sky.hdr`
- **Risk:** `environmentIntensity = 0.65`, `backgroundIntensity = 0.75`,
  `backgroundBlurriness = 0.35` değerleri **ölçümle** değil, HDRI'nin ışınım
  ölçümü + eski prosedürel değere denklik hesabıyla seçildi. ACES ton eşlemesi ve
  gerçek GPU'da parlaklık/doygunluk **gözle doğrulanmadı** — beyaz duvarlar fazla
  mavi ya da gökyüzü fazla parlak görünebilir.
- **İkinci sınır:** Gökyüzü **statik**. Oyun saati 18:40'ta başlıyor ama dış
  aydınlatma günün saatine göre değişmiyor; `night`/`sunset` HDRI'ları pakette
  mevcut, saat→ortam geçişi (yeniden PMREM + dispose) yapılmadı.
- **Neden şimdi kapatılamıyor:** Geliştirme ortamında tarayıcı/GPU yok; görsel
  kanıt GPU'suz rasterizer ile üretiliyor ve rasterizer PMREM/yansıma çizmiyor
  (`tools/preview/render-scene.mjs --env` yalnız arka plan + yarıküre ışınımı).
- **Geçici çözüm:** Tek HDRI + yedek `RoomEnvironment`; tüm ayarlar
  `src/config.js` içinde tek yerde, profilsiz. `environmentRotation` güneşe göre
  hizalı (0.7°), böylece yansıma/gölge yönü tutarlı.
- **Gereken veri:** Telefon + masaüstü ekran görüntüsü; istenirse `night` HDRI ile
  A/B karşılaştırması.
- **Sahip / sonraki adım:** `ENVIRONMENT.hdri` değerlerinin cihazda ince ayarı;
  `clock.js` saatine bağlı ortam seçimi (`buildEnvironment` zaten parametrik).
- **Kapatma testi:** `tests/unit/environment.test.mjs` yeşil kalırken M-16 ekran
  görüntüsü + FPS kaydı (`docs/testing.md`).

## TD-13 — Işın izlemeli AO ve parçacıklar cihazda görülmedi; AO "göreli" ayarlı

- **Etki:** Tüm sahne parlaklığı (AO, `src/render/ao-bake.js`) ve atmosfer
  (parçacıklar, `src/render/particles.js`); kadraj: tüm iç mekân görünümü
- **Risk 1 — AO şiddeti:** AO, sahne medyanına göre haritalanır (`min 0,50`,
  `max 1,04`, `strength 1,35`). Bu değerler **fiziksel ölçüm değil**, tasarım
  tercihidir: mutlak eşleme tüm binayı eşit kararttığı için göreli hâle getirildi.
  Cihazda fazla "lekeli" ya da fazla düz görünebilir; `AO_DEFAULTS` tek yerden
  ayarlanır.
- **Risk 2 — tarayıcı doğrulaması yok:** AO ve parçacıklar yalnız sayısal testlerle
  (17 test) ve çevrimdışı yol izleyici görüntüsüyle doğrulandı; gerçek
  `InstancedMesh` + `setColorAt` + ACES altında **gözle** görülmedi. Parçacıkların
  ekran boyutu (`PointsMaterial.size`) ve toplamalı karışım yoğunluğu özellikle
  cihazda farklı görünebilir.
- **Risk 3 — fırınlama süresi:** Orta profilde ≈ 300 ms, yüksek ≈ 420 ms (Node).
  Mobilde 2–3× olabilir; yükleme ekranı bunu gizler ama eski cihazda açılış
  süresini uzatır. Profil düşürmek AO'yu tamamen kapatır (düşük = 0 ışın).
- **Risk 4 — parçacık hacimleri:** Toz hacimleri pencere başına 2×2 m, buhar
  0,24 m; yoğunluk/ölçek görsel olarak ince ayar isteyebilir. Kar yalnız avluda.
- **Neden şimdi kapatılamıyor:** Geliştirme ortamında tarayıcı/GPU yok
  (E2E ve ekran görüntüsü altyapısı yok, bkz. TD-11).
- **Geçici çözüm:** Düşük profil her ikisini de kapatır (`AO_SAMPLES.low = 0`,
  parçacık bütçesi 0) → r18 görünümüne birebir dönüş; `hasWebGL2`/çekirdek
  sayısına göre otomatik profil zaten var.
- **Gereken veri:** Telefon + masaüstü ekran görüntüsü (AO açık/kapalı A/B,
  parçacık açık/kapalı), açılış süresi kaydı.
- **Kapatma testi:** `tests/unit/ao-bake.test.mjs` + `tests/unit/particles.test.mjs`
  yeşil kalırken M-17 ekran görüntüsü + `[ao]` konsol satırındaki süre kaydı.

## r20 — mimari + karakter geçişi (Aşama 1) sonrası bilinen açıklar

- **107 odası kasıtlı boştur.** Kullanıcı yerleşimi gereği 107'de kimse kalmaz;
  `tests/unit/npc-placement.test.mjs` bunu kalıcı olarak doğrular. Odayı
  "doldurmak" için NPC eklemeyin.
- **Doğu kanadı numara sırası:** 105 → 106 → 107 güneye doğru gider; bu yüzden
  103'ün TAM karşısı 106'dır, 107 ise 106'nın yanındadır (104'ün karşısı).
  Numaralar keyfî değiştirilmedi; karakter yerleşimi (106 = dört kişi, 107 = boş)
  birebir uygulandı. Doğu kanadının aynalanması istenirse tek satırlık veri
  değişikliğidir (`LEVEL1_RIGHT_BANDS` sırası + `l1-room-10x` kimlikleri + test).
- **Kat bağlantılarında kapı yok.** Merdiven ↔ sahanlık ↔ kat koridoru geçişleri
  `passage` tipindedir (kanat, kasa, etiket yok). Yeni bir "merdiven kapısı"
  eklemek `tests/unit/r20-rules.test.mjs` testini kırar.
- **Merdiven çekirdeğinde zemin eşyası yok.** Duvar üstü güvenlik donanımı
  (yangın tüpü, tahliye levhası) kuralın dışındadır; raf/dolap/sandalye yasak.
- **NPC GLB boyutu 1,2 MB → 6,2 MB.** 16 karakterin her biri kendi gömülü
  256² normal map'ini ve vertex renklerini taşır. Dosyalar `public/models/npc/`
  altında **istek üzerine** yüklenir; ilk sayfa yükünü büyütmez. Çalışma zamanı
  aynı prosedürel geometriyi çizdiği için çizim maliyeti GLB boyutundan
  bağımsızdır. Normali 128²'ye düşürmek dosya başına ≈ 66 KB tasarruf sağlar
  (görsel detay kaybı gözle görülür).
- **2. kat ıslak hacmi (`l2-wet`) hâlâ `provisional`.** Uzun ortak tuvalet düzeni
  1. katta uygulandı; 2. kat aynı düzene geçirilmedi (kullanıcı onayı bekliyor).
- **Gerçek tarayıcı testi yapılmadı.** Geliştirme ortamında tarayıcı/GPU yok
  (TD-11). Doğrulama: 396 birim/entegrasyon testi, 220 statik kontrol, çevrimdışı
  plan denetimi ve canlı önizleme sunucusu. Mobil yatay + masaüstü kontrolü
  kullanıcı tarafında yapılmalı.

## r21 — Aşama 2 uygulama durumu (görev / para / envanter / kayıt)

Uygulanan çekirdek (onaylı tasarım belgesi `docs/hikaye-tasarimi.md`):

- **Ortak durum** (`src/game/state.js`): para, envanter, ilişki (güven/saygı),
  görev kayıtları, bayraklar, olay günlüğü, istatistikler. Para asla negatife
  düşmez; envanter adetleri tutarlı; bilinmeyen eşya eklenmez.
- **Kayıt**: `localStorage` anahtarı `yurt-save`, sürüm 1; bozuk/ileri sürüm
  kaydı reddedilir (oyun yeni durumla açılır, çökmez); gizli modda bellek içi
  yedek depoya düşer.
- **Görev sistemi** (`src/game/quests.js` + `src/data/quests.js`): 27 görev,
  yedi tür (ana/yan/günlük/ticaret/sosyal/komik/gizli), teklif → kabul/red,
  adım takibi, ön koşullar (görev, saat penceresi, güven, para, eşya, bayrak),
  tek seferlik ödüller, günlük tazeleme. Konuşma görev **başlatmaz**.
- **Ticaret** (`src/game/trade.js`): güven/saat/toplu alım ile fiyat, üç hamleli
  pazarlık, alış-satış; para ve envanter gerçekten değişir.
- **Arayüz** (`src/ui/journal.js`, `index.html`, `styles.css`): görev günlüğü
  (Aktif/Teklifler/Bitti/Çanta), teklif paneli (Kabul/Şimdi değil), HUD para +
  aktif görev çipi, dokunmatik "Görevler"/"Çanta" düğmeleri (mobil yatay).
- **Bütünleşme** (`src/app/main.js`): oda ziyareti, kapı/nesne etkileşimi,
  konuşma ve alışveriş olayları görev adımlarını ilerletir; gece yarısı gün
  döner (günlük görevler tazelenir); her değişimde kayıt düşülür.

Henüz yapılmayanlar (bilinçli, sıradaki dilim):

1. ~~**Pazarlık arayüzü** oyunda açılmadı~~ → **r22'de kapandı** (tezgâh paneli,
   `src/ui/shop.js`). Eski not: pazarlık çekirdeği ve testleri hazır,
   diyalogda "pazarlık" seçeneği henüz yok (Sefa ile alışveriş sabit fiyat).
2. **Denetim/final sahnesi** (7.–8. bölüm sonları) ve farklı sonların oynanışı
   yok; görev zinciri g3'e kadar açık, sonlar veri olarak tanımlı değil.
3. **İlişki paneli** yok (güven/saygı yalnız HUD dışı veride ve diyalog
   kilitlerinde kullanılıyor).
4. **Bölüm geçişleri** otomatik değil: görevler ön koşulla açılıyor, anlatı
   sahnesi (cutscene) yok.
5. **Ses/animasyon geri bildirimi** yok: görev tamamlanınca yalnız toast.
6. **Bargaining/AI fiyat dalgalanması** kayıtta tutulmuyor (günlük piyasa
   simülasyonu yok).
7. Gerçek tarayıcı/GPU testi yine yapılamadı (TD-11): arayüz mini DOM
   taklidiyle test edildi, gerçek dokunma/düzen doğrulanmadı.

## r22 — dağılım, oturma/yatma ve tezgâh (uygulama durumu)

Kullanıcı isteği: "pazarlık + Sefa mağaza paneli; herkes kendi odasına veya başka bir
yere gitsin, hepsi aynı anda aynı yere gitmesin; oturma/yatma gelsin; Sefa'nın saçı
hafif uzun olsun; kişilere kıyafet detayları ekle, herkes farklı ve gerçekçi olsun."

Uygulananlar:

- **Kişiye özel rota** (`src/data/npc-rota.js`): faz → yer tarifi (`oda:otur`,
  `etut:3`, `koridor:7`, `camasir:otur`, `sinif:0`, `hoca:otur`). Aynı fazda iki
  kişi aynı koltuğa/pencereye düşmüyor; aynı odada 4'ten fazla kişi yığılmıyor
  (`tests/unit/npc-seating.test.mjs`).
- **Kot sistemi**: `sit` / `lie` / `stand`. Koltuk koordinatları mobilyadan üretilir
  (`tools/data/build-room-seats.mjs` → `src/data/room-seats.js`, 69 nokta); yaklaşma
  noktaları çarpışma dünyasında boş. Simülasyon boş noktada kalır, gövde çizimde
  koltuğa/yatağa taşınır (kayma yok, ışınlanma yok).
- **Görünüm**: 6 saç stili (`medium` eklendi — Sefa), 10 aksesuar (gözlük, saat,
  yaka kartı, sırt çantası, kulaklık, bone, başörtüsü, küpe, bileklik), kol boyu
  (uzun/kısa/sıvalı), 5 yaka, 4 katman (yelek/kardigan/ceket/kazak), 3 desen.
  16 karakterin görünüm imzası tekil (`tests/unit/npc-outfit.test.mjs`).
- **Tezgâh paneli** (`src/ui/shop.js` + `trade.js`): menü, taban fiyat ("pazarlık
  payı"), satış sekmesi, tur tur pazarlık (ısrar / kendi fiyatını söyleme / çekip
  gitme / kabul). Anlaşılan fiyat satın almada kullanılır; güven kalıcı etkilenir.
  Sefa diyaloğuna "Tezgâha bakayım" ve pazarlık düğümü eklendi.
- **Test**: `npc-seating` (8), `npc-outfit` (5), `shop-ui` (7), `trade` (+6) —
  toplam `npm test` içinde 26 yeni test.

Kalan boşluklar (bilinçli):

1. **Elle tutma / tüketim animasyonu** yok: çay bardağı ele alınmıyor, simit yeme
   animasyonu yok (madde 42 hâlâ açık).
2. **Pazarlık hafızası günler arasında** tutulmuyor: güven kalıcı, ama "dün beni
   sıkıştırdın" tepkisi yok.
3. **Dinamik kalabalık**: rota dağılımı deterministik; oyuncu bir kapıyı kapatınca
   NPC'nin alternatif güzergâh üretmesi (yeniden planlama) yok.
4. **Görsel doğrulama**: oturma/yatma pozları ve yeni kıyafet parçaları tarayıcıda
   gözle onaylanmadı (TD-02: tarayıcı testi yok). Sayısal doğrulama: koltuk
   kotları, üçgen bütçesi ve parça sayıları testlerle sabit.
5. **Çamaşır odası** tenis odasına dönüştüğü için (r20 kullanıcı isteği) "tenise
   gitmek" fiilen çamaşır odası/bank molası olarak yorumlandı; gerçek tenis masası
   ve top fiziği hâlâ 13 numaralı alanda kısmen açık.

## r23 — 1. kat referans planı (yeni sınırlar)

- **Koridor yönü (r25: açık, P0)**: onaylı plan doğu-batı koridor ister; kodda
  kat kuzey-güney. r23'ün "90° döndürme" kararı kullanıcı tarafından reddedildi
  ve belgeden kaldırıldı. Onaylı sıra gövdeye sığmıyor (≈ 29.5 m cephe
  gerekir, gövde 14.8 × 23.2 m) → bina gövdesi doğu-batı yönünde büyütülmeli.
  Ayrıntı ve uygulama sırası: `docs/denetim-r25.md` §2 ve §5.
- **Koridorun bitişi (r26/r27'de kapandı)**: 1. ve 2. kat koridorları
  penceresiz/kör duvarla bitiyordu. Artık bitiş duvarında ortalanmış kapı ve
  arkasında gerçek alan var: 1. katta **Tuvalet Holü**, 2. katta depo —
  `docs/r27-referans-plan-kat1.md`, `docs/r26-koridor-ucu-kapisi.md`.
- **Yatak sayısı**: referans 101–103'te duvar başına 3 yatak gösteriyor; oda/
  karakter tablosu 4 kişilik olduğu ve r20 kullanıcı kuralı "4 yatak + 2 dolap +
  1 masa + 1 çöp" dediği için 2+2 düzen korundu.
- **Sandık**: referansta 101–103'ün güneyinde sandık var; r20 standardı depolamayı
  iki dolaba bağladığı için sandık eklenmedi.
- **Görsel kanıt** yazılımsal üstten çizimdir (`docs/onizleme/kat1-plan-r23.png`);
  gölge/doku/perspektif yok — yerleşim kanıtı, oyun içi ekran görüntüsü değil.

## r24 — renk derecelendirme (yeni sınırlar)

- **GPU çıktısı gözle doğrulanmadı**: ortamda tarayıcı/WebGL yok. Kanıt, oyunun
  kendi JS matematiğiyle üretilen yazılımsal önizlemedir
  (`docs/onizleme/renk-r24-derecelendirme.png`); shader'ın aynı adımları
  içerdiği testle denetlenir.
- **ACES katsayıları three r188'den kopya**: three sürümü yükseltilirse geçiş
  shader'ı ve `toneMapAces` birlikte güncellenmelidir.
- **3B LUT / ölçüme dayalı kalibrasyon yok**; preset değerleri sanat yönetimi
  kararıdır. Bölgesel (maske/power window) derecelendirme kapsam dışı.
- **Maliyet ölçülmedi**: HalfFloat HDR hedef + tam ekran quad düşük profilde de
  açık; gerçek cihazda FPS etkisi bilinmiyor (TD-02).
