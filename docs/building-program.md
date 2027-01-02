# Bina Programı — Gerçek Yurt Yerleşimi

Bu belge, kullanıcının tarif ettiği gerçek yurt binasının **hedef mimari programını**
ve kodda hangi parçasının karşılandığını izler. Tek doğruluk kaynağı koddur
(`src/data/building.js`); bu belge hedefi ve durumu kaydeder.

Durum etiketleri: **TAMAM** (kod + test), **KISMEN**, **AÇIK**.

## Künye

| Kat | Kot | Durum |
|---|---|---|
| Bodrum | −3.2 m | TAMAM — merdiven + hol + kısa koridor + **bölünmemiş** açık alan (oda uydurulmadı) |
| Zemin | 0.0 m | TAMAM — giriş, koridor, yemekhane, sol sıra |
| 1. kat | 3.2 m | TAMAM — banyo, tenis, öğretmen odası, 101–105, etüt, 106–107 |
| 2. kat | 6.4 m | TAMAM (ölçüler GEÇİCİ) — banyo, etüt, bir oda, 12. sınıf odası |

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

## 1. kat (TAMAM)

Merdiven çıkışında bakış yönü zemin katın tersidir (güneye bakılır); sağ taraf
batıdır. Tuvalet/banyo bloğu, alt katlardaki ıslak hacimle **aynı dikey hat**
üzerinde ve koridorun merdivene yakın ucundadır.

| Bant | Z aralığı (m) | Derinlik | Mekân | Kapı |
|---|---|---|---|---|
| 1 | −5.8 … −2.2 | 3.6 m | `l1-wet` — ortak banyo + tuvalet bloğu | `d-l1-wet` (BANYO) |
| 2 | −2.2 … 0.2 | 2.4 m | `l1-tennis` — tenis odası | `d-l1-tennis` (TENİS) |
| 3 | 0.2 … 2.9 | 2.7 m | `l1-teacher` — nöbetçi öğretmen odası | `d-l1-teacher` (ÖĞRETMEN) |
| 4 | 2.9 … 5.12 | 2.22 m | `l1-room-101` | `d-l1-room-101` (101) |
| 5 | 5.12 … 7.34 | 2.22 m | `l1-room-102` (oyuncunun odası, doğuş) | `d-l1-room-102` (102) |
| 6 | 7.34 … 9.56 | 2.22 m | `l1-room-103` | `d-l1-room-103` (103) |
| 7 | 9.56 … 11.78 | 2.22 m | `l1-room-104` | `d-l1-room-104` (104) |
| 8 | 11.78 … 14.0 | 2.22 m | `l1-room-105` | `d-l1-room-105` (105) |

| Bant | Z aralığı (m) | Mekân |
|---|---|---|
| 1 | −5.8 … 4.0 | `l1-study` — etüt salonu (öğretmen odasının karşısında) |
| 2 | 4.0 … 9.0 | `l1-room-106` |
| 3 | 9.0 … 14.0 | `l1-room-107` |

- Oda numaraları 101–107; yeni oda eklenmez, numara değiştirilmez. **Sol tarafta
  108 yoktur** (etüt salonu o alanı kaplar).
- Etüt salonu: duvar kenarlarında tek kişilik çalışma masaları (0.95 × 0.6 m),
  1.5 m aralıkla; koridor duvarında kapı önü boş bırakılır. 15 masa + sandalye.
- Ortak banyo (tarif): girişin hemen yanında çamaşır makinesi → kuzey duvarında
  3 duş kabini → güney duvarında 3 tuvalet kabini → koridordan uzak duvarda 3 el
  yıkama alanı (ayna ile), paspas musluğu ve kağıt havlu. Bölümler ayrıktır.
- Dar oda çözümü: 2.22 m derinlikte iki ranza yan yana sığmadığı için oda düzeni
  pencere duvarına **enine** tek ranza + kuzey duvarında iki masa + güneyde
  kesintisiz yürüme şeridi olarak kurulur (`layoutStudentRoom` `narrow` dalı).

### Bant derinliği kararı (kayıtlı)

Koridor uzunluğu 19.8 m; 8 bant × ~2.6 m + geniş tenis ≈ 23 m tutuyordu. Bina
gövdesini güneye uzatmak (zemin kat yemekhanesi ve sol sıra yeniden ölçeklenir,
site/parsel ve performans testleri etkilenir) yerine **bant derinliklerini
küçültme** yolu seçildi:

| Mekân | İlk hedef | Uygulanan | Gerekçe |
|---|---|---|---|
| Islak hacim | ≈4.4 m | 3.6 m | 3 duş (kuzey) + 3 kabin (güney) + 3 lavabo (yan duvar) sığıyor |
| Tenis | ≈2.8 m | 2.4 m | Masa enine (1.52 m) + 0.44 m yan pay |
| Öğretmen odası | ≈3.0 m | 2.7 m | Yatak + 0.66 m yürüme şeridi + masa sığıyor (testli) |
| Öğrenci odası | ≈3.2 m | 2.22 m | Dar oda düzeni (yukarıdaki madde) |

