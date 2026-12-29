# Yurt Simülatör

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen tarayıcı tabanlı, birinci şahıs 3D mimari keşif projesi.

## Yeniden yapım durumu

Yeni sürüm, HERONJI-PAGE içindeki Web 3D Field Manual üretim ilkeleri temel alınarak modüler şekilde geliştirilmektedir.

İlk dikey dilim giriş katına odaklanır:
- Uzun ve dar ana koridor.
- Koridorun sağında yemekhane, solunda tuvalet/lavabo alanı.
- Gerçek duvar açıklıkları ve animasyonlu kapılar.
- PBR yüzeyler, prosedürel doku haritaları, kontrollü ortam aydınlatması ve gölge.
- GLB varlık yükleme ve model yüklenemezse prosedürel yedek.
- Bilgisayar ve telefon için ayrı kontrol düzeni.

Mimari doğruluk notu: Bu aşamadaki ölçüler blockout varsayımlarıdır. Fotoğraf, plan veya yerinde ölçümle doğrulanmadan gerçek binanın kesin ölçüsü olarak değerlendirilmemelidir. Bodrum ve üst katlar sonraki dikey dilimlerde aynı mimari standarda göre eklenecektir.

## Teknoloji

- Three.js 0.188.0 (r188), WebGL 2 taban çizgisi.
- HTML, CSS ve JavaScript ES modules.
- GLB / glTF 2.0 varlıkları.
- GitHub Pages dağıtımı ve GitHub Actions doğrulaması.

WebGPU zorunlu tutulmaz. İlk sürümde yaygın cihaz uyumluluğu için WebGL 2 yolu esas alınır.

## Kaynak yapısı

    src/
      app/            Uygulama başlangıcı ve ana döngü
      config.js       Ölçek ve kalite parametreleri
      controls/       Klavye ve dokunmatik giriş
      game/           Oyuncu hareketi
      interaction/    Kapı etkileşimi ve animasyonu
      render/         Renderer ve resize yönetimi
      world/          Mimari sahne, malzemeler ve varlıklar
    public/models/    Lisans bilgisi kayıtlı GLB modeller
    scripts/          Otomatik kaynak kontrolleri

## Kontroller

| Eylem | Bilgisayar | Telefon |
|---|---|---|
| Hareket | W / A / S / D | Sol joystick |
| Bakış | Fare | Sağ alanı sürükle |
| Kapı | E (tek basış) | E düğmesi |
| Menü | ESC / fare kilidini bırak | Oyunu yeniden aç |

## Doğrulama

GitHub Actions, dağıtımdan önce:
1. Tüm JavaScript modüllerinin sözdizimini kontrol eder.
2. Yerel modül import yollarının mevcut olduğunu doğrular.
3. Mobil giriş, kapı süpürme çarpışması, PBR ve GLB yedek kontrollerini arar.
4. Gerekli GLB dosyalarının depoda olduğunu doğrular.

Bu kontroller gerçek tarayıcı davranış testi, mimari ölçüm veya Android/iOS cihaz FPS testi değildir. Bu doğrulamalar ayrıca yapılmalıdır.

## Varlık lisansı

public/models/ASSET-LICENSE.txt içindeki Quaternius CC0 1.0 kaynak/lisans notu korunmalıdır.


## Mobil kontroller

- Telefonu yatay konumda kullanın; portre konumunda yatay çevirme ekranı gösterilir.
- Sol joystick hareket içindir.
- Ekranın sağ tarafını sürükleyerek kamerayı yatay ve dikey döndürün.
- `E` düğmesi yakındaki kapıyla etkileşim kurar.
