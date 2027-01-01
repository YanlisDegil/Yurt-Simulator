# NPC sistemi, diyalog ve gün programı (Tur D)

Bu sürümde pansiyonda **üç adlandırılmış karakter** dolaşır, günün saatine göre yer
değiştirir ve oyuncuyla Türkçe diyalog kurabilir. Karakterler prosedürel olarak
üretilir (iskelet/animasyon klibi yok); kafa **24 blendshape** ile ifade edilir.

> **Dürüstlük notu:** Bu belgedeki her sayı Node testleriyle doğrulanır
> (`npm test`, `npm run assets:validate`). **Tarayıcıda/telefonda görsel veya FPS
> doğrulaması yapılmadı** — ortamda tarayıcı yok. Diyalog panelinin gerçek dokunmatik
> davranışı `docs/testing.md` içindeki M-10…M-13 manuel adımlarıyla kontrol edilmelidir.

## 1. Karakterler

| Kimlik | Ad | Rol | Boy | Ana durak |
|---|---|---|---|---|
| `sefa` | Sefa | Kantinci (tek tüccar) | 1.78 m | Yemekhane (`g-dining`) |
| `semih` | Semih | Etüt Başkanı (yoklama) | 1.82 m | 1. kat etüt salonu (`l1-study`) |
| `kemal` | Kemal | Öğrenci | 1.74 m | 1. kat 101 numaralı oda (`l1-room-101`) |

Tanımlar `src/world/npc-spec.js` içindedir: `NPC_DEFINITIONS`, `NPC_IDS`, `npcById`,
`stationFor`. Her karakterin **program durakları** faz kimliğine göre tanımlıdır
(`study-1`, `break`, `study-2`, `free`, `lights-out`, …); faz yoksa `_default`
durağı kullanılır, bu yüzden tablo eksik olsa da sistem çökmez.

## 2. Gün programı ve saat

`src/game/clock.js` master programı tutar (`SCHEDULE_WINDOWS`):

| Faz | Aralık | HUD etiketi |
|---|---|---|
| `lights-out` | 23:30 – 06:30 | Işıklar kapalı |
| `morning` | 06:30 – 07:30 | Sabah hazırlığı |
| `breakfast` | 07:30 – 08:30 | Kahvaltı |
| `school` | 08:30 – 16:00 | Ders |
| `free` | 16:00 – 19:00 | Serbest zaman |
| `study-1` | 19:00 – 20:00 | Birinci etüt |
| `break` | 20:00 – 20:15 | Teneffüs |
| `study-2` | 20:15 – 21:30 | İkinci etüt |
| `evening` | 21:30 – 23:30 | Akşam serbest |

- Oyun saati **18:40**'ta başlar, varsayılan hız **1 oyun dakikası / gerçek saniye**
  (`createGameClock({ startMinutes, scale })`).
- Gece yarısını saran pencere (`lights-out`) doğru eşleşir; saat 24:00'te 00:00'a sarar.
- `isStudyWindow()` etüt fazlarını, `minutesUntilNextWindow()` sonraki geçişe kalan
  dakikayı verir; HUD saat ve faz etiketini her karede günceller (`hud.setClock`).
- Diyalog metinleri saati **okur** (etüt sırasında "yoklama", teneffüste "çay" vb.);
  saat diyalogu kilitlemez, yalnızca metni değiştirir.

## 3. Hareket ve yol bulma

`src/game/npc-system.js`:

- `planRoute(plan, floorId, from, to)` — aynı odada tek nokta; farklı odalarda
  **koridor ekseni + kapı noktaları** üzerinden rota üretir (kapılar `doorId` taşır).
- Her NPC `yürüyor / bekliyor / konuşuyor` durumlarından birindedir; varışta yön
  yumuşak döner, yürürken hız **1.25 m/s**.
- Faz değiştiğinde yeni durak hesaplanır; rota bitmeden faz değişirse rota yeniden
  planlanır (NPC duvardan geçmez, rota daima koridor/kapı noktalarından geçer).
- `onDoorApproach({floorId, doorId, x, z})` kancası: NPC kapıya yaklaşınca kapı
  gerçekten açılır (`main.js` → `doors.toggle`), **kapı başına bir kez** tetiklenir.
