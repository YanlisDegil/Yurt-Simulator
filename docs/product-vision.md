# Ürün vizyonu ve teslim tanımı (ALAN 01)

Yurt Simulator bir **yurt yaşam simülasyonu**dur: dört katlı pansiyonda dolaşan,
günün saatine göre değişen üç karakterle konuşan, görev alan, yurt parası (YP)
kazanan, eşya toplayan ve gece bölümüyle günü kapatan birinci şahıs bir oyun.
Bina, gezilebilir bir mimari prototip değil; oyun döngüsünün sahnesidir.

## 1. Çekirdek oyuncu döngüsü

| # | Adım | Oyuncunun gördüğü | Arkasındaki gerçek durum | Modül |
|---|---|---|---|---|
| 1 | **Keşfet** | Kat/oda adı HUD'da, haritada hedef işareti | `locator` + `map` + rota | 07–19, 49 |
| 2 | **Konuş** | `E — Konuş · Semih`, diyalog paneli | `npc-system` + `dialogue` ağacı | 31–35 |
| 3 | **Görev al** | Quest HUD'da başlık + adımlar | `quest-system` görev kaydı (`active`) | 37–38 |
| 4 | **Tamamla** | Adım sayacı (1/3 → 3/3) | görev adımı ilerlemesi (idempotent) | 37, 43 |
| 5 | **Ödül kazan** | `+15 YP` bildirimi, cüzdan güncellenir | `economy` bakiyesi, `inventory` eşyası | 39, 41, 43 |
| 6 | **Kullan / alışveriş** | Sefa tezgâhında fiyat listesi | yalnız Sefa satış yapar kuralı | 40–42 |
| 7 | **Yeni düğüm** | Yeni diyalog seçeneği / bölüm başlığı | `story` ilerleme bayrağı | 38 |
| 8 | **Kaydet / yükle** | Menüde "devam et" | sürümlenmiş `save` (migrasyonlu) | 53 |

**Kural:** 1–8 adımlarından biri yoksa oyun "oynanabilir temel" sayılmaz. Görsel bir
düğme veya toast, arkasında gerçek durum değişikliği yoksa tamamlanmış özellik değildir.

## 2. Üç teslim seviyesi

| Seviye | Tanım | Kapsam |
|---|---|---|
| **T1 — Oynanabilir temel** | İlk 10 dakikada anlaşılan döngü: bir görev, gerçek YP değişimi, eşya kazanımı, kayıt/yükleme | Alan 37, 39, 41, 43, 48, 50, 53 + mevcut dünya |
| **T2 — Zenginleştirilmiş içerik** | Tüm oda/kat içerikleri, 3 NPC görev hattı, gece modu, mağaza, envanter, ses | Alan 04–20, 31–36, 40–47, 49 |
| **T3 — Son kalite cilası** | PBR yüzeyler, LOD/culling, kalite profilleri, E2E + görsel regresyon, kaynak temizliği | Alan 21–30, 51–56 |

## 3. Gereksinim → modül → arayüz → test eşlemesi

| Ürün gereksinimi | Teknik modül | Arayüz yüzeyi | Test kimliği |
|---|---|---|---|
| Oyuncu nerede olduğunu bilir | `src/world/locate.js` | HUD kat/oda, harita | FLOOR-001…004 |
| Görev alınır ve ilerler | `src/game/quest-system.js` | Quest HUD | QUEST-001…004 |
| Para gerçekten değişir | `src/game/economy.js` | Cüzdan + satın alma toast'ı | ECON-001…003 |
| Eşya envantere girer | `src/game/inventory.js` | Envanter paneli | INV-001…004 |
| Oyun kaydedilir/yüklenir | `src/game/save.js` | Menü "Devam et" | SAVE-001…004 |
| Karakterler saatle yaşar | `src/game/clock.js`, `npc-system.js` | Saat HUD, diyalog | NPC-001…007 |
| Gece bölümü vardır | `src/game/night.js` | Işık + risk göstergesi | NIGHT-001…003 |

Kimlikler ilgili modül belgesinde tutulur; bu tablo yalnız eşleme özetidir.

## 4. Değişmez ilkeler

1. **Tek doğruluk kaynağı:** Aynı veri (kat, oda, nesne, fiyat, görev) tek modülde
   tanımlanır; görsel, çarpışma ve UI aynı ID'den türer.
2. **Idempotent ödül:** Görev ödülü, eşya alma ve para işlemleri aynı olay iki kez
   gelse bile bir kez uygulanır (`rewarded` bayrağı / işlem kimliği).
3. **Sahte başarı yok:** Bağlı sistem yoksa buton devre dışı veya "henüz yok"
   açıklaması gösterilir; asla sahte "+15 YP" gösterilmez.
4. **Kademeli açılış:** Yeni oyun sistemi `config.flags` üzerinden açılır; kapalıyken
   mevcut oynanış (keşif + diyalog) bozulmadan çalışır.
5. **Dürüst kanıt:** Her teslimde kanıt sınıfı belirtilir (kod testli / tarayıcı
   testli / gerçek cihaz testli / doğrulanmamış). Bkz. `docs/evidence.md`.

## 5. Hata ve boş durum davranışı

| Durum | Davranış |
|---|---|
| Eksik GLB / asset | Uyarı kaydı + prosedürel yedek geometri; oyun durmaz |
| Bilinmeyen oda/kat | `locator` "Bilinmeyen alan" döner, HUD çökmez |
| Bozuk kayıt | `save` sürüm uyuşmazlığında migrasyon dener, olmazsa temiz başlangıç + bildirim |
| Ulaşılamayan NPC | Etkileşim ipucu gösterilmez, görev adımı "bekliyor" kalır |
| Düşük cihaz bütçesi | Kalite profili düşer; oyun sistemleri aynı kalır |

## 6. Kapsam dışı (bu sürümde yok)

- Beşinci ana kat; "3. Kat" ifadesi üst kattaki `grade-12-wing` alt bölgesi olarak
  modellenir (bkz. `docs/architecture-assumptions.md`).
- Çok oyunculu mod, seslendirme kaydı, gerçek zamanlı ışın izleme.
