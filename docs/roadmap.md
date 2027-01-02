# Yol haritası — 56 iş alanı (master prompt)

Bu tablo **tek ilerleme kaydıdır**. Her satır ilgili alanın durumunu ve kanıtını taşır.
Durum kodları:

- **TAMAM** — kod + otomatik test var, kabul kriteri karşılanıyor.
- **KISMEN** — bir kısmı var; eksik kısım kanıt sütununda yazılı.
- **AÇIK** — bu sürümde ele alınmadı.
- **BLOKE** — dış veri/ortam gerekiyor (cihaz, Blender, gerçek ölçü).

`npm run plan` bu tabloyu doğrular ve özet üretir (`scripts/plan-status.mjs`).
Satır sayısı 56'dan az olamaz; `TAMAM`/`KISMEN` satırlarında kanıt zorunludur.

| # | Alan | Durum | Kanıt / eksik |
|---|---|---|---|
| 01 | Ürün vizyonu ve teslim tanımı | KISMEN | product-vision.md + roadmap.md + plan-status.mjs + 5 test; döngü adımları 37/39/41/53 açık |
| 02 | Kaynak sürümü ve depo bütünlüğü | TAMAM | repo-baseline.json + repo-integrity.mjs + 6 test + audit raporu |
| 03 | Canlı site ve kanıt standardı | KISMEN | evidence.md + evidence-report.mjs + 8 test; 7 ekran görüntüsü ve cihaz testi yok (ortamda tarayıcı yok) |
| 04 | Kat sayısı ve kat adlandırma sözleşmesi | TAMAM | src/data/floors.js + 8 test; harita düğmeleri sözleşmeden |
| 05 | Bina ayak izi ve ana dolaşım omurgası | TAMAM | circulation.js + 9 test; P0 koridor duvarı hatası düzeltildi |
| 06 | Bodrum kat ve geçici alanlar | TAMAM | bodrum: hol + kısa koridor + bölünmemiş tek açık alan (oda uydurulmadı), nötr eşya, kısıtlı ışık, 3 yön levhası + 9 test |
| 07 | Zemin kat ana koridoru | TAMAM | uzun-dar oran, yemekhane doğu/yönetim batı, çift kanat kapı, 2 yön levhası |
| 08 | Zemin kat yemekhane | KISMEN | 8 masa / 48 sandalye / 16 sofra donanımı / tepsi kızağı / sebil; mağaza paneli 40+50 açık |
| 09 | Zemin kat müdür ve personel odaları | TAMAM | iki oda ayrı kimlik: isimlik/askılık/saat + kapı yayı testi |
| 10 | Birinci kat oda planı | KISMEN | **r27: 1. kat kullanıcının referans planına göre dizildi** (koridor ucu → Tuvalet Holü, tuvalet A üst sıraya taşındı; `tests/integration/corridor-end-door.test.mjs` 5 test). **r25: koridor yönü açık** — onaylı plan yatay koridor ister, kodda dikey; gövdenin ≈29.5 m cepheye çıkarılması gerekir (`docs/denetim-r25.md` §2/§5). **r23**: referans plana göre yeniden kuruldu — batı: tuvalet A → tenis/çamaşır → öğretmen → 101 → 102 → 103 → mescit; doğu: sahanlık → tuvalet B → 106 → 105 → 104 → boş oda (107) → tuvalet C; 1. kat 15 kapı / 15 pencere (bina 33/36), 0 mobilya uyarısı; `docs/r23-kat1-referans-plani.md` + `docs/onizleme/kat1-plan-r23.png` |
| 11 | İkinci kat oda sıralaması | TAMAM | banyo→etüt→bir oda (batı), 12. sınıf odası (doğu); **r23**: oda derinliği 1. katla eşitlendi (3.25 m → 20.31 m²), koridor Z 5.53'te biter + test |
| 12 | 102 numaralı oda - oyuncunun ana odası | TAMAM | l1-room-102 (1. kat), spawn içinde, yastık/battaniye/kitap/defter/şarj + test |
| 13 | Tenis odası | KISMEN | **r25**: odada **yalnızca masa tenisi masası** var (çamaşır makinesi, kurutmalık, tezgâh, bank, çöp, raketlik kaldırıldı); top fiziği `tennis.js` (3000 tik) korunuyor; 3B top ve HUD 47/48 açık |
| 14 | Öğretmenin kaldığı oda | TAMAM | yatak/komodin/masa/gardırop/saat, kişisel belge yok |
| 15 | Sol kanat etüt salonu | TAMAM | **r23**: referans planda 1. katta salon yok → salon 2. katta (`l2-study`), 14 tek kişilik duvar masası + sandalye/pano/saat/sebil; Semih durağı ve teneffüs noktası ayrı |
| 16 | 12. sınıflar küçük bölümü | TAMAM | 2. katta solda tek oda (12-A), alt bölge haritada etiketli, 4 kat korunuyor |
| 17 | Tuvalet, banyo ve ıslak hacimler | KISMEN | **r25**: üç blok da **aynı program** — 3 duş + 3 kabin içinde 3 **alaturka** tuvalet + 3 lavabo/ayna, ortada boş geçiş şeridi, kapı şeride bakar; **klozet tamamen kaldırıldı** (`squatToilet` üreteci + 7 test). Açık: tuvalet **giriş holü** (koridordan bölünmüş gerçek hol) P0 gövde değişimiyle gelecek |
| 18 | Kapılar, menteşeler ve duvar açıklıkları | KISMEN | 0/25/50/75/100 uyumu, menzil+bakış+görüş engeli testi; kapanma animasyonu tarayıcıda doğrulanmadı |
| 19 | Pencereler, cephe ve dış mekân | KISMEN | her pencere duvarda açıklık testi; cam tek/çift yüz politikası; dış mekân performansı ölçülmedi |
| 20 | Mimari veri modeli ve tek doğruluk kaynağı | TAMAM | plan-validation.js: ASCII/tekil kimlik, kapısız oda yok, alan toplamı, determinizm testi |
| 21 | Oyuncu fiziği ve kapsül çarpışması | KISMEN | güvenli düşme kurtarma (safety.js), dar kapı/köşe/eşya yüksekliği testleri; gerçek klavye-dokunmatik rotası tarayıcıda denenmedi |
| 22 | Mobilya yerleşimi ve dolaşım kuralları | TAMAM | sıfır uyarı, kapı yayı-mobilya taraması, kapıdan yatak/masaya BFS rota, oda yoğunluğu, tohum determinizmi |
| 23 | Mevcut nesne kataloğu ve kalite eşiği | KISMEN | 10 kit nesnesi |
| 24 | Etkileşimli nesne sistemi | AÇIK | — |
| 25 | GLB varlık hattı ve Quaternius modelleri | TAMAM | kit GLB hattı + `src/render/assets.js`: kapı, pencere, ayna, lavabo GLB'den; ranza/koltuk kullanılmıyor |
| 26 | Blender kabuk ve varlık üretim hattı | KISMEN | shell JSON + bpy betikleri |
| 27 | PBR malzemeler ve yüzey kimliği | TAMAM | 36 malzemelik `PBR_CATALOG` (renk dahil tek kaynak) + yüzey başına normal/ORM haritası (`surface-textures.js`, 10 yüzey) + `envMapIntensity` (r17 HDRI); 10 + 10 test; görsel: `docs/onizleme/pbr-r18-malzemeler.png` |
| 28 | Aydınlatma, gölgeler ve iç mekân atmosferi | KISMEN | güneş/gölge/poollight + **r17: CC0 HDRI ortam haritası** (PMREM) + **r19: ışın izlemeli fırınlanmış AO** + **r24: saat döngüsüne bağlı renk derecelendirme** (ACES + lift/gamma/gain + kontrast/doygunluk + vinyet + grain, tek geçiş; `color-grade.js` + 15 test); gün 24 saat döngüsü ve tarayıcı doğrulaması yok |
| 29 | Z-fighting, yüzey ofsetleri ve geometri temizliği | TAMAM | zfight.test.mjs — 0 çakışma |
| 30 | Instancing, sector culling ve LOD | KISMEN | instancing + sektör; LOD yok |
| 31 | NPC karakter görsel kimliği | TAMAM | **r22**: 16 karakterin saç/ten/kıyafet imzası tekil — 6 saç stili (`medium` dahil), 5 yaka, 4 katman, 3 desen, 10 aksesuar, 40+ kişisel palet rengi; `npc-outfit.test.mjs` (5 test) + yeniden üretilmiş GLB'ler |
| 32 | NPC rig, animasyon ve yüz ifadeleri | KISMEN | **r22**: 14 segmentlik hiyerarşi + iki kemikli IK + **oturma/yatma kotları** (`sit`/`lie`, pelvis −90°, yumuşak geçiş) + 24 blendshape; iskelet/skinning ve elle tutma animasyonu yok (TD-09) |
| 33 | NPC rota bulma ve engel kaçınma | KISMEN | **r22**: kişiye özel rota (oda/etüt/koridor/çamaşır/sınıf), boş yaklaşma noktaları, faz başına çakışmasız dağılım. **r23**: `planRoute` katlar arası rota kurar (merdiven zinciri + sahanlık), 61 koltuk/yatak noktası `l2-study` 14 ile yenilendi, `npc-seating` 10 test + `npc-movement` 4 test; dinamik engel kaçınma ve yeniden planlama yok |
| 34 | Diyalog sistemi ve Türkçe metin standardı | KISMEN | diyalog ağacı + TR metin; **r22**: Sefa'da tezgâh ve pazarlık düğümleri, 1–9 tuş aralığı; metinlerin görev durumuna göre dallanması yok |
| 35 | Semih - işlevsel etüt başkanı ve yoklama | AÇIK | yoklama mekaniği yok |
| 36 | Gün döngüsü ve zaman yöneticisi | TAMAM | clock.js + npc-clock.test.mjs |
| 37 | Görev yöneticisi ve görev veri modeli | TAMAM | **r21**: `src/data/quests.js` (27 görev, 7 tür) + `src/game/quests.js` (teklif/kabul/red, adım takibi, ön koşullar, tek seferlik ödül, günlük tazeleme); 11 birim + 4 entegrasyon testi |
| 38 | Ana hikâye, bölümler ve ilerleme | KISMEN | **r21**: `docs/hikaye-tasarimi.md` onaylandı; a1→g3 ana zinciri görev verisi olarak oynanabilir (uçtan uca test); denetim/final sahneleri ve sonlar yok |
| 39 | Yurt Parası ekonomisi ve denge | KISMEN | **r21**: `src/game/trade.js` — güven/saat/toplu alım fiyatı, alış-satış; para kayıtta. **r22**: pazarlık taban fiyatı (`bargainFloor`), kendi fiyatını söyleme, ısrar/çekip gitme, güven değişimi kalıcı, deterministik test (18 trade testi); günlük piyasa simülasyonu yok |
| 40 | Sefa mağazası - tek tüccar kuralı | TAMAM | **r22**: `src/ui/shop.js` tezgâh paneli (Al/Sat sekmeleri, taban fiyat, 1–9 hızlı alım) + tur tur pazarlık (ısrar/teklif/çekip gitme/kabul) + `shopFor` görünümü; anlaşılan fiyat satın almada kullanılıyor, güven kalıcı; 7 panel + 18 trade testi; tek tüccar kuralı korunuyor |
| 41 | Envanter, slotlar ve eşya durumu | KISMEN | **r21**: `state.inventory` + `ITEM_DEFINITIONS` (18 eşya) + günlük çanta sekmesi; slot/kapasite ve eşya kullanımı yok |
| 42 | Yiyecekler, gofret ve tüketim davranışı | AÇIK | — |
| 43 | Eşya ödülleri, koleksiyon ve görev objeleri | KISMEN | **r21**: görev ödülleri envantere düşüyor (6 kanıt eşyası) ve satılabiliyor; koleksiyon/parça birleştirme yok |
| 44 | Kemal ve diğer arkadaş NPC görevleri | KISMEN | **r21**: 16 NPC’nin 13’ü görev veriyor (b1–b6, e1–e5, f1–f3, g1–g3); **r22**: NPC'ler artık kendi odalarında/ettüde/koridorda farklı noktalarda bulunuyor (bulunabilirlik kolaylaştı); diyalog metinleri görev durumuna göre henüz dallanmıyor |
| 45 | Gece modu ve soyut risk göstergesi | AÇIK | — |
| 46 | Ses sistemi ve ortam akustiği | AÇIK | — |
| 47 | Görsel efektler, ambiyans ve hava | KISMEN | **r19: parçacıklar** — pencere huzmesinde toz, sebil buharı, avluda kar (`src/render/particles.js`); kaynaklar plan verisinden, bütçe profillere bağlı (0/220/420), deterministik, 9 test; yağmur, zemin sıçraması, günün saatine bağlı hava durumu yok |
| 48 | Quest HUD ve bildirim mimarisi | KISMEN | **r21**: HUD para + aktif görev çipi, görev bildirimleri, günlük paneli; **r22**: tezgâh bildirimi ve pazarlık sonucu satırı; ses/animasyon geri bildirimi yok |
| 49 | Harita, kat seçimi ve navigasyon | KISMEN | harita var; navigasyon yok |
| 50 | Mağaza, envanter ve görev panelleri UX | KISMEN | **r21**: görev günlüğü (Aktif/Teklifler/Bitti/Çanta) + teklif paneli + dokunmatik düğmeler. **r22**: mağaza paneli (Al/Sat + pazarlık girişi, sayı girişli teklif); panelin gerçek telefonda dokunmatik doğrulaması yok (TD-02) |
| 51 | Mobil yatay kontrol sistemi | KISMEN | joystick/E |
| 52 | Masaüstü kontroller ve erişilebilirlik | KISMEN | fare+klavye |
| 53 | Kayıt sistemi ve sürüm migrasyonu | KISMEN | **r21**: `src/game/state.js` — `yurt-save`, sürüm 1, ileri sürüm reddi, bozuk kayıt temizleme, bellek içi yedek; çoklu slot ve bulut kayıt yok |
| 54 | Kalite profilleri ve cihaz uyarlaması | KISMEN | 3 kalite profili + otomatik |
| 55 | Bellek yönetimi ve kaynak temizliği | KISMEN | dispose yolları var |
| 56 | CI, E2E, görsel regresyon ve sürüm yayını | KISMEN | CI verify+deploy; E2E yok |
