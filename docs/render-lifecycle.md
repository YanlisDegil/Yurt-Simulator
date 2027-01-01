# Render yaşam döngüsü sözleşmesi (Denetim 05 / P0)

Bu belge, `null.precision` açılış hatasının yapısal olarak imkânsız hâle getirildiği
tasarımı tanımlar. Kod: `src/render/lifecycle.js`, `src/render/createRenderer.js`,
`src/app/main.js`, `src/game/quality-controller.js`.

## 1. Kök neden (özet)

`getShaderPrecisionFormat` **kayıp bağlamda `null`** döndürür. Eski kod kalite değişiminde
`renderer.forceContextLoss()` çağırıp **aynı canvas** üzerinde yeni `WebGLRenderer`
kuruyordu; Three.js kurulum sırasında `null.precision` okuyordu.

## 2. Kural: tek renderer

```
uygulama ömrü ─────────────────────────────────────────────▶
  WebGLRenderer (tek)  ──┬──── kalite değişimi (runtime ayarlar + görsel yeniden üretim)
                         ├──── bağlam kaybı  → webglcontextlost  → LOST
                         └──── geri yükleme  → webglcontextrestored → RESTORING → READY
```

* `forceContextLoss()` **hiçbir normal akışta** çağrılmaz (statik kontrol bunu denetler).
* `createRenderer()` uygulama ömründe **bir kez** çalışır; `dispose()` yalnızca resize
  dinleyicisini kaldırır ve renderer kaynaklarını bırakır — bağlamı öldürmez.
* Antialias bağlam kurulurken sabitlenir (değişmez ayar, belgelenmiş sınır).
* Bağlamı biz kurar ve doğrularız: `acquireContext()` → `assertHealthyContext()`
  (`isContextLost` ve `getShaderPrecisionFormat` kontrolü) → anlaşılır Türkçe hata.

## 3. Kalite değişimi (P0-1, P1-6, P1-7)

1. Yeni materyaller + sahne ışıkları + kapı görselleri **hazırlanır** (`buildVisuals`).
2. Başarılıysa eski kaynaklar bırakılır (`doors.dispose`, `sceneApi.dispose`,
   `disposeEnvironment`, `materials.dispose`).
3. Başarısızsa mevcut sahne **korunur**, kullanıcıya bildirilir.
4. Oyuncu, dünya, fizik, kamera yeniden kurulmaz → konum/yön/kapı durumu korunur.
5. Kapı durumu `doors.state()` ile alınıp yeni kapılara `setOpen()` ile geri yazılır.

### 3b. Ortam haritası (IBL) yaşam döngüsü (r17)

`createEnvironment(renderer, scene, profile.environment)` → `src/render/environment.js`.
Düşük profilde (`environment: false`) hiç yüklenmez; orta/yüksekte HDRI kurulur.

| Adım | Sahip | Kural |
|---|---|---|
| Kurulum | `buildEnvironment()` | HDRI doku → PMREM → `scene.environment` **ve** `scene.background` aynı doku. Kaynak eşlenik küre doku PMREM'e kopyalandıktan hemen sonra dispose edilir |
| Geri alma | `disposeEnvironment(env, scene)` | PMREM hedefi + dokusu dispose; `environment`, `environmentIntensity`, `environmentRotation`, `background`, `backgroundIntensity`, `backgroundBlurriness`, `backgroundRotation` **kurulum öncesi** değerlerine döner |
| Hata | `buildEnvironment()` | HDRI → `RoomEnvironment` → yansımasız. Hata fırlatmaz, `console.warn` yazar; sahne asla boş kalmaz |
| Kalite değişimi | `main.js` | `disposeEnvironment` **yeni sahne kurulduktan sonra** çağrılır (YS-05-06 sırası); aynı renderer üzerinde yeniden PMREM üretilir |

Sızıntı testi: `tests/unit/environment.test.mjs` ("profil değişimi: kur → bırak →
yeniden kur döngüsü sızdırmaz", "disposeEnvironment: sahne durumu geri yüklenir").

## 4. Ölçüm politikası (P0-3)

* Ölçüm yalnız `running && !document.hidden && state === READY && !portrait`.
* Pencere **zaman tabanlı** (`AUTO_QUALITY.sampleWindow = 2 s`), örnek sayısı FPS'e bağlı değil.
* İki değişim arası en az `minChangeInterval = 7 s`; otomatik yükseltme `maxUpgrades = 2`.
* Menüde/pause'da örnek toplanmaz, pencere sıfırlanır.
* Ortalama ile birlikte **p95** raporlanır (tek takılmalar görünür olur).

## 5. Bağlam kaybı / kurtarma

| Olay | Davranış |
|---|---|
| `webglcontextlost` | `preventDefault()` (tarayıcı geri yükleyebilsin), durum `LOST`, oyun durur, yükleme katmanı bilgi verir + "Yeniden dene" görünür |
| `webglcontextrestored` | durum `RESTORING` → görseller yeniden üretilir → `READY`, oyun kaldığı yerden devam eder |
| Kurtarma başarısız | durum `FAILED`, iki düğme: **Yeniden dene** / **Düşük kalitede başlat** (yeni canvas + `low`) |

## 6. Yatay ekran (kart 209/219)

* `public/manifest.webmanifest`: `display: fullscreen`, `orientation: landscape`.
* Menüdeki **Başla** / kapıdaki **Yatay başlat**: `requestFullscreen()` + `screen.orientation.lock('landscape')`.
* Kilit desteklenmiyorsa (iOS Safari) dikeyde yön kapısı görünür, oyun duraklar; yataya
  dönünce kaldığı yerden devam eder.

## 7. Kabul testleri

| ID | Test | Nerede |
|---|---|---|
| WEBGL-001 | Açılışta tek renderer, bağlam sağlıklı | cihaz + `assertHealthyContext` |
| WEBGL-003 | Menüde 60 s + 10 kalite geçişi → `webglcontextlost` yok | cihaz |
| AUTO-001 | Menü açıkken profil değişmez, örnek toplanmaz | `tests/unit/quality-controller.test.mjs` |
| AUTO-002 | Pencere 2 s (zaman tabanlı) | aynı dosya |
| AUTO-003 | Profil değişiminde pencere/yükseltme sayacı sıfırlanır | aynı dosya |
| LIFE-001…005 | Durum makinesi geçişleri | `tests/unit/lifecycle.test.mjs` |
| MOB-001 | Dikeyde kapı, yatayda oyun | `tests/unit/orientation.test.mjs` + cihaz |

> Cihazda doğrulanmayan hiçbir satır "tamamlandı" sayılmaz; bu tablo kod kanıtı +
> otomatik testtir, gerçek telefon testi değildir.

## Gölge haritası yaşam döngüsü (Tur B)

- `renderer.shadowMap.autoUpdate = false` — gölge her karede yeniden çizilmez (YS-05-12).
- İlk kurulumda `needsUpdate = true` → ilk kare doğru gölgeyle açılır.
- `doors.update()` bir kapıyı hareket ettirdiyse `requestShadowUpdate()` çağrılır.
- Kalite/profil değişiminde sahne yeniden kurulduğu için gölge kendiliğinden tazelenir.
- **Yeni dinamik nesne** (ileride NPC, düşen eşya) eklenirse aynı
  `requestShadowUpdate()` çağrılmalıdır; aksi hâlde gölgesi donmuş kalır.
