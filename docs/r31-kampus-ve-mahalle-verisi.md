# r31 — Kampüs + mahalle: Aşama 1 (coğrafi veri) ve Aşama 2 (gerçek ölçekli blok plan)

**Durum:** Aşama 1 **kapandı** (veri var / yok listesiyle). Aşama 2 **kısmen** tamam:
mahalle ölçeğinde 3B blok planı üretildi. Kampüs (okul + pansiyon + bahçe) geometrisi
**veri yokluğu nedeniyle üretilmedi** — uydurulmadı.

---

## 1. Veri kaynakları — ne indirilebildi, ne indirilemedi

| Kaynak | Durum | Sonuç |
|---|---|---|
| Overpass API (`overpass-api.de`) | ❌ 000 | OSM bina/yol/alan verisi **yok** |
| OSM API (`/api/0.6/way/454554767`) | ❌ 000 | Way 454554767 geometrisi **doğrulanamadı** |
| MEB okul sitesi + resmî fotoğraflar | ❌ 000 | Cephe/kat/pencere referansı **alınamadı** |
| Nominatim / DEM servisi | ❌ 000 | Mahalle sınırı ve arazi yüksekliği **yok** |
| Kullanıcının uydu görüntüsü | ✅ | Ölçülerek vektöre çevrildi (r30) |
| Kullanıcının verdiği koordinat (38.35203 / 34.01513) | ⚠️ beyan | Çapraz kontrol edilemedi |

Üç deneme (r29, r30, r31) aynı sonucu verdi: bu ortamdan dış harita servisi erişilemiyor.
Kural gereği (§1, §19) **eksik veri uydurulmadı**.

## 2. Elimizde gerçekten ne var?

**Mahalle — var** (`data/imagery/neighborhood.site.json`, uydu görüntüsünden, ±30 m):

| Katman | Adet | Not |
|---|---|---|
| Bina ayak izi | **389** | yönlü dikdörtgen, cadde yönü korunur |
| Yol yüzeyi | **3.221** parça | gri maske + RLE şeritleri |
| Toplam bina alanı | 14.06 ha | ortalama 361 m² |
| Bina yüksekliği | varsayım | 6.2 / 9.3 / 12.4 / 15.5 / 18.6 m (2–6 kat) |

**Kampüs — yok** (`src/data/campus.js`, her parsel `geometry: null`):

| Parsel | Neden yok |
|---|---|
| Ana okul binası | ayak izi/kat/cephe verisi yok (OSM + fotoğraf erişilemedi) |
| Pansiyon | r27 iç mekânı hazır; **arazideki yeri ve yönü bilinmiyor** |
| Bahçe / duvar / kapı | sınır geometrisi yok |
| Spor salonu, basketbol, futbol | varlık ve konum doğrulanmadı |

Bu yüzden `campusGeometryAvailable()` **false** döner ve `resolvedCampusParcels()` **boştur**.
Dış dünya kurucusu bu boşlukları sessizce doldurmaz; çağıran taraf eksik olarak raporlar.

## 3. Koordinat sistemi (§7)

- EPSG:32636 (UTM 36N), 1 birim = 1 m, **+X doğu, +Z güney, Y yukarı**.
- Yerel başlangıç: okul noktası (`SITE.origin`). Tek dönüşüm: `src/data/geo.js`
  (`toUtm` / `fromUtm` / `createLocalFrame` / `worldDistance`).
- Doğrulama: uydu kadraj merkezi ↔ okul = **881 m** (haversine) — görüntü georeferansı bu
  mesafeyle tutarlı.
- Mahalle verisi bu çerçevede üretildi: binalar x ∈ [−31, 1660] m, z ∈ [−735, 38] m.
  Yani okul, veri setinin **güney-batı köşesinde**; kadraj okulu ve pansiyonu kapsamıyor.

## 4. Aşama 2 çıktısı — 3B blok planı (yazılım rasterizer, GPU'suz)

