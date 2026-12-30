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

## 7. Sınırlar

- Kit 10 türle sınırlı; `shelfUnit`, `crate`, `locker`, `counter`, `toilet`, `sink`
  gibi türler hâlâ primitif hatta.
- Quaternius CC0 GLB'leri (`public/models/*.glb`) hâlâ sahneye yüklenmiyor
  (bkz. `docs/known-gaps.md` TD-04); kit hattı bu boşluğun ilk gerçek ürünü.
- NPC'lerde iskelet/skinning yok; GLB'ler morph target taşır ama kemik/klip içermez.
- Cihazda FPS ölçülmedi; üçgen sayıları koddan hesaplanır, ölçüm değildir.
