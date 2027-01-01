# Görsel kalite: z-fighting, merdivenler, süpürgelik, ışık (§Tur E)

Bu tur iki somut kullanıcı şikâyetini hedefler:

1. **"Zemin piksel piksel gel git yapıyor"** — zemin, kamera hareket ettikçe
   parıldıyordu.
2. **"Merdivenler renksiz"** — basamaklar tek renk gri kutu yığını gibiydi.
3. Ek olarak **"grafik hâlâ çok eksik"** geri bildirimi için malzeme, ışık ve
   mimari detay iyileştirmeleri yapıldı; kabuk Blender'a aktarılabilir hâle geldi.

> **Dürüstlük notu:** Bu belgedeki her sayı Node testleriyle **ölçülür**
> (`npm test`, `npm run smoke`, `npm run assets:validate`). Ancak bu ortamda
> tarayıcı/GPU yok: parıldamanın kaybolduğu **sayısal olarak** kanıtlandı,
> **gözle** doğrulanmadı. Cihaz kontrolü: `docs/testing.md` M-14/M-15.

## 1. Zemin parıldamasının kök nedeni

Parıldama, aynı düzlemde üst üste binen iki yatay yüzün (z-fighting) sonucudur:
GPU derinlik tamponu iki yüz için aynı değeri üretir, hangi yüzün çizileceği
piksel piksel değişir. `tests/unit/zfight.test.mjs` bu durumu **ölçer**: aynı
yöne bakan (+Y/+Y veya −Y/−Y) ve alanı örtüşen yatay yüzleri arar.

Düzeltme öncesi ölçüm (aynı üst düzlemde örtüşen çiftler): **484 çift**.
En büyükleri:

| Çakışma | Örtüşen alan | Neden |
|---|---|---|
| Çim düzlemi ↔ zemin kat kaplaması | **123.8 m²** | Çimin üst yüzü tam olarak `y = 0`; zemin katın tüm kaplaması aynı düzlemde |
| Terrazzo koridor ↔ çim | 50.3 + 45.5 m² | Aynı neden (koridor ve odalar) |
| Vinil odalar ↔ çim | 25–41 m² (×4) | Aynı neden |
| Duvar üstü ↔ üst kat zemin kaplaması | 13.3 m² (duvar başına) | Duvar tam kat yüksekliğinde bitiyor, kaplama onunla aynı düzlemde |
| Asfalt yol ↔ giriş rampası | 10.1 m² | İki asfalt kutusunun üst kotu aynı (`y = 0.01`) |
| Merdiven taşıyıcısı ↔ kaymaz burun | 5.4 m² | Burun profilinin üst yüzü basamak üst yüzüyle aynı |

Bunların hepsi kamera hareketinde parıldar; en görünür olanı çim ↔ zemin kat
çakışmasıdır, çünkü binanın **tüm** zemin katı etkilenir.

### Düzeltme

| Kural | Uygulama |
|---|---|
| Dış zemin bina kotunun altında | Çim üst yüzü `−0.06 m` (`TERRAIN_TOP`), asfalt katmanları `−0.045` ve `−0.075` |
| Duvar üstü kaplamanın altında | Duvar yüksekliği `SURFACE_EPS = 0.021 m` kısaltıldı; dik duvarlar köşede 2.5 mm daha kısa (köşe kesişimi de çakışmasın) |
| Merdiven burunları gömülü | Metal burun kaplamanın 3 mm içine girer, 7 mm dışarıda kalır |
| Sahanlık/parapet ayrı kotlar | Sahanlık taşıyıcısı 8 cm, ahşap kaplama 2 cm; parapet üstü `−0.021 m` |
| Çatı membranı | Taşıyıcı plaka 8 mm kalınlıkta, membran onun 3 mm içine gömülü |
| Derinlik hassasiyeti | Kamera `near` 0.05 → **0.1** (near/far oranı yarıya indi) |

