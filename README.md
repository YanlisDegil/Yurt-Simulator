# Yurt Simülatör: Gece Etüdü

ABDÜLHAMİD HAN FEN LİSESİ PANSİYONU için geliştirilen, oyun motoruna dönüştürülmeye uygun bir 3D prototip.

> **Teknik denetim raporu:** [Kaynak kodu incelemesini aç](./denetim/) · [GitHub Pages üzerinde görüntüle](https://yanlisdegil.github.io/Yurt-Simulator/denetim/)

## Şu anki geliştirme hedefi

Bu depo nihai APK veya mağazaya hazır oyun değildir. Amaç; gerçek yurt fotoğraflarını referans alarak tarayıcıda test edilebilen 3D ortamı, hareketi, etkileşimleri ve ileride eklenecek oyun sistemlerini adım adım geliştirmektir. Uygulama/oyun paketi, prototip olgunlaştıktan sonra ayrıca hazırlanacaktır.

## Çalıştırma

Prototipin ana giriş dosyası `index.html` dosyasıdır. Three.js 0.160 modülünü jsDelivr üzerinden yükler; yerel dosya olarak açmak yerine GitHub Pages veya yerel bir statik sunucu üzerinden çalıştırılmalıdır.

## Şu anki sahne

İlk aşamada yalnızca gönderilen fotoğraflardaki giriş bölümü modellenmiştir:
- Ahşap kaplamalı giriş ve bekleme holü
- Bekleme koltukları, panolar ve duvar saati
- Kaygan zemin uyarısı ve giriş çevresi
- Ortak lavabo ve aynalar
- Dolap sırası, merdiven ve üst sahanlık

## Kontroller

- **W / A / S / D:** Hareket
- **Fare:** Etrafına bakış
- **E:** Yakındaki lavabo kapısıyla etkileşim
- **Merdiven:** Merdiven boyunca ileri yürüyerek üst sahanlığa çıkış
- **Mobil:** Sol joystick ile hareket, sağ alanı sürükleyerek bakış, E düğmesiyle etkileşim

## Sonraki geliştirme aşamaları

1. Fotoğraflardan ölçü ve yerleşim doğrulaması
2. Girişten diğer alanlara doğru bina geometrisini genişletme
3. Çarpışma, kapı/oda etkileşimleri ve gerçek kat geçişleri
4. GDD'deki zaman çizelgesi, görevler, envanter, enerji ve gürültü sistemleri
5. NPC davranışları ve oyun döngüsü
6. Prototip kararlı hâle geldiğinde gerçek uygulama/oyun paketine dönüştürme

## Kapsam ve doğruluk

Mevcut geometri fotoğraflardan çıkarılan yaklaşık ölçülere dayanır; mimari plana veya lazer ölçümüne dayalı birebir dijital ikiz değildir. Fotoğrafı olmayan alanlar henüz tamamlanmış gibi modellenmemiştir. Eski genel blok model `legacy.html` dosyasında korunmuştur.

## Teknoloji

Three.js 0.160, WebGL, HTML, CSS ve JavaScript.
