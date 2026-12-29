# Performans protokolü

## 1. Sahne bütçesi (bu sürüm, ölçülen)

| Öğe | Değer | Not |
|---|---|---|
| Görsel parça | 5.259 | 1.413 mimari + 3.846 mobilya |
| InstancedMesh grubu | 44 | `kind|malzeme|gölge` başına bir çizim çağrısı |
| Kapı kanadı | 36 | Ayrı mesh (etkileşimli, birleştirilmez) |
| Tabela | 66 → 4 birleşik geometri | Kat başına tek atlas dokusu |
| Çarpışma kutusu | 674 | 325 mimari + 349 mobilya |
| Yürüme yüzeyi | 94 | Döşeme + basamak + sahanlık |
| Işık kaynağı | 72 tanım / 2–7 aktif | Havuz: oyuncuya en yakın N |
| Tahmini çizim çağrısı | ~120 | 44 instanced + 4 tabela + 72 kapı parçası + zemin/gökyüzü |

Statik mimari ve mobilya birleştirildiği için parça sayısı çizim çağrısına dönüşmez;
**çizim çağrısı parça sayısından bağımsızdır**.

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
