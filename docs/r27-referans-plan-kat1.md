# r27 — 1. KAT, KULLANICININ GÖNDERDİĞİ PLANIN AYNISI

**Tarih:** 29.12.2026
**Kullanıcı talimatı (aynen):** *"HAYIR O YAPTIĞIN MESCİT HOLÜ DEĞİL TUVALET
HOLÜ OLACAKTI. BU GÖNDERDİĞİM KAT PLANININ AYNISINI YAP!"*

İki iş bir arada yapıldı:
1. Koridorun bitiş kapısının arkasındaki alan **Tuvalet Holü** oldu (mescit
   holü kaldırıldı).
2. 1. kat, gönderilen plan görselindeki oda dizilişine **birebir** getirildi.

---

## 1) Referans → model eşlemesi

Gönderilen plan (Gemini görseli) yatay: koridor boydan boya, iki yanında iki
sıra. Bizim binanın uzun ekseni kuzey–güney olduğu için (14.8 × 23.2 m gövde)
aynı diziliş 90° çevrilmiş olarak kurulur — **oda sırası ve komşuluklar
birebir aynıdır**, yalnız çizim/oyun ekseni dikeydir. (r23'te önerilen "planı
90° döndür" kararı kullanıcı tarafından reddedilmişti; burada plan döndürülmedi,
bina ekseni korundu.)

| Referans plandaki sıra (sol → sağ) | Bizim 1. katta (kuzey → güney) |
|---|---|
| **Üst sıra:** Tuvalet ve Banyo · Merdivenler · Tuvalet ve Banyo · 106 · 105 · 104 · Boş Oda · Tuvalet ve Banyo | **Doğu sırası:** Merdiven sahanlığı · **Tuvalet A** · **Tuvalet B** · 106 · 105 · 104 · Boş Oda (107) · **(güney uç) Tuvalet Holü** |
| **Alt sıra:** Tenis / Çamaşır Odası · Öğretmen Odası · 101 · 102 · 103 · Mescit | **Batı sırası:** Tenis / Çamaşır Odası · Öğretmen Odası · 101 · 102 · 103 · Mescit |

Görselde koridorun ucu ıslak hacim bloğuna açılır; modelde de öyle: koridor
z = 10.65'te biter, bitiş duvarındaki **ortalanmış** kapıdan **Tuvalet Holü**'ne
geçilir.

## 2) Önce → sonra (1. kat)

| Alan | Önce (r26) | Sonra (r27) |
|---|---|---|
| Batı sırası, kuzey uç | Tuvalet A (z −9.2…−6.0) | **Tenis / Çamaşır Odası** (z −9.2…−4.8) |
| Batı sırası | Çamaşır · Öğretmen · 101 · 102 · 103 · Mescit (z …14.0) | Çamaşır · Öğretmen · 101 · 102 · 103 · **Mescit** (z …10.65) |
| Doğu sırası, kuzey uç | Tuvalet B (z −7.9…−4.3) | **Tuvalet A** (z −7.9…−4.7) + **Tuvalet B** (z −4.7…−1.1) |
| Doğu sırası | B · 106 · 105 · 104 · Boş Oda · Tuvalet C | A · B · 106 · 105 · 104 · **Boş Oda** (z …10.65) |
| Katın güney ucu | Mescit Holü (2.30 × 2.20 m) + Tuvalet C | **Tuvalet Holü** — tam genişlik 14.8 × 3.35 m, 3 duş + 3 alaturka kabin + 3 lavabo |
| Koridor | z −9.2…11.8 | z −9.2…**10.65** (19.85 m) |
| Bitiş kapısı | `d-l1-mescit-hol` (arkasında hol) | **`d-l1-wet-c`** — x = 0, z = 10.65, 1.10 × 2.10 m, etiket **TUVALET HOLÜ** |
| Mescit kapısı | Holün batı duvarından | **Koridorun batı duvarından** (z = 9.25) — görselde de koridora açılır |

Bant kotları (m): batı `[−9.2, −4.8, −1.9, 1.35, 4.6, 7.85, 10.65]`,
doğu `[−7.9, −4.7, −1.1, 2.15, 5.4, 8.65, 10.65]`, hol `[10.65, 14.0]`.

