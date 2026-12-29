# Yurt Simülatör

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen tarayıcı tabanlı, birinci şahıs 3D mimari keşif projesi.

## Mevcut prototip kapsamı

Tek ve kesintisiz bir 3D dünyada dört seviye bulunur:
- Bodrum: geçici depo/teknik ve çamaşırhane yerleşimi.
- Zemin kat: uzun koridor, sağda yemekhane, solda tuvalet/lavabo.
- Birinci kat: geçici yatakhane yerleşimleri.
- İkinci kat: geçici yatakhane yerleşimleri.

Katlar, iki kollu merdiven ve ara sahanlıklar üzerinden birbirine bağlanır. Oyuncu X/Y/Z konumunda hareket eder; zemin desteği, merdiven eğimi, yerçekimi ve dikey çarpışma kontrolü vardır. Oda ve kat göstergesi oyuncunun üç boyutlu konumuna göre güncellenir.

**Mimari doğruluk sınırı:** Dört seviye ve üst kat oda işlevleri şimdilik blockout varsayımlarıdır. Bodrum, üst katlar, merdiven konumu, koridor genişliği, oda ölçüleri ve donatı yerleşimi; gerçek plan, fotoğraf veya yerinde ölçümle doğrulanmalıdır. Uygulama bu değerleri doğrulanmış bina ölçüsü olarak sunmaz.

## Grafik, varlıklar ve performans

- Three.js 0.188.0 (r188), WebGL 2 taban çizgisi.
- PBR yüzeyler, sRGB çıktı ve ACES ton eşleme.
- GLB modelleri: ranza, lavabo, ayna ve koltuk. Model yüklenemezse prosedürel yedek kullanılır.
- Mobil ve masaüstü için ayrı çözünürlük sınırları.
- Ortalama frame-time değerine göre otomatik DPR/kalite ayarlaması.
- F3 ile FPS, draw call ve üçgen sayısı telemetrisi.

## Kontroller

| Eylem | Bilgisayar | Telefon |
|---|---|---|
| Hareket | W / A / S / D | Sol joystick |
| Bakış | Fare | Yatay ekranda sağ alanı sürükle |
| Kapı | E | E düğmesi |
| Menü | ESC / fare kilidini bırak | Tarayıcı geri / sayfayı yeniden aç |

Telefon yatay konumda kullanılmalıdır. Portre dokunmatik görünümde döndürme uyarısı gösterilir; tarayıcı destekliyorsa oyun başlarken yatay kilit istenir.

## Kaynak yapısı

    src/
      app/            Uygulama başlangıcı, HUD, ana döngü
      config.js       Kat kotları, ölçüler ve fizik parametreleri
      controls/       Klavye ve dokunmatik giriş
      game/           3D oyuncu hareketi ve zemin desteği
      interaction/    Kapı animasyonu ve statik nesne süpürme testi
      render/         Renderer, resize ve adaptif kalite
      world/          Kat geometrisi, merdivenler, materyaller ve varlıklar
    public/models/    GLB varlıkları ve lisans notu
    scripts/          Kaynak kontrolleri ve Chromium E2E

## Doğrulama

GitHub Actions dağıtımdan önce:
1. JavaScript sözdizimini ve yerel import yollarını denetler.
2. Dört kat, walkable surfaces, oyuncu yerçekimi, oda bölgeleri ve kapı çarpışma kodunu kontrol eder.
3. GLB varlıklarının depoda bulunmasını doğrular.
4. Chromium üzerinde WebGL 2 açılışını, bodrumdan ikinci kata merdiven çıkış/iniş rotasını, mobil yatay kontrol görünümünü ve portre döndürme uyarısını test eder.

Otomatik tarayıcı testi, hedef Android cihazda performans veya fiziksel binanın ölçü doğruluğu testinin yerini tutmaz. Bu iki doğrulama gerçek cihaz ve mimari referanslarla ayrıca yapılmalıdır.

## Varlık lisansı

`public/models/ASSET-LICENSE.txt` içindeki Quaternius CC0 1.0 kaynak/lisans notu korunmalıdır.
