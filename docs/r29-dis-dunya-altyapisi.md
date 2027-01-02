# r29 — DIŞ DÜNYA ALTYAPISI (kampüs + mahalle) · AŞAMA 1–2

**Tarih:** 29.12.2026 · **Durum:** altyapı hazır, **harita verisi BLOKE**

---

## 0. Önce en önemli şey: veri indirilemedi

Kullanıcı talimatı §1: *"Öncelikle bu konumun coğrafi verilerini indir ve analiz et.
SADECE HARİTA EKRAN GÖRÜNTÜSÜNE BAKARAK ELLE TAHMİN YAPMA."*

Bu sandbox’ın dış ağ erişimi yalnızca şu adreslerle sınırlı:
`registry.npmjs.org`, `pypi.org`, `files.pythonhosted.org`, `github.com`,
`api.github.com`, `codeload.github.com`.

Ölçülen sonuçlar (curl, 8 sn zaman aşımı):

| Adres | Sonuç |
|---|---|
| `https://overpass-api.de/api/status` | **erişilemiyor** (000) |
| `https://overpass.kumi.systems/api/status` | **erişilemiyor** (000) |
| `https://www.openstreetmap.org/api/0.6/way/454554767.json` | **erişilemiyor** (000) |
| `https://nominatim.openstreetmap.org/reverse` | **erişilemiyor** (000) |
| `https://abdulhamidhanfenlisesi.meb.k12.tr/` | **erişilemiyor** (000) |
| `https://raw.githubusercontent.com/` | erişilemiyor (000) |
| `https://registry.npmjs.org/` | 200 (yalnızca paket kaydı) |

GitHub API üzerinden "Aksaray OSM extract" gibi depolar da arandı: sonuç yok.

**Sonuç:** okulun/pansiyonun ayak izi, bahçe sınırı, yollar ve mahalle binaları
**indirilemedi**. Bu yüzden hiçbir bina, yol veya mahalle geometrisi
**uydurulmadı**. Dış dünya, veri gelene kadar bilinçli olarak **boş** üretilir
(`status: 'missing'`); `docs/onizleme/site-plani-veri-yok.png` bunun kanıtıdır.

Veri iki yoldan gelebilir:
1. Sandbox’a `overpass-api.de` / `openstreetmap.org` erişimi açılır →
   `node tools/map/fetch-overpass.mjs 800`
2. Kullanıcı OSM dışa aktarımını (`.osm`, Overpass JSON veya GeoJSON) yükler →
   `node tools/map/ingest-osm.mjs <dosya>`

---

## 1. Bu turda kurulan altyapı

### 1.1 Coğrafi dönüşüm — `src/data/geo.js` (gerçek, testli)

- WGS84 → **UTM 36N (EPSG:32636)**, Snyder (USGS PP 1395) serisi.
- Yerel çerçeve: sitenin koordinatı (38.35203, 34.01513) → **(0, 0)**.
- Eksen sözleşmesi: **+X doğu, +Z güney, Y yukarı, 1 birim = 1 m** (oyun sözleşmesi).
- Doğrulanan değer: okul **E 588 699.05 · N 4 245 362.24**.
- Testler: gidiş-dönüş < 1 mm, dilim merkezinde E = 500 000, ölçek 0.9996,
  1 km kuzey → z ≈ −999 m, 1 km doğu → x ≈ +996 m, ters dönüşüm hatası < 1e−9°.

### 1.2 Site bağlamı — `src/data/site-context.js`

Gerçek konum, adres, OSM way kimliği, projeksiyon, atıf (© OpenStreetMap
contributors · ODbL 1.0), **veri durumu** ve doğrulanmamış kampüs bileşenleri
(`CAMPUS_PROGRAM`, her biri `verified: false`).

### 1.3 OSM hattı — `tools/map/`

| Araç | İş |
|---|---|
| `fetch-overpass.mjs` | 800 m yarıçap Overpass sorgusu, 3 uç nokta, ham JSON → `data/osm/`. Ağ yoksa **hata verir, boş veri yazmaz** |
| `ingest-osm.mjs` | Overpass JSON → site modeli (`src/data/site.generated.js`): bina ayak izi + yükseklik (`height` → `building:levels × 3.1` → tür varsayımı, **varsayım işaretli**), yollar (sınıf/genişlik/kaldırım), yaya yolları, alanlar, çit/duvar, kapı, ağaç, POI |
| `__fixtures__/make-sample.mjs` | **ÖRNEK VERİ** üreteci (kurgusal; test ve plan çizimi için) |

### 1.4 Dış dünya geometrisi — `src/world/exterior/`

