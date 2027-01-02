# r30 — Uydu görüntüsünden mahalle çıkarımı (OSM'siz)

**Durum:** aşama 1 tamam (bina ayak izleri + yol yüzeyi). Aşama 2 (yol ağı → oynanabilir 3D) henüz yok.
**Girdi:** kullanıcının verdiği Google Earth ekran görüntüsü, 1477×705 px, çekim tarihi 19.06.2025.
**Kapsam:** Mehmet Akif Ersoy Mahallesi, Aksaray Merkez.

> **Lisans sınırı:** görüntü yalnız **vektör türetimi** için kullanıldı; doku/katman olarak pakete
> konmuyor, depoya kopyalanmıyor. Üretilen her ayak izi `provisional: true` ve
> `derivedFrom: 'imagery'` işaretlidir. OSM atıfı mahalle verisi kullanıldığında geçerlidir;
> bu turda OSM verisi **kullanılmadı** (ağ kapalı).

## 1. Ölçek — tahmin değil, ölçüm

Ölçek çubuğu kırpıldı ve beyaz piksel koşuları sayıldı:

| Ölçüm | Değer |
|---|---|
| Ölçek çubuğu | **175 px = 200 m** |
| Yer çözünürlüğü | **1.1428 m/px** |
| Kadraj | **1.688 km × 0.806 km** |
| Kadraj merkezi | **38.3549361 N, 34.0245278 E** |
| Merkez ↔ okul (haversine) | **881 m** |

Kadraj merkezi, okul koordinatıyla (38.35203 / 34.01513, OSM Way 454554767) tutarlı çıktı;
bu yüzden piksel→dünya dönüşümü georeferanslı sayıldı. Belirsizlik **±30 m**.

Okul, kadrajın sol-alt köşesine düşüyor (piksel ≈ 21, 634) — yani görüntü mahallenin
tamamını değil, **okulun kuzey-doğusundaki 1.7 × 0.8 km'lik şeridi** gösteriyor.

## 2. Bina ayak izleri

Yöntem (`tools/map/extract-imagery.mjs`):

1. PPM okunur.
2. **Kiremit çatı rengi** maskesi: `r ≥ 118`, `r−g > 34`, `r−b > 55`, `g−b > −12`.
   (Gri beton çatı ve çıplak toprak bilerek dışarıda — ilk denemede toprak maskeye girip
   8379 sahte blob üretmişti.)
3. 4-komşuluk bağlı bileşenler.
4. İkinci momentlerden **yönlü dikdörtgen** → cadde yönü korunur, kutular eksene kilitlenmez.
5. Piksel → metre → dünya (UTM 36N yerel çerçeve).

Eleme: `minArea 40 m²`, `maxArea 9000 m²`, `minSide 4.5 m`, `maxSide 90 m`, `minFill 0.42`.

**Sonuç:** **389 bina**, 433 blob elendi, ortalama **361 m²**, toplam **14.06 ha**.
Görsel doğrulama: `docs/onizleme/uydu-iz-dogrulama.png` — yeşil ayak izleri kaynak
görüntüdeki kiremit çatılarla örtüşüyor.

**Bilinen eksik:** kiremit dışı çatılar (gri/beton, cam) ve gölgede kalan çatılar maskeye
girmiyor; birkaç büyük bina bu yüzden listede yok. Bu bir kapsam sınırı, hata değil.

## 3. Yol yüzeyi

`roadStrips()` — gri asfalt maskesi (renk saçılımı ≤ 20, parlaklık 78–200), 4 px hücreye
indirgeme (%45 eşiği), 3×3 genişletme (kesik maskeyi kapatmak için), satır bazlı RLE.

**Sonuç:** **953 şerit** (eksene hizalı dikdörtgen yüzey), `kind: 'road'`, `surface: 'asphalt'`.
Bunlar `areas[]` içine yazılır; `buildExteriorWorld` bunları yürünebilir zemin olarak alır.

**Bilinen eksik:** kaldırım, avlu, otopark da "yol" sayılabiliyor; yaya yolu / yeşil alan /
çit / kapı **henüz çıkarılmadı** (`paths`, `barriers`, `gates`, `trees`, `pois` boş).

## 4. Komutlar (yeniden üretilebilir)

```bash
node tools/map/extract-imagery.mjs <goruntu.png> \
  --meters-per-pixel 1.1428 --center-lat 38.3549361 --center-lon 34.0245278 \
  --min-fill 0.42 --max-side 90 --out data/imagery/neighborhood.site.json

node tools/preview/render-imagery-overlay.mjs <goruntu.png> \
  data/imagery/neighborhood.site.json docs/onizleme/uydu-iz-dogrulama.png

node tools/preview/render-site-plan.mjs --site data/imagery/neighborhood.site.json \
  docs/onizleme/mahalle-plani-r30.png
```

## 4b. Motor tarafından tüketim kontrolü

Veri r29'da yazılan dünya kurucusuna verildi (sahneye bağlanmadı, yalnız kurulum testi):

```
buildExteriorWorld(neighborhood.site.json)
  → chunk 98 · bina 389 · collider 389 · yürünebilir yüzey 3221 · alan 3221
```

Yani ayak izleri ve yol şeritleri mevcut chunk/LOD/collider hattından geçiyor. Eksik olan tek
şey bunun oynanabilir sahneye bağlanması.

## 5. Testler

`tests/unit/imagery-extract.test.mjs` — 3 test: gri asfalt şeride dönüşür, kiremit çatı yola
katılmaz, yatay komşu hücreler tek şeritte birleşir (RLE).

Tam paket: **512/512 geçti**.

## 6. Sırada ne var (dürüst liste)

1. **Yaya yolu / kaldırım / yeşil alan / çit / kapı çıkarımı** — şu an hiçbiri yok.
2. **Ağaç/peyzaj**: görüntüdeki taç izleri renk maskesiyle ayrılabilir; henüz denenmedi.
3. **Okul ve pansiyon parselleri**: okul kadraj kenarında (±30 m); pansiyon kadrajda
   işaretlenmedi. Bunlar için OSM/parsel verisi ya da kullanıcıdan yakın plan görüntü gerekir.
4. **3D'ye bağlama**: `neighborhood.site.json` → `buildExteriorWorld` → oynanabilir dış dünya.
   Veri hazır ama sahne bağlantısı ve LOD/instancing ayarları bu turda yapılmadı.
5. **OSM ile zenginleştirme**: ağ açıldığında `fetch-overpass.mjs 800` çalıştırılıp
   `ingest-osm.mjs` ile gerçek `name`/`building`/`highway` etiketleri eklenmeli; o zaman
   `provisional` bayrakları kalkar ve atıf metni zorunlu hale gelir.
