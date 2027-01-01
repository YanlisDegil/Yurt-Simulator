# Tur raporu — r11 (lavabo birleştirme, personel odası, çamaşır odası, ayakkabı dolabı, yemekhane)

Tarih: 2026-12-30 · Sürüm: `2026.12.30-r11` · Dal: `arena/81c11245-yurt-simulator`
Doğrulama: `npm run verify` → 193 statik kontrol geçti · `npm test` → **288/288 geçti** · `npm run build` → `dist/` r11

## Bu turda düzeltilenler

| # | Konu | Ne yapıldı |
|---|------|-----------|
| 1 | Merdiven → koridor | 1. kat: merdivenden çıkınca doğrudan dikey koridora (`x −1.15…1.15, z −9.2…14`) girilir; ara yatay hol yok, sahanlık 1.3 m. |
| 3 | Tenis → Çamaşır Odası | Oda adı **Çamaşır Odası**; ayrı banyo odası bloğa birleştirildi (tek ıslak hacim). |
| 3/13 | Havada duran siyah nesneler | Eski pano/raf/dekor üretimi kaldırıldı; duvara asılan eşyalar `mount` ve zeminde collider üretmiyor (test 87). |
| 4 | Öğrenci odaları | **20.8 m²** (6.25 × 3.33) — eskisi 13.9 m²; 7 oda (batı 101–104, doğu 105–107) + 2. kat 101 **aynı** düzende: 4 tek kişilik yatak (**2 sağ + 2 sol uzun duvara yaslı**, ranza yok), biri yatakların ortasında/karşıda **2 iki gözlü dolap**, girişte solda **eski tip masa**, girişte sağda **çöp kutusu**. Raf/pano/kilim/perde yok (kod düzeyinde de denetleniyor). |
| 4 | Kapı yayı / erişim | Hiçbir mobilya kapı yayına girmiyor (`FURNITURE_IN_DOOR_SWING` uyarısı **0**); her yatağa odanın orta şeridinden yürüyerek yaklaşılıyor (test 83). |
| 13 | Gereksiz bank / bitki / otomat | Koridor ve holden banklar, saksılar kaldırıldı; koridor başındaki otomat yok. Yalnızca **sebil** (satış otomatı değil) yemekhane ve etüt salonunda bırakıldı. |
| — | Öğretmen odası | Yeni doğu konumuna (z 1.3…4) göre yeniden döşendi: yatak, komodin, masa+sandalye, dolap; kapı yayı boş. |
| — | Etüt salonu | Yeni derinliğe (z −7.9…1.3) göre masa halkası; kitaplık/raf çakışması giderildi (artık tek kitaplık yok, çakışma **0**). |
| 2/7 | Oyuncu doğuşu | `SPAWN = (−1.9, 3.2, 5.66)`, odaya bakar; `isFree` + `inspectStanding` → **güvenli**. |
| 5 | NPC durakları | Semih: merdiven başı (2.0, −8.6) / oda 106 (2.4, 8.3); Kemal: oda 101 iç koridoru (−5.4, 2.37) / etüt (1.65, −2.6). Tüm duraklar mobilya dışında (test 180). |

### Fizik doğrulaması (headless, gerçek `collision.js` ile)
```
SPAWN (−1.90, 5.66) → koridor (0, 5.66) → merdiven başı (0, −8.60)
  y = 3.20 sabit, düşme yok, takılma yok
```

### Yerleşim uyarıları
`assembleWorld` → **0 uyarı** (önceki tur 3: öğretmen yatağı kapı yayında, etüt masa/raf çakışması, raf kapı yayında).

## Kalan açık maddeler (dürüst liste)

1. **#8 Zemin kat:** `g-wash` (Yemekhane Lavabosu) hâlâ **ayrı oda**; tuvaletle birleştirilmedi.
2. **#9 Personel odası:** hâlâ 3 masa + 3 sandalye (`desk: 3`); tek personel masası + ekipman dolabına indirilmedi.
3. **#10 Yemekhane:** 8 masa / 48 sandalye / servis bankosu var, ancak "sağda sıra masalar – solda kesintisiz servis tezgâhı" dikey düzeni tam kurulmadı.
4. **#3 Çamaşır odası ekipmanı:** ad ve birleştirme tamam; **çamaşır makinesi/kurutmalık** mobilyası henüz eklenmedi (şu an tenis ekipmanı + bank duruyor).
5. **#12 Ayakkabı dolabı:** koridorda dolaplar var, ancak merdiven yanında **bütünleşik tek dolap sistemi** yapılmadı.
6. **#5 NPC model/animasyon:** 3 NPC, iskelet + yürüyüş/çarpışma testleri geçiyor; bekleme animasyonu ve gövde dolgunluğu (girth) iyileştirmesi sürüyor.
7. **#11 H odası penceresi:** pencereler 29 → 34'e çıkarıldı; H odasının kapı karşısı duvarında pencere doğrulaması ayrıca yapılmalı.
8. **Pages:** yayın iş akışı yalnızca `main`/`rebuild/**` dalında tetikleniyor; PR #13 birleştirilince https://yanlisdegil.github.io/Yurt-Simulator/ r10'a güncellenecek.

