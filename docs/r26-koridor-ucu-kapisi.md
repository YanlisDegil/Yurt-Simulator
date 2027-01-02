> **r27 GÜNCELLEMESİ (29.12.2026):** Bu belgedeki bitiş kapısı korunuyor,
> ancak kapının arkasındaki alan **Mescit Holü değil TUVALET HOLÜ** oldu ve
> 1. kat kullanıcının gönderdiği referans plana göre yeniden dizildi.
> Güncel doğruluk kaynağı: `docs/r27-referans-plan-kat1.md`.

# r26 — Koridorun sonu kapıyla biter (kesin mimari gereksinim)

Kullanıcı talimatı (r26): **“KORİDORUN TAM BİTTİĞİ NOKTADA BİR KAPI OLACAK.
YAN DUVARA DEĞİL.”** Bu bir görsel tercih değil, mimari gereksinim olarak koda
işlendi ve testlerle kilitlendi.

## 1. Önce ne yanlıştı

| Kat | Koridorun bitişi (önce) | Sorun |
|---|---|---|
| Zemin | `g-corridor` z 14.0'da `d-vestibule-inner` (çift kapı) | Doğruydu |
| Bodrum | `b-corridor` z 4.0'da `d-b-open` (çift kapı) | Doğruydu |
| **1. kat** | `level-1-corridor` z 14.0'a kadar düz gidiyor, bitiş duvarında **pencere** (`w-l1-corridor-s`) | **Yanlış** — karşıda kapı yok, pencere var |
| **2. kat** | `level-2-corridor` z 5.45'te kör duvar | **Yanlış** — bitişte kapı yok |

Yani oyuncu koridorda dümdüz yürüdüğünde 1. katta karşısına pencere, 2. katta
boş duvar çıkıyordu; bütün kapılar yalnızca yan duvarlardaydı.

## 2. Şimdi ne var

### 1. kat — koridor sonu → **Mescit Holü**

- Koridor `z 11.8`'de bitiyor (eskiden 14.0).
- Bitiş duvarı (koridora **dik**, `wallDir: 'x'`, `line: 11.8`) içinde
  **`d-l1-mescit-hol`** kapısı: `x = 0` (koridor ekseninde ortalanmış),
  genişlik **1.10 m**, yükseklik 2.10 m, etiket **MESCİT HOLÜ**.
- Kapı **koridordan uzağa** (hole doğru) açılır: kanat yürüyüş alanını kapatmaz.
- Kapının arkasında gerçek oda: **Mescit Holü** (`l1-mescit-hol`,
  2.30 × 2.20 m, terrazzo döşeme, duvarlar, collider). Mescide buradan girilir
  (`d-l1-mescit` artık holün batı duvarından açılıyor).
- Bitiş duvarındaki **pencere kaldırıldı** (`w-l1-corridor-s` yok); kapının
  arkasında pencere, sahte duvar veya geçilemeyen boşluk yok.

### 2. kat — koridor sonu → **Depo**

- Koridor `z 5.45`'te bitiyor; bitiş duvarında **`d-l2-depot`** (x = 0,
  1.10 m, etiket **DEPO**), arkasında 2.30 × 2.75 m gerçek depo odası.
- Kalan alan mühürlü (kullanılmayan alan) olarak korunuyor.

### Diğer katlar

- Zemin kat: `d-vestibule-inner` zaten bitiş duvarındaydı; **dokunulmadı**.
- Bodrum: `d-b-open` zaten bitiş duvarındaydı; **dokunulmadı**.

Yan duvar kapıları (odalara giriş) **kaldırılmadı** — yalnızca koridorun *bitiş*
duvarı düzeltildi (kullanıcı talimatı §5).

## 3. Birlikte değişen bileşenler (§4 kontrol listesi)

