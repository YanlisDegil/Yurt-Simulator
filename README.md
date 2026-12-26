# Yurt Simülatör: Gece Etüdü

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen birinci şahıs 3D keşif prototipi.

## Fotoğraf referanslı giriş holü

Yeni giriş sahnesi: [giris.html kaynak dosyası](./giris.html)

GitHub Pages etkinleştirildikten sonra oynanabilir adres:
https://yanlisdegil.github.io/Yurt-Simulator/giris.html

Sahne; gönderilen fotoğraflardaki ahşap kaplamalı bekleme holü, koltuklar, duyuru panoları, saat, kaygan zemin uyarısı, ortak lavabo, dolap sırası ve merdivenleri temel alır. Şimdilik yalnızca fotoğrafları bulunan giriş bölümü modellenmiştir. Üst kat odaları, etüt salonu, yemekhane ve bodrum tamamlanmış gibi gösterilmez.

## GitHub Pages'i ilk kez etkinleştirme

Depo sahibi GitHub'da **Settings → Pages → Build and deployment → Source → GitHub Actions** seçimini yapmalıdır. Bu ayar yapıldıktan sonra `main` dalına yapılan yeni commit'ler Actions üzerinden siteyi yayımlar. Şu an Pages sitesi henüz oluşturulmadığından ilk dağıtım, entegrasyonun gerekli yönetim izni olmaması nedeniyle durmuştur.

## Kontroller

- **W / A / S / D:** Hareket
- **Fare:** Etrafına bakış
- **E:** Yakındaki lavabo kapısıyla etkileşim
- **Merdiven:** Merdiven boyunca ileri yürüyerek üst sahanlığa çıkış
- **Mobil:** Sol joystick ile hareket, sağ alanı sürükleyerek bakış, E düğmesiyle etkileşim

## Kapsam ve doğruluk

Fotoğraflardan oluşturulan geometri yaklaşık ölçülere dayanır; mimari plana veya lazer ölçümüne dayalı birebir dijital ikiz değildir. Yeni kat ve oda fotoğrafları geldikçe ölçüler, kapı konumları ve bağlantılar kalibre edilmelidir. NPC, kovalamaca, görev, envanter ve 30 günlük senaryo sistemleri henüz bu prototipe eklenmemiştir.

## Eski sürüm

`index.html` doğrudan fotoğraf referanslı giriş sahnesine yönlendirir. Sahnenin dosyası `giris.html` içindedir. Önceki genel 3D blok model `legacy.html` adıyla korunmuştur.

## Teknoloji

Three.js 0.160, WebGL, HTML, CSS ve JavaScript.