Düzeltme sonrası: **0 çakışma**. Test bunu her `npm test` koşusunda yeniden ölçer;
yeni geometri eklerken yatay yüzleri en az 1 mm kaydırmak gerekir.

## 2. Merdivenler artık "renkli"

Eski basamak: taban kotundan basamak üstüne kadar tek `stone` kutusu + ince metal
burun. Yeni basamak **dört katmanlı**:

| Katman | Malzeme | Ölçü |
|---|---|---|
| Taşıyıcı gövde | `stone` (agrega dokulu) | basamak yüksekliği − 4.5 cm |
| Basamak kaplaması | `stairTread` (meşe dokusu, sıcak kahve) | 4.5 cm, 1 cm burun payı |
| Rıht kaplaması | `stairRiser` (açık beton) | 1.4 cm kalınlık, tam rıht yüksekliği |
| Kaymaz burun | `metal` | 5 cm derinlik, gömülü |
| Sahanlık | `stone` + `stairTread` kaplama | 8 cm + 2 cm |
| Yan kiriş (stringer) | `woodDark` | 2.4 cm levha, iki yanda |
| Orta duvar kapağı | `woodDark` küpeşte | 6 cm |

Yeni palet anahtarları: `stairTread = 0xA4713F`, `stairRiser = 0xC9C1B0`
(`src/render/palette.js`, `MATERIAL_KEYS`, `materials.js` — üçü de testle bağlı).

## 3. Malzeme ve ışık iyileştirmeleri

| Alan | Önce | Sonra |
|---|---|---|
| Vinil zemin | Düz renk | Linolyum dokusu (benek + damar) + mikro kabartma |
| Taş/beton | Düz renk | Agrega dokusu (mermer kırıntısı) + bump |
| Tavan | Düz beyaz | İnce sıva dokusu + hafif bump |
| Cephe | Düz renk | Sıva dokusu (dikey iz) + bump |
| Süpürgelik/kasa | Düz renk | Meşe damarı |
| Güneş | (18, 26, 14), bias −0.0006 | (17, 24, 12), bias **−0.00035**, normalBias **0.02** (gölge akması azalır) |
| Gölge kamerası | ±26 m, near 1 / far 80 | ±24 m, near 2 / far 70 (daha sıkı texel) |
| Dolgu ışığı | Yok | Gölgesiz `DirectionalLight(0xC6DCFF, 0.45)` — iç mekân siyah kalmasın |
| Pozlama | ACES 1.0 | ACES **1.06** |

### r18 — gerçek PBR haritaları

r17'ye kadar "PBR" adı vardı ama yüzeylerde yalnız albedo + tek paylaşılan `bumpMap`
vardı. r18'de yüzey başına **normal** ve **ORM** (AO/pürüzlülük/metaliklik) haritası
üretiliyor; aydınlatma r17 HDRI'sinden geliyor.

| Yüzey | Normal haritası ne yapar | ORM ne yapar |
|---|---|---|
| `plaster` (duvar/tavan) | mala izleri + gözenek | mat, AO oyuk karartması |
| `stucco` (cephe) | kum tanesi, kaba sıva | en mat yüzey |
| `tile` (fayans) | 5×5 derz ızgarası, çukur derz | derz 1,25× pürüzlü / yüz 0,7× parlak |
| `wood` / `oak` | lif + halka + budak | damar boyunca pürüzlülük değişimi |
| `fabric` | 32×32 dokuma | tam mat |
| `aggregate` (beton/terrazzo) | çakıl taneleri | tane tepeleri parlak, matris mat |
| `linoleum` | benek + hadde damarı | hafif parlak |
| `grass` | yaprak uçları | tam mat |
| `brushedMetal` | fırça izleri (anizotropik) | metaliklik 0,92–1,00 |

Kanıt (GPU'suz): `docs/onizleme/pbr-r18-malzemeler.png` (21 malzeme küresi, HDRI ile
aydınlatılmış), `docs/onizleme/pbr-r18-haritalar.png` (ham normal + ORM haritaları).
Testler: `tests/unit/surface-textures.test.mjs` (10) + `tests/unit/materials.test.mjs` (10).