## 3) Tuvalet Holü (bitiş kapısının arkası)

- **Geometri:** x −7.4…7.4, z 10.65…14.0 (14.8 × 3.35 m), tek hücre, `kind: 'wet'`.
- **Kapı:** koridora dik bitiş duvarında, `x = 0`, genişlik 1.10 m, kanat **hole
  doğru** açılır; kasa/lento/kol/menteşe/collider/etkileşim noktası aynı veriden.
- **Program (kullanıcı kuralı):** 3 duş (kuzey duvarı, batı kanadı) + 3 alaturka
  kabin (güney duvarı, batı kanadı) + 3 lavabo + 3 ayna (doğu duvarı). Klozet yok.
- **Geçiş:** kapıdan güneye 1.5 m'lik lobi; duş ile kabin sırası arasında 0.89 m
  geçiş şeridi; lavabo önü 1.1 m serbest.
- **Pencere:** yalnız güney cephede, yüksek denizlikli (1.65 m) — koridorun bitiş
  duvarında pencere yok.

## 4) 9 maddelik kontrol (bitiş kapısı kuralı)

| # | Kontrol | Durum | Kanıt |
|---|---|---|---|
| 1 | Kapı, koridorun bittiği duvarda, eksende ortalanmış | ✅ | `wallDir 'x'`, `line 10.65`, `center (0, 10.65)` |
| 2 | Eski pencere kaldırıldı; arkasında pencere/boşluk yok | ✅ | bitiş duvarında açıklık yok; pencere yalnız güney cephede |
| 3 | Kapı oyuncuya bakar; kanat holün içine açılır, yolu kapatmaz | ✅ | `swing: 'b'` + `pickDoor`/`leafBox` testi |
| 4 | Duvarlar, açıklık, kasa, kanat, menteşe, kol, collider, etkileşim, etiket birlikte değişti | ✅ | aynı hücre sınırından üretilir (`src/data/building.js` → `plan.js`) |
| 5 | Yalnız kapı kaydırılmadı; bölme duvarı + tüm bantlar yeniden kuruldu | ✅ | 1. kat bantları, hol hücresi, mescit/çamaşır/101–107 kotları |
| 6 | Kapı arkasında gerçek, geçilebilir alan | ✅ | `tests/integration/corridor-end-door.test.mjs` (5 test, 4 kat) |
| 7 | Yan duvardaki oda kapıları doğru | ✅ | `tests/unit/upper-floor.test.mjs` sıra testleri |
| 8 | Koridor ekseni + hol içi yürünebilirlik | ✅ | `isFree` taraması: z −8.6…13.4 kesintisiz |
| 9 | Görsel kanıt | ⚠️ | `docs/onizleme/koridor-ucu-r27.png`, `tuvalet-holu-r27.png` (CPU rasterizer). **Tarayıcı ekran görüntüsü alınamadı** — canlı link verildi |

## 5) Yan etkiler (bilinçli olarak güncellendi)

- **Doğuş noktası** 102 odasının yeni yerine taşındı: `(−1.9, 3.2, 2.46)`.
- **NPC ayakta durma noktaları**: öğretmen odası `(−4.6, −2.35)`, tenis
  `(−6.6, −8.55)` (odalar kaydığı için).
- **Koltuk verisi** (`src/data/room-seats.js`) yeniden üretildi (60 nokta).
- **Testler**: sıra/komşuluk beklentileri r27 düzenine göre yazıldı; ıslak hacim
  denetiminde tam genişlikteki blok için ayrı kural (kapı eksende + kapı önü boş).
- **Aydınlatma**: 8 m'den geniş mekânlar iki kolon armatür alır (hol karanlık kalmasın).

## 6) Dürüst sınırlar

- CPU rasterizer döşeme plakalarını çizmez: perspektif görüntülerde alt kattan
  sızma (yemekhane masaları, halı) görülebilir. Gerçek renderer'da döşeme var.
