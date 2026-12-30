# 3B varlık lisansları

## three.js

- Sürüm: 0.188.0 (r188)
- Konum: `vendor/three/`
- Lisans: MIT — `vendor/three/LICENSE`
- Kullanılan modüller: `three.module.js`, `three.core.js`, `addons/loaders/GLTFLoader.js`,
  `addons/utils/BufferGeometryUtils.js`, `addons/utils/SkeletonUtils.js`,
  `addons/environments/RoomEnvironment.js`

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

**Durum:** Bu sürümde GLB'ler sahneye yüklenmiyor (bkz. YS-04-07, TD-04). Dosyalar
lisanslarıyla birlikte korunur; yükleme hattı yeniden bağlandığında yukarıdaki ölçekler
kullanılmalıdır. Tüm modellerde tek bir FBX2glTF şablonu malzemesi vardır
(metallic 0.4, roughness 0.415) ve **doku yoktur** — bu nedenle malzemeler isim eşlemesiyle
yeniden atanmalıdır.

## Prosedürel dokular

`src/render/materials.js` içindeki tüm dokular çalışma anında `canvas` ile üretilir;
harici görsel dosyası yoktur, lisans sorunu doğurmaz.