### r19 — ışın izlemeli AO ve parçacıklar

İki ayrı iş, tek ilke: **ışın izleme yalnız doğru yerde** kullanılır.

1. **Fırınlanmış AO (oyun içi).** `ao-bake.js` açılışta her parçanın altı yüzü için
   yarıküre ışınları atar (BVH, parçanın kendi üçgenleri atlanır) ve yüzey alanıyla
   ağırlıklı tek çarpana indirir; instance rengine çarpılır. Böylece masa altı, dolap
   arkası, duvar dibi koyulaşır — gölge haritasının veremediği **temas karanlığı**.
   Sonuç sahne **medyanına göre** haritalanır (0,50–1,04): kapalı odada ham örtülme
   zaten yüksek olduğu için mutlak eşleme tüm binayı eşit karartıyordu.
2. **Çevrimdışı yol izleyici (kanıt).** `tools/preview/render-rt.mjs` gerçek sahne
   geometrisini BVH'ye koyar, güneş + gölge ışını + kosinüs ağırlıklı difüz sekme +
   `sky.hdr` ile piksel başına ışın atar. Görsel:
   `docs/onizleme/rt-r19-yol-izleyici.png` (yemekhane, çalışma salonu, dış görünüm).

**Dürüstlük sınırları (r19):**

| Konu | Durum |
|---|---|
| Gerçek zamanlı path tracing | **Yok** — mobil WebGL2'de kare başına ışın izleme mümkün değil; iddia edilmiyor |
| Spekülar/ayna, PBR pürüzlülük | Yol izleyicide **yok**: yüzeyler saf Lambert (AO fırınlaması da difüz) |
| Şeffaf yüzeyler | Yol izleyicide atlanır (cam ışık geçirir); oyun içinde cam normal çizilir |
| Ton eşlemesi | Reinhard + gama 2,2 + otomatik pozlama; oyunun ACES'iyle birebir değil |
| Gürültü | 32 spp + 3 geçiş kenar korumalı yumuşatma; iç mekân hafif "buzlu cam" (aşırı yumuşama) |

**Parçacıklar.** Toz (güneş huzmesindeki zerreler, pencere başına 3), buhar (sebil
ağzı), kar (31 Aralık, avlu). Kaynaklar dünyadan türetilir — uydurma konum yok;
`planEmitters` dışında hiçbir yerde sabit koordinat yoktur. Oyun içi görünüm
doğrulanamadığı için sayısal kanıt tercih edildi: bütçe, hacim sınırı, determinizm,
`dt` kırpması ve sönümleme testleri (`tests/unit/particles.test.mjs`, 9 test).

**r19 bulgusu (düzeltildi).** Çamaşır makinesi kapak camı `rot: {x: π/2}` (nesne)
ile tanımlıydı; `partMatrix` diziyi beklediği için Euler NaN oluyor ve cam **hiç
çizilmiyordu**. Yol izleyicinin BVH kök sınırları NaN çıkınca ortaya çıktı; veri
diziye çevrildi, matris her iki biçimi kabul eder, `tests/unit/part-transform.test.mjs`
tüm parçalar için sonlu matris doğrular.

## 4. Yeni mimari detay: süpürgelik

`buildSkirting(plan)` her odanın kenarlarına **9 cm** yüksekliğinde, **1.8 cm**
kalınlığında ahşap bordür koyar (253 → 305 parça, 4 kat).

- Duvarın iç yüzünden **8 mm** dışarıda durur; zemin kaplamasının **1 mm** üstünde başlar.
- Kapı ve geçiş açıklıkları duvar açıklık listesinden okunur, bordür orada kesilir
  (kasa payı 8 cm).
- Kenarı dik kesen duvarlarda (oda içinden geçen bölücü duvar) bordür kesilir;
  köşelerde komşu duvarın yarı kalınlığı kadar kısalır.
