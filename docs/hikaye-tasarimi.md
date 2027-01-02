# Yurt Simulator — Hikâye ve Oyun Sistemi Tasarımı (r20 · Aşama 2)

> Durum: **ONAYLANDI (r21).** Kullanıcı 2026-12-31'de onayladı; "Uygulama
> sırası" bölümündeki 1.–5. adımlar kodlandı (ortak durum, görev verisi +
> durum makinesi, günlük/HUD arayüzü, ticaret/pazarlık çekirdeği, NPC tepki
> metinleri). Kalan dilimler için `docs/known-gaps.md` → "r21 — Aşama 2
> uygulama durumu" bölümüne bakın.
>
> Dünya verisi (oda numaraları, karakterler, katlar, eşyalar) r20 Aşama 1'de
> uygulanmış hâliyle **birebir** uyumludur: 102 = oyuncu + Ali + Hasan,
> 103 = Sefa + Kemal + Semih + Muhammet Talha, 101 = Ömer + Bayram + Süleyman +
> Mahir, 106 = Doğukan + Zekeriya + Efe + Rıfat, 107 = boş, öğretmen odası =
> Bülent Kaya, 2. kat 12-A = Sinem Kurutman.

---

## 1. Oyun adı ve tanıtım

**Yurt Simulator: Kırk Yılın Defteri**

Kırkpınar Anadolu Lisesi Erkek Öğrenci Yurdu kırk yaşında. Duvarlarında üç kuşağın
parmak izi, bodrumunda unutulmuş bir kazan, koridorunda geceleri "tak, tak, tak"
diye yürüyen bir ses var. Sen 102 numaralı odada, iki oda arkadaşıyla kalıyorsun:
kurallara tapan Ali ve koridorda yürümeyi oturmaya tercih eden Hasan.

Bir sabah yurdun kapatılması için inceleme başlatıldığını öğreniyorsun. Yurdun
kaderi, nöbetçi öğretmen Bülent Kaya'nın yirmi iki yıldır tuttuğu **Nöbet
Defteri**'ne bakıyor — ama defterin son üç ayı yırtılmış. Aynı hafta 2. kattaki
12-A öğrencisi Sinem Kurutman, yurt gazetesi için "yurdun gerçek sahibi kim?"
başlıklı bir yazı dizisine başlıyor ve ilk sayıda senin adın geçiyor.

Oyun bir yandan gündelik yurt hayatını (kahvaltı, ders, etüt, ışıkların sönmesi,
kantin kuyruğu, sıcak su kavgası) simüle ederken, diğer yandan bu iki soruyu
birbirine düğümlüyor: **Defterin eksik sayfaları nerede ve gece o sesi çıkaran
kim?**

Tür: birinci şahıs günlük yaşam simülasyonu + dedektiflik + okul komedisi.
Ton: sıcak, mizahi, yer yer hüzünlü; gerçek bir yurt koridorunun kokusu.

---

## 2. Dünya ve atmosfer

### 2.1 Mekân

| Kat | Alanlar | Atmosfer |
| --- | --- | --- |
| **Bodrum** | Tek büyük açık alan (geçici, doğrulanmadı), kazan dairesi, eski arşiv dolabı, kömürlük | Rutubet, kazanın ritmik gümbürtüsü, tek ampulün sarı ışığı |
| **Zemin** | Giriş/hol, yemekhane, **kantin (Sefa)**, müdür odası, personel odası, küçük WC-lavabo | Kapıdan giren ayakkabı gıcırtısı, yemek kokusu, kantin radyosu |
| **1. kat** | Uzun koridor, **uzun ortak tuvalet bloğu** (5 kabin + 3 duş + 2 lavabo), çamaşır odası, **101–107**, etüt salonu, öğretmen odası, **merdiven çıkışı sahanlığı** | Duştan gelen buhar, çamaşır makinesinin sıkma sesi, etütte sayfa hışırtısı |
| **2. kat** | 2. kat koridoru, 12-A (Sinem), 2. kat etüt salonu, çatı kapağı | Daha sessiz, daha soğuk; gece lambaları 22:30'da yarıya düşer |

**Merdiven:** bodrumdan 2. kata kadar **tek ve kesintisiz** bir çekirdek. Kat
bağlantılarında kapı yok; sahanlık koridora **yandan** açılır, oyuncu basamaklarda
takılmadan inip çıkar. Bu, oyunun en çok kullanılan mekânıdır: dedikodu, kaçamak,
nöbet ve kovalamaca hep burada geçer.

### 2.2 Zaman

Bir oyun günü 06:30–23:30 arasıdır; **23:30–06:30 arası "ışıklar kapalı"**
penceresidir. Gizli görevlerin çoğu bu pencerede açılır. Saat pencereleri:
kahvaltı · ders · serbest zaman · 1. etüt (19:00–20:00) · teneffüs (20:00–20:15) ·
2. etüt (20:15–21:30) · akşam serbest · ışıklar kapalı.

### 2.3 Ses ve ışık

