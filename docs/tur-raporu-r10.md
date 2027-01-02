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

---

# r12 turu — NPC'ler insan gibi, grafik kalitesi

Kullanıcı geri bildirimi: **“NPC'leri insana benzet bu ne böyle, muhteşem bir grafikleri olsun.”**
Bu turda NPC gövdesi kutu/silindir iskeletten **anatomik, yumuşak hacimli** bir modele çevrildi;
sahne tarafında temas gölgesi, yere basan yürüyüş ve daha iyi malzeme eklendi.

| # | Konu | Ne yapıldı | Kanıt |
|---|------|-----------|-------|
| 5 | **Anatomik oranlar** | Gövde yeniden yazıldı: kalça `0.52H`, omuz `0.815H`, çene `0.836H`, diz `0.285H`, ayak bileği `0.055H`. Önceki sürümde uzuvlar tek kutu/silindirdi; artık her uzuv **koni** (r→rTop daralan), eklemler **küre**, gövde/kalça/baldır **elipsoid**. | `tests/unit/npc-face.test.mjs` → `gövde: insan oranları, yere basan ayaklar, yumuşak hacimler`; gövde **6.796 üçgen** (bütçe 9.000) |
| 5 | **Yeni `ellipsoid` primitifi** | `kit-geometry.js`'e `addEllipsoid` eklendi (`{shape:'ellipsoid', r:[rx,ry,rz], seg?}`); normal `1/r²` ile ölçeklenir. Varsayılan 6×12 (144 üçgen), NPC'de `seg:[8,14]` ile yumuşatılır. | `tests/unit/kit.test.mjs` → `elipsoid primitifi — hacim, üçgen bütçesi, ölçek duyarlılığı` |
| 5 | **Gövde ayrıntısı** | Göğüs+karın+bel üç katman (snowman görünümü kırıldı), trapez + deltoid omuz geçişi, köprücük hattı, gömlek yakası/düğmeleri, **önlük** (göğüs + etek + askı), **el** (avuç + başparmak + parmak bloğu), **ayakkabı** (taban + gövde + yuvarlak burun + topuk + bağcık), **boyun**. | `handParts`/`shoeParts`; ayakkabı tabanı **y=0**'a tam basıyor (test) |
| 5 | **Saç / kafa stilleri** | `hairStyle`: `short`, `buzz`, `ponytail`, `bun`, `cap` (kantinci kepi: kasket + şerit + siperlik). Saç ölçüleri **kafa geometrisinden** gelir; göz hattının (`0.56·Hh`) üstünde başlar → yüz hiçbir stilde kapanmaz. NPC'ler: Sefa `cap`, Semih `buzz`, Kemal `ponytail`. | `HAIR_STYLES`; test `NPC tanımları: geçerli saç stili ve ten rengi taşır` + stillerin üçgen sayıları farklı |
| 5 | **Yüz** | Kafa çözünürlüğü 16×20 → **22×26** (1.092 üçgen, bütçe 1.200); göz çukuru hafif içe çöker, kaş ince bant olarak vertex rengiyle işlenir (önceki geniş siyah maske kaldırıldı), gözler yuvalarına oturur (`depth·0.45`), göz kapağı kutu yerine **yuvarlatılmış kapak**. | 24 blendshape korunuyor; `npc-face` testleri yeşil |
| — | **Malzeme** | Yeni `npcBody` materyali: `MeshPhysicalMaterial`, `roughness 0.62`, `sheen 0.35` (deri/kumaş yumuşaklığı), `flatShading:false`. Gövde+kafa+kapak aynı materyali paylaşır. | `tests/integration/scene.test.mjs` NPC görselleri testi |
| — | **Temas gölgesi** | Her NPC'nin altına yumuşak **gölge diski** (DataTexture, canvas gerekmez); gölge gerçek gölge kapalıyken de karakteri zemine oturtur. | `src/render/npc-render.js` `contactShadowTexture` |
| — | **Yere basan yürüyüş** | Bacak büküldükçe ayak havada süzülüyordu; iki bacaklı basit IK ile kök dikeyde kaydırılıyor (en gergin bacağın bileği duruş yüksekliğinde kalır), gölge zeminde sabit. | `update()` içindeki `drop()` hesabı |
| — | **Ten rengi** | Göz kapağı sabit `0xd7a074` yerine NPC'nin `colors.skin` değerinden (`rgbOf`) türetiliyor; ten tonları artık karaktere özel. | `npc-render.js` göz bloğu |

## Doğrulama (r12)
- `npm test` → **291/291** (+3 test: elipsoid primitifi, anatomi/yere basma, NPC tanım stilleri)
- `npm run verify` → **194 statik kontrol, 0 başarısız**
- `npm run assets:build` → 3 NPC GLB (**kafa 1.092 + gövde 6.796 üçgen**, 24 hedef, 461 KB/NPC) + 12 kit GLB
- `npm run build` → `dist/`, `CACHE_TAG = yurt-2026-12-31-r12`
- `/tmp/npc.mjs` 16 saatlik simülasyon → **takılma yok**; `/tmp/walk4.mjs` 5 güzergâh → **hepsi geçti**
- Görsel doğrulama tarayıcısız yapıldı: `/tmp/render-npc.mjs` (yazılımsal rasterizer, PNG) ile 3 NPC önden/yandan ve büst/yüz yakın planında kontrol edildi
- Önizlemeler: `docs/onizleme/npc-r12-{sefa,semih,kemal}-onizleme.png` — **bunlar tarayıcı ekran görüntüsü değil**, aynı geometriden yazılımsal rasterize edilmiş önizlemelerdir (flat shading; gerçek WebGL çıktısı daha yumuşak). `docs/evidence.md` standardına göre gerçek görünüm hâlâ `DOĞRULANMAMIŞ`.