- Referans görsel bir AI üretimi (ölçüsüz): oranlar değil **diziliş** birebir
  alındı; ölçüler bizim bina ızgaramızdan (oda 6.25 × 3.25 m) geliyor.
- Plan çizimi dikey (bina ekseni kuzey–güney). Yatay koridor isteniyorsa bina
  iskeleti değişmeli (≈29.5 × 14.8 m) — `docs/denetim-r25.md` §5, P0.
- Boş Oda 2.0 m derinliğe indi (referans planda da en dar oda).

---

## r28 — plan yeniden incelendi (kullanıcı: "şunu tekrar incele lütfen")

Görsel 4 bölgede büyütülüp (batı ucu, doğu ucu, orta ıslak hacim, öğretmen
odası, oda 102) modelle karşılaştırıldı.

### Birebir tutanlar
| # | Referans plan | Model |
|---|---|---|
| 1 | Koridor boydan boya, iki yanında iki sıra oda | ✅ aynı (bina ekseni kuzey–güney olduğu için 90° çevrili) |
| 2 | Alt sıra: Tenis/Çamaşır · Öğretmen · 101 · 102 · 103 · Mescit | ✅ birebir |
| 3 | Üst sıra sonu: 106 · 105 · 104 · Boş Oda (en dar oda) · Tuvalet | ✅ birebir |
| 4 | Koridor, ıslak hacim bloğunun kapısıyla biter (görselin doğu ucu) | ✅ bitiş duvarında ortalanmış kapı → **Tuvalet Holü** |
| 5 | Bütün oda kapıları koridora bakar, kanat içeri açılır | ✅ |
| 6 | Boş Oda'nın en dar oda olması | ✅ 2.0 m |
| 7 | Mescit: yeşil halı + kitaplık, alt sıranın ucunda | ✅ |

### Bilinçli farklar (kullanıcı kuralı gereği)
| # | Planda | Modelde | Neden |
|---|---|---|---|
| 8 | 101–103'te 6 yatak (3+3) | 4 yatak | Kullanıcı kuralı: "4 tek kişilik yatak, ranza yok" |
| 9 | Islak hacimlerde program bloklara bölünmüş (bir blokta klozet, birinde 4 duş) | Her blokta 3 duş + 3 alaturka + 3 lavabo, klozet yok | Kullanıcı kuralı: "üç blok aynı program" |
| 10 | Tenis/Çamaşır odasında 3 çamaşır makinesi + masa tenisi | Yalnız masa tenisi | Kullanıcı kuralı: "tenis odasında yalnız masa tenisi masası" → **karar bekliyor** |

### r28'de düzeltilen
- **Öğretmen odası** plana göre yeniden kuruldu: dış duvarda masa + sandalye,
  iki yan duvarda dolap/raf. Planda yatak yok; ancak nöbetçi öğretmenin
  (Bülent Kaya) gece durağı bu oda olduğu için karyola duvar dibinde **korundu**
  (program ve testler buna bağlı) — istenirse kaldırılır, o zaman NPC gecesi
  başka yere taşınır.
- Plan çizimindeki etiketler referans plandaki adlarla eşitlendi
  ("TUVALET VE BANYO", "MERDİVENLER", "ÖĞRETMEN ODASI", "TUVALET HOLÜ").
- NPC ayakta durma noktası öğretmen odasında yeni mobilyaya göre kaydırıldı.

### Yapısal fark (karar gerekiyor)
| # | Planda | Modelde | Not |
|---|---|---|---|
| 11 | Merdiven sıranın ORTASINDA, iki ıslak hacim bloğunun arasında | Merdiven katın kuzey ucunda, sahanlık sıranın başında | Merdiven kuyusu dört kattan geçen taşıyıcı bir boşluktur; sıranın ortasına alınmak istenirse bina iskeleti (kuyu, döşeme delikleri, 4 kat) birlikte değişmeli |
| 12 | Plan yatay (koridor doğu–batı) | Plan dikey (koridor kuzey–güney) | Bina gövdesi 14.8 × 23.2 m; yatay düzen ≈29.5 × 14.8 m gövde ister (`docs/denetim-r25.md` §5) |
