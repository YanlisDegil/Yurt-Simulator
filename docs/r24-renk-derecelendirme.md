# r24 — Renk derecelendirme (color grading)

Bu sürüm, sahneye **tek geçişli renk derecelendirme** ekler: oyun içi saat
döngüsüne bağlı olarak renk sıcaklığı, kontrast, doygunluk, gölge/ışık dengesi
(lift-gamma-gain), vinyet ve film taneciği uygulanır. Amaç "filtre" değil, aynı
yurdun farklı saatlerde **farklı ışık altında** okunması.

Kanıt görseli: `docs/onizleme/renk-r24-derecelendirme.png`
(iç mekân + dış cephe × 6 preset).

---

## 1. Boru hattı

Sahne, HDR bir render target'a çizilir; derecelendirme geçişi tek tam ekran
quad'da şu sırayı uygular (JS ve GLSL **aynı sıra, aynı katsayılar**):

| # | Adım | Ne yapar |
|---|---|---|
| 0 | ACES filmic + sRGB | Render target tone-mapping uygulamaz (three r188: yalnız tuvale çizerken); bu yüzden geçiş ACES eğrisini ve sRGB kodlamayı kendisi uygular |
| 1 | Pozlama | `c *= exposure` |
| 2 | Beyaz dengesi | sıcaklık (turuncu↔mavi), tint (yeşil↔magenta) |
| 3 | Lift / Gamma / Gain | kanal başına (ASC CDL'in sadeleştirilmiş hâli) |
| 4 | Kontrast | 0.5 (veya preset pivotu) çevresinde |
| 5 | Doygunluk | Rec.709 luma çevresinde |
| 6 | Vinyet | merkezde 1, köşede `1 − vignette` (smoothstep) |
| 7 | Grain | deterministik, düşük genlikli tane |

**Neden ekran uzayı:** LUT tabanlı derecelendirme endüstride tone-mapping
sonrası görüntüye uygulanır. Böylece ACES çıktısı ile derecelendirme çakışmaz ve
yazılımsal önizleme (JS) GPU çıktısıyla aynı matematiği kullanır.

## 2. Presetler (`src/render/color-grade.js`)

| Preset | Saat | Karakter |
|---|---|---|
| `sabah` | 07:00–09:00 | soğuk, temiz gölgeler, hafif yüksek pozlama |
| `gunduz` | 09:00–16:30 | nötre en yakın, hafif sıcak beyazlar |
| `ikindi` | 18:00–19:30 | altın saat: sıcak, yüksek kontrast, turuncu gölge |
| `aksam` | 19:30–22:30 | tungsten: sıcak ışık, hafif mavi gölge |
| `gece` | 22:30–05:30 | soğuk, düşük doygunluk, güçlü vinyet |
| `notr` | — | kimlik (test ve "kapat" için) |

Geçişler ani değil: `GRADE_KEYFRAMES` ile gün doğumu/batımı **90 dakikaya**
yayılır ve komşu dakikalar arasındaki fark 0.01'in altında kalır (test edilir).
Her preset `Object.freeze` — çalışma zamanında kazara bozulmaz.

## 3. Kod yapısı

| Dosya | Görev |
|---|---|
| `src/render/color-grade.js` | presetler, saat çözümü, ACES/sRGB, `gradeRgb`, `applyGradeRgba`, `createColorGradePass`, GLSL kaynağı |
| `src/render/createRenderer.js` | geçişi kurar; `render()` geçişten geçirir, `resize()` hedefi eşitler, `dispose()` bırakır, `setGradeParams`/`setGradeEnabled` |
| `src/app/main.js` | her karede `gradeAt(clock.minutes)` → `setGradeParams`; debug HUD'da aktif preset |
| `tools/preview/render-grade-r24.mjs` | yazılımsal önizleme (kaynaktan 4×3 kanıt sayfası) |
| `tools/preview/views-grade-r24.json` | kanıt için iki kamera (yemekhane içi + dış cephe) |
| `tests/unit/color-grade.test.mjs` | 15 test: matematik + geçiş sözleşmesi |

Geçiş kapalıyken (`setGradeEnabled(false)`) sahne doğrudan tuvale çizilir;
görüntü aynı pozlamada kalır çünkü geçiş `toneMappingExposure` değerini
renderer'dan okur.

## 4. Doğrulama

| Komut | Sonuç |
|---|---|
| `npm test` | **480 test / 0 hata** (`color-grade` 15 test) |
| `npm run smoke` | 250 statik kontrol / 0 hata |
| `npm run build` | `yurt-2026-12-31-r24` |
| `npm run verify` | geçti |

Testlerin kapsadığı sözleşmeler: preset aralıkları, `notr` kimliği, saat
çözümünde sıçrama olmaması, ACES'in gri dengesi ve monotonluğu, sRGB turu,
pozlama/kontrast/doygunluk/sıcaklık/gama etkileri, vinyet, grain
determinizmi, tampon uygulamasının alfayı koruması, shader'daki uniform
listesi ve **adım sırası**, geçişin HDR hedefi / boyut / dispose davranışı.

## 5. Görsel kanıt

`docs/onizleme/renk-r24-derecelendirme.png` — 1382×1528, 6 preset × 2 sahne:

1. iç mekân / orijinal · ikindi · gece
2. iç mekân / sabah · gündüz · akşam
3. dış mekân / orijinal · ikindi · gece
4. dış mekân / sabah · gündüz · akşam

Üretim:

```bash
# 1) kaynak kareler (gerçek sahne + HDRI ortam ışığı)
node tools/preview/render-scene.mjs docs/onizleme/renk-r24-kaynak.png \
  tools/preview/views-grade-r24.json --env
# 2) derecelendirme sayfası (oyunun kendi matematiği)
node tools/preview/render-grade-r24.mjs
```

## 6. Sınırlar (dürüst rapor)

1. **Gerçek GPU çıktısı doğrulanmadı.** Ortamda tarayıcı/GPU yok. Kanıt,
   oyunun kendi JS matematiğiyle üretilmiş yazılımsal önizlemedir; WebGL
   geçişinin aynı adımları içerdiği kaynak + test düzeyinde denetlenir, gözle
   değil.
2. **ACES katsayıları three r188'den kopyalandı** (vendor/three/three.module.js).
   three sürümü yükseltilirse iki taraf birlikte güncellenmelidir; test yalnız
   gri dengesi ve monotonluğu doğrular, sayısal birebir eşleşmeyi değil.
3. **3B LUT / HDR kalibrasyon yok.** Parametreler sanat yönetimi kararıdır,
   ölçüm tabanlı (spektrofotometre) kalibrasyon yapılmadı.
4. **Bölgesel (power window / maske) derecelendirme yok**; tüm kareye tek
   geçiş uygulanır.
5. **Maliyet ölçülmedi**: HDR (HalfFloat) hedef + tam ekran quad, düşük
   profilde de açık. Gerçek cihazda FPS etkisi ölçülmedi (TD-02).