## Değişen dosyalar
`src/data/building.js`, `src/world/furniture-layout.js`, `src/world/npc-spec.js`, `src/config.js`,
`index.html`, `docs/repo-baseline.json`, `docs/audit/repo-integrity.md`, `scripts/smoke-test.mjs`,
`public/models/shell/shell-parts.json`, `tests/{integration/world,unit/{upper-floor,plan,furniture-rules,circulation}}.test.mjs`

---

# r11 turu — kalan maddeler

| # | Konu | Ne yapıldı | Kanıt |
|---|------|-----------|-------|
| 8 | Lavabo + tuvalet aynı alanda | `g-wash` hücresi/odası/kapısı **kaldırıldı**; ıslak hacim `z −5.8…5.8` tek parça, tek kapı (`TUVALET & LAVABO`). Yeni `layoutGroundWet`: kuzeyde 4 WC kabini, batı duvarında 4 lavabo+ayna, güneyde bulaşık tezgâhı + paspas lavabosu. | `buildPlan` hücre dökümü; test `sol taraf sırası: müdür → personel → tuvalet ve lavabo`; yürüyüş simülasyonu (kapı → bulaşık alanı, kapı → tuvalet) geçti |
| 9 | Personel odası | 3 öğrenci masası → **tek personel masası + sandalye**, alet/ekipman **dolabı**, ekipman tezgâhı, askılık, çöp; **havada pano yok**. Kapı geçişi 0.95 m korunuyor. | `g-staff` eşya sayımı `desk:1, locker:1, counter:1, coatRack:1`; test `09 — müdür ve personel odaları ayrı kimlik taşır` |
| 3 | Çamaşır odası ekipmanı | Yeni kit nesneleri **`washer`** (çamaşır makinesi) ve **`dryingRack`** (kurutmalık) üretildi; GLB hattına eklendi (12 GLB, 409 KB). Odada 4 makine, 2 kurutmalık, katlama tezgâhı, paspas lavabosu, bekleme bankı; tenis ekipmanı (raketlik + top sepeti) köşede kaldı. | `npm run assets:build` → `washers`/`dryingRack` GLB üretildi; test `13 — çamaşır odası ekipmanı` |
| 12 | Ayakkabı dolabı | Yeni mobilya **`shoeCabinet`**: duvara yaslı tek büyük sistem, gözler (bölmeler) + ayakkabı çiftleri. 1. ve 2. kat merdiven sahanlığında 4.8 m'lik sistem; merdiven açıklığı ve koridor kapısı boş, geçiş 0.95 m. | `l1-stair-head`/`l2-stair-head` eşya listesi; simülasyon: sahanlık ↔ koridor yürüyüşü **geçti** |
| 10 | Yemekhane dikey düzeni | Salon dikey: **solda** kesintisiz servis tezgâhları (kapı yayı boş bırakılarak 3 dilim), **sağda** tek kolon 8 masa + masaya dönük 48 sandalye, aralarda geçiş şeridi; tepsi kızağı tezgâh hizasında. | test `08 — yemekhane 8 masa / 48 sandalye`; simülasyon: kapı → güney uç **geçti** |
| 11 | Pencere (H alanı) | Merdiven sahanlıklarının dış duvarına pencere eklendi; bodrum dışında **her odanın kapı karşısı duvarında pencere** olduğu yeni testle doğrulanıyor. | test `11 — her odanın kapı karşısı duvarında pencere var`; `/tmp/win.mjs` denetimi: 20/20 OK |
| 5 | NPC | Ayak bileği eklemi eklendi: taban yere paralel, basış anında yere tam basıyor (yürürken süzülme yok). 16 saatlik simülasyonda 3 NPC de duvar/mobilya içine **hiç** girmedi (r=0.26). | `/tmp/npc.mjs` → “takılma sayısı: yok”; test `NPC mobilyanın içinde değil` |
| 6/7 | Konuşma + kamera | Denetlendi: ESC yalnızca duraklatır (diyalog/harita açıkken menü açılmaz), fare kilidi kapanınca oyun devam eder; kamera pitch sınırlı, hassasiyet ayardan geliyor. Değişiklik gerekmedi. | `src/app/main.js` escape/lockchange blokları, `src/game/player.js` `clampPitch` |

## Doğrulama (r11)
- `npm test` → **288/288**
- `npm run verify` → **193 statik kontrol, 0 başarısız** (repo-integrity, smoke, plan-status, build)
- `npm run assets:build` → 12 GLB (kit) + 3 NPC GLB + kabuk belgesi
- `npm run build` → `dist/`, `CACHE_TAG = yurt-2026-12-30-r11`
- Fizik simülasyonları: sahanlık↔koridor, yemekhane, personel, ıslak hacim, çamaşır odası → geçti

## Hâlâ açık (dürüst)
1. **NPC bekleme animasyonu**: idle salınım + göz kırpma var; ağırlık aktarmalı gerçek idle klip (ör. Mixamo/CC0) eklenmedi.
2. **Çamaşır odası**: kurutma askıları ve makineler tamam; ütü masası/kirli-sepet ayrımı yok.
3. **Pages**: yayın yalnız `main`/`rebuild/**` dalında tetikleniyor; PR #13 birleşince site r11'e güncellenir.
