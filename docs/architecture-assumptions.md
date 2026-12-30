# Mimari varsayımlar

Bu belge, **doğrulanmamış** ölçü ve işlevleri listeler. Bunlar gerçek binanın kesin ölçüsü
olarak değerlendirilmemelidir. Kodda `provisional: true` veya yorum satırıyla işaretlidir.

## Sabit kabuller (kodda tek kaynak: `src/config.js`)

| Kimlik | Varsayım | Değer | Nerede | Nasıl doğrulanır |
|---|---|---|---|---|
| A-01 | Kat yüksekliği (bitmiş zemin kotları arası) | 3.20 m | `BUILDING.floorHeight` | Yerinde ölçüm / mimari kesit |
| A-02 | Döşeme kalınlığı | 0.22 m | `BUILDING.slabThickness` | Mimari detay |
| A-03 | İç duvar kalınlığı | 0.12 m | `BUILDING.wallThickness.interior` | Yerinde ölçüm |
| A-04 | Dış duvar kalınlığı | 0.32 m | `BUILDING.wallThickness.exterior` | Yerinde ölçüm |
| A-05 | Koridor genişliği | 2.30 m | `BUILDING.corridorWidth` | Kullanıcı tarifi + ölçüm |
| A-06 | Tek kapı genişliği / yüksekliği | 0.95 / 2.10 m | `BUILDING.doorWidth`, `doorHeight` | Yerinde ölçüm |
| A-07 | Çift kapı (yemekhane) | 1.70 m | `BUILDING.doubleDoorWidth` | Yerinde ölçüm |
| A-08 | Pencere: eşik / yükseklik / genişlik | 0.95 / 1.50 / 1.60 m | `BUILDING.window` | Cephe fotoğrafı + ölçüm |
| A-09 | Merdiven: 16 rıht × 0.20 m, basamak 0.28 m, kol genişliği 2.2 m | türetilmiş | `BUILDING.stair`, `plan.js` | Merdiven ölçümü |
| A-10 | Sahanlık derinliği / sahanlık öncesi düz şerit | 1.20 / 1.00 m | `BUILDING.stair` | Yerinde ölçüm |
| A-11 | Bina ayak izi | 14.8 × 28.0 m | `data/building.js` `site` | Plan çizimi |
| A-12 | Göz yüksekliği / oyuncu boyu / yarıçap | 1.62 / 1.76 / 0.28 m | `CAMERA`, `PLAYER` | Ürün kararı |

## İşlev ve yerleşim varsayımları

| Kimlik | Varsayım | Durum |
|---|---|---|
| B-01 | Uzun, dar giriş koridoru; yemekhane sağda, tuvalet/lavabo ve müdür/personel solda | Kullanıcı tarifine dayalı, doğrulanmadı |
| B-02 | Bodrumda 4 oda (2 depo, 2 teknik alan) + merdiven | **Geçici** — işlevler doğrulanmadı |
| B-03 | Üst katlarda 10 (1. kat) ve 8 (2. kat) yatakhane odası, numaralar 101–110 / 201–206 | **Geçici** |
| B-04 | Tek ana merdiven kuyusu (kuzey blok) + bodrum merdiveni | **Geçici** |
| B-05 | 2. katta banyo + etüt salonu | **Geçici** |
| B-06 | Oda kapılarının koridora açılması (yangın kaçış yönü) | Tasarım kararı; yerinde kontrol gerekir |
| B-07 | Mobilya ölçüleri (ranza 2.00 × 1.08 m, masa 1.20–1.70 m vb.) | Tipik ölçüler; envanterle doğrulanmalı |

## Neden önemli

- **A-05** koridor genişliği, iki kişinin yan yana geçişini ve kapı açılma payını belirler.
- **A-09/A-10** merdiven rıht/basamak değerleri güvenlik ve erişilebilirlik açısından kritiktir.
- **B-02/B-03** oda sayısı ve işlevi doğrudan HUD etiketlerini ve mobilya yerleşimini etkiler.