- `pick(playerPosition, forward)` — 2.4 m içinde, bakış yönüyle ≥ 0.15 nokta çarpımı
  olan en yakın NPC'yi seçer (E tuşu/düğmesi NPC'yi kapıdan önce dener).
- `beginTalk(id) / endTalk() / talking()` — konuşma sırasında NPC durur ve oyuncuya
  döner (`atan2` ile yön); hareket döngüsü sıfırlanır.

## 4. Kafa geometrisi ve 24 blendshape

`src/world/npc-geometry.js` (saf, `three` bağımlılığı yok):

- Enlem/boylam ızgarası (LAT 32 × LON 40) → **2.480 üçgen**, `HEAD_BUDGET
  { maxTriangles: 2600, morphTargets: 24 }` içinde. Göz akı/iris/kapak ayrı mesh'tir
  (kapak yuvarlatılmış, kırpma animasyonu `position.y` + ölçek ile). Izgara dikişi
  **ensenin** ortasından geçer (boylam 0 = arka), yüzde dikiş çizgisi görünmez.
- **Dijital heykel (r14):** yüzey `npc-sculpt.js` fırçalarından geçer — 17 kütle
  fırçası (kaş çıkıntısı, elmacık, burun sırtı/ucu/kanadı, ağız tümseği, dudak
  hacimleri, çene topu, şakak çukuru, kulak kepçesi…) vertex normali boyunca iter,
  büyük itme **24 mm** (bütçe 32 mm). İnce detay (11 oluk: dudak çizgisi, göz kapağı
  kıvrımı, nazolabial, mentolabial, burun deliği, gözenekler, alın/dudak çizgileri)
  **256² teğet uzayı normal map**'e pişirilir; kafa `TEXCOORD_0` + `TANGENT` taşır ve
  harita GLB'nin **içine gömülü PNG** olarak yazılır (harici dosya yok).
- 24 ARKit benzeri hedef: `jawOpen`, `mouthSmile`, `mouthFrown`, `mouthPucker`,
  `mouthLeft`, `mouthRight`, `browInnerUp`, `browDown`, `eyeBlinkL/R`, `eyeSquint`,
  `eyeWide`, `noseSneer`, `cheekPuff`, `cheekSquint`, `lipPress`, `tongueOut` vb.
- Her hedef **en az bir vertex'i** hareket ettirir, en büyük delta **4.3 cm**
  (bütçe 5 cm); ağız/kaş hedefleri ensedeki vertex'lere dokunmaz (bölgesel test).
- `expressionWeights({talking, time, smile, brow, blink})` → 0…1 ağırlıklar; konuşurken
  çene zamanla değişir, göz kırpma periyodik, gülümseme/kafa eğimi konuşma metnine bağlı.
- `buildBodySegments({height, girth, colors, hairStyle, headSize})` → 14 segment
  (pelvis, gövde, kafa, saç, 2×kol/ön kol/bacak/baldır/ayak); parçalar
  `kit-geometry.js` üzerinden üretilir, yani görsel ve GLB **aynı** üreticiden gelir.
- **Anatomik oranlar** (boyun kesri): kalça `0.52H`, omuz `0.815H`, çene `0.836H`,
  diz `0.285H`, ayak bileği `0.055H`. Uzuvlar konik silindir (r→rTop), eklemler küre,
  gövde/kalça/baldır/ayakkabı **elipsoid** (`shape:'ellipsoid'`, `seg` ile yumuşatılır).
  Eller **beş ayrı parmak** (başparmak + 4 parmak, ikişer boğum + eklem yumrusu),
  diz kapağı ve ayakkabı (taban + gövde + burun + topuk) ayrı parçalardır; ayakkabı
  tabanı **y=0**'a basar. Parmaklar `cylSeg: 6` ile üretilir (üçgen bütçesi).
- `hairStyle`: `short | buzz | ponytail | bun | cap`. Ölçüler kafa geometrisinden
  (`headSize`) gelir, göz hattının (`0.56·Hh`) üstünde başlar → yüzü kapatmaz.
- Gövde bütçesi: **6.836 üçgen** (test sınırı 9.000).

## 5. GLB hattı (NPC)

```bash
npm run assets:build      # kit-parts.json + kit GLB + 3 NPC GLB yazar
npm run assets:validate   # hepsini yeniden üretip diskle karşılaştırır + bütçe denetimi
```

