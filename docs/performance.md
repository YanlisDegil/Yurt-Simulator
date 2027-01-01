# Performans protokolü

## 1. Sahne bütçesi (bu sürüm — kod sayımı, cihazda ölçülmedi)

Bu tablo **koddan sayılan** değerlerdir. Gerçek telefon FPS'i bu depoda henüz
ölçülmedi (bkz. `docs/known-gaps.md`); cihaz ölçümü yapılmadan "ölçüldü" denmez.

| Öğe | Değer | Not |
|---|---|---|
| Görsel parça (instancing) | 3.370 | 1.413 mimari + 1.957 mobilya (253 öğe artık kit hattında) |
| Kit yerleşimi | 253 | 10 nesne türü, 22 ölçü varyantı, 138.016 üçgen (tüm bina) |
| Mobilya öğesi | 558 | 434 → 558 (lamba, poster, raf, terlik, çanta, saat, sebiller, etüt masaları) |
| InstancedMesh grubu | 45+? / 232+61 / 355+… | Parça öbekleri + kit öbekleri (kat+sektör ayrımı) |
| Kapı kanadı | 36 | Ayrı mesh (etkileşimli, birleştirilmez) |
| Tabela | 66 → 4 birleşik geometri | Kat başına tek atlas dokusu |
| Çarpışma kutusu | 661 | 327 mimari + 334 mobilya |
| Yürüme yüzeyi | 94 | Döşeme + basamak + sahanlık |
| Işık kaynağı | 72 tanım / 2–7 aktif | Havuz: oyuncuya en yakın N |
| Kit öbekleri (Orta profil) | 61 | 6 bodrum · 21 zemin · 15 birinci · 19 ikinci kat |
| Çizim çağrısı (kare başına, tahmin) | ~100–140 | Yalnız oyuncunun katındaki öbekler + 4 tabela + kapı kanatları + zemin/gökyüzü |

Statik mimari ve mobilya birleştirildiği için parça sayısı çizim çağrısına dönüşmez;
**çizim çağrısı parça sayısından bağımsızdır**. Kat+sektör ayrımı sayesinde kamera bir
kattayken diğer üç katın instance'ları frustum dışında kalır ve GPU'ya gitmez.

## 1a. Ortam haritası maliyeti (r17)

| Öğe | Değer | Not |
|---|---|---|
| HDRI indirme | 97 KB (`.hdr`, 256×128 RGBE) | Yalnız orta/yüksek profilde; düşükte hiç indirilmez |
| Kaynak doku belleği | 256×128 × RGBA half-float = 256 KB | PMREM'e kopyalandıktan sonra **bırakılır** |
| PMREM küp doku | 256² × 6 × RGBA16F + mip zinciri ≈ 1,5 MB VRAM | `scene.environment` + `scene.background` aynı doku |
| Kurulum süresi | PMREM `fromEquirectangular` ≈ birkaç ms (GPU) | Kalite değişiminde yeniden üretilir |

## 1a2. PBR harita bütçesi (r18)

Haritalar `src/render/surface-textures.js` içinde üretilir; **yüzey + tekrar** başına
bir kez (`materials.js` önbelleği). Aynı yüzeyi paylaşan malzemeler tek doku kullanır:
10 benzersiz yüzey → **20 doku** (normal + ORM), albedo canvas'ları hariç.

| Profil | `textureSize` | Harita kenarı | Doku sayısı | RGBA8 bellek (+mip) |
|---|---|---|---|---|
| Düşük | 128 | 64 | 20 | ≈ 0,5 MB |
| Orta | 256 | 128 | 20 | ≈ 2,0 MB |
| Yüksek | 512 | 256 | 20 | ≈ 8,0 MB |

Haritalar RGBA8'dir (kayıpsız, sıkıştırma yok); `generateMipmaps` açık. Üretim süresi
orta profilde ≈ 40 ms (açılışta bir kez, kalite değişiminde yeniden). Kalite düşürme
haritaları küçültür, **sayısını** değiştirmez.

## 1a3. Işın izlemeli AO ve parçacık bütçesi (r19)