Bu karar kullanıcı tarifindeki **sırayı ve sağ-sol yerleşimini** korur; mekân
genişlikleri gerçek binadan dardır ve `provisional` işaretlenmemiştir.

Testler: `tests/unit/upper-floor.test.mjs`, `tests/unit/furniture-rules.test.mjs`,
`tests/unit/player-safety.test.mjs`, `tests/integration/physics.test.mjs`.

## Bodrum (TAMAM — yerleşim doğrulanmadı)

Kullanıcı kuralı: bodrumda **oda uydurulmaz**; yalnız zemin kattan inen merdivenin
mimari bağlantısı ve temel geometri kurulur.

| Öğe | Kod karşılığı | Not |
|---|---|---|
| Merdiven | `d-b-stair` (MERDİVEN) | Zemin kat holünden iner (fizik testli) |
| İniş holü | `b-hall` | `p-b-corridor-hall` geniş geçişle koridora bağlanır |
| Kısa koridor | `b-corridor` (Z −5.8 … 4.0) | Sonda geniş kapı |
| Açık alan | `b-open` (3 hücre: batı/doğu/güney) | **Bölme yok**, tek mekân, yalnız `bench` + yangın söndürücü |

## 2. kat (TAMAM — ölçüler geçici)

Islak hacim bloğu 1. katla **aynı dikey hat** üzerinde (batı, koridorun sağı,
merdivene yakın uç) ve düzeni 1. katla **birebir aynıdır** (`layoutWetBlock`:
çamaşır makinesi, 3 duş + 3 tuvalet kabini, 3 lavabo + ayna, paspas musluğu).

Tuvalet bloğundan sonra **kısa koridor** başlar; koridor Z 6.2'de biter:

| Blok | Z aralığı | Mekân | Kapı |
|---|---|---|---|
| Sağ (batı) | −5.8 … −2.2 | `l2-wet` — ortak banyo + tuvaletler (1. katla aynı) | `d-l2-wet` (BANYO) |
| Sağ (batı) | −2.2 … 2.2 | `l2-study` — etüt salonu (duvar kenarında tek kişilik masalar) | `d-l2-study` (ETÜT) |
| Sağ (batı) | 2.2 … 6.2 | `l2-room-101` — bir oda (numara bekliyor, `provisional`) | `d-l2-room-101` |
| Sol (doğu) | −5.8 … 6.2 | `l2-g12` — 12. sınıf bölümü, soldaki tek oda (`provisional`) | `d-l2-g12` (12-A) |
| — | 6.2 … 14.0 | Mühürlü alan (`level-2-sealed-1`) — kullanılmayan kat alanı | kapı yok |

- Koridor yalnız Z −5.8 … 6.2 arasında; güneyde kapı yok, duvarla biter
- Bütün oda kapıları **içeri** (odaya) açılır; kanat koridora taşmaz. Kapının süpürme
  yayı oda içinde boş tutulur (yay derinliği `max(1.15 m, kanat + 0.35 m)`), dolap/masa
  gibi eşyalar yayın dışına yerleştirilir.
  ("koridor biter" tarifi).
- **GEÇİCİ ÖLÇÜ:** katın gerçek derinliği doğrulanmadı. Gerçek bina daha küçükse
  döşeme güneyde kesilecek (iskelet değişikliği) ve mühürlü alan kaldırılacak.
  Oda derinlikleri (4.4 / 4.0 / 12.0 m) de bu geçici kabule bağlıdır.
- Oda kimliği/numarası: 12. sınıf odası `l2-g12` (etiket 12-A), diğer oda
  numarasız (`l2-room-101`, etiket yok) — numara uydurulmadı.

Testler: `tests/unit/upper-floor.test.mjs`, `tests/unit/floor-contract.test.mjs`,
`tests/unit/circulation.test.mjs`.

## Uygulama sırası (kullanıcı talimatı)

1. Dört seviyeli iskelet — **TAMAM** (4 kat, kotlar −3.2/0/3.2/6.4, tek bina).
2. Merdivenler ve kat bağlantıları — **TAMAM** (üç merdiven, fizik testli).
3. Zemin kat giriş/koridor/yemekhane — **TAMAM**.
4. Zemin kat odaları — **TAMAM**.
5. 1. kat odaları + etüt salonu — **TAMAM** (bantlar, odalar, etüt, ıslak hacim).
6. 2. kat — **TAMAM** (banyo, etüt, iki oda, kısa koridor; ölçüler geçici).
7. Ortak banyo/tuvalet blokları — **TAMAM** (1. ve 2. kat aynı düzen ve aynı dikey hat).
8. Kapılar ve gerçek duvar boşlukları — **TAMAM** (boşluklar gerçek, bütün oda kapıları içeri açılır, kapı yayı mobilyadan boş).
9. Mobilyalar — KISMEN (zemin/1./2. kat tamam; bodrum tarif bekliyor).
10. Çarpışma sisteminin bütün katlarda çalışması — TAMAM (merdiven/duvar/zemin testli).
11. Oyuncuyla bütün katları dolaşma — KISMEN (fizik yürüyüş testleri var; tarayıcı doğrulaması yapılmadı).