## Hâlâ açık (dürüst)
1. **Kumaş kırışıklığı / doku yok**: tüm renkler vertex rengi; gömlek-pantolon kırışıklığı, kumaş dokusu veya normal map eklenmedi (dokulu sürüm için UV + doku üretimi gerekir).
2. **Yüz ifadesi derinliği**: 24 blendshape ve göz kırpma var; ancak dil/diş, gerçek göz bebeği parlaması ve kırışıklık morph'ları yok. Yakın planda yüz hâlâ “stilize” duruyor.
3. **Saç telleri**: saç tek parça elipsoid kütle; tel/küme geometrisi veya saç kartı (alpha card) kullanılmadı.
4. **El parmakları**: parmaklar tek blok + yiv; tek tek parmak eklemi yok (el sallama animasyonu bu yüzden yok).
5. **Yürüyüş IK'si**: yalnız dikey basma düzeltmesi var; ayak yerinde kaymıyor ama gerçek adım IK'si (foot planting) ve koşma/hız adaptasyonu yok.
6. **GLB boyutu** 369 KB → **461 KB**/NPC çıktı (bütçe 600 KB). Sebep: gövde 3.832 → 6.796 üçgen. Oyun çalışma zamanı GLB'yi yüklemiyor (prosedürel üretim), dosyalar doğrulama/ihracat içindir.
7. **Tarayıcı doğrulaması yok**: bu ortamda tarayıcı çalışmadığı için gerçek WebGL çıktısı (gölge yumuşaklığı, materyal sheen, tone mapping) gözle onaylanmadı; yalnızca yazılımsal önizleme ve birim testleri var.
8. **Pages**: yayın yalnız `main`/`rebuild/**` dalında tetikleniyor; PR birleştirilince site r12'ye güncellenir.

---

# r13 turu — koridor başı: boşluk kaldırıldı, tek merdiven kapısı + banyo solda

Kullanıcı geri bildirimi (1. kat koridoru ekran görüntüsüyle): *“burada neden boşluk
var? Sağdaki kapı kalsın, koridora sağdan bağlanmalı; soldaki kapı da banyo ve tuvalet
için olmalı. Diğer banyoyu odaların sırasından kaldır; tuvalet ile banyo birleşik, o da
koridor başında, odalar sırasında değil.”*

**Teşhis:** Koridorun kuzey ucunda **aynı merdiven boşluğuna açılan İKİ kapı** vardı:
biri koridorun kuzey duvarında (`p-level-*-corridor-stair`, X 0.05…1.10), diğeri
merdiven sahanlığı holünün kuzey duvarında (`p-level-*-stair-head`, X 1.98…4.18).
İkisinin arasında 0.88 m'lik işe yaramaz bir duvar parçası (“boşluk”) kalıyordu;
ekran görüntüsündeki iki kapı da aynı merdivene bakıyordu.

| # | Konu | Ne yapıldı | Kanıt |
|---|------|-----------|-------|
| — | **Boşluk / çift kapı** | `p-level-1-corridor-stair` ve `p-level-2-corridor-stair` **kaldırıldı**. Koridorun kuzey duvarı artık tek parça (z = −9.2, X −5.00…1.975 kesintisiz). | Kabuk parça denetimi: `wall c −1.51 s 6.97`; test `r13 — koridor başı: tek merdiven kapısı (sağda), banyo solda, arada boşluk yok` |
| — | **Sağdaki kapı = merdiven** | Merdivene tek bağlantı sağdaki kapıdan: koridor → sahanlık holü (`d-l1-stair-head`, X 1.15) → merdiven (`p-level-1-stair-head`, X 1.98…4.18). 2. katta aynı düzen. | Yürüyüş simülasyonu: sahanlık → hol → koridor **geçti**; `npm test` 292/292 |
| — | **Soldaki kapı = banyo + tuvalet** | Koridor başında, sol duvardaki tek kapı `d-l1-wet` (BANYO) — duşlar + WC kabinleri + lavabolar tek blok, **tek kapı**. Odalar sırasının ilk kapısı artık banyo değil, koridor başının kendi kapısı. | `l1-wet` tek `wet` odası; test: “tek ıslak hacim olmalı” + “banyo kapısı koridor başında” |
| — | **Diğer banyo** | 1. katta ikinci ıslak hacim **yok** (r11'de ayrı lavabo odası kaldırılmıştı, r13'te çift merdiven kapısı da gitti); ıslak hacim yalnızca koridor başındaki blok. | `level1.rooms.filter(kind==='wet').length === 1` |

Plan görüntüsü: `docs/onizleme/r13-plan-1kat-koridor-basi.png` — koridorun kuzey
ucunda tek yeşil açıklık (sahanlık holünden merdivene), koridor duvarı kesintisiz;
sağda `d-l1-stair-head`, solda `d-l1-wet` (BANYO) kapıları.

## Doğrulama (r13)
- `npm test` → **292/292** (+1 test: koridor başı kuralı)
- `npm run verify` → statik kontroller **0 başarısız**
- `npm run assets:build` → kabuk belgesi yenilendi (312 süpürgelik, 72 duvar)
- `assembleWorld` → yerleşim uyarısı **yok**
- Yürüyüş simülasyonları: merdiven → sahanlık holü → koridor **geçti**; koridor → banyo **geçti**; koridor → 104 **geçti**
- `/tmp/npc.mjs` 16 saatlik NPC simülasyonu → **takılma yok**
- `npm run build` → `dist/`, `CACHE_TAG = yurt-2026-12-31-r13`

## Hâlâ açık (dürüst)
1. **Banyo kapısı koridorun YAN duvarında**: ıslak hacim bloğu koridor başında (Z −9.2…−5.8) ama kapısı kuzey duvarında değil, batı (sol) duvarında. Kapının tam koridorun kuzey duvarına alınması, bloğun merdiven/bodrum boşluğunun üstüne taşınmasını gerektirir (merdiven yer değiştirmeden mümkün değil).
2. **Sahanlık holü geçişi dar**: 1.3 m derinlikteki holde 4.8 m'lik ayakkabı dolabı geçişi ~0.85 m'ye indiriyor; oyuncu sığıyor (test edildi) ama tekerlekli/çift kişi geçişi için dar.
3. **Tarayıcı doğrulaması yok**: bu ortamda GPU/tarayıcı yok; yeni koridor başı yalnız yazılımsal rasterizer + plan çizimi + fizik simülasyonuyla doğrulandı (`DOĞRULANMAMIŞ` sınıfı).

