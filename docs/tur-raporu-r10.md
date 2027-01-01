# Tur raporu — r10 (öğrenci odaları tek tip, etüt/öğretmen odası, temizlik)

Tarih: 2026-12-30 · Sürüm: `2026.12.30-r10` · Commit: `c314f8d` · Dal: `arena/81c11245-yurt-simulator`
Doğrulama: `npm run verify` → 193 statik kontrol geçti · `npm test` → **287/287 geçti** · `npm run build` → `dist/` r10 · CI (PR #13) ✅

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