- `tests/unit/skirting.test.mjs`: kapı kesme, zemin boşluğu, duvar içine gömülmeme
  ve kat dağılımı denetlenir (0 gömülme).

## 5. Blender köprüsü (kabuk)

`/blender` isteği için kabuk artık Blender'a aktarılabilir:

```bash
node tools/assets/export-shell.mjs      # public/models/shell/shell-parts.json (≈63 KB)
blender -b --factory-startup -P tools/blender/build_shell.py     # shell/blender/yurt-shell.glb
blender -b --factory-startup -P tools/blender/validate_shell.py  # bütçe/ölçü denetimi
```

Belge: 4 kat, 64 duvar (açıklıklarıyla), 3 merdiven/48 basamak, korkuluklar ve
**305 süpürgelik** aralığı; palet tek kaynaktan (`PALETTE`) gelir.
`build_shell.py` aynı ölçülerden kutuları kurar: basamak kaplaması/rıht/burun ve
süpürgelik dahil. `validate_shell.py` üçgen (≤120 000), malzeme (≤24), taban/üst
kot ve ayak izi bütçesini denetler.

**Sınır:** Bu ortamda Blender kurulu değil. Betikler sözdizimi/sözleşme düzeyinde
test edilir (`tests/unit/shell-export.test.mjs`), gerçek bpy çalıştırması CI'da
veya Blender kurulu makinede yapılır. Tarayıcı kabuğu Blender'a bağımlı değildir.

## 6. Testler

| Test | Ne ölçer |
|---|---|
| `tests/unit/zfight.test.mjs` | Aynı düzlemde örtüşen yatay yüz sayısı = 0; dış zemin kotu; duvar üst kotu; merdiven katmanları |
| `tests/unit/skirting.test.mjs` | Bordür sayısı/katları, kapı kesme, zemin boşluğu, duvara gömülmeme |
| `tests/unit/shell-export.test.mjs` | Kabuk belgesi bayt bayt güncel, plan ile tutarlı, palet tek kaynak, Blender sözleşmesi |
| `tests/integration/scene.test.mjs` | Sahne kurulumu hâlâ hatasız (dolgu ışığı dahil) |
| `scripts/smoke-test.mjs` | 14 yeni statik sözleşme (ofsetler, malzemeler, ışık, belge) |

## 7. Bilinen sınırlar

- **Gözle/cihazla doğrulama yok:** parıldama ve merdiven görünümü GPU'da test
  edilmedi; sayısal kanıt (0 çakışma, 4 katmanlı basamak) var, ekran görüntüsü yok.
- **Gölge akması** bias ile azaltıldı; kesin değer gerçek GPU'da ince ayar ister.
- **Yansıma/AO yok:** SSAO veya ekran uzayı efektleri mobil bütçesi nedeniyle
  eklenmedi; derinlik hissi ışık/doku ile veriliyor.
- **Blender çıktısı** depoda yok (üretmek için Blender gerekir); belge ve betikler var.

## Tur F — dolaşım düzeltmesinin görsel etkisi

`tests/unit/circulation.test.mjs` yazılırken yapısal bir hata bulundu: duvar üretimi
aynı hücrenin iki yanını da duvar saydığı için **1. ve 2. katta koridor her oda
bölmesinde boydan boya kapanıyordu**. Düzeltmeden sonra:

- Duvar parçası 64 → 71 (koridoru kesen birleşik koşular iki ayrı oda duvarına bölündü).
- Koridorda görsel engel kalmadı; süpürgelik 305 parça, z-fighting 0 çift.
- Işık/gölge ayarları değişmedi; yeni duvar yüzeyleri aynı `wall` materyalini kullanır.

> Görsel doğrulama yine **yapılmadı**: bu ortamda tarayıcı/GPU yok. Ekran görüntüsü
> listesi `docs/evidence.md` içinde; üretildiğinde oraya eklenecek.