`geometry.js`: poligon alanı, yol şeridi (merkez çizgi → dörtgenler), kaldırım
şeritleri, bina prizması + çatı (düz/eğimli), çit segmentleri, **chunk** indeksi
(128 m), **LOD** eşikleri (60/180 m).

`index.js` — `buildExteriorWorld(siteData)`:
- veri yoksa → `status: 'missing'`, boş listeler (uydurma yok);
- veri varsa → binalar (ayak izi, yükseklik, çatı, cephe ızgarası), yollar
  (şerit + kaldırım + bordür), yürünebilir yüzeyler, çarpışma kutuları
  (bina + çit + ağaç), chunk bölgeleri, `queryExterior` (LOD/yükleme).

### 1.5 Plan çizimi — `tools/preview/render-site-plan.mjs`

Site verisinden **üstten blok planı** PNG: yollar + kaldırım, yaya yolları,
binalar (tür rengi + yükseklik etiketi, varsayım `*` ile), alanlar, çitler,
kapılar, ağaçlar, 50 m ölçek çubuğu, kuzey oku, atıf.

- `docs/onizleme/site-plani-veri-yok.png` — gerçek durum (veri yok).
- `docs/onizleme/site-plani-ornek.png` — **ÖRNEK VERİ** (fiktif) ile hattın çalıştığının kanıtı.

---

## 2. Testler

| Dosya | Kapsam | Sonuç |
|---|---|---|
| `tests/unit/geo.test.mjs` | projeksiyon, eksenler, ölçek, ters dönüşüm | 6/6 |
| `tests/unit/osm-ingest.test.mjs` | sayım, yükseklik kaynağı, tür eşlemesi, yol genişliği, isim uydurmama | 5/5 |
| `tests/unit/exterior-world.test.mjs` | veri yok → geometri yok, prizma/çarpışma, şerit, çit, chunk, LOD | 6/6 |

Tam paket: **509 test, 0 hata** (`npm test`).

---

## 3. 20 maddelik talimata göre durum

| Aşama | Durum |
|---|---|
| 1 — Coğrafi araştırma | ⛔ **bloke** (ağ yok). Koordinat ve projeksiyon hazır; OSM verisi yok |
| 2 — Gerçek ölçekli harita | 🟡 hat hazır: sit verisi geldiği an bina/yol/alan üretilir |
| 3 — Kampüs ve bahçe | ⛔ okul binası, bahçe sınırı, spor alanları veri bekliyor |
| 4 — Mahalle | ⛔ OSM verisi bekliyor |
| 5 — Oynanış (dış dünya) | ⛔ dünya yokken bağlanacak bir şey yok |
| 6 — Optimizasyon | 🟡 chunk + LOD altyapısı hazır; gerçek veriyle ölçülecek |

**Yapılmayanlar (dürüstçe):** okul binası modeli, bahçe, spor alanları, mahalle
binaları, dış dünya yürüyüşü, NPC dış rotaları, tarayıcıda mobil performans
ölçümü. Bunların hepsi harita verisine bağlı ve veri yokken üretmek
"gerçekmiş gibi sunma" yasağını ihlal ederdi.

---

## 4. Veri geldiğinde ne olacak (tek komut zinciri)

```bash
node tools/map/fetch-overpass.mjs 800                     # ham OSM → data/osm/
node tools/map/ingest-osm.mjs data/osm/abdulhamidhan-fen-lisesi-r800.json
node tools/preview/render-site-plan.mjs                   # üstten blok planı
npm test                                                  # projeksiyon + geometri testleri
```

Sonrası (sıradaki aşamalar):
1. Okul/pansiyon ayak izlerinin OSM way kimlikleriyle eşlenmesi (`way/454554767`).
2. Pansiyonun mevcut iç dünyasının bu ayak izine oturtulması (iç plan korunur).
3. Dış duvar/kapı çarpışmaları + bahçe yürüyüşü.
4. Mahalle binalarının LOD'lu prizmaları ve yol ağı.
5. Oyuncunun pansiyon kapısından çıkıp okula/mahalleye kesintisiz yürümesi.

---

## 5. Lisans ve kaynaklar

- Harita verisi: **© OpenStreetMap contributors**, **ODbL 1.0**
  (https://www.openstreetmap.org/copyright). Atıf hem oyun içi bilgi ekranında
  hem plan görselinde hem `src/data/site-context.js` içinde tutulur.
- Google Maps/Earth döşemeleri **kullanılmadı/kazınmadı**.
- Okul ve pansiyon fotoğrafları yalnızca **mimari referans** olarak kullanılacak;
  izin olmadan doku olarak paketlenmeyecek (`docs/asset-licenses.md`).