- Gündüz: pencerelerden gelen soğuk gün ışığı, koridorda sarı floresan.
- Akşam: kantin lambası, etütte tek sarkıt, sahanlıkta titreyen ampul.
- Gece: mavi ay ışığı, kazan dairesinden gelen uğultu, **03:10'da sahanlıkta
  duyulan üç adım**. (Bu ses, Bölüm 5'in çekirdeğidir.)

### 2.4 Kurallar (dünyanın fizik yasaları kadar kesin)

1. Işıklar kapandıktan sonra koridorda görülürsen nöbet defterine yazılırsın.
2. Etütte konuşmak yasak; teneffüs 15 dakikadır, uzatmak için bahane gerekir.
3. Kantin 22:30'da kapanır; Sefa "son simit" için pazarlık yapar.
4. Öğretmen odasına izinsiz girilmez; Bülent Kaya kapıyı hep aralık bırakır.
5. Her odanın koridor nöbeti vardır; çizelge öğretmen odasının panosundadır.

---

## 3. Oyuncunun konumu

- **Kim:** 11. sınıf öğrencisi, 102 numaralı odada. Adı oyuncunun seçimidir;
  oyun boyunca "sen" diye hitap edilir.
- **Nerede başlar:** 102 numaralı oda, sabah 06:30, Ali'nin "lavaboyu sen mi
  tutuyorsun" sorusuyla.
- **Ne bilir:** Yurdun kapatılma ihtimalini duymuştur ama ayrıntı bilmez.
  Sinem'in yazısında adı geçtiğini henüz bilmiyor.
- **Ne bilmez:** Defterin neden eksik olduğunu, gece sesinin kaynağını, bodrumdaki
  arşiv dolabının neyi sakladığını, 107'nin neden boş olduğunu.
- **Gücü:** Zamanı iyi kullanmak, insanları dinlemek, para biriktirmek, eşya
  taşımak. Silahı yok; sözü, defteri ve arkadaşları var.
- **Kısıtı:** Işıklar kapalıyken yakalanma riski; parasızlık; herkesin bir derdi
  olması ve sırasını beklemek zorunda kalman.

---

## 4. Ana hikâyenin başlangıcı

**Açılış sahnesi (0. Bölüm — "İlk Gece"):**

1. Oyuncu 102'de uyanır. Ali kuralları sayar, Hasan koridora çıkar.
2. Kahvaltıda müdür Nurettin Bey, "bu dönem denetim var" duyurusunu yapar;
   kimse ciddiye almaz.
3. İlk gece 03:10'da sahanlıktan üç adım sesi gelir. Oyuncu kalkar, koridorda
   **Bülent Kaya'yı** elinde bir defterle görür. Hoca "bir şey yok, yatağa" der.
   Defterin kapağında **KIRK YILIN DEFTERİ** yazar.
4. Sabah defter, öğretmen odasındaki dolapta **eksik** bulunur: son üç ay yok.
   Bülent Kaya bunu kimseye söylememeye karar vermiştir; oyuncuya söyler çünkü
   o gece onu görmüştür.
5. Sinem, yurt gazetesinin ilk sayısını koridorda dağıtır. Manşet: *"Yurdumuz
   kapanıyor mu? Bülent hoca neyi saklıyor?"* Oyuncunun adı "tanık" olarak geçer.

Bu andan itibaren iki ana hat paralel yürür: **Defter hattı** (Bülent Kaya) ve
**Gazete hattı** (Sinem Kurutman). İkisi 7. bölümde birleşir.

---

## 5. Genel amaç

**Yurdun kapanmasını engellemek — ama nasıl engellediğin, kimin ne kadar
yıpranacağını belirler.**

- Ana hedef: denetim kuruluna **kanıt zincirini** eksiksiz sunmak.
- Gizli hedef: defterin eksik sayfalarının kimde olduğunu ve neden alındığını
  öğrenmek.
- Kişisel hedef: 102'deki iki arkadaşınla, kantindeki tüccarla, etütteki
  başkanla, hocayla ve gazeteci kızla ilişkini son güne kadar ayakta tutmak.
- Ekonomik hedef: denetim haftasına kadar **en az 1.500 TL** ve **5 anahtar
  eşya** ile hazır olmak (aşağıda).

---

## 6. Bölüm bölüm anlatım (8 bölüm + ön bölüm)

### 0. Bölüm — İlk Gece (Öğretici)

**Başlangıç:** 102'de uyanış. **Amaç:** Yurdun ritmini öğrenmek (kalk, kahvaltı,
kantin, etüt, ışıklar), ilk gece sesini duymak.
**Ders:** Zaman pencereleri, etkileşim, envanter, para.
**Açılan içerik:** Kantin (Sefa ile alışveriş), koridor nöbet çizelgesi, gece
penceresi.

### 1. Bölüm — Defterin Eksik Üç Ayı

**Başlangıç:** Bülent Kaya oyuncuyu öğretmen odasına çağırır; defterin eksik
olduğunu itiraf eder ve "kimseye söyleme" der.
**Amaç:** Defterin son görüldüğü yeri ve ona kimin erişebildiğini bulmak.
**Görev verenler:** Bülent Kaya (ana), Ali (yan), Hasan (tanık).
**Görevler:**
- **A1** *Dolabın izi* — öğretmen odasındaki dolabın kilidini incele; çizik
  izinden tornavida kullanıldığını anla (keşif, dünya içi).
- **B1** *Ali'nin nöbet listesi* — Ali'nin tuttuğu temizlik/nöbet çizelgesinden o
  gece kimin koridorda olduğunu çıkar (sosyal + envanter: çizelge sayfası).
- **B2** *Hasan'ın adımları* — Hasan günde 14 bin adım atıyor ve kimi gördüğünü
  adım sayısıyla hatırlıyor; ondan 03:00–03:20 arası koridor trafiğini öğren.
- **C1 (günlük)** *Sıcak su* — Ömer'in sırasına gir, 06:30–07:00 arası duş al
  (günlük rutin; ilişki + itibar).
**Sorunlar:** Bülent Kaya yalan söylüyor olabilir; müdür, "defter kayboldu" sözünü
duyarsa hocayı görevden alır; Sinem aynı bilgiyi arıyor ve senden önce
davranabilir.
**Olası sonuçlar:** (a) Sinem'le bilgi paylaşırsan gazete hattı hızlanır ama hoca
kırılır (−15 ilişki); (b) hocayı korursan kanıt gecikir, 4. bölümde bir gün
kaybedersin; (c) ikisini de idare edersen "dengeli" yol açılır.
**Açılan yeni içerik:** Çamaşır odası (gece çalışan makine), bodrum girişi, gece
gezintisi mekaniği.

### 2. Bölüm — Su Kesilir

