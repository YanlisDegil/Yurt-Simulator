# Kontroller (masaüstü + dokunmatik)

## Masaüstü

| Girdi | Davranış |
|---|---|
| `W` `A` `S` `D`, ok tuşları | Yürüme (kamera yönüne göre) |
| `Shift` | Koşma (2.75 → 4.50 m/s) |
| `Space` | Zıplama (yalnızca yerdeyken) |
| `E` | Bakış doğrultusundaki en yakın kapıyı aç/kapat (2.4 m) |
| `M` | Kat planı haritası |
| `F3` / `` ` `` | Hata ayıklama paneli (FPS, çizim, konum) |
| `Q` | Kalite profili döngüsü (otomatik → düşük → orta → yüksek) |
| `R` | Doğuş noktasına dön |
| `Esc` | Menü / duraklat |

**Fare kilidi (DESK-001):** "Başla" düğmesine basıldığında — yani gerçek bir kullanıcı
hareketiyle — `requestPointerLock()` çağrılır. Tarayıcı reddederse bir bildirim gösterilir
("Fare kilidi açılamadı … Sürükleyerek bakmaya devam edebilirsiniz") ve sol tuşla sürükleme
bakışı etkin kalır. Kilit `Esc` ile veya `pointerlockchange` ile düşerse oyun duraklar,
menü açılır ve giriş devre dışı kalır — böylece menüdeyken oyun tuşları kamerayı oynatmaz
(DESK-002).

**Duyarlılık ve eğim:** `INPUT.mouseSensitivity = 0.0022`; dikey eğim ±1.45 rad (~83°) ile
sınırlıdır, kamera baş aşağı dönmez.

## Dokunmatik

| Alan | Davranış |
|---|---|
| Sol %42 (ekranın solu) | Joystick: parmağın bastığı yerde belirir, sürükleyerek yön |
| Sağ %58 | Bakış alanı: sürükle → kamera döner, parmak kalkınca **durur** |
| `E` düğmesi (sağ alt) | Kapı aç/kapat |
| `↑` düğmesi | Zıplama |
| `M` düğmesi | Harita |

### Tasarım kararları ve karşılık gelen testler

| Kimlik | Karar | Nerede |
|---|---|---|
| MOB-001 | Her dokunuş `pointerId` ile izlenir; hareket ve bakış ayrı işaretçiler | `input.js: pointers Map`, `movePointer`, `lookPointer` |
| MOB-002 | Bakış alanı ekranın sağ %58'i — küçük bir şerit değil | `MOVE_ZONE_RATIO = 0.42` |
| MOB-003 | `E`/harita düğmeleri `data-action` taşır, `pointerdown` olayını durdurur ve `pointer-events: auto`; bakış alanına sızmaz | `input.js: isUiTarget`, `onActionClick`, CSS `.touch-button` |
| MOB-004 | Parmak kalkınca `lookX/lookY` sıfırlanır; kamera kendi kendine dönmez | `endPointer()` içindeki "bakış durur" bloğu |
| MOB-005 | Sayfada genel zoom kilidi yok; `touch-action: none` yalnızca oyun yüzeyinde | `index.html` viewport, `styles.css` `#scene` |
| MOB-006 | Yatay/dikey düzen; yatay kısa ekran için ayrı kurallar; güvenli alan desteği | `styles.css` `@media (orientation: landscape)`, `env(safe-area-inset-*)` |

**Neden ayrı işaretçi?** Aynı parmakla hem yürüyüp hem bakmaya çalışmak, joystick'i
bırakınca kameranın sıçramasına yol açar. İki ayrı `pointerId` bunu engeller; üçüncü bir
parmak bakış alanına inerse yok sayılır (tek bakış işaretçisi kuralı).

**Klavye + dokunmatik karışımı:** Fiziksel klavye varsa (`hover: hover` + `pointer: fine`)
dokunmatik düğmeler gizlenir; dokunmatik cihazda joystick aktifken klavye ok tuşları
joystick değerini ezmez.

## Erişilebilirlik

- `#hud-hint` ve `#toast` `role="status"` + `aria-live="polite"`.
- Harita `aria-hidden` ile açılır/kapanır; kat düğmeleri gerçek `<button>`.
- `prefers-reduced-motion` etkinse geçişler ve kamera sallanması en aza indirilir.