| Dosya | Kafa | Gövde | Hedef | Normal map | Boyut |
|---|---|---|---|---|---|
| `public/models/npc/sefa.glb` | 2.480 üçgen | 6.836 üçgen | 24 (seyrek) | 256² PNG, 91 KB | ~395 KB |
| `public/models/npc/semih.glb` | 2.480 | 6.836 | 24 (seyrek) | 256² PNG | ~395 KB |
| `public/models/npc/kemal.glb` | 2.480 | 6.836 | 24 (seyrek) | 256² PNG | ~395 KB |

**Seyrek morph hedefleri:** 24 blendshape × vertex sayısı dosya boyutunun ana
kalemiydi (r12'de 1.092 vertex'te 178 KB, 32×40 ızgarada 400 KB'ı aşacaktı). Hedefler
glTF çekirdeğindeki **sparse accessor** ile yazılır: yalnız sıfırdan farklı vertexler
(indeks + değer) saklanır, eklenti gerekmez, Blender ve three.js okur. Böylece kafa
çözünürlüğü 2,3 kat artarken dosya **472 KB → 395 KB**'a indi.

Doğrulayıcı (`tools/assets/validate-npc.mjs`) şunları denetler: GLB başlığı/uzunluğu,
20–30 blendshape, `weights` uzunluğu = hedef sayısı, her hedef accessor'ı POSITION ile
aynı vertex sayısında (seyrek hedefler çözülerek), delta ≤ 5 cm, üçgen ≤ 11 000
(kafa ≤ 2 600, gövde ≤ 9 000), dosya ≤ 600 KB, harici URI yok, **tek gömülü görsel**
(normal map PNG; çözülüp teksel normallerinin birim uzunlukta olduğu ve haritanın düz
olmadığı denetlenir), `TEXCOORD_0`/`TANGENT` var ve teğetler birim + el kuralı ±1,
UV aralığı [0,1], hedef isimleri çalışma zamanı listesiyle **birebir aynı**, toplam boy
tanıma %15 içinde. Hedef isimleri `mesh.extras.targetNames` ve
`node.weights` üzerinden taşınır; Blender'a aktarımda blendshape'ler `Shape Keys`
olarak görünür (`tools/blender/` betikleri CI'a hazırdır, sandbox'ta Blender yok).

Çalışma zamanı bu GLB'leri **yüklemez**: sahne `src/render/npc-render.js` içinde
`npc-geometry.js` çıktısından doğrudan kurulur (yükleme gecikmesi ve ağ isteği yok).
GLB'ler dışa aktarım/denetim ve ileride skinning için hazırdır; ikisinin aynı olduğu
test edilir (`tests/unit/npc-glb.test.mjs` üçgen ve isim eşliği).

## 6. Diyalog ağacı

`src/world/npc-spec.js` → `DIALOGUES[npcId][nodeId]`:

```js
start: {
  text: ({ clock }) => (isStudyWindow(windowAt(clock).id)
    ? 'Yoklama alıyorum, adın listede mi?'
    : 'Etüt 19:00’da; şimdilik serbestsin.'),
  choices: [
    { key: '1', text: 'Listeye bak.', next: 'roll' },
    { key: '2', text: 'Tamam, sonra gelirim.', next: null }
  ]
}
```

- `text` sabit dize **veya** fonksiyon olabilir; fonksiyona `{ clock }` (oyun dakikası)
  verilir. `resolveDialogueNode(npcId, nodeId, { clock })` çözer; bilinmeyen NPC/düğüm
  `null` döner, bağlam yoksa saat 00:00 varsayılır.
- `next: null` → diyalog kapanır. Seçeneklerde `effect` alanı vardır: yalnızca Sefa'da
  `'buy'` (simit + çay, 9 ₺ bildirimi). Başka karakterde `buy` **test tarafından
  yasaklanır** — Sefa tek tüccardır.
- Ağaç kapanmak zorundadır: her düğümden en fazla 6 adımda `next: null`'a ulaşılır
  (döngü testi). Metinler etüt/teneffüs/akşam saatlerinde **farklı** olmak zorundadır.

### Arayüz (`src/ui/dialogue.js`)

- Panel `#dialogue` içinde: konuşan adı, rol, metin (daktilo efekti 0,018 s/karakter),
  seçenek düğmeleri ve `×` kapatma.
- Klavye: `1…9` seçenek, `Enter`/`Space` yazmayı atla, `Esc` kapat. Dokunmatikte
  seçenekler gerçek `<button>`; kart `pointer-events: auto`, arka plan oyunu engellemez.
- `aria-live="polite"` ile ekran okuyucu metni duyurur; diyalog açıkken oyun girdisi
  kapanır (`setEnabled(false)`), kapanınca geri açılır.
- `update(dt)` daktiloyu ilerletir; `onChoice` geri çağrısı `main.js` içinde efekti
  uygular ve `next` düğümünü açar.

## 7. Dosya haritası

| Dosya | Rol |
|---|---|
| `src/game/clock.js` | Master program + oyun saati |
| `src/world/npc-spec.js` | Karakter tanımları, duraklar, diyalog ağacı |
| `src/game/npc-system.js` | Rota, yürüyüş, yakınlık, konuşma durumu |
| `src/world/npc-geometry.js` | Kafa + 24 blendshape + gövde segmentleri (saf) |
| `src/render/npc-render.js` | Three.js görselleri, ifade/göz kırpma/yürüyüş |
| `src/ui/dialogue.js` | DOM diyalog paneli |
| `tools/assets/build-npc.mjs` | NPC GLB yazıcısı (kafa + gövde, morph target) |
| `tools/assets/validate-npc.mjs` | NPC GLB bütçe/uyum doğrulayıcısı |

## 8. Testler

| Dosya | Kapsam |
|---|---|
| `tests/unit/npc-clock.test.mjs` | Saat biçimi, program pencereleri (19:00/20:00/20:15/21:30), sarma, duraklatma |
| `tests/unit/npc-system.test.mjs` | Durak seçimi, rota koridoru/kapısı, varış, konuşma dönüşü, yakınlık, kapı kancası, determinizm |
| `tests/unit/npc-face.test.mjs` | Üçgen bütçesi, 24 hedefin tümü etkin, delta ≤ 5 cm, bölgesellik, renkler, ifade ağırlıkları |
| `tests/unit/npc-glb.test.mjs` | GLB bütçesi, isim eşliği, determinizm, harici bağımlılık yok, gömülü normal map + UV/teğet |
| `tests/unit/npc-sculpt.test.mjs` | Heykel fırçaları (bütçe/simetri/anatomi), normal map (birim normaller, eğim, yüz simetrisi), PNG gidiş-dönüş, UV dikişi, heykelin silüeti değiştirmesi |
| `tests/unit/npc-dialogue.test.mjs` | Ağaç kapanması, saat duyarlılığı, yalnız Sefa satış yapar |
| `tests/integration/scene.test.mjs` | Gerçek three.js: 3 kafa mesh'i, 24 `morphTargetInfluences`, konuşurken çene açılması, dispose |

## 9. Bilinen sınırlar

- **İskelet/skinning yok:** gövde segmentleri ayrı mesh'ler; omuz/kalça dönüşü yok,
  yürüyüş kol/bacak salınımı ve gövde salınımıyla taklit edilir.
- **Yüz animasyonu kodla sürülür**, konuşma sesi/lip-sync dosyası yok; çene açıklığı
  metin uzunluğuna göre sinüzoidal.
- **Kalabalık yok:** yalnızca 3 adlandırılmış karakter (isteğe bağlı, kapsam kararı).
- **Yol bulma koridor iskeleti** kullanır; masa/sandalye gibi eşyaların etrafından
  dolanma yok (mobilya çarpışması NPC'ler için uygulanmıyor).
- **Cihaz testi yok:** diyalog daktilosu, dokunmatik seçenekler ve performans gerçek
  telefonda denenmedi; `docs/testing.md` M-10…M-13 bunun içindir.
- **Yüz hâlâ stilize:** heykel katmanı kaş/elmacık/burun/dudak/çene kütlelerini ve
  ince olukları ekliyor ama fotogerçekçi bir yüz değil; kulaklar ayrı geometri değil,
  kafatası üzerinde kabartma. Normal map yalnız kafada var (gövde kumaşı düz).
- **Yazılımsal render ile doğrulandı:** bu ortamda GPU/tarayıcı yok; heykel ve normal
  map `docs/onizleme/npc-r14-*.png` görüntüleriyle (yazılımsal rasterizer, teğet uzayı
  normal map örnekleyerek) denetlendi. Tarayıcıdaki gerçek görünüm **DOĞRULANMAMIŞ**.