**Başlangıç:** Sabah bütün yurtta su yok. Ortak tuvaletin 5 kabini ve 3 duşu
çalışmıyor; 106'dan şikâyet sesleri geliyor.
**Amaç:** Bodrumdaki ana vanayı bulmak ve kazanı çalıştırmak; suyu akşam etüdüne
yetiştirmek.
**Görev verenler:** Bülent Kaya (ana), Ömer (sosyal), Sefa (ticaret).
**Görevler:**
- **A2** *Vana* — bodrumda vanayı bul; paslı olduğu için **İngiliz anahtarı**
  gerekir (eşya: Sefa'dan 120 TL ya da personel odasından ödünç).
- **D1** *Kantin ekonomisi* — Sefa su satışına zam yapmak ister; pazarlıkla
  fiyatı düşür (3 adımlı pazarlık: teklif → karşı teklif → çekip gitme riski).
- **E1** *Kuyruk diplomasisi* — Ömer sıcak su sırasının "sahibi"; Mahir'le
  arasındaki tartışmayı çöz (Rıfat hakem olarak yardım eder).
- **F1 (komik)** *Kazanın şarkısı* — Kazan, basınç düşünce ıslık çalıyor; Mahir
  bu sesi kaydedip şarkısına koymak istiyor. Kazanı bozmadan kaydı al.
**Sorunlar:** Vana bodrumun en dip köşesinde, ışık yok; ışıklar kapalı saatinde
oraya inmek nöbet defterine yazılmak demek.
**Olası sonuçlar:** Su 21:00'den önce gelirse 1. bölümdeki tanıklar konuşur
(kanıt +1); gelmezse 3. bölüm "sınav haftası" iki gün gecikir ve Sinem'in gazetesi
"yurt yaşanmaz" manşeti atar (itibar −10).
**Açılan yeni içerik:** Bodrumun tamamı, kazan dairesi, eski arşiv dolabı (kilitli).

### 3. Bölüm — Sınav Haftası

**Başlangıç:** Dönem ortası sınavları; etüt salonu dolu, Semih yoklama alıyor.
**Amaç:** Sınav haftasını atlatmak, ama aynı zamanda etütte birinin kopya
çektiği dedikodusunu çözmek (suçsuz birini yaktırmamak).
**Görev verenler:** Semih (ana), Muhammet Talha (yan), Zekeriya (gizli ipucu).
**Görevler:**
- **A3** *Yoklama* — Semih'in listesinde olmayan bir isim var; kim, neden?
  (Kemal, geceleri uyumadığı için sabah yoklamasına geç kalıyor.)
- **B3** *Talha'nın notları* — Muhammet Talha'nın el yazısı not defterini çoğalt
  ve iki kişiye ulaştır (eşya: fotokopi – çamaşır odasının fotokopi makinesi).
- **E2** *Semih'in şiiri* — Etüt başkanı gizlice şiir yazıyor; kimseye
  söylemeyeceğine dair söz ver (sosyal kilit: ilişki ≥ 40 ise açılır).
- **F2 (absürt)** *Kopya kağıdı salgını* — Efe, "etütte uçan kopya kağıtları"
  hikâyesini uydurur; bütün yurt buna inanır. Ortalığı yatıştır.
**Sorunlar:** Semih'in bursu yurdun başarı sıralamasına bağlı; yanlış kişiyi
suçlarsa hem burs gider hem dostluk biter.
**Olası sonuçlar:** Doğru kişiyi aklarsan Semih'in güveni (+25) ve etüt salonu
gece çalışmasına açılır; yanlış kişiyi suçlarsan 106'da soğukluk, Rıfat aracılığı
ile düzeltilebilir.
**Açılan yeni içerik:** Gece etüdü (21:30–23:30 arası ek saat penceresi),
Zekeriya'nın eski yıllık koleksiyonu (gizli hat).

### 4. Bölüm — Kantin Ekonomisi

**Başlangıç:** Sefa'nın tezgâhında bir haciz kâğıdı. Kantin, okul kooperatifine
borçlu; kapanırsa yurtta tek sıcak simit kaynağı gider.
**Amaç:** Sefa'nın borcunu kapatmasına yardım etmek — ya para bularak ya da
alıcı/satıcı ağı kurarak.
**Görev verenler:** Sefa (ana), Ali (muhasebe), Sinem (reklam).
**Görevler:**
- **A4** *Borç defteri* — Sefa'nın veresiye defterini bul; 6 kişiden tahsilat yap
  (para girişi; her tahsilat bir sosyal kontrol).
- **D2** *Toptan simit* — Sabah 06:00'da fırından toptan al, kantinde sat
  (ticaret döngüsü: alış 3 TL, satış 6–8 TL, pazarlıkla 9 TL).
- **D3** *İkinci el pazar* — Eski ders kitaplarını, bozuk kettle'ı, anten
  kablosunu sat; envanterden çıkar, paraya dönüşür.
- **E3** *Sinem'in reklamı* — Gazeteye kantin ilanı koy; 250 TL baskı masrafı,
  karşılığında 3 gün boyunca kantin satışı %40 artar.
**Sorunlar:** Müdür, kantinin "resmî ihale" olmadan çalıştığını fark eder; Sefa
panikler ve fiyatları iki katına çıkarır (oyuncu pazarlıkla indirebilir).
**Olası sonuçlar:** Borç kapanırsa Sefa hikâyenin sonunda yurdun resmî kantin
işletmecisi olur (en iyi son); kapanmazsa 7. bölümde kantin kapanır ve iki görev
zinciri kilitlenir.
**Açılan yeni içerik:** Toptan fırın kapısı (sabah 05:30 sahnesi), envanter
ticareti, pazarlık sistemi tam açılım.

### 5. Bölüm — Gece Sesi (Gizem)

**Başlangıç:** Mahir, sahanlıkta gitar çalarken telefonuyla bir kayıt alır.
Kayıtta 03:10'da üç adım ve bir **telsiz cızırtısı** vardır.
**Amaç:** Sesi çıkaranı bulmak.
**Görev verenler:** Mahir (ana), Hasan (gözlem), Kemal (şüpheli).
**Görevler:**
- **A5** *Kaydı çöz* — kaydı 3 kez dinle, zaman damgalarını not et; telsiz
  cızırtısını tanı (keşif + envanter: ses kaydı).
- **G1 (gizli)** *Çatı kapağı* — 2. kattaki çatı kapağının vidaları sökülmüş;
  gece 03:00'te oraya çık.
- **B4** *Kemal'in sırrı* — Kemal geceleri çatıya çıkıp **kısa dalga telsizle
  maç dinliyor** ve anteni oraya kurmuş. Kimseye söylememesini ister
  (sosyal kilit: ilişki ≥ 30).
- **F3 (komik)** *Hayalet turu* — Efe, sahanlıkta "hayalet turu" düzenler ve
  bilet satar (5 TL). Tur sırasında gerçek sesi duyarlar, panik çıkar.
**Sorunlar:** Yanlış kişiyi suçlarsan (ör. Zekeriya) yurt ikiye bölünür; Kemal'in
telsizi müdürün eline geçerse disiplin cezası ve ailesi olaya karışır.
**Olası sonuçlar:** Kemal'in kayıtları (telsiz günlüğü) **saat saat kimin nerede
olduğunu** gösterdiği için 7. bölümde kanıt zincirinin belkemiği olur. Kemal'i
korursan +30 ilişki ve "gece telsizcisi" kalıcı müttefik.
**Açılan yeni içerik:** Çatı, gece gökyüzü sahnesi, telsiz günlüğü (kanıt eşyası).

### 6. Bölüm — Gazete Baskısı

**Başlangıç:** Sinem'in ikinci sayısı matbaa parası yüzünden çıkamıyor; müdür de
gazeteyi "yurdun itibarını zedeliyor" diye yasaklamak istiyor.
**Amaç:** Gazeteyi 300 adet bastırmak ve dağıtmak; içeriği kanıta dayandırmak.
**Görev verenler:** Sinem (ana), Zekeriya (arşiv), Sefa (dağıtım ağı).
**Görevler:**
- **A6** *Baskı parası* — 250 TL bul (para harcama; A4/D2/D3 gelirleri burada
  işe yarar).
- **B5** *Arşivden kanıt* — Zekeriya'nın yıllık koleksiyonundan yurdun kuruluş
  senedini bul (bodrum arşiv dolabının anahtarı Zekeriya'da).
- **E4** *Sinem'in güveni* — Ona defterin eksik sayfalarından bahset
  (ilişki ≥ 45 ve "hocayı koru" sözü verilmişse "dengeli" diyalog açılır).
- **F4 (absürt)** *Manşet yarışı* — Efe kendi gazetesini çıkarır (tek sayfa,
  tamamen uydurma). İki gazete arasında "manşet savaşı" başlar.
**Sorunlar:** Müdür gazeteyi toplatırsa Sinem'in elindeki bütün kanıtlar da
toplanır; matbaa sahibi (Engin Bey'in tanıdığı) işi geri çevirebilir.
**Olası sonuçlar:** Gazete 300 adet basılırsa +15 itibar ve denetim kurulu
"kamuoyu baskısı" değişkeni; basılmazsa Sinem tek sayfa fotokopiyle devam eder
(etki yarıya iner).
**Açılan yeni içerik:** Bodrum arşivi, kuruluş senedi (gizli sonun anahtarı),
gazete itibar sistemi.

### 7. Bölüm — Kapanış Kararı

**Başlangıç:** Denetim kurulu gelir; müdür, personel ve **Engin Bey** (müteahhit)
salonda. Bülent Kaya defteri sunmak zorundadır ama üç ayın eksik olduğunu
bilirler.
**Amaç:** Kanıt zincirini tamamlamak ve söyleyecekleri sırayı kurmak.
**Görev verenler:** Bülent Kaya (ana), Sinem (ana), Kemal (kanıt).
**Görevler:**
- **A7** *Zincir* — 5 kanıtı birleştir: eksik sayfalar, Kemal'in telsiz günlüğü,
  Sefa'nın veresiye defteri (sahte yemek faturalarıyla çakışan tarihler),
  Sinem'in gazetesi, kuruluş senedi.
- **B6** *Hocanın kararı* — Bülent Kaya'yı tanıklığa ikna et (ilişki ≥ 60 ya da
  onun kaybettiği anahtarı bulmuş olmak).
- **G2 (gizli)** *Eksik sayfalar kimde?* — Sayfaları **Sinem** almıştır: yemek
  faturalarının sahte olduğunu fark ettiği için, gazetesinde yayımlamak üzere.
  Onu suçlamak yerine ortak bir sunum kurarsan gizli son açılır.
**Sorunlar:** Engin Bey, Sefa'nın borcunu kapatmayı teklif eder (para teklifi:
2.000 TL) — karşılığında defteri "yanlış yere koymuş" gibi göstermek. Bu, oyunun
en büyük ahlaki seçimidir.
**Olası sonuçlar:** Teklifi kabul → para gelir, kanıt zayıflar (3. son);
reddet → düşman kazanılır, 8. bölümde mobilya/para kaybı; teklifi ** kayda alarak**
reddet → +1 kanıt (en iyi son).
**Açılan yeni içerik:** Denetim salonu sahnesi, itibar/kanıt puanı ekranı,
final hazırlığı.

### 8. Bölüm — Son Hafta

**Başlangıç:** Karar açıklanmadan önceki yedi gün. Yurt, öğrencilerin kendi
elleriyle düzelttiği bir yer hâline gelir (boyanan koridor, onarılan duş, yeni
kantin rafları).
**Amaç:** Son haftayı "yaşanabilir yurt" kanıtına dönüştürmek: 10 küçük işi
tamamlamak, ilişkileri toplamak, son geceyi atlatmak.
**Görevler:** 6 günlük görev (C2–C7), 3 sosyal görev (E5–E7), 2 komik görev
(F5–F6), 1 gizli görev (G3: 107'nin boş odasında bulunan zarf).
**Sorunlar:** Zaman kısıtı; her gün en fazla 4 büyük iş yapılabilir.
**Olası sonuçlar:** Sonlar (bkz. 16. başlık).

---

## 7. Bölüm görevleri (özet tablo)

| Kod | Bölüm | Tür | Ad | Veren | Ödül |
| --- | --- | --- | --- | --- | --- |
| A1 | 1 | Ana | Dolabın izi | Bülent Kaya | 150 TL, +5 itibar |
| A2 | 2 | Ana | Vana | Bülent Kaya | 200 TL, sıcak su açılır |
| A3 | 3 | Ana | Yoklama | Semih | 180 TL, etüt erişimi |
| A4 | 4 | Ana | Borç defteri | Sefa | 300 TL, kantin güveni |
| A5 | 5 | Ana | Kaydı çöz | Mahir | 220 TL, ses kaydı |
| A6 | 6 | Ana | Baskı parası | Sinem | +15 itibar, gazete |
| A7 | 7 | Ana | Zincir | Bülent Kaya | final puanı |
| B1–B6 | 1–7 | Yan | Nöbet listesi, adımlar, notlar, Kemal, arşiv, hoca | Ali, Hasan, Talha, Kemal, Zekeriya, — | 60–250 TL, eşya |
| C1–C7 | 1–8 | Günlük | Sıcak su, çöp, yoklama, simit, koridor nöbeti, çamaşır, boya | Ömer, Ali, Semih, Sefa | 20–60 TL, ilişki |
| D1–D3 | 2–4 | Ticaret | Su zammı, toptan simit, ikinci el | Sefa | kâr, envanter |
| E1–E7 | 2–8 | Sosyal | Kuyruk, şiir, reklam, güven, barışma, veda, teşekkür | Ömer, Semih, Sinem, Rıfat | ilişki, kilit açma |
| F1–F6 | 2–8 | Komik | Kazanın şarkısı, kopya salgını, hayalet turu, manşet yarışı, horlama orkestrası, ıslak çorap yarışı | Mahir, Efe, Bayram | itibar, komik eşya |
| G1–G3 | 5–8 | Gizli | Çatı kapağı, eksik sayfalar, 107'nin zarfı | — (keşif) | gizli son kilidi |

---

## 8. Karakter rolleri

### 8.1 Ana kadro (oyuncunun odası ve çevresi)

| Karakter | Oda | Rol | Hikâyedeki işlevi |
| --- | --- | --- | --- |
| **Ali** | 102 | Kural bekçisi, sessiz muhasebeci | Nöbet listeleri ve harcama defteri: kanıt + para takibi |
| **Hasan** | 102 | Yürüyen tanık | Adım sayısıyla kimin nerede olduğunu hatırlar; 5. bölümün anahtarı |
| **Sefa** | 103 (kantin) | Tüccar | Ekonominin motoru; borcu hikâyeyi kişiselleştirir; 7. bölümde rüşvet aracısı |
| **Kemal** | 103 | Gece telsizcisi | "Gece sesi" gizeminin çözümü; saat saat tanıklık |
| **Semih** | 103 | Etüt başkanı | Düzen ve başarı baskısı; sınav haftası hattı |
| **Muhammet Talha** | 103 | Kaygılı not avcısı | Not paylaşımı, sınav stresi, komik yan etkiler |
| **Ömer** | 101 | Sıcak su baronu | Sosyal para birimi: sıra hakkı |
| **Bayram** | 101 | Erken yatan tanık | Gece seslerini duyan ama ciddiye alınmayan kişi |
| **Süleyman** | 101 | Çay bağımlısı | Takas ekonomisi, dedikodu ağı |
| **Mahir** | 101 | Müzisyen | Kayıt cihazı; sahanlık sahnesi; kazan şarkısı |
| **Doğukan** | 106 | Merdiven koşucusu | Hız/ulaşım görevleri; ayak bileği sakatlığı yan hattı |
| **Zekeriya** | 106 | Sessiz okur | Arşiv anahtarı, kuruluş senedi, gizli son |
| **Efe** | 106 | Abartılı hikâyeci | Komik görevler, yanlış ipuçları, bir tanesi doğru |
| **Rıfat** | 106 | Hakem/arabulucu | İlişki tamiri, sosyal görevlerin çözümü |
| **Bülent Kaya** | Öğretmen odası | Nöbetçi öğretmen | Defterin sahibi; tanıklık kararı finali belirler |
| **Sinem Kurutman** | 2. kat 12-A | Gazeteci | Kanıt zincirinin yayıncısı; ailesi yurdun kurucusu |

### 8.2 Bülent Kaya — hoca olarak işlev

- **Görev verme:** Ana hattın (A1, A2, A7) sahibi; görevleri **yalnızca yüz yüze
  ve uygun saatte** verir (ders/etüt dışı, ışıklar açıkken).
- **Günlük rutin:** 06:45 koridorda nöbet, 08:30 öğretmen odası, 19:00 etütte
  gözetmen, 23:30 kat kontrolü, gece 03:00 dolapta bir şeyler arıyor.
- **Öğrenciden farkı:** Cümleleri emir kipi ve kayıt diliyle; "deftere yazarım"
  tehdidi; öğrenci dedikodusuna girmez; ceza vermek yerine çözmeyi tercih eder.
- **İlişki kilitleri:** 20'de defteri gösterir; 60'ta tanıklığı kabul eder;
  80'de "benim hatam" itirafını yapar (gizli son için gerekli).
- **Çelişkisi:** Yirmi iki yıllık defteri hem korumak hem doğruyu söylemek
  istiyor. Oyuncu onu ne kadar korursa, gerçeği söylemesi o kadar zorlaşır ama
  söylediğinde etkisi o kadar büyük olur.

### 8.3 Sinem Kurutman — gazeteci olarak işlev

- **Görev verme:** A6 (baskı), B5 (arşiv), E4 (güven) ve gizli G2'nin sahibi.
- **Günlük rutin:** 12-A'da masasında, teneffüste etüt kapısında, akşam
  serbestte gazete sayfası başında; ışıklar kapalıyken odasında.
- **İşlev:** Kanıtları yayımlanabilir metne çevirir; itibarı yükseltir; denetim
  kuruluna "kamuoyu" baskısı kurar.
- **Sırrı:** Defterin eksik üç ayını o aldı. Amacı yurdu kurtarmak; yöntemi
  yanlış. Oyuncu onu ifşa ederse gazete kapanır (3. son), birlikte çalışırsa
  gizli son açılır.
- **Ailesi:** Yurdun kurucusu **İsmail Kurutman** onun dedesidir; bodrumdaki
  kuruluş senedi bunu kanıtlar. Bu, gizli sonun duygusal merkezidir.

---

## 9. Karakter ilişkileri

### 9.1 Başlangıç ağı

| Çift | İlişki | Başlangıç | Ne değiştirir |
| --- | --- | --- | --- |
| Ali ↔ Hasan | Zıt ama sağlam | +25 | Ali'nin kuralları Hasan'ın özgürlüğünü kısıtlar; arabuluculuk puanı |
| Sefa ↔ Semih | Ekonomik/ahlaki gerilim | −10 | Sefa'nın veresiye defteri Semih'in etüt düzenini bozar |
| Kemal ↔ Bülent Kaya | Gizli koruma | +15 | Hoca Kemal'in gece kaçamaklarını biliyor, yazmıyor |
| Sinem ↔ Bülent Kaya | Mesleki çatışma | −20 | Gazete hocayı hedef alıyor; ittifak finali belirler |
| Mahir ↔ Ömer | Sıra kavgası | −5 | Su kesintisi bölümünde çözülür |
| Efe ↔ Zekeriya | Gürültü/sessizlik | −5 | Rıfat hakemliğinde dengelenir |
| Doğukan ↔ Bülent Kaya | Disiplin | +5 | Merdivende koşma yasağı |
| Muhammet Talha ↔ Semih | Not rekabeti | +10 | Sınav haftası sonucu |

### 9.2 İlişki mekaniği

- Her NPC için 0–100 arası **güven** ve −50…+50 arası **saygı** tutulur.
- Güven eşikleri: 20 (kişisel bilgi), 40 (yan görev), 60 (kritik yardım),
  80 (sır).
- **Zıtlaşma:** bir NPC'yi korumak, rakibinin güvenini düşürür (−5…−15).
- **Tamir:** Rıfat aracılığıyla "arabuluculuk" görevi (E5) iki ilişkiyi de +10
  toparlar; haftada bir kez.
- **Tepki değişimi:** görev sonuçları diyalog tonuna yansır — aynı NPC, aynı
  saatte, farklı güven seviyesinde farklı cümle kurar (tekrar eden cümle yok).

---

## 10. Ticaret ve paranın etkisi

### 10.1 Para

- Birim **TL**; oyuncunun başlangıç parası **120 TL** (kayıtlı oyun verisinde).
- Para **yalnızca diyalog metninde geçmez**: `state.player.money` alanında
  tutulur, alışverişte düşer, ödülde artar, kayıtta korunur.
- Para 0'ın altına inemez (işlem reddedilir ve NPC farklı cümle kurar).

### 10.2 Gelir kaynakları

| Kaynak | Tipik tutar | Not |
| --- | --- | --- |
| Ana görev ödülleri | 150–300 TL | Bölüm ilerlemesi |
| Yan görevler | 60–250 TL | İlişki kilitli |
| Günlük görevler | 20–60 TL | Günde 2 tane |
| Kantin ticareti (D2) | +3…+5 TL/adet | Alış-satış marjı |
| İkinci el satış (D3) | 40–180 TL | Envanterden çıkar |
| Rüşvet teklifi (7. bölüm) | 2.000 TL | Kanıt kaybı ile |

### 10.3 Gider kalemleri

| Kalem | Tutar | Etki |
| --- | --- | --- |
| İngiliz anahtarı / el feneri / pil | 60–120 TL | Görev açılır |
| Gazete baskısı | 250 TL | +15 itibar |
| Sefa'nın borcu | 400 TL (kısmi) | Kantin açık kalır |
| Simit/çay/ilaç | 5–40 TL | İlişki, günlük rutin |
| Rüşvet reddi | 0 TL | Düşman kazanılır |

### 10.4 Pazarlık (D tipi görevlerin çekirdeği)

Üç adımlı diyalog: **teklif → karşı teklif → çekip gitme riski**. Başarı;
ilişki, saat (kantin kapanışa yakınken indirim), envanter (toplu alım) ve
NPC kişiliğine bağlı. Başarısız pazarlık fiyatı **artırır** (Sefa'nın kurnazlığı),
oysa doğru anda "çekip gitmek" fiyatı düşürür.

### 10.5 Envanter

Eşyalar `state.inventory` içinde `{id, count}` olarak tutulur; satılan eşya
düşer, satın alınan eklenir. Anahtar eşyalar (kanıtlar) satılamaz.

Kritik eşyalar: `flashlight`, `battery`, `wrench`, `ledger-pages`, `radio-log`,
`invoice-copies`, `founding-deed`, `newspaper-issue-1/2`, `old-yearbook`,
`guitar-string`, `cat-food`, `ankle-bandage`, `envelope-107`.

---

## 11. Yan görevler

| Kod | Ad | Veren | Ön koşul | Ödül |
| --- | --- | --- | --- | --- |
| B1 | Nöbet listesi | Ali | — | 60 TL, çizelge |
| B2 | Hasan'ın adımları | Hasan | güven 30 | 80 TL, tanık bilgisi |
| B3 | Talha'nın notları | Muhammet Talha | — | 100 TL, not defteri |
| B4 | Kemal'in sırrı | Kemal | 5. bölüm | 150 TL, telsiz günlüğü |
| B5 | Arşivden kanıt | Zekeriya | güven 40 | kuruluş senedi |
| B6 | Hocanın kararı | Bülent Kaya | güven 60 | tanıklık |
| B7 | Doğukan'ın bileği | Doğukan | 2. bölüm | 90 TL, +hız |
| B8 | Süleyman'ın çayı | Süleyman | — | takas, dedikodu |
| B9 | Bayram'ın gece günlüğü | Bayram | 4. bölüm | 70 TL, gece tanıklığı |
| B10 | Rıfat'ın hakemliği | Rıfat | iki taraf kırgın | +10/+10 ilişki |

## 12. Gizli görevler

Gizli görevler **hiçbir konuşmada otomatik başlamaz**; keşifle açılır.

| Kod | Ad | Nasıl açılır | Sonuç |
| --- | --- | --- | --- |
| G1 | Çatı kapağı | 2. katta çatı kapağının vidalarının sökülmüş olduğunu fark etmek | Kemal'in anteni, gece rotası |
| G2 | Eksik sayfalar | Sinem'in çekmecesinde aynı kâğıt dokusunu görmek (5. bölüm sonrası) | Gizli son kilidi |
| G3 | 107'nin zarfı | Boş odanın kapısının altındaki zarfı almak | Kurucunun vasiyeti |
| G4 | Kazan odasındaki isim listesi | Bodrumdaki paslı dolapta 40 yıllık nöbet listeleri | "Kırk yıl" başarısı |
| G5 | Sefa'nın haciz mektubu | Kantinin arkasındaki kutu | 4. bölüm erken açılır |

## 13. Komik ve absürt olaylar

1. **Kazanın şarkısı:** Kazan ıslık çalınca Mahir bunu sample yapar; şarkı bütün
   yurtta dolaşır, müdür "yeni zil" sanır.
2. **Kopya kağıdı salgını:** Efe'nin uydurduğu hikâye yüzünden 30 öğrenci aynı
   gece "uçan kopya" arar; etüt salonunda kağıt yağmuru.
3. **Hayalet turu:** Sahanlıkta biletli hayalet turu; gerçek ses duyulunca tur
   sahibi Efe ilk kaçan olur.
4. **Manşet yarışı:** Efe'nin tek sayfalık gazetesi ("YURTTA GECE 3'TE NE OLUYOR?
   – BİLİM İNSANLARI ŞAŞKIN") Sinem'in gazetesinden çok satar.
5. **Horlama orkestrası:** Bayram'ın horlaması ile kazanın ritmi aynı tempoda;
   Mahir ikisini kaydedip "yurt marşı" yapar.
6. **Islak çorap yarışı:** Çamaşır odasındaki tek kurutucu için 6 kişi yarışır;
   kural: koridorda koşan diskalifiye (Bülent Kaya hakem).
7. **Simit matematiği:** Sefa, "3 al 2 öde" kampanyasını yanlış hesaplar ve bir
   gün boyunca zararına satar; oyuncu bunu fark edip söyleyip söylemeyeceğine
   karar verir (para vs. dürüstlük).

## 14. Dönüm noktaları

| # | Nokta | Bölüm | Etki |
| --- | --- | --- | --- |
| 1 | Gece 03:10'da hocayı defterle görmek | 0 | Ana hat açılır |
| 2 | Defterin eksik olduğunu öğrenmek | 1 | Amaç netleşir |
| 3 | Suyun gelmemesi / gelmesi | 2 | Zaman baskısı |
| 4 | Kopya suçlaması | 3 | İlişki kırılması |
| 5 | Sefa'nın haciz mektubu | 4 | Ekonomik hat |
| 6 | Mahir'in kaydı | 5 | Gizem çözülür |
| 7 | Gazetenin basılması | 6 | Kamuoyu baskısı |
| 8 | Rüşvet teklifi | 7 | Ahlaki seçim |
| 9 | Sinem'in sayfaları aldığını öğrenmek | 7 | Gizli son yolu |
| 10 | 107'nin zarfı | 8 | Kurucunun vasiyeti |

## 15. Alternatif görev sonuçları

Her ana görev üç sonuçlu tasarlanır: **temiz**, **gölgeli**, **başarısız**.

| Görev | Temiz | Gölgeli | Başarısız |
| --- | --- | --- | --- |
| A1 Dolabın izi | İz kanıtlanır, hoca güveni +10 | İz "temizlik kazası" sayılır, kanıt gecikir | Hoca suçlanır, güven −25 |
| A2 Vana | Su 20:00'de gelir, tanıklar konuşur | Su 22:00'de gelir, bir tanık susar | Su gelmez, 3. bölüm gecikir |
| A3 Yoklama | Doğru kişi aklanır | Yanlış kişi uyarı alır | Semih'in bursu riske girer |
| A4 Borç | Borç kapanır, kantin resmîleşir | Kısmi ödeme, faiz işler | Haciz, kantin kapanır |
| A5 Kaydı çöz | Kemal korunur, günlük alınır | Kayıt silinir, sadece zaman çizelgesi kalır | Kemal ceza alır, kanıt yanar |
| A6 Baskı | 300 adet, +15 itibar | 100 adet fotokopi, +5 itibar | Gazete toplatılır, −10 itibar |
| A7 Zincir | 5/5 kanıt | 3–4 kanıt | ≤2 kanıt |

## 16. Son ve farklı sonlar

### Son A — "Kırk Yıl Daha" (en iyi)

Koşul: 5/5 kanıt + Bülent Kaya tanıklığı + Sinem ile ortaklık + Sefa'nın borcu
kapalı + itibar ≥ 60.
Sonuç: Denetim kurulu yurdun açık kalmasına karar verir; tadilat ihalesi şeffaf
şekilde yenilenir, Engin Bey hakkında soruşturma açılır. Bülent Kaya istifa
etmez, defterin yeni cildini açar. Sinem'in gazetesi yurdun resmî yayını olur.
Sefa kantini resmen devralır ve fiyat listesini duvara asar. Son sahne: aynı gece
03:10'da sahanlıkta adım sesi — bu kez nöbetçi olan **sen**sin.

### Son B — "Yeni Bina" (iyi ama buruk)

Koşul: 3–4 kanıt, tanıklık var ama gazete basılmadı.
Sonuç: Yurt kapanır, öğrenciler şehir dışındaki yeni binaya taşınır. Bülent Kaya
emekli olur, defteri oyuncuya bırakır. 106'daki dörtlü dağılır; Rıfat herkesin
yeni adresini tek sayfada toplar. Kapanış: boş koridorda yankılanan ayak sesi.

### Son C — "Sessizlik" (kötü)

Koşul: ≤2 kanıt veya rüşvetin kabulü veya hocanın tanıklığı yok.
Sonuç: Yurt sessizce kapatılır; defter kaybolur; Sefa'nın kantini boşaltılır,
Kemal'in anteni sökülür. Sinem'in son sayısı dağıtılmadan toplanır. 107'nin kapısı
mühürlenir.

### Son D — "Kurutman Arşivi" (gizli)

Koşul: G2 + G3 tamamlanmış, 107'nin zarfı açılmış, Sinem ile güven ≥ 70,
kuruluş senedi bulunmuş.
Sonuç: Bina, kurucu İsmail Kurutman'ın vasiyeti gereği **yalnızca yurt olarak**
kullanılabilir; ihale ve kapatma kararı hukuken geçersiz olur. Kamuoyu olmadan,
sessiz bir zafer: Bülent Kaya görevinde kalır, Sinem dedesinin defterini yurda
bağışlar, 107 nihayet bir sakini olur (oyuncunun seçimi: 107'ye taşınmak).

### Son E — "Telsiz" (sürpriz/komik)

Koşul: Kemal'in telsiz günlüğü kanıt olarak kullanılmazsa ama telsiz hattı
tamamlanırsa.
Sonuç: Yurt kapanır ama Kemal'in telsiz kayıtları bir radyo programına konu olur;
yurt "Türkiye'nin en çok dinlenen yatakhane hikâyesi" olur. Acı-tatlı bir ün.

---

## Ek A — Oyun sistemleri (Aşama 2 teknik özeti)

Bu ek, hikâyenin **nasıl** çalışacağını tanımlar; onaydan sonra uygulanır.

### A.1 Ortak oyun durumu (tek kaynak)

```js
state = {
  schema: 1,
  clock: { minutes: 0, day: 1 },        // mevcut clock.js üstüne
  player: { money: 120, reputation: 0, room: 'l1-room-102' },
  inventory: [{ id: 'flashlight', count: 1 }],
  relationships: { ali: { trust: 25, respect: 0 }, ... },
  quests: { a1: { status: 'active', step: 2, startedDay: 1 } },
  flags: { toldBulentAboutSinem: false, ledgerPagesOwner: null },
  log: [{ day: 1, at: 3 * 60 + 10, event: 'night-steps' }]
}
```

- **Kayıt:** `localStorage` (tek anahtar `yurt-save-v1`), sürüm alanı ile göç;
  bozuk kayıt çökmeye değil "yeni oyun" önerisine yol açar.
- **Tutarlılık:** para ≥ 0, envanter adetleri ≥ 1, tamamlanan görev tekrar
  açılmaz, her görev ön koşulu kayıtta yeniden doğrulanır.

### A.2 Görev modeli

```js
quest = {
  id: 'a1', type: 'main' | 'side' | 'daily' | 'trade' | 'social' | 'funny' | 'secret',
  chapter: 1,
  giver: 'bulent-kaya',
  title, brief, steps: [
    { id: 'inspect', kind: 'interact', target: 'l1-teacher/cabinet', hint: 'Dolabı incele' },
    { id: 'report', kind: 'talk', target: 'bulent-kaya', hint: 'Hocaya anlat' }
  ],
  requires: { chapter: 1, window: ['free', 'evening'], trust: { 'bulent-kaya': 20 }, money: 0, item: null },
  locks: { untilDay: null, relationship: null },
  rewards: { money: 150, reputation: 5, item: null, trust: { 'bulent-kaya': 10 }, unlock: ['a2'] },
  onDecline: { reputation: -2, note: 'hoca kırılır' }
}
```

- **Kabul/red:** her görev açıkça sorulur (`Kabul et / Şimdi değil / Nedenini sor`).
  **Konuşma tek başına görev başlatmaz.**
- **Durum makinesi:** `available → offered → active → (completed | failed | expired)`.
- **Hedef takibi:** adım adım; her adım dünyada gerçek bir eylem ister
  (eşyaya bakmak, kapıyı açmak, eşyayı taşımak, NPC'ye götürmek, para ödemek).
- **Saat kilitleri:** gece görevleri yalnız `lights-out`; kantin görevleri
  `break`/`evening`; hoca görevleri `free`/`evening`.
- **İlişki kilitleri:** yukarıdaki eşikler (20/40/60/80).
- **Görevler arası etki:** ödül `unlock` listesiyle yeni görev açar; başarısızlık
  `flags` üzerinden diyalog tonunu değiştirir.
- **Günlük görevler:** gün başına 2 tane, gece 23:30'da sıfırlanır.

### A.3 Arayüz

- **Görev günlüğü:** aktif / tamamlanan / başarısız sekmeleri, adım işaretleri.
- **Bildirim:** sağ üstte 2 saniyelik kart ("Görev güncellendi: Dolabın izi 1/2").
- **Para/envanter:** envanter ızgarası, eşya açıklaması, sat/takas düğmesi.
- **Diyalog:** mevcut diyalog kutusu korunur; görev teklifi ayrı panelde.
- **Mobil yatay:** HUD sol üstte saat/para, sağ üstte bildirim, alt ortada
  etkileşim düğmesi; görev günlüğü tam ekran panel (yatayda 2 sütun).
- **Masaüstü:** kısayollar `J` (görev günlüğü), `I` (envanter), `E` (etkileşim).

### A.4 Bütünleşik sistemler (tek çevrim)

```
zaman → NPC rutini → konum → etkileşim → diyalog → görev teklifi
      → kabul → hedef → dünya eylemi → ödül (para/eşya/itibar/ilişki)
      → kayıt → yeni görev kilidi açılır
```

- NPC'ler görev durumuna göre farklı cümle kurar (aynı cümleyi tekrarlamaz).
- Kantin fiyatları ilişki + gün + saat ile değişir; kayıtta sabitlenir.
- Işıklar kapalıyken yakalanma, nöbet defterine yazılma ve itibar kaybı.
- Performans: görev sistemi saf veri; çizim tarafına ek yük yok. Envanter/HUD
  yalnız değişimde DOM günceller (kare başına iş yok).

### A.5 Kalite kapıları (Aşama 2 testleri)

1. Her görev zinciri uçtan uca tamamlanabilir; ölü son yok.
2. Aynı görev iki kez ödül vermez; reddedilen görev yeniden teklif edilebilir.
3. Para negatife düşmez; envanter adetleri tutarlı.
4. Kaydet → yükle → durum birebir (round-trip) ve sürüm göçü test edilir.
5. Saat/ilişki kilitleri doğru pencere dışında görev açmaz.
6. Telsiz günlüğü, defter sayfaları, faturalar olmadan final kanıtı tamamlanmaz.
7. Mobil yatay (844×390) ve masaüstü (1280×800) HUD yerleşimi taşmaz.
8. Kare süresi bütçesi korunur (mevcut performans ölçümleri düşmez).

### A.6 Uygulama sırası (onay sonrası)

1. `src/game/state.js` (ortak durum + kayıt/göç) → 2. `src/game/quests.js` (veri +
   durum makinesi) → 3. `src/ui/journal.js` + HUD → 4. `src/game/trade.js`
   (pazarlık) → 5. görev verisi (`src/data/quests-*.js`, bölüm bölüm) →
   6. NPC tepki metinleri → 7. final/denetim sahnesi → 8. testler + tarayıcı
   kontrolü + dokümantasyon.

---

## Kapanış sorusu

**Bu hikâyeyi Yurt Simulator'a entegre etmemi onaylıyor musun?**