## Doğrulama yöntemi (öneri)

1. Kullanıcıdan kat planı (ölçekli) veya 3–4 adet ölçülü fotoğraf alınır.
2. `src/data/building.js` içindeki hücre ölçüleri güncellenir; `src/config.js` sabitleri güncellenir.
3. `npm test` çalıştırılır: `tests/unit/plan.test.mjs` alan/kot/merdiven tutarlılığını,
   `tests/integration/world.test.mjs` mobilya yerleşimini (0 uyarı) doğrular.
4. `provisional` işaretleri kaldırılır ve bu belgedeki satır "doğrulandı" olarak işaretlenir.

## Karar kaydı — kat sayısı ve "3. Kat" ifadesi (ALAN 04)

- **Karar:** Ana seviye sayısı **dört**tür: `basement`, `ground`, `level-1`, `level-2`
  (kotlar −3.2 / 0 / 3.2 / 6.4 m). Tek kaynak `src/data/floors.js` (`FLOOR_CONTRACT`).
- **Belirsizlik:** Kullanıcı bir noktada "3. Kat" ifadesini kullandı. Bu, beşinci bir tam
  kat olarak yorumlanmadı; 12. sınıf alanı `grade-12-wing` alt bölgesi olarak 2. kata
  bağlandı. `raisesFloorCount: false`.
- **Neden:** Beşinci kat eklemek merdiven kuyusu, döşeme deliği, yangın kaçışı ve kot
  zincirini değiştirir; doğrulanmamış bir sözlü ifade için bu yapısal risk alınmaz.
- **Doğrulama:** `tests/unit/floor-contract.test.mjs` — dört kat, sözleşme etiketleri,
  haritada yalnız dört düğme, aynı X/Z'de kat ayrımı, alt bölgenin kat sayısını
  artırmadığı.
- **Geri alma:** Kullanıcı "3. Kat" için gerçek plan verirse `floors.js`'e beşinci kayıt
  eklenir; `validateFloors` ve harita düğmeleri otomatik güncellenir, ancak merdiven ve
  döşeme deliği ayrıca ölçülmelidir.

## Dolaşım omurgası denetimi (ALAN 05)

**Bulgu (P0, düzeltildi):** `src/world/plan.js` duvarları, hücre sınırı çizgilerini
tarayarak üretiyordu. Bir çizginin iki yanındaki *doluluk sayısı* 2 ise duvar
ekleniyordu; ancak bu iki taraf **aynı hücre** olabilir. Koridor tek hücre olduğu için
her oda bölme çizgisi (z = −1.84 / 2.12 / 6.08 / 10.04) koridorun içinden geçen tam
genişlikte (14.8 m) bir duvar üretiyordu. Sonuç: 1. ve 2. katta koridor her ~4 metrede
kapanıyor, güneydeki odalara yürüyerek geçilemiyordu.

**Düzeltme:** duvar yalnızca iki **farklı** hücre arasında üretilir
(`a.id !== b.id`); aynı hücrenin iki yanı duvar üretmez. Dış duvar kuralı, bir tarafta
hücre olmaması olarak korunur.

**Etki:**
- Duvar parçası sayısı 64 → 71 (koridor üstünden geçen birleşik koşular, iki ayrı oda
  duvarına bölündü; koridorda duvar kalmadı).
- Süpürgelik 305 parça sabit; z-fighting 0 çift.
- Dört katta da giriş/merdiven portalından **bütün kapılara** yürüyüş var.

**Kanıt:** `tests/unit/circulation.test.mjs` (9 test) — yürünebilirlik ızgarası
(`src/world/circulation.js`), 0.2 m hücre, 0.28 m oyuncu payı, duvar kalınlığı bandı,
kapı açıklıklarında kesme; "hiçbir duvar aynı hücrenin iki yanını kapatmaz" ve
"girişten her kata ve her kapıya kesintisiz yürüyüş var" testleri.
