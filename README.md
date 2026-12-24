# Yurt Simülatör: Gece Etüdü

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen, tarayıcı tabanlı birinci şahıs 3D keşif prototipi.

## Çalıştırma
`index.html` dosyası Three.js modülünü jsDelivr üzerinden yükler. İnternet bağlantısı gerekir. GitHub Pages veya başka bir statik web sunucusunda çalıştırılabilir.

## Kontroller
- **W / A / S / D:** Hareket
- **Fare:** Etrafına bakış
- **E:** Yakındaki kapıyla etkileşim
- **1–4:** Kat önizlemesi
- **Mobil:** Sol joystick ile hareket, sağ alanı sürükleyerek bakış, E düğmesiyle etkileşim

## Şimdiki mimari
- Giriş katı: giriş holü, sağda büyük yemekhane, solda müdür ve personel odaları.
- 1. ve 2. kat: yatakhane odaları ve ortak alan blokları.
- Bodrum: kazan/servis ekipmanı ve arşiv rafları.
- Basit gölgelendirme, sis, dinamik ışıklar, kapı etkileşimi ve mobil kontrol.

## Dürüst kapsam notu
Bu sürüm oynanabilir bir **erken 3D blok modelidir**, gerçek pansiyonun birebir ölçülü dijital ikizi değildir. Kat geçişleri şu an 1–4 kat önizleme tuşlarıyla yapılır; merdiven geometrileri görsel bağlantıdır. Gelişmiş çarpışma, gerçek merdivenle kat geçişi, karakter/NPC yapay zekâsı, görev sistemi ve fotoğraflara dayalı mimari doğrulama sonraki geliştirme aşamalarıdır. Gerçek bina fotoğrafları ve kat planları geldikçe geometri revize edilmelidir.

## Teknoloji
Three.js 0.160, WebGL, HTML, CSS ve JavaScript.