**AO fırınlama** (`src/render/ao-bake.js`) açılışta **bir kez** çalışır; kare başına
maliyeti sıfırdır (instance rengine çarpılmış hâli hazırdır).

| Profil | Yüz başına ışın | Örtücü üçgen | BVH düğümü | Ölçülen süre (Node, 12 çekirdek CPU) |
|---|---|---|---|---|
| Düşük | 0 (kapalı) | — | — | 0 ms |
| Orta | 1 | ≈ 35 400 | ≈ 16 000 | **≈ 300 ms** |
| Yüksek | 2 | ≈ 35 400 | ≈ 16 000 | **≈ 420 ms** |

Ölçüm: 3 083 parça (`world.parts`), yüz başına örnek × 6 yüz + 6 "gömülü yüz" probu.
Parçaların %0'ı değil **tamamı** örneklenir; 10 cm küpten küçük parçalar (cam çıtası,
vida) örtücü havuzuna girmez (BVH ≈ %4 küçülür, görüntü aynı). Süre mobilde 2–3×
olabilir; yükleme ekranı "Işın izleme (AO) fırınlanıyor…" mesajını gösterir.
Profil değişiminde **yeniden hesaplanmaz** (`world` kalıcıdır, AO ona yazılır).

**Parçacıklar** (`src/render/particles.js`): tür başına bir `Points` nesnesi (3 çizim
çağrısı), özel shader yok.

| Profil | Toplam | Toz | Buhar | Kar | Ekran dışı |
|---|---|---|---|---|---|
| Düşük | 0 | — | — | — | sistem kurulmaz |
| Orta | 220 | 99 (33 pencere × 3) | 44 (4 sebil × 11) | 77 | — |
| Yüksek | 420 | 189 | 84 | 147 | — |

Kare maliyeti: 220 zerre için ≈ 0,05 ms CPU (arabellek kopyası) + 3 çizim çağrısı;
dolgu oranı ihmal edilebilir (sprite 2–5 px). Duraklatılmış oyunda `update` çağrılmaz →
parçacık **boşuna kare çizdirmaz** (YS-05-03 kuralı korunur).

## 1b. Instancing ve culling (Tur B — YS-05-11 / YS-05-12)

`src/render/instancing.js` parçaları `kat|sektör|geometri|malzeme|gölge` anahtarıyla
öbeklere ayırır. Sektör = z ekseninde `sectorSize` metre genişliğinde dilim.

| Profil | `sectorSize` | Öbek bütçesi | Gerçek öbek | Ayrıştırma |
|---|---|---|---|---|
| Düşük | 28 m | 90 | 49 | global (tüm bina tek öbek seti) |
| Orta | 18 m | 300 | 257 | kat + sektör |
| Yüksek | 9.4 m | 520 | 403 | kat + sektör (4 dilim) |

Bütçe aşılırsa ayrıştırma sırayla **sektör → kat → global** düşer; mobilde draw-call
patlaması olmaz. Her öbek `InstancedMesh` + `computeBoundingSphere()` olduğu için
three.js frustum culling'i gerçekten çalışır.

Ölçülen kat dağılımı (Orta profil, öbek sayısı): bodrum 52 · zemin 70 · 1. kat 68 ·
2. kat 67.

**Prosedürel örnekleme (tekrar hissi kırma):** `src/render/variation.js` her instance'a
parçanın varlık kimliğinden türetilen **deterministik** ton verir:
`setColorAt()` ile taban renk 0.90–1.07 arasında çarpılır, ±0.02 sıcak/soğuk sapma eklenir.
Küçük dekor parçaları (≤0.8 m) ayrıca 0.975–1.025 arası ölçek sapması alır; büyük
parçalar nötr kalır ki derzler açılmasın. Mimari (duvar/döşeme/basamak) **tamamen nötr**:
duvarlarda leke görüntüsü oluşmaz. Rastgelelik yoktur — aynı sahne her açılışta aynı
görünür, testler tekrarlanabilir (`tests/unit/variation.test.mjs`).

Bu sürümde tonlanan instance sayısı: **4.286** (tüm mobilya parçaları).

