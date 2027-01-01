# Bina Programı — Gerçek Yurt Yerleşimi

Bu belge, kullanıcının tarif ettiği gerçek yurt binasının **hedef mimari programını**
ve kodda hangi parçasının karşılandığını izler. Tek doğruluk kaynağı koddur
(`src/data/building.js`); bu belge hedefi ve durumu kaydeder.

Durum etiketleri: **TAMAM** (kod + test), **KISMEN**, **AÇIK**.

## Künye

| Kat | Kot | Durum |
|---|---|---|
| Bodrum | −3.2 m | KISMEN — yalnız mimari bağlantı ve temel geometri (kullanıcı: oda uydurma) |
| Zemin | 0.0 m | TAMAM — giriş, koridor, yemekhane, sol sıra |
| 1. kat | 3.2 m | AÇIK — tarif bekliyor (aşağıdaki hedef) |
| 2. kat | 6.4 m | AÇIK — tarif bekliyor (aşağıdaki hedef) |

Ortak çerçeve: X −7.4 … +7.4 (bina gövdesi 14.8 m), ana koridor ±1.15 m,
koridor Z −5.8 … 14.0, hol Z −9.2 … −5.8, merdiven kuyusu Z −14.0 … −9.2.
Giriş holü binanın güneyine 1.4 m taşar (Z 14.0 … 15.4).

## Zemin kat (TAMAM)

Tarif: dış basamaklar → sahanlık → dış kapı → ~1 m ince giriş holü → ikinci kapı →
ana koridor. Yemekhane sağda (doğu), sol sıra: müdür → personel → yemekhane
lavabosu → tuvalet. Koridorun sonundaki kapıdan merdiven alanına geçilir.

| Öğe | Kod karşılığı | Not |
|---|---|---|
| Dış basamak + sahanlık + avlu | `SITE.entry`, `buildEntry()` | Avlu kotu −0.42 m; 2 basamak (0.14 m rıht) + sahanlık (0) |
| Dış kapı | `d-entrance` (çift, camlı) | Giriş holünün güney duvarında |
| İkinci kapı | `d-vestibule-inner` (çift) | Dış kapıdan 1.4 m içeride |
| Giriş holü | `g-vestibule` (1.4 × 2.3 m) | İnce ve uzun, lobi değil |
| Ana koridor | `g-corridor` (2.3 × 19.8 m) | Uzun-dar |
| Koridor masası | `layoutCorridor` (doğu duvarında konsol masa) | Girişten ~1.6 m sonra, sağda |
| Yemekhane | `g-dining` (6.25 × 19.8 m ≈ 124 m²) | Doğuda; servis bankosu kuzey duvarında, sofralar güneyde |
| Yemekhane kapısı | `d-dining` (çift, 1.6 m) | Koridorun doğu duvarı, girişten ~5.5 m sonra |
| Müdür odası | `g-director` (Z 9.6 … 14.0) | Sol sıranın ilk odası |
| Personel odası | `g-staff` (Z 5.8 … 9.6) | Masa, dolap, ekipman |
| Yemekhane lavabosu | `g-wash` (Z 2.0 … 5.8) | Lavabo + ayna + bulaşık bankosu |
| Tuvalet | `g-wc` (Z −5.8 … 2.0) | Merdivene en yakın; üst kat ıslak hacimleriyle aynı dikey hat |
| Merdiven kapısı | `d-corridor-hall` (çift) | "Son kapı" |

Testler: `tests/unit/ground-program.test.mjs`, `tests/unit/ground-floor.test.mjs`,
`tests/integration/physics.test.mjs`.

## 1. kat (hedef — AÇIK)

Merdiven çıkışında bakış yönü zemin katın tersidir (güneye bakılır); sağ taraf
batıdır. Tuvalet/banyo bloğu, alt katlardaki ıslak hacimle **aynı dikey hat**
üzerinde ve koridorun merdivene yakın ucundadır.

| Konum | Mekân | Sıra |
|---|---|---|
| Sağ (batı), kuzeyden güneye | Ortak banyo + tuvalet bloğu → tenis odası → öğretmen odası → 101 → 102 → 103 → 104 → 105 | 8 bant |
| Sol (doğu), kuzeyden güneye | Etüt salonu (öğretmen odasının karşısında) → 106 → 107 | 3 bant; **108 yok** |

- Oda numaraları 101–107; yeni oda eklenmez, numara değiştirilmez.
- Etüt salonu geniş; duvar kenarlarında tek kişilik çalışma masaları düzenli aralıkla.
- Ortak banyo: girişte çamaşır makinesi, sağa dönülür; sağda 3 banyo, yanında 3
  tuvalet, solda 3 el yıkama alanı — bölümler birbirinden ayrı.
- Koridor uzunluğu bu programı taşıyamıyor (8 bant × ~2.6 m + geniş tenis ≈ 23 m);
  bina gövdesinin güneye uzatılması veya bant derinliklerinin küçültülmesi
  gerekecek — uygulamada karar verilecek ve belgelenecek.

## 2. kat (hedef — AÇIK)

Islak hacim bloğu 1. katla aynı düzende ve aynı dikey hatta, koridorun sağında.
Tuvalet bloğundan sonra kısa koridor: sağda etüt salonu, ardından sağda bir oda,
solda bir oda; sonra koridor biter. Kat küçük ve sadedir.

## Uygulama sırası (kullanıcı talimatı)

1. Dört seviyeli iskelet — **TAMAM** (4 kat, kotlar −3.2/0/3.2/6.4, tek bina).
2. Merdivenler ve kat bağlantıları — **TAMAM** (üç merdiven, fizik testli).
3. Zemin kat giriş/koridor/yemekhane — **TAMAM**.
4. Zemin kat odaları — **TAMAM**.
5. 1. kat odaları + etüt salonu — AÇIK.
6. 2. kat — AÇIK.
7. Ortak banyo/tuvalet blokları — KISMEN (zemin kat lavabo/tuvalet var; üst katlar AÇIK).
8. Kapılar ve gerçek duvar boşlukları — KISMEN (boşluklar gerçek; içe açılma yeniden ele alınacak).
9. Mobilyalar — KISMEN (zemin kat tamam, üst katlar yeni programı bekliyor).
10. Çarpışma sisteminin bütün katlarda çalışması — TAMAM (merdiven/duvar/zemin testli).
11. Oyuncuyla bütün katları dolaşma — KISMEN (fizik yürüyüş testleri var; tarayıcı doğrulaması yapılmadı).
