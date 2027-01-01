# 3B varlık lisansları

## three.js

- Sürüm: 0.188.0 (r188)
- Konum: `vendor/three/`
- Lisans: MIT — `vendor/three/LICENSE`
- Kullanılan modüller: `three.module.js`, `three.core.js`, `addons/loaders/GLTFLoader.js`,
  `addons/utils/BufferGeometryUtils.js`, `addons/utils/SkeletonUtils.js`,
  `addons/environments/RoomEnvironment.js`, `addons/loaders/HDRLoader.js` (r17)

## Proje kit nesneleri (Tur C) — `public/models/kit/`

- Üretim: `tools/assets/build-kit.mjs` (kaynak kod: `src/world/kit.js`)
- Lisans: proje kodu ile aynı (bu depoda üretildi, dış varlık değil)
- Dosyalar: 10 GLB + `kit-parts.json` (Blender girdisi), toplam 352 KB
- Deterministik: aynı parça listesi bayt bayt aynı GLB'yi üretir
  (`tests/unit/kit-glb.test.mjs` → "GLB yazıcı deterministik")
- Blender çıktısı (`public/models/kit/blender/`) üretilirse aynı lisansla dağıtılır

## Quaternius — Ultimate House Interior Pack

- Konum: `public/models/*.glb` (7 dosya) + `ASSET-LICENSE.txt`
- Lisans: **CC0 1.0 Universal** (kamu malı)
- Kaynak: https://quaternius.com/packs/ultimatehomeinterior.html
- Ölçülen dünya uzayı sınırları (m) ve önerilen ölçek:

| Dosya | Genişlik × Yükseklik × Derinlik | Önerilen ölçek |
|---|---|---|
| `Bathroom_Mirror1.glb` | 0.648 × 0.930 × 0.102 | 2.5 – 3.0 |
| `Bathroom_Sink.glb` | 1.389 × 1.447 × 0.815 | ≈ 0.42 (yOffset −minY) |
| `Bed_Bunk.glb` | 2.169 × 3.031 × 3.997 | 0.55 – 0.60 |
| `Couch_Medium1.glb` | 4.688 × 1.910 × 2.203 | ≈ 0.42 |
| `Door_1.glb` | 1.736 × 4.188 × 0.420 | ≈ 0.525 |
| `Door_Double.glb` | 3.483 × 4.188 × 0.430 | ≈ 0.525 |
| `Window_Large1.glb` | 1.832 × 1.698 × 0.141 | ≈ 0.65 |

**Durum (r16):** GLB'ler artık **sahneye yükleniyor** (`src/render/assets.js`).
Yukarıdaki ölçek tablosu yerine, mevcut yerleşim ölçülerine oturan eksen-başına
ölçek kuralı kullanılıyor (ayrıntı: `docs/asset-pipeline.md` §6d):

| Varlık | Kullanım | Ölçek kuralı | Adet |
|---|---|---|---|
| `Door_1.glb` | tek kanatlı kapı kanadı | x = kanat genişliği, y = kapı yüksekliği, z = 5 cm levha | 17 |
| `Door_Double.glb` | çift kanatlı kapı | iki düğüm ayrı menteşeye pişer | 18 kanat |
| `Window_Large1.glb` | pencere | x/y açıklığı tam doldurur | 36 |
| `Bathroom_Mirror1.glb` | ayna | genişlik/yükseklik tam oturur | 10 |
| `Bathroom_Sink.glb` | lavabo | x/z ayak izine, y yuvaya (oran ≤ 1.8×) | 11 |
| `Couch_Medium1.glb` | koltuk | yerleşimde koltuk yok → kullanılmıyor | 0 |
| `Bed_Bunk.glb` | ranza | **kullanılmıyor**: oda kuralı "4 tek kişilik yatak" | 0 |

Tüm modellerde tek bir FBX2glTF şablonu malzemesi vardır (metallic 0.4,
roughness 0.415) ve **doku yoktur**; kütüphane bu değerleri isim eşlemesiyle
normalize eder (`normalizeMaterial`), taban renkleri korunur. Cam, kütüphanenin
şeffaf cam malzemesine bağlanır. Lisans yükümlülüğü yok (CC0), künye yine de
`public/models/ASSET-LICENSE.txt` + bu belgede tutulur.

## Poly Haven — Sky HDRI (r17) — `public/models/hdri/`

- Konum: `public/models/hdri/sky.hdr` (256×128 RGBE, 97 KB)
- Lisans: **CC0 1.0 Universal** (kamu malı) — https://polyhaven.com/license
- Kaynak: Poly Haven "Sky" HDRI; dağıtım zinciri `@pmndrs/assets@1.7.0`
  (npm, `CC0-1.0`, `hdri/sky.exr`) → `tools/assets/hdri-from-exr.mjs` ile
  512×256 EXR'den **yarısı ölçekte** RGBE `.hdr`'a çevrildi.
- Dönüşüm tarifi ve tuzaklar: `docs/asset-pipeline.md` §6e.
- Lisans yükümlülüğü yok (CC0); künye yine de burada ve dosya başlığında
  (`#?RADIANCE` yorumu) tutulur.
- Ölçülen değerler (test: `tests/unit/environment.test.mjs`): ortalama parlaklık
  0.69, güneş tepe değeri ≈ 6.4×10³, yukarı bakan yarıküre ışınımı/π ≈ 0.45.

## Prosedürel dokular

`src/render/materials.js` içindeki tüm dokular çalışma anında `canvas` ile üretilir;
harici görsel dosyası yoktur, lisans sorunu doğurmaz.
