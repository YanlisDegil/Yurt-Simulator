# r22 — Dağılım, oturma/yatma ve Sefa'nın tezgâhı

Bu sürüm kullanıcının dört isteğini karşılar:

1. **Pazarlık + Sefa mağaza paneli** — gerçek bir tezgâh arayüzü,
2. **Dağılım** — herkes aynı anda aynı yere gitmiyor; her karakterin kendi rotası var,
3. **Oturma / yatma** — NPC'ler sandalyeye oturuyor, yatağa yatıyor,
4. **Görünüm** — Sefa'nın saçı hafif uzun; her karakterin kıyafeti ayrı ve gerçekçi.

---

## 1. Rota: kim, hangi saatte, nerede?

Program penceresi (`src/game/clock.js`) değişmedi; değişen, her pencerede **kimin
nereye gittiği**. Eskiden bütün öğrenciler aynı duraklara (etüt salonunda aynı
noktaya, koridorda aynı noktaya) gidiyordu. Artık rota tablosu kişi bazlı:

```js
// src/world/npc-spec.js
ali: {
  morning: 'oda:otur',      // kendi odasında yatağın kenarında
  breakfast: 'koridor:0',   // kahvaltı sırasında koridorda
  school: 'oda:otur',
  free: 'oda:otur',
  'study-1': 'etut:1',      // etüt salonunda 2. sandalye
  break: 'koridor:1',
  'study-2': 'etut:3',
  evening: 'oda:otur',
  'lights-out': 'oda:yat'   // yatağında
}
```

Yer tarifleri ve kota çevrimi `src/data/npc-rota.js` içinde:

| Tarif | Anlamı | Kot |
|---|---|---|
| `oda:otur` | kendi odasında, yatağın kenarında | `sit` |
| `oda:yat` | kendi odasında, yatakta | `lie` |
| `yemek:<n>` | yemekhanede, tezgâhın önünde sırada (n. nokta) | `stand` |
| `etut:<n>` | etüt salonunda n. sandalye | `sit` |
| `etut:ayak` / `etut:ayak2` | tahtanın önünde ayakta (gözetmen) | `stand` |
| `koridor:<n>` | koridorda n. pencere önü | `stand` |
| `camasir:otur` | çamaşır odasında bank | `sit` |
| `sinif:<n>` | 12-A'da n. sıra | `sit` |
| `hoca:otur` / `hoca:yat` | öğretmen odasında masa / yatak | `sit` / `lie` |

**Kural:** aynı fazda iki kişi aynı koltuğa/pencereye düşmez. Bu
`tests/unit/npc-seating.test.mjs` içinde her faz için çift çift doğrulanır.

**Kahvaltı yemekhaneye taşındı:** r22 öncesi 12 kişi kahvaltıda koridor duvarına
diziliyordu. Artık 10 kişi yemekhanede tezgâhın önünde sırada (`DINING_SPOTS`,
boş şerit taraması, 1.0 m aralık), 2 kişi çayını alıp koridora çıkıyor, 2 kişi
odasında yatağın kenarında oturuyor. Yemekhane/sınıf/etüt/koridor "kalabalık
olması normal" odalar olarak işaretli.

## 2. Koltuk noktaları mobilyadan üretilir

`src/data/room-seats.js` **elle yazılmaz**. `tools/data/build-room-seats.mjs`
planı, mobilya yerleşimini ve çarpışma dünyasını kurar; her sandalye/yatak/bank
için üç şey üretir:

- `seat` — gövdenin gerçekten oturduğu/yattığı nokta, yüzey yüksekliği ve yönü,
- `approach` — NPC'nin **yürüdüğü** boş nokta (kapsül duvara/mobilyaya girmiyor,
  kapı süpürme alanı boş),
- `face` — yaklaşma noktasından koltuğa bakış açısı.

```
node tools/data/build-room-seats.mjs           # yeniden üret
node tools/data/build-room-seats.mjs --check    # bayat mı? (verify içinde)
```

Neden bu ayrım: NPC'nin simülasyon konumu mobilyanın içine giremez (çarpışma),
ama görsel olarak sandalyeye oturması gerekir. Çizim katmanı gövdeyi
`snapshot.seat` noktasına taşır (`src/render/npc-render.js`), simülasyon boş
yaklaşma noktasında kalır.

## 3. Oturma ve yatma

`src/render/npc-render.js` içinde `applyPose`:

- **Oturma:** kalça koltuk yüksekliğine iner (sandalyede ≈0.45 m, yatak kenarında
  0.55 m), uyluk yatay (−1.48 rad), baldır dikey (+1.46 rad), ayak yere basar,
  eller uyluk üstünde.
- **Yatma:** **pelvis −90°** döner; gövde, bacaklar ve baş aynı düzlemde yatağa
  yayılır, kalça şilte üstünde (0.55 + 0.13 m), temas gölgesi kapanır.
- **Geçiş:** `sitMix` / `lieMix` 3.4/s hızla yumuşatılır (~0.3 s). Yürürken kot
  hedefi sıfırdır, IK sonucu aynen korunur.
- **Konuşma:** oturan NPC gövdesini çevirmez (sandalyeden düşmesin) — yalnız baş
  döner; bu davranış test edilir.