| Bileşen | Nerede |
|---|---|
| Koridorun son duvarı | `plan.js` duvarları hücre sınırlarından üretir; `corridorEnd` 14.0 → 11.8 |
| Kapı açıklığı (boşluk + lento) | `attachOpenings` — açıklık genişliği = kapı genişliği |
| Kapı kasası / kanat / menteşe / kol | `createDoors` + GLB `doorSingle`; menteşe duvar düzleminde |
| Çarpışma alanı | kanat collider'ı `leafBox` ile aynı ölçüde (dinamik kutu) |
| Etkileşim noktası | `pickDoor` — kapı merkezine 1.25 m mesafeden hedeflenir |
| Etiket | `MESCİT HOLÜ` / `DEPO` (HUD'da görünür) |
| Oda bağlantısı | hol → mescit; depo → (kat malzemesi) |
| Yürüme alanı | koridor ekseni boyunca 0.5 m adımlarla `physics.isFree` |

## 4. Doğrulama — kullanıcının 9 kontrolü

`tests/integration/corridor-end-door.test.mjs` (5 test, dört kat için çalışır):

| # | Kontrol | Nasıl doğrulanıyor |
|---|---|---|
| 1 | Koridorun sonu kapıyla bitiyor mu? | bitiş duvarındaki tek kapı + `center.z == maxZ` |
| 2 | Kapı karşı duvarda mı? | `door.wallDir === 'x'` (koridora dik) |
| 3 | Kapı yan duvarda mı? | yan duvar `wallDir === 'z'` → **test bunu yasaklıyor** |
| 4 | Pencere kaldırıldı mı? | bitiş duvarında pencere listesi boş |
| 5 | Oyuncu kapıya yürüyebiliyor mu? | eksen boyunca `isFree` + kapı önü 1.1 m boş |
| 6 | E tuşu kapıyı açıyor mu? | `pickDoor` kapıyı hedefliyor; kanat kapalıyken geçit kapalı |
| 7 | Kapı açılınca karşıya geçilebiliyor mu? | açık kanat kutusu merkez hattı kesmiyor + kapı arkası `isFree` |
| 8 | Çarpışma = görsel model mi? | açıklık = kapı genişliği = kanat kapsamı; menteşe duvar düzleminde |
| 9 | Kapının arkasında gerçek alan var mı? | odanın duvara dayanan hücresi + döşemesi var |

## 5. Kanıt

- **Perspektif (yazılımsal render):** `docs/onizleme/koridor-ucu-r26.png` —
  gerçek sahne geometrisi, oyun kamerası yüksekliğinde (y=4.82 = 3.2 + 1.62),
  üç panel: koridor başından, orta noktadan ve kapıya 2 m kala. Kapı her üç
  panelde de **karşıda ve ortada**.
  Sınıf: **yerleşim/geometri kanıtı** — GPU/WebGL olmadığı için bu bir tarayıcı
  ekran görüntüsü değildir (bkz. `docs/evidence.md`).
- **Plan:** `docs/onizleme/kat1-plan-r23.png` — koridor + hol + mescit.
- **Canlı deneme:** `npm run serve` → kullanıcı tarayıcısında gerçek WebGL.

## 6. Sınırlar (dürüst)

1. **Tarayıcı ekran görüntüsü alınamadı**: bu ortamda Chromium/GPU yok.
   Yerine (a) gerçek sahnenin CPU rasterizer çıktısı, (b) canlı sunucu linki
   verildi; kullanıcı kendi tarayıcısında görebilir.
2. **Koridor yönü hâlâ dikey**: onaylı planın *yatay* koridoru P0 paketindedir
   (`docs/denetim-r25.md` §2). Bu sürüm yalnız **koridorun bitiş kapısı** kuralını
   uygular; kapı kuralı P0 sonrasında da geçerli olacaktır.
3. **Mescit Holü** yeni bir oda; döşemesi terrazzo, eşyası yok (geçiş holü).
   Mobilya eklenmedi — "dolaşımı kapatacak eşya yok" kuralı gereği.
