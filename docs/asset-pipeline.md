# Varlık hattı — kit nesneleri, NPC ve GLB (§Tur C–D)

Bu belge, mobilyaların **tek kaynaklı** üretim hattını anlatır: aynı parça listesi
hem tarayıcıda çizilir, hem `.glb` olarak dağıtılır, hem Blender'da kurulabilir.
Denetim referansları: **TD-04** (GLB hattı bağlı değildi), **YS-04-07**.

## 1. Neden yeni bir hat?

Tur B'ye kadar her mobilya parçası bir kutu/silindir instance'ıydı; konik bacak,
küre abajur, eğimli sırt, yaprak gibi şekiller ifade edilemiyordu. Kit hattı:

- **şekil zenginliği** getirir (konik/silindir/küre + çok parçalı bileşim),
- yine de **nesne başına tek `InstancedMesh`** ile çizilir (çizim çağrısı patlamaz),
- malzeme grupları (`solid / metal / glass / emissive`) tek vertex-renkli geometride
  birleştiği için ayrı materyal/doku yükü yoktur,
- aynı parça listesinden **GLB** üretildiği için iki hat birbirinden kaymaz.

## 2. Dosya haritası

| Dosya | Rol |
|---|---|
| `src/world/kit.js` | 10 nesnenin parça üreticileri (gerçek ölçülerle) |
| `src/world/kit-geometry.js` | Parçaları vertex-renkli üçgen öbeklerine çevirir (saf JS) |
| `src/render/kit-instancing.js` | Yerleşimleri `tür + ölçü + kat + sektör` öbeklerine ayırır |
| `src/render/palette.js` | Malzeme renkleri (tek kaynak) + malzeme grupları |
| `src/world/assemble.js` | Kit türlerini primitif hattan çıkarır, `kitPlacements` üretir |
| `src/render/scene.js` | Kit geometrisini önbelleğe alır, `InstancedMesh` kurar |
| `tools/assets/build-kit.mjs` | Parçalardan glTF 2.0 `.glb` yazar |
| `tools/assets/validate-kit.mjs` | GLB ↔ çalışma zamanı eşliğini ve bütçeleri denetler |
| `tools/assets/export-kit-parts.mjs` | Blender'ın okuduğu `kit-parts.json` belgesi |
| `tools/blender/build_kit.py` | Aynı nesneleri bpy ile kurar, GLB dışa aktarır |
| `tools/blender/validate.py` | Blender çıktısını üçgen/materyal/ölçü bütçesine karşı denetler |
| `src/world/npc-geometry.js` | NPC kafası (600 üçgen) + 24 blendshape + 14 gövde segmenti |
| `tools/assets/build-npc.mjs` | NPC `.glb` yazar (kafa morph target'lı, gövde birleşik) |
| `tools/assets/validate-npc.mjs` | NPC GLB bütçesi + çalışma zamanı eşliği |
| `tools/assets/export-shell.mjs` | Mimari kabuğu Blender için `shell-parts.json` olarak yazar |
| `tools/blender/build_shell.py` | Kabuğu bpy ile kurar, `yurt-shell.glb` dışa aktarır |
| `tools/blender/validate_shell.py` | Kabuk GLB üçgen/malzeme/kot bütçesi |
| `src/render/assets.js` | **r16:** CC0 GLB kütüphanesi — manifest, yükleme, materyal normalizasyonu, ölçü/çapa, instancing |
| `tools/preview/render-scene.mjs` | Sahneyi GPU'suz rasterize eder (varlık değişiminin görsel denetimi); `--env` ile HDRI arka planı + yarıküre ışınımı |
| `src/render/environment.js` | **r17:** HDRI yükleme → PMREM, sahne bağlama/geri alma, prosedürel yedek |
| `tools/assets/hdri-from-exr.mjs` | **r17:** EXR → Radiance `.hdr` (RGBE + RLE, satır ters çevirme) |
| `tools/preview/env-map.mjs` | Eşlenik küre örnekleyici (three'nin `equirectUv` + `flipY` kuralı) |
| `tools/preview/render-env.mjs` | HDRI panoramasını üçgenin gördüğü gibi yazar (varlık/yön kanıtı) |
| `src/render/surface-textures.js` | **r18:** saf (DOM'suz) normal + ORM harita üreticisi |
| `tools/preview/render-materials.mjs` | Malzeme küreleri (HDRI ile) + ham harita sayfası (`--maps`) |
| `tools/preview/render-rt.mjs` | **Yol izleyici** (r19): gerçek sahne geometrisi BVH'de, güneş + gölge ışını + difüz sekme + `sky.hdr`; parçacıklar derinlik testli splat |

## 3. İlk 10 nesne

| Nesne | Ölçü (G×D×Y, m) | Üçgen | Öne çıkan detay |
|---|---|---|---|
| `chair` | 0.50 × 0.50 × 0.95 | 420 | konik bacak, 3 çıtalı sırt, minder |
| `desk` | 1.20 × 0.62 × 0.78 | 464 | çekmece + kulp, kablo deliği, altyapı rafı |
| `bunk` | 2.00 × 1.08 × 1.58 | 1156 | iki kat yatak, yastık, korkuluk, merdiven |
| `wardrobe` | 1.30 × 0.60 × 2.00 | 232 | iki kapak, kulp, ayna, havalandırma |
| `table` | 1.70 × 0.95 × 0.78 | 332 | örtü + sarkan kenar, konik bacak, destek |
| `bookshelf` | 1.30 × 0.34 × 1.90 | 1080 | 5 raf + deterministik kitap sırtları |
| `bin` | 0.34 × 0.34 × 0.62 | 404 | pedal, kapak, torba kenarı, kuşaklar |
| `plant` | 0.80 × 0.80 × 1.50 | 988 | seramik saksı, 5 gövde, yaprak kümeleri |
| `bench` | 1.80 × 0.45 × 0.48 | 132 | 3 ahşap çıta, metal ayaklar, ayak bağı |
| `waterDispenser` | 0.40 × 0.40 × 1.05 | 232 | damacana (cam), 2 musluk, damlalık, gösterge |

Toplam **5.440 üçgen**, **352 KB** GLB (10 dosya + `kit-parts.json`).
Sahnedeki karşılığı: **253 yerleşim**, tüm bina için **138.016 üçgen**;
kat bazlı culling sayesinde kare başına yalnız oyuncunun katı çizilir.

## 4. Bütçeler (test ile zorunlu)

| Kural | Sınır | Nerede denetlenir |
|---|---|---|
| Nesne başına üçgen | ≤ 1.400 | `tests/unit/kit.test.mjs`, `validate-kit.mjs` |
| Nesne başına dosya | ≤ 200 KB | `validate-kit.mjs` |
| Zemin kotu | ≥ −0.01 m (yerin altına inmez) | ikisi |
| Yükseklik | ≤ `h × 1.06` | ikisi |
| Ayak izi taşması | ≤ 0.06 m (kulp/musluk payı) | ikisi |
| Materyal | ≤ 6 nesne başına (Blender) | `tools/blender/validate.py` |

## 5. Komutlar

```bash
npm run assets:build      # kit-parts.json + 10 kit GLB + 3 NPC GLB + shell-parts.json
npm run assets:validate   # bayt bayt güncellik + GLB ↔ çalışma zamanı eşliği + NPC/kabuk bütçeleri
npm run verify            # check + assets:validate + build + smoke
```

`kit-parts.json` belgesindeki `palette` alanı **tüm** renk paletini taşır (Tur D'de
NPC ten/saç/göz renkleri eklendi), böylece Blender tarafında tek kaynak korunur; kit
parçaları yalnız kendi `mat` anahtarlarını kullanır. Palet değişirse
`npm run assets:build` belgeyi yeniler, `assets:validate` bayt bayt karşılaştırır.

Blender (kurulu bir makinede / CI imajında):

```bash
blender -b --factory-startup -P tools/blender/build_kit.py      # GLB'leri blender/ altına yazar
blender -b --factory-startup -P tools/blender/validate.py       # bütçe denetimi
```

> **Durum:** Blender bu geliştirme ortamında kurulu değil; bpy betikleri
> sözdizimi ve sözleşme düzeyinde test edilir (`tests/unit/kit-glb.test.mjs`),
> çalıştırılmaları CI/yerel Blender gerektirir. Node hattı Blender'sız çalışır ve
> zorunlu doğrulamadır.

## 6. Yeni nesne eklemek

1. `src/world/kit.js` içine üretici ekle, `KIT_BUILDERS`'a yaz.
2. `tools/assets/build-kit.mjs` içindeki `KIT_DIMENSIONS`'a kanonik ölçüyü gir.
3. `src/render/scene.js` otomatik olarak yeni türü çizer (ek kod gerekmez).
4. `npm run assets:build && npm test` — GLB, JSON ve testler kendini günceller.
5. `tests/unit/kit.test.mjs` içindeki `DIMS` ve `tests/unit/kit-glb.test.mjs`
   içindeki ölçü tablosuna satırı ekle.
6. `docs/asset-licenses.md` ve bu tabloyu güncelle.

## 6c. Kabuk (shell) → Blender köprüsü (Tur E)

```bash
node tools/assets/export-shell.mjs          # public/models/shell/shell-parts.json (~63 KB)
blender -b --factory-startup -P tools/blender/build_shell.py
blender -b --factory-startup -P tools/blender/validate_shell.py
```

Belge: 4 kat, 64 duvar (açıklıklarıyla), 3 merdiven/48 basamak, sahanlık/parapet
ölçüleri ve 305 süpürgelik aralığı. Palet tek kaynaktan (`src/render/palette.js`)
gelir; Blender betiği aynı ölçülerden kutuları kurar (ahşap basamak kaplaması, rıht,
metal burun dahil). Node tarafı belgenin bayt bayt güncel olduğunu ve planla
tutarlılığını denetler (`tests/unit/shell-export.test.mjs`); bpy betikleri
sözdizimi/sözleşme düzeyinde test edilir çünkü **bu ortamda Blender yok**.
Görsel gerekçeler: [`docs/visual-quality.md`](visual-quality.md).

## 6b. NPC GLB hattı (Tur D)

`public/models/npc/{sefa,semih,kemal}.glb` — her biri 600 üçgen kafa (24 morph target,
`node.weights` sıfır) + 852 üçgen gövde, tek materyal, vertex rengi, ~170 KB.
Kafa ve gövde **çalışma zamanındaki aynı üreticiden** gelir; `validate-npc.mjs`
üçgen sayısını ve hedef isimlerini sahneyle karşılaştırır. Sahne bu dosyaları
yüklemez (geometri doğrudan üretilir); GLB'ler Blender/skinning ve dağıtım içindir.
Ayrıntı: [`docs/npc-system.md`](npc-system.md).

## 6d. CC0 dış varlık hattı (r16)

`public/models/*.glb` (Quaternius Ultimate House Interior, CC0) artık **çalışma
zamanında yükleniyor**. Hat:

```
boot() ─ await ensureAssets() ─► createAssetLibrary().load()
                                     │  fetch → GLTFLoader.parse
                                     │  materyal normalizasyonu
                                     │  geometri yerleşim çerçevesine pişer
                                     ▼
buildScene(world, {assets}) ─ planAssetSwaps() ─► InstancedMesh (pencere/ayna/lavabo)
createDoors({assets})      ─ assets.leaf()     ─► kapı kanadı mesh'leri (dinamik)
```

**Yerleşim değişmez.** Modeller mevcut açıklık/ayak izine ölçeklenir; hangi öğenin
değişeceği `planAssetSwaps()` içinde (saf fonksiyon, test edilir) belirlenir ve o
öğenin prosedürel parçaları sahneden düşer. Yeni mobilya eklenmez.

| Varlık | Kullanım | Ölçü kuralı | Adet |
|---|---|---|---|
| `Door_1` | tek kanatlı kapı | x = kanat genişliği, y = kapı yüksekliği, z = 5 cm levha | 17 |
| `Door_Double` | çift kanatlı kapı | aynı; iki düğüm ayrı ayrı menteşeye pişer | 9 kapı / 18 kanat |
| `Window_Large1` | pencere | x/y açıklığı tam doldurur | 36 |
| `Bathroom_Mirror1` | ayna | genişlik/yükseklik tam oturur, montaj kotu korunur | 10 |
| `Bathroom_Sink` | lavabo | x/z ayak izine, y yuvaya (oran ≤ 1.8×) | 11 |
| `Couch_Medium1` | koltuk | kullanımda yerleşim yok (0 adet) | — |
| `Bed_Bunk` | **kullanılmıyor** | pakette tek kişilik yatak yok; oda kuralı bozulmasın | — |

**Materyal:** FBX dönüştürücüsünün şablonu (metallic 0.4 / roughness 0.415) normalize
edilir: ahşap/boya → metalness 0.04 / roughness 0.62; `Gold`/`Metal` → 0.9 / 0.3;
`Mirror` → 1.0 / 0.04; `Glass` → kütüphanenin şeffaf camı. Taban renkleri korunur.

**Yedek yol:** dosya yok / ağ hatası / bozuk GLB → varlık `available=false` olur,
`buildScene` prosedürel geometriyi çizmeye devam eder; oyun boş kalmaz
(`tests/unit/assets.test.mjs`, `tests/integration/scene.test.mjs`).

**Maliyet:** 57 statik yerleşim yalnız **6 InstancedMesh** (malzeme başına) + ~70
kapı kanadı mesh'i; toplam ~13,7 bin üçgen (bütçe: 40 bin).

## 7. Sınırlar

- Kit 10 türle sınırlı; `shelfUnit`, `crate`, `locker`, `counter`, `toilet`, `sink`
  gibi türler hâlâ primitif hatta.
- Quaternius CC0 GLB'leri r16'da bağlandı (TD-04 kapandı); **ranza** modeli oda
  kuralı gereği kullanılmıyor, **koltuk** için yerleşim yok.
- Varlık ölçekleri ellerle seçilmiş oranlarla bozuluyor (lavaboda en-boy 1.4×);
  ideal çözüm yerleşim ölçülerini modele göre yeniden üretmek — bu turda
  "yerleşim değişmesin" kuralı gereği yapılmadı.
- GLB'ler çalışma anında indirilir (ilk açılışta ~170 KB); Service Worker önbelleği
  ayrı bir iş.
- NPC'lerde iskelet/skinning yok; GLB'ler morph target taşır ama kemik/klip içermez.
- Cihazda FPS ölçülmedi; üçgen sayıları koddan hesaplanır, ölçüm değildir.

## 6e. HDRI ortam hattı (r17)

Sahne aydınlatması artık **gerçek HDRI** kullanır: `RoomEnvironment` (prosedürel
stüdyo kutusu) yedek yola indi.

```
public/models/hdri/sky.hdr (256×128 RGBE, 97 KB)
        │  HDRLoader (vendor)                     ← tarayıcıda yalnız bu çalışır
        ▼
  eşlenik küre doku (HalfFloat, EquirectangularReflectionMapping)
        │  PMREMGenerator.fromEquirectangular()   ← ön filtre: pürüzlülük → mip
        ▼
  PMREM küp doku ──┬─► scene.environment  (intensity 0.65)
                   └─► scene.background   (intensity 0.75, blurriness 0.35)
                        environmentRotation = backgroundRotation = 0.7° (güneş hizası)
```

**Üretim (derleme zamanı, bir kez):**

```bash
npm pack @pmndrs/assets@1.7.0 && tar -xzf pmndrs-assets-1.7.0.tgz
# package/hdri/sky.exr (base64 gömülü JS modülünden çıkarılmış hâli)
npm pack three@0.188.0 && tar -xzf three-0.188.0.tgz
# package/examples/jsm/loaders/EXRLoader.js + libs/fflate.module.js → kardeş dizinler
THREE_EXR_LOADER=/yol/loaders/EXRLoader.js \
  node tools/assets/hdri-from-exr.mjs sky.exr public/models/hdri/sky.hdr --scale 0.5
```

**Neden 512×256 EXR değil, 256×128 `.hdr`:** tarayıcıya EXR çözücü (EXRLoader +
fflate ≈ 300 KB kod) göndermemek için; 512 KB yarım-float doku yerine 97 KB dosya.
IBL için 256×128 fazlasıyla yeterli, arka plan `backgroundBlurriness = 0.35` ile
zaten yumuşatılıyor.

**İki tuzak (ikisi de testle kilitli):**

| Tuzak | Sonuç | Çözüm |
|---|---|---|
| Satır sırası | `EXRLoader` `flipY: false`, `HDRLoader` `flipY: true` → gökyüzü **baş aşağı** gelir | Dönüştürücü satırları **ters** yazar; `environment.test.mjs` güneşin ufkun üstünde olduğunu doğrular |
| Renk uzayı/eşleme | `texture.mapping` boş kalırsa PMREM eşlenik küre sanmaz | `loadHdriTexture()` `EquirectangularReflectionMapping` + `LinearSRGBColorSpace` atar |

**Güneş hizası (`ENVIRONMENT.hdri.rotationDeg = 0.7`):** sahne güneşi
`DirectionalLight(17, 24, 12)` → azimut 35.2°, yükseklik 49.0°. HDRI'nin ölçülen
güneşi azimut 34.5°, yükseklik 48.5° (en parlak %0.02'nin ağırlıklı yönü). Fark
0.7°; `environmentRotation.y` bu kadar döndürülerek gökyüzündeki güneş sahne
güneşiyle aynı yere oturtulur (yansıma ve gölge yönü tutarlı). Ölçüm:
`node tools/preview/render-env.mjs` → "güneş: azimut 34.5°, yükseklik 49.1°".

**Yedek yol:** dosya yok / 404 / bozuk başlık / PMREM hatası → `RoomEnvironment`
prosedürel ortamı (intensity 0.55) kurulur; o da olmazsa sahne yansımasız açılır.
`disposeEnvironment()` PMREM hedefini + dokuyu bırakır ve `scene.background` /
`environmentRotation` / `intensity` alanlarını **kurulum öncesi** değerlerine
döndürür (profil değişiminde arka plan rengi geri gelir).

## 6f. Prosedürel PBR haritaları (r18)

Yüzeyler artık albedo + **normal** + **ORM** üçlüsüyle çizilir. Haritalar
`src/render/surface-textures.js` içinde **piksel düzeyinde** üretilir (canvas yok):
bu sayede Node'da test edilebilir, deterministiktir ve GPU'suz önizleme araçları
gerçek dokuyu çizebilir.

```
SURFACES[surface].height(u,v)  ──►  heightField (Float32Array)
        │                                  │
        │ Sobel                            │ 3×3 kutu bulanıklık
        ▼                                  ▼
   normal haritası (RGBA8)          ORM haritası (RGBA8)
   r,g = nx,ny · b = nz             r = AO · g = pürüzlülük ÇARPANI · b = metaliklik
```

| Kural | Gerekçe |
|---|---|
| Periyodik gürültü kafesi (`tileNoiseXY`, eksen başına hücre) | Doku dikişsiz olmalı; dikiş duvar tekrarında çizgi olarak görünür. Anizotropik yüzeyler (ahşap lifi, fırça izi) eksen periyoduyla üretilir |
| ORM **çarpan** (1 civarı) | `material.roughness`/`metalness` katalogda kalır; harita yalnız yüzey içi değişim ekler → katalog tek doğruluk kaynağı olmaya devam eder |
| Tek ORM dokusu, üç yuva | `aoMap` .r, `roughnessMap` .g, `metalnessMap` .b (glTF kuralı, three r188) → 3 doku yerine 1 |
| Yarım çözünürlük | `textureSize/2`; bellek bütçesi `docs/performance.md` §1a2 |
| `surface|repeat` önbelleği | Aynı yüzeyi paylaşan malzemeler (wall/ceiling/wallAccent) tek dokuyu kullanır |
| `bumpMap` kaldırıldı | Normal haritası zaten var; ikisi birlikte çift perturbasyon ve fazladan örnekleme demekti |

## 6g. Işın izleme araçları (r19)

İki araç, tek çekirdek (`src/render/raytracer.js`: kutu → üçgen, medyan bölmeli BVH,
Möller–Trumbore, `occluded` / `traceClosest`, altın açı yön üretimi):

| Araç | Nerede çalışır | Ne üretir |
|---|---|---|
| `src/render/ao-bake.js` | Oyunda, açılışta 1× | Ortam örtülmesi çarpanı (instance rengine çarpılır) |
| `tools/preview/render-rt.mjs` | Yalnız geliştirmede | `docs/onizleme/rt-r19-yol-izleyici.png` |

```bash
# kanıt görüntüsü (3 panel, 448×294, 32 spp ≈ 8,5 dk tek çekirdek)
node tools/preview/render-rt.mjs docs/onizleme/rt-r19-yol-izleyici.png \
  --views tools/preview/views-rt-r19.json --width 448 --height 294 --spp 32
# güneşe bakan pencerelerden otomatik kadraj + dış görünüm
node tools/preview/render-rt.mjs çıktı.png --auto-views 2 --ext --spp 24
```

Kararlar:

| Kural | Gerekçe |
|---|---|
| Şeffaf materyaller (cam) BVH'ye **girmez** | Işık geçirsin: iç mekân huzmeleri ancak böyle görünür (oyun içinde cam normal çizilir) |
| Difüz tahminci `albedo × L` (çarpan yok) | Kosinüs ağırlıklı örneklemenin doğru tahmincisi; keyfî 0,55 sönümleme iç mekânı karartıyordu |
| Gökyüzü ışınımı 6'da tavanlanır | HDRI güneş diski (10³–10⁴) difüz sekmede ateşböceği üretir; doğrudan güneş analitik eklendiği için kayıp görünmez |
| Kenar korumalı yumuşatma (derinlik + normal) | 32 spp'de karanlık iç mekân gürültülü kalıyor; ışın sayısını 4× artırmak yerine SVGF'nin tek adımı uygulanır |
| Otomatik pozlama (persentil) | Sabit çarpan ya iç mekânı siyah ya dış mekânı patlamış gösteriyordu |

**Renkler kataloğa taşındı:** r18 öncesinde `wall`, `facade`, `ceiling`, `trim` gibi
anahtarların renkleri yalnız `materials.js` içinde duruyordu (`CATALOG_EXEMPT`).
Artık `PBR_CATALOG` 36 malzemenin rengini/pürüzlülüğünü taşır; istisna listesinde
yalnız **vertex rengiyle** boyanan kit malzemeleri kalır. Böylece "katalog tek
doğruluk kaynağı" ilkesi gerçekten geçerli (ve önizleme araçları gerçek renkleri çizer).