---

# r14 turu — dijital heykel: NPC yüzü fırçalarla şekillendi, detay normal map'e pişti

Kullanıcı isteği: *“Digital sculpting yap.”* — seçenekler sunuldu, seçilen kapsam:
**NPC'leri heykel kalitesine çıkar** (prosedürel sculpt katmanı + normal map, GLB'ye gömülü,
bütçe artırılarak).

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Heykel çekirdeği** | `src/world/npc-sculpt.js`: yüz uzayında (u, v, w) tanımlı **17 kütle fırçası** (kaş çıkıntısı, glabella, şakak çukuru, burun sırtı/ucu/kanadı + yan oyuntu, ağız tümseği, üst/alt dudak, elmacık, yanak çukuru, çene topu + çene yuvarlama, çene hattı, alın düzlemi, kulak kepçesi/lopu) ve **11 ince oluk** (dudak çizgisi, göz kapağı kıvrımı, göz altı torbası, burun deliği, filtrum, ağız köşesi, nazolabial, mentolabial, kulak çukuru, kaz ayakları, kaş arası) + deri gözenekleri/alın/dudak çizgileri gürültüsü. | `tests/unit/npc-sculpt.test.mjs` (9 test) |
| 2 | **İki ölçekli iş akışı** | Büyük kütleler (>1.5 cm) **geometriye** (silüet değişir, kafa 1.092 → **2.480 üçgen**), ince detay **256² teğet uzayı normal map**'e pişirilir. Harita parametrik UV'ye oturur → ayrı UV açma (unwrap) gerekmez. | `bakeSculptNormalMap`, maks eğim 1.0 (~45°), ortalama normal (0,0,1) |
| 3 | **Gömülü PNG, sıfır bağımlılık** | `tools/assets/png.mjs` (yalnız Node `zlib`): yazıcı + çözücü. Normal map GLB içinde `images[].bufferView` olarak taşınır; harici doku dosyası **yok**. Materyalde `normalTexture`. | `tests/unit/npc-glb.test.mjs`, doğrulayıcı PNG'yi çözüp teksel normallerini denetler |
| 4 | **Seyrek (sparse) morph hedefleri** | 24 blendshape × vertex dosya boyutunun ana kalemiydi. Hedefler glTF çekirdek `sparse accessor` ile yazılır (eklenti yok, Blender/three.js okur). Kafa çözünürlüğü **2,3×** artarken dosya **472 KB → 395 KB**. | `build-npc.mjs`, doğrulayıcı seyrek erişimcileri çözerek delta ölçer |
| 5 | **UV dikişi enseye alındı** | Boylam 0 kafanın **arkasından** başlar (θ = π), UV `s = boylam/2π + 0.5`. Aksi hâlde yüzün tam ortasında (burun hattında) dikiş çizgisi görünüyordu. | `npc-sculpt.test.mjs`: `s=0.5` yüzün önü, `s=0/1` dikişte sürekli |
| 6 | **Kutup normal hatası düzeltildi** | Izgaranın tepe/çene ucundaki 2 vertex'te üçgen normalleri birbirini götürüp **sıfır normal** bırakıyordu (r12'den beri). Radyal yedek eklendi; teğetler de artık birim. | `npc-sculpt.test.mjs`, doğrulayıcı "teğet birim uzunlukta değil" denetimi |
| 7 | **Gövde heykel detayı** | Eller "eldiven blok"tan **beş ayrı parmağa** (başparmak + 4 parmak, ikişer boğum + eklem yumrusu, serçe kısa/eğik), diz kapağı (patella) eklendi; gövde 6.796 → **6.836 üçgen** (bütçe 9.000). | `npc-face.test.mjs`, `docs/onizleme/npc-r14-govde.png` |
| 8 | **Çalışma zamanı** | Kafa mesh'i `uv` + `tangent` taşır; kafa materyali (`npcHead`) aynı üreticiden gelen `DataTexture` normal map'ini kullanır (indirme yok). Göz küresi oranı gerçekçi boyuta çekildi (kafa genişliğinin %11 → **%7,2**). | `src/render/npc-render.js`, `materials.register` |
| 9 | **Dudak rengi hizalandı** | Dudak rengi maskesi v = −0.55'te kalıyordu (dudak hacmi −0.47'de) → renk lekesi dudağın altında duruyordu. Maske heykel fırçalarıyla aynı yere alındı. | `regionWeights` |

## Doğrulama
- `npm test` → **301/301** (+9 test: `tests/unit/npc-sculpt.test.mjs`)
- `npm run assets:build` → 3 NPC GLB · kafa 2.480 + gövde 6.836 üçgen · 24 hedef · normal map 91 KB · **394,5 KB/dosya**
- `npm run assets:validate` → 3/3 ✓ (bütçe 600 KB, 11.000 üçgen, delta ≤ 5 cm)
- `npm run verify` → statik kontroller **0 başarısız**; `npm run build` çalışıyor
- Görseller (`docs/onizleme/`): `npc-r14-heykel-kafa.png` (kil + ten, 4 açı), `npc-r14-yuz.png`, `npc-r14-govde.png`