`tools/preview/render-blockout.mjs` — site verisinden izometrik/üstten 3B çizim.
Bu bir **oyun ekran görüntüsü değildir**; aynı veriden aynı kütleyi üreten bağımsız bir
rasterizer (bu ortamda tarayıcı/GPU yok).

| Görsel | Ne gösterir |
|---|---|
| `docs/onizleme/r31-karsilastirma.png` | üstte kaynak uydu görüntüsü + yeşil ayak izleri, altta aynı alanın 3B üstten görünümü |
| `docs/onizleme/r31-mahalle-ustten.png` | 389 bina, çatı kütleleri, yol şeritleri |
| `docs/onizleme/r31-mahalle-kusbakisi.png` | 1 km'lik kuş bakışı, çatı/eğim okunuyor |
| `docs/onizleme/r31-sokak-yakin.png` | 420 m'lik sokak ölçeği: bina–yol–bahçe dokusu |

Karşılaştırmada görülenler: yoğun apartman sırası kuzey-doğuda doğru yerde; ana cadde
hattı ve ara sokak dokusu örtüşüyor; yol maskesi gerçek yoldan **daha geniş** (kaldırım,
avlu ve boş toprak da maskeye giriyor) — bu bilinen ve etiketlenmiş bir sınır.

## 5. Testler

`tests/unit/campus-data.test.mjs` — 7 test:

1. `dataStatus` **partial** ve gerekçesi yazılı.
2. Okul çıpası kullanıcı koordinatıyla aynı, `coordinateVerified: false` (çevrimdışı doğrulanamadı).
3. Doğrulanmamış parselin **geometrisi yok** (uydurma ayak izi yasak).
4. Pansiyonun okula göre konumu `null` (rastgele yerleştirilmedi).
5. Mahalle JSON'u diskte; sayaçlar dosyayla birebir.
6. Eksik katmanlar listelenmiş (kaldırım, çit, ağaç, POI, DEM…).
7. `campusStatus()` tek bakışta özet.

Tam paket: **519/519** (512 + 7).

## 6. Aşama 3–6 için gereken veri (engelleyici)

Aşağıdakilerden **biri** gelmeden okul bahçesi ve pansiyon–okul bağlantısı modellenemez:

1. **OSM dışa aktarımı** — `overpass-turbo.eu` → `way(454554767); >; out geom;` + 400 m çevresi
   (`out geom` ile). JSON dosyası `data/osm/` içine bırakılır, `ingest-osm.mjs` işler.
2. **Okul + bahçe uydu görüntüsü** — okul merkezli, ölçek çubuğu görünür, en az 400 × 400 m.
   (Kampüs ayak izleri, bahçe duvarı, sahalar bu görüntüden ölçülerek çıkarılabilir.)
3. **Resmî cephe fotoğrafları** (okul + pansiyon) — yalnız mimari referans, doku değil.

Bunlar gelince sıradaki iş: kampüs parselleri → `src/data/campus.js` geometrisi →
`src/world/exterior/` kampüs modülleri → kapıdan kesintisiz çıkış → yaya rotası → görsel kanıt.

## 7. Lisans

- Uydu görüntüsü **yalnız vektör türetimi** için kullanıldı; doku olarak paketlenmedi.
- Üretilen veri `provisional: true`, `derivedFrom: 'imagery'`, `textureUse: 'none'`.
- OSM verisi kullanıldığında `© OpenStreetMap contributors` atfı zorunlu (`site-context.js`).

## 8. Bu turda değişen dosyalar

- `src/data/campus.js` (yeni) — kampüs parselleri, mahalle veri bildirimi, durum özeti
- `src/data/site-context.js` — `dataStatus: 'partial'` + yeni gerekçe
- `tools/preview/render-blockout.mjs` (yeni) — yazılımsal 3B blokout
- `tools/map/extract-imagery.mjs` — yol maskesi parametreleri + genişletme notu
- `tests/unit/campus-data.test.mjs` (yeni) — 7 test
- `docs/onizleme/r31-*.png` (yeni) — 4 görsel kanıt