**Kit nesneleri (Tur C):** 10 mobilya türü kendi geometrisiyle çizilir
(`docs/asset-pipeline.md`). Nesne başına tek `InstancedMesh`; geometri
`tür + ölçü` başına önbelleğe alınır (22 varyant). Orta profilde 61 kit öbeği,
kat başına 6–21. Toplam kit üçgeni 138.016 (tüm bina); kat culling'i ile kare
başına ~35.000.

**Doku kabartması (r18):** paylaşılan `grain` bump dokusu kaldırıldı; yüzey başına
**normal + ORM** haritası üretiliyor (aşağıdaki bütçe tablosu).

**Gölge dondurma:** `renderer.shadowMap.autoUpdate = false`; gölge haritası yalnızca
kapı hareket ettiğinde (`doors.update()` > 0 → `requestShadowUpdate()`), sahne/profil
yeniden kurulduğunda ve ilk karede çizilir. Statik güneş + statik mimari için kare
başına gölge geçişi tamamen kalkar (YS-05-12). Dinamik nesne eklendiğinde (NPC) aynı
`requestShadowUpdate()` çağrılmalıdır.

## 2. Kalite profilleri

| Profil | DPR | Gölge | Gölge haritası | Nokta ışığı | Doku | Anizotropi | Ortam |
|---|---|---|---|---|---|---|---|
| Düşük | 1.0 × 0.85 | Kapalı | — | 2 | 128² | 2 | Kapalı |
| Orta | 1.5 | Açık | 1024² | 4 | 256² | 4 | Açık |
| Yüksek | 2.0 | Açık | 2048² | 7 | 512² | 8 | Açık |

Profil değişimi sahneyi yeniden kurar (doku çözünürlüğü gerçekten değişir). Yeniden
kurulum ~150–300 ms sürer ve `loading` katmanı gösterilir; siyah kare oluşmaz.

## 3. Otomatik kalite (titremesiz)

- `sampleWindow = 2.0 s`, ortalama kare süresi.
- Ortalama > 26 ms → bir kademe düşür.
- Ortalama < 14 ms → bir kademe yükselt (en fazla 2 kez).
- İki değişiklik arasında en az **7 s** (`minChangeInterval`) → profil titremesi yok.

## 4. Baseline rota (PERF-003)

Aşağıdaki rota, en ağır yükü temsil eder. Her durakta 10 s beklenip ortalama FPS yazılmalıdır.

| # | Konum | Neden ağır |
|---|---|---|
| 1 | Giriş koridoru (0, 0, 11.4) | Başlangıç, tüm koridor görünür |
| 2 | Giriş holü (0, 0, −7.5) | Merdiven boşluğu + iki kat kesiti |
| 3 | Ana merdiven sahanlığı (2.5, 1.6, −13.0) | Tüm katlar üst üste görünür |
| 4 | 1. kat koridoru (0, 3.2, 2.0) | 10 oda + mobilya |
| 5 | 2. kat banyo (−4.5, 6.4, −3.5) | Islak hacim, seramik, aynalar |
| 6 | Yemekhane (4.2, 0, 4.0) | 48 sandalye + 8 masa, en yoğun mobilya |
| 7 | Etüt salonu (4.2, 6.4, 8.0) | 2 masa + 12 sandalye + raflar |

Ölçüm: Chrome DevTools Performans paneli (6× CPU yavaşlatma) + `F3` panelindeki
çizim çağrısı/üçgen sayısı. Sonuçlar cihaz adıyla birlikte bu dosyaya eklenmelidir.

**Bu sürümde ölçüm yapılmadı**: geliştirme ortamında tarayıcı bulunmuyor. Sayısal FPS
değerleri uydurulmadı; yalnızca yapısal bütçe (yukarıdaki tablo) verildi.

## 5. Bilinen riskler

- `InstancedMesh` sayısı 44; gölge geçişi (shadow pass) her karede aynı 44 grubu çizer.
  Gölge güncellemesi statik olduğu için `shadowMap.autoUpdate` kapatılabilir (bkz. TD-06).
- 36 kapı kanadı ayrı mesh; etkileşim gerektirdiği için birleştirilmedi.
- Etiket atlasları 4 doku; düşük profilde 128² doku ile aynı atlas üretilir.