## Hâlâ açık (dürüst)
1. **Fotogerçekçilik yok**: yüz hâlâ stilize — kütleler ve oluklar okunuyor ama gerçek bir
   heykel gibi değil; kulak ayrı geometri değil, kabartma. Dudak hacmi alt yüz eğrisine
   yeterince baskın çıkmıyor (profilde dudak çizgisi geometriden çok normal map'ten okunuyor).
2. **Tarayıcı/GPU doğrulaması yok**: bu ortamda GPU yok; tüm görseller yazılımsal
   rasterizer ile üretildi. Gerçek three.js görünümü (sheen + normal map + gölge)
   **DOĞRULANMAMIŞ**.
3. **Normal map yalnız kafada**: gövde kumaşı/derisi düz vertex rengi; gövde için UV açma
   (unwrap) ve ikinci harita yapılmadı.
4. **Kulaklar** kafatası yüzeyinde kabartma; ayrı kulak geometrisi (helix/antihelix
   kıvrımları) bir sonraki adım.

---

# r15 turu — inverse kinematics: ayak yere basıyor, eklemler gerçekten bükülüyor

Kullanıcı isteği: *“İnverse kinematics uygula.”* — NPC uzuvları elle ayarlanmış
sinüs açılarıyla değil, **hedeflere göre** sürülecek: bacaklar yere bassın (kayma
olmasın), bakış hedefe kilitlensin.

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Gerçek kemik hiyerarşisi** | r14'te bütün eklem grupları `root`un **kardeşiydi**: uyluğu döndürmek bacağı büküyor, baldır/ayak **yerinde kalıyordu**. `rigify(root, joints)` ile `pelvis→torso→{head→hair, arm→forearm}` ve `pelvis→thigh→shin→foot` zinciri kuruldu. Ölçüler (`measureRig`) hiyerarşiden **önce** alınır. | `tests/integration/scene.test.mjs` (parent eşliği), kemik uzunlukları |
| 2 | **İki kemikli IK çözücü** | `src/world/ik.js` — `solveTwoBone` kosinüs teoremi; diz **öne** (`bendSign −1`), dirsek **arkaya**; erişilemeyen hedefte uzuv **gergin** kalır ve `reached:false` döner (NaN/kopma yok). | `tests/unit/ik.test.mjs` (11 test) |
| 3 | **Ayak yerde kaymıyor** | `gaitFoot` basış fazında ayağı sabit hızla geriye kaydırır; yürüyüş fazı **kat edilen mesafeye** bağlandı (`moved/stride·π`) — r14'te `dt·7.4` sabitti, ayak gövde hızıyla eşleşmiyordu. | Ölçüm: basan ayağın dünyadaki yer değiştirmesi **0,000000 m/kare** (20 ve 60 fps) |
| 4 | **Kalça inişi pelvis'e taşındı** | Erişim sınırını aşan adımda kalça alçalır (`groundHipOffset ≤ 0`). İlk uygulamada **kök** alçaltılmıştı → ayaklar 2,3 cm toprağa gömülüyordu; şimdi kök sabit, **pelvis** iniyor, kollar da aynı `hipDrop` kadar kaydırılıyor. | Ölçüm: bileğin IK hedefinden sapması **0,000000 m**; `npc-r15-yuruyus.png` zemin çizgisi |
| 5 | **Bakış IK'si** | `distributeLookAt` yaw/pitch'i boyun (25°/12°) ve kafa (70°/28°) arasında paylaştırır, `lookAngles` hedefi verir; menzil dışında bakış sıfır. Bakış, yumuşatılmış gövde yaw'ına göre hesaplanır. | Entegrasyon testi: oyuncuya kafa dönüşü + 70° sınırı |
| 6 | **Dönüş sıçraması giderildi** | Yön `atan2` ile **tek karede** atanıyordu (180° dönüşte ayak 30 cm savruluyordu). `IK_LIMITS.turnRate = π rad/s` (180°/s) ile sınırlandı. | Ölçüm: dönüşte kare başına savrulma 30 cm → **2,9 cm** (60 fps) |
| 7 | **Kol-bacak karşıtlığı** | İlk denemede kol salınımı `sin(faz)` ile çeyrek faz kayıyordu → iki kol birden öne savruluyordu. `cos(faz)` sol ayak öndeyken sol kolu geriye alır. | `npc-r15-yuruyus.png` (panel 2) |
| 8 | **Duruş önizleme aracı** | `tools/preview/render-npc-pose.mjs`: gerçek three.js nesne grafiğinin dünya matrislerini GPU'suz rasterize eder (zemin çizgisi + 10/20 cm çentik). | `docs/onizleme/npc-r15-yuruyus.png` |
| 9 | **FABRIK (yedek çözücü)** | `solveFabrik` çok eklemli zincir için 10 iterasyon / 1e-4 toleransla çalışır, kök sabit, uzunluklar korunur. Görselde bacak/kollar iki kemikli çözücüyü kullanır — FABRIK bugün **matematik katmanında**. | `ik.test.mjs` |

## Ölçülen değerler (yazılımsal simülasyon)

| Ölçüm | 20 fps | 60 fps |
|---|---|---|
| Basış boyunca basan ayağın dünyadaki kayması | 0,000000 m | 0,000000 m |
| Bileğin IK hedefinden sapması | 0,000000 m | 0,000000 m |
| Salınım → basış geçişinde ayak sıçraması (gövde yolculuğu dâhil) | 8,4 cm | 2,9 cm |
| Dönüşte basan ayağın kare başına savrulması | 7,3 cm | 2,9 cm |

## Doğrulama
- `npm test` → **313/313** (+12 test: 11 `tests/unit/ik.test.mjs`, 1 entegrasyon)
- `npm run verify` → statik kontroller **197 geçti, 0 başarısız**
- `npm run build` → `dist/`, `CACHE_TAG = yurt-2026-12-31-r15`
- Görsel: `docs/onizleme/npc-r15-yuruyus.png` (4 yürüyüş fazı + bakış paneli)

## Hâlâ açık (dürüst)
1. **Skinning yok:** eklemler gerçek hiyerarşide ve IK ile sürülüyor ama gövde hâlâ
   **ayrı mesh segmentleri**. Dirsek/diz iç yüzünde ve omuzda segment aralığı yakın
   planda görülüyor (görselde beyaz omuz/üst kol dikişi); deri bükülmesi (weight
   painting) yok, kıyafet katı.
2. **Dönüşte pivot kayması:** basan ayak gövdeyle birlikte dönüyor (60 fps'de kare
   başına 2,9 cm). Bacaklar sagittal düzlemde döndüğü için ayak dönüşe karşı
   bükülemiyor; çözüm ayak yaw eklemi + skinning ister.
3. **Temas anı:** salınımdan basışa geçişte ayak dünyada 2,9 cm sıçrıyor (60 fps;
   2,1 cm'i gövdenin kendi yolculuğu). `sin²` zarfı dikey hızı sıfırlıyor, yatay
   hız sıfırlanmıyor.
4. **FABRIK görselde kullanılmıyor:** yalnız kütüphane + test; omurga (bel/göğüs)
   zinciri IK'ya bağlı değil, gövde salınımı hâlâ sinüs.
5. **Kollar yalnız ön-arka:** adduksiyon/abdüksiyon yok; eller gövdeye yaslanmıyor.
6. **Tarayıcı/GPU doğrulaması yok:** bu ortamda GPU yok. Duruş, gerçek rig'in dünya
   matrislerinden yazılımsal rasterizer ile üretildi; oyun içi görünüm (gölge, normal
   map, ton eşlemesi, 60 fps akıcılık) **DOĞRULANMAMIŞ**.

---

# r16 turu — asset swap: CC0 modeller sahneye girdi (yerleşim değişmeden)

Kullanıcı isteği: *“asset swap yap.”* — soruldu, seçilen kapsam: **“Hepsi, ama
yerleşimleri değiştirmeden”** + yükleme başarısız olursa **prosedürel geometri yedek**.

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Varlık kütüphanesi** | `src/render/assets.js`: manifest (7 model, ölçüler dosyadan ölçüldü), `GLTFLoader` ile indirme/çözme, materyal normalizasyonu, ölçü/çapa kuralları, instancing, hata yakalama | `tests/unit/assets.test.mjs` (9 test) |
| 2 | **Yerleşim değişmiyor** | `planAssetSwaps(world)` saf fonksiyonu hangi pencere/mobilyanın değişeceğini ve dönüşümünü üretir; prosedürel parçalar sahneden düşer, **yeni mobilya eklenmez** | test: `swaps.furniture` kimlikleri yerleşimde var, `bed` asla değişmez |
| 3 | **Kapılar** | `Door_1` / `Door_Double` kanatları: geometri **menteşe merkezli** (+X serbest kenar, taban y=0) pişirilir; kapı mantığı/çarpışması değişmez, sadece görsel mesh değişir. 2.5/3 cm `reveal` bırakılır (kasaya girmesin) | entegrasyon testi: pivot döner, kanat pivotun çocuğu, menteşe x≈0 |
| 4 | **Pencereler** | `Window_Large1`: 36 açıklığı **tam** doldurur (x/y ayrı ölçek), iç denizlik prosedürel kalır; çerçeve parçaları `assetSwap` etiketiyle işaretlenip atlanır | sahne testi: `assets.windows === plan.windows.length` |
| 5 | **Ayna + lavabo** | `Bathroom_Mirror1` (10) ve `Bathroom_Sink` (11): ayna montaj kotu `mountLiftFor` ile aynı yerden gelir (ilk denemede unutuldu, aynalar zemine düşmüştü); lavabo ayak izine oturur | görsel: `docs/onizleme/varlik-r16-degisim.png` panel 3 |
| 6 | **Yedek yol** | Dosya yok/ağ hatası/bozuk GLB → `available=false`, sahne prosedürel kalır, oyun boş kalmaz; `onError` yalnız uyarı yazar | test: sahte `fetch` hatası → sahne birebir prosedürel |
| 7 | **Paylaşımlı geometri** | Sahne `dispose()` varlık geometrisini **öldürmez** (kütüphane sahibi); kalite profili değişiminde yeniden kurulum bozulmaz | test: `dispose()` sonrası `buildBatch` hâlâ geçerli geometri döndürür |
| 8 | **GPU'suz denetim** | `tools/preview/render-scene.mjs`: gerçek sahneyi (instancing + GLB + kapı açıları) yazılımsal rasterize eder | `docs/onizleme/varlik-r16-degisim.png` |

## Ölçüler (yerleşim → model)

| Varlık | Adet | Ölçek kuralı | Sonuç |
|---|---|---|---|
| `Door_1` | 17 kanat | x = kanat genişliği, y = kapı yüksekliği, z = 5 cm levha | açıklığı tam doldurur, tutamaçlar ±4 cm |
| `Door_Double` | 18 kanat | aynı; iki düğüm ayrı menteşeye | buluşma kenarı ortada |
| `Window_Large1` | 36 | x/y açıklık | 2.2 × 1.7 m açıklık tam dolar |
| `Bathroom_Mirror1` | 10 | w/h tam | 0.55 × 0.8 m |
| `Bathroom_Sink` | 11 | x/z ayak izi, y yuva (oran ≤ 1.8×) | 0.62 × 0.44 m, yükseklik 1.05 m |
| `Couch_Medium1` | 0 | yerleşimde koltuk yok | yüklenir, kullanılmaz |
| `Bed_Bunk` | 0 | **kullanılmıyor**: oda kuralı | — |

Maliyet: 57 statik yerleşim **6 InstancedMesh** (malzeme başına) + ~70 kapı kanadı
mesh'i, ~13,7 bin üçgen. İlk açılışta ~170 KB GLB indirilir.

## Doğrulama
- `npm test` → **324/324** (+11 test: 9 `tests/unit/assets.test.mjs`, 2 entegrasyon)
- `npm run verify` → statik kontroller **0 başarısız**
- `npm run build` → `CACHE_TAG = yurt-2026-12-31-r16`
- Görsel: `docs/onizleme/varlik-r16-degisim.png` (pencere · çift kapı · lavabo+ayna · açık kanat)

## Hâlâ açık (dürüst)
1. **Ranza modeli kullanılmıyor:** pakette tek kişilik yatak yok; oda kuralı
   (“4 tek kişilik yatak”) bozulmasın diye `Bed_Bunk` yüklenip kullanılmadan
   bırakıldı. Koltuk için de yerleşimde öğe yok.
2. **Ölçek zorlaması:** modeller mevcut yerleşim ölçülerine sığdırılıyor — lavaboda
   en-boy oranı ~1.4×, kapıda dikeyde ~%13 bozuluyor. Doğru çözüm yerleşimleri
   modele göre yeniden üretmek; bu turda “yerleşim değişmesin” kuralı gereği yapılmadı.
3. **Materyal:** taban renkleri korunuyor, yalnız metallic/roughness normalize
   ediliyor; cam kütüphanenin kendi şeffaf malzemesi (projenin `windowGlass`
   dokusu/ton eşlemesi kullanılmıyor).
4. **Tarayıcı/GPU doğrulaması yok:** görüntüler GPU'suz rasterizer ile üretildi;
   gerçek three.js görünümü (gölge, env map yansıması — ayna metalness 1.0 olduğu
   için ortam haritasına bağlı, ton eşlemesi) **DOĞRULANMAMIŞ**. Ortam haritası
   yüklenemezse ayna siyah görünür.
5. **İndirme anı:** ilk açılışta ~170 KB GLB indirilir; Service Worker önbelleği
   ve ilerleme göstergesi ayrı iş (yükleme sırasında “Varlıklar yükleniyor…”
   metni var, yüzde yok).

# r17 turu — HDRI ortam haritası (IBL) uygulandı

Kullanıcı isteği: *“HDRI uygula.”* — yerleşim/ölçü/rotasyon **değişmedi**; yalnız
aydınlatma ve yansıma kaynağı değişti.

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Varlık** | Poly Haven "Sky" HDRI (CC0, `@pmndrs/assets@1.7.0` içindeki 512×256 EXR) → `public/models/hdri/sky.hdr` (256×128 RGBE, 97 KB) | `tests/unit/environment.test.mjs`: boyut/başlık/flipY/boyut bütçesi |
| 2 | **Dönüştürücü** | `tools/assets/hdri-from-exr.mjs`: yarım-float EXR → RGBE, paylaşımlı üs, **satır ters çevirme** (EXRLoader `flipY:false` ↔ HDRLoader `flipY:true`), RLE | aynı girdi → bayt bayt aynı çıktı (`cmp`) |
| 3 | **Yükleme** | `vendor/three/addons/loaders/HDRLoader.js` (three 0.188, MIT) vendor'a eklendi; import map zaten `three/addons/` → `./vendor/three/addons/` | `loadHdriTexture` testi: eşleme + doğrusal renk uzayı |
| 4 | **Sahne** | `src/render/environment.js`: PMREM `fromEquirectangular` → `scene.environment` + `scene.background` (tek doku), `environmentIntensity 0.65`, `backgroundIntensity 0.75`, `backgroundBlurriness 0.35` | 15 test (bağlama, yedek, dispose) |
| 5 | **Güneş hizası** | HDRI güneşi ölçüldü: azimut 34.5°, yükseklik 48.5°; sahne güneşi 35.2°/49.0° → `rotationDeg = 0.7` | test: döndürülmüş güneş yönünde parlaklık tepe değerin >%25'i |
| 6 | **Yedek yol** | HDRI yok/bozuk → `RoomEnvironment` (0.55); o da yoksa yansımasız. Hata fırlatılmaz | testler: 404, PMREM hatası, iki hatanın üst üste gelmesi |
| 7 | **Teardown** | `disposeEnvironment` PMREM hedefi + doku bırakır, `background`/`environmentRotation`/`intensity` alanlarını geri yükler | "kur → bırak → yeniden kur" döngü testi |
| 8 | **GPU'suz kanıt** | `tools/preview/render-scene.mjs --env` (gökyüzü arka planı + yarıküre ışınımı), `tools/preview/render-env.mjs` (panorama) | `docs/onizleme/hdri-r17-sahne.png`, `docs/onizleme/hdri-r17-ortam.png` |

## Ölçülen değerler

| Ölçüm | Değer |
|---|---|
| HDRI ortalama parlaklık / tepe | 0.69 / ≈6.4×10³ (güneş diski) |
| Yukarı bakan yarıküre ışınımı (Lambert) | 1.407 → /π ≈ 0.45 |
| +X / +Z / aşağı yarıküre | 1.195 / 0.902 / 0.184 |
| `environmentIntensity` | 0.65 → yukarı bakan beyaz yüzeyde ≈0.29 birim yansıma (prosedürel 0.55'in karşılığı) |
| Dosya | 512×256 EXR → 256×128 RGBE, 97 KB (yarım-float doku 512 KB'tı) |

## Doğrulama
- `npm test` → **339/339** (+15: `tests/unit/environment.test.mjs`)
- `npm run verify` → statik kontroller **0 başarısız**
- `npm run build` → `CACHE_TAG = yurt-2026-12-31-r17`
- Görsel: `docs/onizleme/hdri-r17-ortam.png` (panorama, ufuk çizgisi + güneş halkası),
  `docs/onizleme/hdri-r17-sahne.png` (oda 102 içi · doğu blok oda · dış cephe)

## Hâlâ açık (dürüst)
1. **Tarayıcı/GPU doğrulaması yok:** rasterizer PMREM üretmiyor, yansıma/pürüzlülük
   çizmiyor, ACES ton eşlemesi yapmıyor. `--env` yalnız **arka plan + yarıküre
   ışınımı** ekler; parlaklık ayarları cihazda ince ayar ister (TD-12).
2. **Gökyüzü statik:** oyun saati 18:40'ta başlasa da dış aydınlatma günün saatine
   göre değişmiyor; `night`/`sunset` HDRI'ları pakette var ama geçiş yapılmadı.
3. **Yansımalar:** ayna (metalness 1.0) ve cam artık gerçek gökyüzünü yansıtır, ama
   bu yalnız PMREM üzerinden; ekran uzayı yansıma (SSR) yok.
4. **Eski yedek:** `RoomEnvironment` hâlâ vendor'da ve yedek yolda kullanılıyor
   (bilinçli: varlık yüklenemezse oyun boş kalmasın).

# r18 turu — gerçek PBR malzeme haritaları (normal + ORM)

Kullanıcı isteği: *“pbr materials.”* — yerleşim/ölçü/rotasyon **değişmedi**; yalnız
yüzeylerin malzeme tanımı değişti.

## Tespit (tur öncesi durum)

r17'ye kadar "PBR" adı vardı ama yüzeylerde yalnız **albedo (canvas) + tek paylaşılan
`bumpMap`** vardı: pürüzlülük/metaliklik tek sayıydı, normal haritası yoktu, renklerin
bir kısmı katalog dışındaydı (`CATALOG_EXEMPT`: `wall`, `facade`, `ceiling`, `trim`…).
Yani "katalog tek doğruluk kaynağı" ilkesi de kâğıt üzerindeydi.

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Harita üreticisi** | `src/render/surface-textures.js`: 10 yüzey (`plaster, stucco, tile, wood, oak, fabric, grass, linoleum, aggregate, brushedMetal`); periyodik gürültü kafesi → dikişsiz; Sobel → normal haritası; 3×3 bulanıklık farkı → AO | `tests/unit/surface-textures.test.mjs` (10 test) |
| 2 | **ORM paketlemesi** | Tek doku üç kanalı besler: `aoMap` .r, `roughnessMap` .g, `metalnessMap` .b (three r188 glTF kuralı) → 3 doku yerine **1** | üç yuva aynı `ormMap`'e bağlı (kod izi testi) |
| 3 | **Çarpan semantiği** | Haritalar 1 civarı **çarpan** üretir; taban pürüzlülük/metaliklik katalogda kalır → katalog tek kaynak olmaya devam eder | fayans: derz 1,25× / yüz 0,7× pürüzlülük |
| 4 | **Renkler kataloğa** | `PBR_CATALOG` 36 malzemeye çıktı (renk/pürüzlülük/metaliklik); istisna yalnız vertex renkli kit malzemeleri (4) | `materials.test.mjs`: istisna listesi birebir |
| 5 | **`bumpMap` kaldırıldı** | Paylaşılan `grain` dokusu yerine yüzey başına gerçek normal haritası; çift perturbasyon ve fazladan örnekleme yok | kod izi testi: `bumpMap:` yok |
| 6 | **HDRI ile yansıma** | `envMapIntensity` profilsiz tek yerde: ayna 1,4 · metal 1,25 · fayans 1,0 · duvar 0,8 · kumaş 0,7 | `SURFACE_ASSIGNMENT` + doğrulayıcı |
| 7 | **Bellek** | `surface|repeat` önbelleği (aynı yüzeyi paylaşan malzemeler tek doku) + yarım çözünürlük (orta profilde 128²) | `performance.md` §1a2: orta profil ≈ 2 MB |
| 8 | **GPU'suz kanıt** | `tools/preview/render-materials.mjs`: 21 malzeme küresi **oyunun HDRI'siyle** aydınlatılır (küp izdüşümü + 4× süper örnekleme); `--maps` ham harita sayfası | `docs/onizleme/pbr-r18-malzemeler.png`, `pbr-r18-haritalar.png` |

## Ölçülen değerler

| Ölçüm | Değer |
|---|---|
| Yüzey sayısı / üretilen doku | 10 / 20 (normal + ORM), albedo hariç |
| Harita belleği (orta profil) | 2 × 10 × 128² × 4 B ≈ 1,3 MB (+mip ≈ 2 MB) |
| Normal haritası doğruluğu | tüm piksellerde ‖n‖ = 1 ± 0,02, nz > 0 |
| Dikiş | kenar sıçraması ≤ 1,5 × iç komşu farkı (10 yüzey) |
| AO | oyuk ortalaması < tepe ortalaması (aggregate) |

## Doğrulama
- `npm test` → **353/353** (+14: 10 `surface-textures`, 4 `materials`)
- `npm run verify` → statik kontroller **0 başarısız**
- `npm run build` → `CACHE_TAG = yurt-2026-12-31-r18`
- Görsel: `docs/onizleme/pbr-r18-malzemeler.png` (21 küre, sıra: wall, wallAccent,
  wallAccentWarm, wallDark, ceiling / facade, trim, wood, woodDark, stairTread /
  stairRiser, concrete, stone, terrazzo, tile / vinyl, fabric, fabricBlue, grass,
  asphalt / metal), `docs/onizleme/pbr-r18-haritalar.png` (üst normal, alt ORM)

## Hâlâ açık (dürüst)
1. **Tarayıcı/GPU doğrulaması yok:** haritalar sayısal testlerle ve CPU önizlemesiyle
   doğrulandı; gerçek `MeshStandardMaterial` + ACES + gölge altında gözle görülmedi.
   `normalScale`/`envMapIntensity` değerleri cihazda ince ayar isteyebilir (TD-11 eki).
2. **Albedo hâlâ canvas:** renk dokuları (ahşap damarı, agrega benekleri) r17'deki
   canvas ressamlarından geliyor; normal/ORM ile birebir hizalı değil (aynı yüzey
   ailesinden türetildiler ama aynı yükseklik alanından değil).
3. **Prosedürel, tarama değil:** doku ölçeği fiziksel (m) değil, `repeat` sayısıyla
   sanat yönetimi kararı; fotoğrafla ölçülmedi.
4. **Kit/NPC geometrisi:** kit GLB'leri UV taşımadığı için normal/ORM almıyor
   (yalnız `envMapIntensity`); vertex rengiyle boyanıyor.

# r19 turu — ışın izleme (AO) + parçacıklar

Kullanıcı isteği: *“ray tracing + particles.”* Yerleşim/ölçü/rotasyon yine
**değişmedi**; bu tur ışık taşıma ve atmosfer tur.

## Kapsam kararı (önce dürüstlük)

Mobil WebGL2 + bu deponun kısıtları altında **gerçek zamanlı path tracing mümkün
değil**; öyle bir iddia kurulmadı. Işın izleme iki gerçek yerde kullanıldı:

1. **Açılışta fırınlanan AO** (`src/render/ao-bake.js`) — oyun içi, kalıcı görsel kazanç,
   kare maliyeti sıfır.
2. **Çevrimdışı yol izleyici** (`tools/preview/render-rt.mjs`) — kanıt görüntüsü.

## Ne yapıldı

| # | Konu | Ayrıntı | Kanıt |
|---|------|---------|-------|
| 1 | **Işın izleme çekirdeği** | `src/render/raytracer.js`: kutu → 12 üçgen, medyan bölmeli BVH (yaprak 8), Möller–Trumbore, `occluded` (gölge/AO), `traceClosest` (mesafe+normal+renk), altın açı yönleri; sahiplik kimliğiyle "kendi üçgenini atla" | `raytracer.test.mjs` (8 test): içeriden/dışarıdan/teğet/ıskalama, `maxDistance`, BVH ↔ düz liste 500 ışında aynı |
| 2 | **AO fırınlama** | Her parçanın 6 yüzü için yarıküre ışını; **gömülü yüz** (8 cm prob) ortalamaya girmez; alan ağırlıklı tek çarpan; sahne **medyanına göre** haritalama (0,50–1,04); sonuç `setColorAt` yolundan instance rengine çarpılır | `ao-bake.test.mjs` (8 test) |
| 3 | **Maliyet** | Orta profil 1 ışın/yüz ≈ 300 ms, yüksek 2 ≈ 420 ms (Node); 35 400 örtücü üçgen, 3 083 parça; düşük profilde kapalı | `performance.md` §1a3 |
| 4 | **Parçacık çekirdeği** | `src/render/particles.js`: toz (pencere huzmesi, 33 pencerede 3), buhar (4 sebil), kar (avlu); bütçe 0/220/420; deterministik LCG; `dt` 0,1 s'ye kırpılır; hacim sınırı korunur | `particles.test.mjs` (9 test) |
| 5 | **Parçacık çizimi** | Tür başına bir `Points` (toz/buhar toplamalı, kar normal karışım + gökyüzü rengine sönüm); **özel shader yok** (GPU doğrulanamıyor) | kod izi testi: `ShaderMaterial` yok, `dispose` var |
| 6 | **Döngü sözleşmesi** | `particles.update(dt)` yalnız oynanabilir durumda; duraklatılmış karede parçacık **kare çizdirmeye zorlamaz** (YS-05-03) | kod izi testi |
| 7 | **Çevrimdışı yol izleyici** | Gerçek sahne geometrisi (125 532 üçgen) BVH'de; güneş + gölge ışını + kosinüs ağırlıklı difüz sekme + `sky.hdr`; kenar korumalı yumuşatma + otomatik pozlama; parçacıklar derinlik testli splat | `docs/onizleme/rt-r19-yol-izleyici.png` |
| 8 | **r19 bulgusu (hata)** | Çamaşır makinesi kapak camı `rot: {x: π/2}` (nesne) → `partMatrix` NaN → cam **hiç çizilmiyordu**; veri diziye çevrildi, matris iki biçimi de kabul eder | `part-transform.test.mjs` (5 test) |

## Ölçülen değerler

| Ölçüm | Değer |
|---|---|
| AO örtücü geometri | 3 083 parça → 35 448 üçgen (10 cm küpten küçükler ayıklandı) |
| AO fırınlama | orta ≈ 300 ms · yüksek ≈ 420 ms (Node, 12 çekirdek) |
| AO dağılımı (orta) | p5 0,61 · p50 0,99 · p75 1,04 (medyan çapa = 1) |
| Parçacık | 220 (orta) / 420 (yüksek); 3 çizim çağrısı |
| Parçacık kare maliyeti | ≈ 0,05 ms CPU (arabellek kopyası) |
| Yol izleyici | 448×294, 32 spp, 3 sekme → 16,4 M / 32,9 M / 40,2 M ışın (kümülatif) |
| Yol izleyici süresi | 226 s + 249 s + 35 s ≈ **8,5 dk** (tek çekirdek, CI sınıfı CPU) |

## Doğrulama
- `npm test` → **383/383** (+30: 8 `raytracer`, 8 `ao-bake`, 9 `particles`, 5 `part-transform`)
- `npm run verify` → statik kontroller 0 başarısız
- Görsel: `docs/onizleme/rt-r19-yol-izleyici.png` (yemekhane / çalışma salonu / güneybatı dış görünüm)

## Hâlâ açık (dürüst)
1. **Tarayıcı/GPU doğrulaması yok:** AO ve parçacıklar sayısal testlerle doğrulandı;
   gerçek `InstancedMesh` + ACES altında gözle görülmedi (TD-13).
2. **AO göreli ayarlı:** `strength`/`min`/`max` fiziksel ölçüm değil tasarım tercihi.
3. **Yol izleyicide spekülar yok:** yüzeyler saf Lambert; PBR pürüzlülük/metaliklik
   ışın izleme kanıtına taşınmadı (oyun içi AO da difüz).
4. **Parçacıklar hava durumuna bağlı değil:** kar 31 Aralık nedeniyle sabit; yağmur,
   zemin sıçraması ve günün saatine göre hava yok (ALAN 47 hâlâ KISMEN).