## 4. Görünüm: saç, kıyafet, aksesuar

`src/world/npc-geometry.js`:

- **Saç stilleri:** `short`, `buzz`, `ponytail`, `bun`, `cap`, **`medium`** (yeni).
  `medium` = hafif uzun, dalgalı: ense ve şakak tutamları omuz hizasına iner,
  kakül göz hattının üstünde kalır (yüz kapanmaz).
- **Kıyafet:** `outfit` alanı — `sleeve` (uzun/kısa/sıvalı), `collar`
  (gömlek/polo/tişört/kapüşonlu/balıkçı yaka), `layer` (yelek/kardigan/ceket/kazak),
  `pattern` (düz/çizgili/kareli), `accessories` (gözlük, saat, yaka kartı, sırt
  çantası, kulaklık, bone, başörtüsü, küpe, bileklik), çorap ve ayakkabı rengi.
- **Palet:** `src/render/palette.js` içine 40+ kişisel renk eklendi (saç tonları,
  üst/alt giyim, çorap, ayakkabı, çerçeve/metal).
- **Bütçe:** kıyafetli gövde < 9.000 üçgen (`npc-outfit.test.mjs`); GLB'ler
  `node tools/assets/build-npc.mjs` ile yeniden üretildi.

## 5. Tezgâh ve pazarlık

`src/game/trade.js`:

- `bargainFloor()` — satıcının kabul edebileceği en düşük fiyat (güven 0 → liste
  fiyatının %82'si, güven 100 → %68'i). Hiçbir pazarlık bunun altına inemez.
- `bargainTurn(session, move)` — `push` (ısrar), `offer` (kendi fiyatını söyleme),
  `walk` (çekip gitme), `accept`. `random` enjekte edilebilir → testler deterministik.
  Başarılı pazarlık güveni +1, başarısız −1 (kalıcı).
- `shopFor(vendorId, {state, minutes})` — panelin çizdiği tek nesne (menü, taban
  fiyat, satılabilirler, cüzdan, güven).

`src/ui/shop.js` — panel:

| Sekme / düğme | İşlev |
|---|---|
| **Al** | menü, liste fiyatı, "Al" ve "Pazarla (… ₺'ye kadar)" |
| **Sat** | envanterdeki satılabilir eşyalar |
| Pazarlık paneli | "Teklif ver" (sayı girer), "Israr et", "Çekip git", "Kabul et", "Vazgeç" |
| Klavye | 1–9 hızlı alım, P ilk eşyada pazarlık, ESC kapat |

Sefa diyaloğunda iki giriş var: "Tezgâha bakayım (alışveriş)" ve "Fiyatlar biraz
yüksek, pazarlık var mı?" → ikisi de tezgâhı açar. Diyalogdaki hızlı "simit + çay"
seçeneği (tek tuşla alışveriş) korundu.

## 6. Görsel kanıt

`docs/onizleme/npc-r22-dagilim.png` — `node tools/preview/render-npc-poses-r22.mjs`
ile üretilen yazılımsal rasterizer çıktısı (tarayıcı/GPU yok, gölge ve ton
eşlemesi yok → **duruş/kıyafet kanıtı**, oyun içi görüntünün birebir kopyası değil):

| Panel | Karakter | Ne gösteriyor |
|---|---|---|
| 1 | Sefa (12:00) | hafif uzun dalgalı saç (omuz hizası), önlük, sıvalı kol, kol saati |
| 2 | Kemal (18:40) | kısa kollu tişört, kot pantolon, koridorda ayakta |
| 3 | Bülent Kaya (07:00) | ceket + gözlük + kır saç, koridorda nöbette |
| 4 | Semih (19:30) | **oturuyor** — sandalyede, ayaklar yerde, eller uyluk üstünde |
| 5 | Kemal (23:45) | **yatıyor** — yatakta, şilte 0.55 m, gövde uzanmış |

Panel 4–5'te sandalye/şilte kutuları yalnız önizleme dolgusudur; oyun içinde
mobilyayı dünya çizer.

## 7. Doğrulama

```
npm test          # 467 test (21 yeni)
npm run data:seats   # üretilmiş koltuk verisi güncel mi?
npm run verify       # repo + plan + kanıt + veri + test + varlık + build + smoke
```

Yeni test dosyaları:

- `tests/unit/npc-seating.test.mjs` — koltuk-mobilya eşleşmesi, boş yaklaşma
  noktaları, faz dağılımı, yatak sahipliği, kot aktarımı, otururken dönmeme.
- `tests/unit/npc-outfit.test.mjs` — kıyafet doğrulama, görünüm tekilliği,
  geometri üretimi, üçgen bütçesi, Sefa'nın `medium` saçı.
- `tests/unit/shop-ui.test.mjs` — panel akışı, satın alma, satış, pazarlık.
- `tests/unit/trade.test.mjs` — taban fiyat, deterministik pazarlık, teklif,
  tezgâh görünümü.

## 8. Bilinen sınırlar

`docs/known-gaps.md` → "r22 — dağılım, oturma/yatma ve tezgâh" bölümü: elle tutma
animasyonu yok, pazarlık hafızası günler arasında tutulmuyor, dinamik yeniden
planlama yok, pozlar tarayıcıda gözle onaylanmadı.
