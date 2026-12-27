# Yurt Simülatör

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen, tarayıcıda çalışan birinci şahıs 3D keşif prototipi.

> **Teknik denetim:** [Denetim raporunu aç](./denetim/) · [Canlı simülatörü aç](https://yanlisdegil.github.io/Yurt-Simulator/)

## Mevcut prototip kapsamı

Ana sahne şu anda giriş katının dar ve uzun koridorunu temel alır:
- Koridorun sağında yemekhane, solunda tuvalet/lavabo bölümü bulunur.
- Kapı açıklıkları kapı kanadı ölçüsüyle eşleştirilmiştir. Kapılar **E** ile açılıp kapatılır.
- Duvarlar, kapalı kapılar ve temel mobilyalar oyuncu çarpışma sistemine dahildir.
- Koridor sonundaki merdiven basamakları yürüyerek çıkılabilir; üstte küçük bir sahanlık prototipi vardır.
- Lavabo ve ayna modelleri `public/models/` altındaki GLB dosyalarından yüklenir. Dosya yüklenemezse basit yedek geometri gösterilir.

Bu sürüm henüz pansiyonun tamamı veya doğrulanmış bir dijital ikizi değildir. Oda katları, gerçek ölçüler, NPC'ler, görev döngüsü, envanter ve ses sistemleri tamamlanmış özellikler olarak sunulmaz.

## Çalıştırma

`index.html` GitHub Pages üzerinde yayımlanır ve Three.js 0.160 modülünü jsDelivr üzerinden yükler. Projeyi `file://` adresinden açmayın; GitHub Pages veya yerel bir statik sunucu kullanın.

GLB dosyaları depo kökündeki `public/models/` dizinindedir. Dağıtım iş akışı depo kökünü yayımladığı için istemci tarafındaki doğru adres `./public/models/<dosya>.glb` biçimindedir.

## Kontroller

| Eylem | Bilgisayar | Telefon |
|---|---|---|
| Yürüme | W / A / S / D | Sol joystick |
| Etrafa bakış | Fare | Sağ alanı sürükle |
| Kapı aç/kapat | E | E düğmesi |
| Merdiven | Basamaklara doğru yürü | Joystick ile basamaklara ilerle |

Mobil dokunma iptali, pencere odağının kaybolması ve sekmenin arka plana alınması durumlarında girişler sıfırlanır.

## Kalite ve test

Her push öncesinde GitHub Actions:
1. Satır içi JavaScript modüllerinin sözdizimini kontrol eder.
2. Kritik hareket/çarpışma ve mobil giriş korumalarının dosyada bulunduğunu doğrular.
3. GLB dosyalarının ve beklenen model yollarının depoda bulunduğunu kontrol eder.
4. Kontroller geçerse GitHub Pages dağıtımını başlatır.

Bu statik kontroller gerçek Android/iOS cihaz testinin veya tarayıcı içi FPS ölçümünün yerini tutmaz.

## Bilinen sınırlar ve sonraki işler

- Koridor, oda ve merdiven ölçüleri fotoğraf veya mimari planla doğrulanmalıdır.
- Üst kat sahanlığı yalnızca geçiş prototipidir; üst kattaki oda planı henüz yapılmamıştır.
- Grafiklerin bir bölümü hâlâ temel geometrilerden oluşur; PBR yüzeyler ve daha ayrıntılı çevre modellemesi sonraki aşamadır.
- Fizik sistemi bu prototip için dairesel oyuncu sınırı ve kutu tabanlı engeller kullanır; tam rijit-cisim fiziği değildir.
- `legacy.html` eski dört katlı blok modelin arşivlenmiş sürümüdür; ana sahneyle tek bir dünya olarak birleştirilmiş değildir.

## Teknoloji ve varlık lisansı

Three.js 0.160, WebGL, HTML, CSS ve JavaScript kullanılır. `public/models/ASSET-LICENSE.txt` dosyasındaki kaynak/lisans notları korunmalıdır.
