/**
 * GÖREV VERİSİ (r20 · Aşama 2)
 *
 * Bölüm bölüm hikâye zinciri. Her görev:
 *   - `giver`     : görevi veren NPC (diyalogda teklif olarak görünür)
 *   - `chapter`   : hikâye bölümü (bilgi amaçlı, arayüzde gösterilir)
 *   - `type`      : A ana · B yan · C günlük · D ticaret · E sosyal · F komik · G gizli
 *   - `steps`     : dünyada yapılacak GERÇEK işler (konuş, git, etkileş, eşya, öde)
 *   - `requires`  : ön koşullar (görev, saat penceresi, güven, para, eşya, bayrak)
 *   - `rewards`   : para / itibar / güven / eşya / bayrak
 *
 * Görev **konuşmayla kendiliğinden başlamaz**: teklif edilir, oyuncu kabul eder.
 */

/** Adım kısaltmaları (okunabilirlik için; hepsi saf veri üretir). */
const T = (npcId, hint) => ({ kind: 'talk', target: npcId, hint });
const V = (roomId, hint) => ({ kind: 'visit', target: roomId, hint });
const I = (roomId, hint) => ({ kind: 'interact', target: roomId, hint });
const ITEM = (itemId, hint) => ({ kind: 'item', target: itemId, hint });
const PAY = (amount, hint) => ({ kind: 'pay', amount, hint });
const TRADE = (itemId, hint) => ({ kind: 'trade', target: itemId, hint });

export const QUEST_TYPES = Object.freeze({
  main: 'Ana görev',
  side: 'Yan görev',
  daily: 'Günlük görev',
  trade: 'Ticaret',
  social: 'Sosyal',
  funny: 'Komik',
  secret: 'Gizli'
});

export const QUEST_DEFINITIONS = Object.freeze([
  /* ------------------------------------------------------------ 1. BÖLÜM */
  {
    id: 'a1-dolabin-izi',
    chapter: 1,
    type: 'main',
    giver: 'bulent-kaya',
    title: 'Dolabın izi',
    brief: 'Bülent hoca defterin eksik olduğunu söyledi. Öğretmen odasındaki dolabı incele.',
    steps: [I('l1-teacher', 'Öğretmen odasındaki dolabı incele'), T('bulent-kaya', 'Hocaya ne bulduğunu anlat')],
    requires: {},
    rewards: { money: 150, reputation: 5, trust: { 'bulent-kaya': 10 }, flags: { dolapIncendi: true } }
  },
  {
    id: 'b1-nobet-listesi',
    chapter: 1,
    type: 'side',
    giver: 'ali',
    title: 'Nöbet listesi',
    brief: 'Ali’nin tuttuğu temizlik çizelgesi, o gece kimin koridorda olduğunu gösterir.',
    steps: [T('ali', 'Ali ile konuş'), V('l1-room-102', 'Çizelgeyi odada bul')],
    requires: {},
    rewards: { money: 60, trust: { ali: 8 }, items: { 'not-defteri': 1 } }
  },
  {
    id: 'b2-hasanin-adimlari',
    chapter: 1,
    type: 'side',
    giver: 'hasan',
    title: 'Hasan’ın adımları',
    brief: 'Hasan günde 14 bin adım atıyor; kimi gördüğünü adım sayısıyla hatırlıyor.',
    steps: [T('hasan', 'Hasan ile konuş')],
    requires: { trust: { hasan: 20 } },
    rewards: { money: 80, trust: { hasan: 10 }, flags: { geceTanigi: true } }
  },
  {
    id: 'c1-sicak-su',
    chapter: 1,
    type: 'daily',
    giver: 'omer',
    title: 'Sıcak su sırası',
    brief: 'Sabah 06:30–07:30 arası sıcak su var. Sıraya gir, duşunu al.',
    steps: [V('l1-wet-a', 'Ortak tuvalete git')],
    requires: { window: ['morning', 'breakfast'] },
    rewards: { money: 20, trust: { omer: 6 } },
    daily: true
  },

  /* ------------------------------------------------------------ 2. BÖLÜM */
  {
    id: 'a2-vana',
    chapter: 2,
    type: 'main',
    giver: 'bulent-kaya',
    title: 'Vana',
    brief: 'Yurtta su yok. Bodrumdaki ana vanayı açmak için İngiliz anahtarı gerekiyor.',
    steps: [
      I('b-open', 'Bodrumda vanayı bul'),
      T('bulent-kaya', 'Suyu açtığını hocaya bildir')
    ],
    requires: { quests: ['a1-dolabin-izi'], item: 'ingiliz-anahtari' },
    rewards: { money: 200, reputation: 6, trust: { 'bulent-kaya': 10 }, flags: { suAcildi: true } }
  },
  {
    id: 'd1-kantin-zammi',
    chapter: 2,
    type: 'trade',
    giver: 'sefa',
    title: 'Kantin zammı',
    brief: 'Sefa su satışına zam yapmak istiyor. Pazarlıkla fiyatı düşür.',
    steps: [TRADE('simit', 'Sefa’dan simit al (pazarlık)')],
    requires: { quests: ['a1-dolabin-izi'] },
    rewards: { money: 40, trust: { sefa: 8 }, flags: { kantinPazarlik: true } }
  },
  {
    id: 'e1-kuyruk-diplomasisi',
    chapter: 2,
    type: 'social',
    giver: 'omer',
    title: 'Kuyruk diplomasisi',
    brief: 'Sıcak su sırasında Ömer ile Mahir tartışıyor. Ortayı bul.',
    steps: [T('omer', 'Ömer ile konuş'), T('mahir', 'Mahir ile konuş')],
    requires: { quests: ['a2-vana'] },
    rewards: { money: 50, trust: { omer: 8, mahir: 8 } }
  },
  {
    id: 'f1-kazanin-sarkisi',
    chapter: 2,
    type: 'funny',
    giver: 'mahir',
    title: 'Kazanın şarkısı',
    brief: 'Kazan ıslık çalınca Mahir bunu kaydetmek istiyor. Kazanı bozmadan kaydı al.',
    steps: [V('b-open', 'Kazan dairesine git'), T('mahir', 'Kaydı Mahir’e ver')],
    requires: {},
    rewards: { money: 30, reputation: 3, trust: { mahir: 10 } }
  },

  /* ------------------------------------------------------------ 3. BÖLÜM */
  {
    id: 'a3-yoklama',
    chapter: 3,
    type: 'main',
    giver: 'semih',
    title: 'Yoklama',
    brief: 'Semih’in listesinde olmayan bir isim var: Kemal. Neden sabah yoklamasına kalmıyor?',
    steps: [T('semih', 'Semih ile konuş'), T('kemal', 'Kemal ile konuş')],
    requires: { quests: ['a2-vana'] },
    rewards: { money: 180, reputation: 5, trust: { semih: 10, kemal: 5 }, flags: { yoklamaCozuldu: true } }
  },
  {
    id: 'b3-talhanin-notlari',
    chapter: 3,
    type: 'side',
    giver: 'muhammet-talha',
    title: 'Talha’nın notları',
    brief: 'Talha’nın el yazısı not defterinden iki kopya çıkar.',
    steps: [V('l1-tennis', 'Çamaşır odasındaki fotokopi makinesine git'), T('muhammet-talha', 'Notları Talha’ya ver')],
    requires: {},
    rewards: { money: 100, trust: { 'muhammet-talha': 10 }, items: { 'not-defteri': 1 } }
  },
  {
    id: 'e2-semihin-siiri',
    chapter: 3,
    type: 'social',
    giver: 'semih',
    title: 'Semih’in şiiri',
    brief: 'Etüt başkanı gizlice şiir yazıyor. Sırrını koru.',
    steps: [T('semih', 'Semih’e söz ver')],
    requires: { trust: { semih: 40 } },
    rewards: { money: 0, trust: { semih: 15 }, flags: { siirSirri: true } }
  },
  {
    id: 'f2-kopya-salgini',
    chapter: 3,
    type: 'funny',
    giver: 'efe',
    title: 'Kopya kağıdı salgını',
    brief: 'Efe’nin uydurduğu hikâye yüzünden bütün yurt “uçan kopya” arıyor. Ortalığı yatıştır.',
    steps: [T('efe', 'Efe ile konuş'), T('rifat', 'Rıfat’tan yardım al')],
    requires: {},
    rewards: { money: 25, reputation: 4, trust: { efe: 8, rifat: 8 } }
  },

  /* ------------------------------------------------------------ 4. BÖLÜM */
  {
    id: 'a4-borc-defteri',
    chapter: 4,
    type: 'main',
    giver: 'sefa',
    title: 'Borç defteri',
    brief: 'Sefa’nın kantini hacizde. Veresiye defterindeki borçları topla.',
    steps: [
      T('sefa', 'Sefa’dan veresiye defterini al'),
      PAY(200, 'Borca 200 ₺ öde'),
      T('sefa', 'Sefa’ya hesabı ver')
    ],
    requires: { quests: ['d1-kantin-zammi'], money: 200 },
    rewards: { money: 300, reputation: 8, trust: { sefa: 20 }, flags: { kantinKurtuldu: true } }
  },
  {
    id: 'd2-toptan-simit',
    chapter: 4,
    type: 'trade',
    giver: 'sefa',
    title: 'Toptan simit',
    brief: 'Sabah fırından toptan simit al, kantinde sat.',
    steps: [TRADE('simit', 'Simit alıp sat'), TRADE('cay', 'Çay alıp sat')],
    requires: { quests: ['a4-borc-defteri'] },
    rewards: { money: 60, trust: { sefa: 6 } }
  },
  {
    id: 'd3-ikinci-el',
    chapter: 4,
    type: 'trade',
    giver: 'suleyman',
    title: 'İkinci el pazar',
    brief: 'Eski yıllığı sat, parayı kantine yatır.',
    steps: [ITEM('eski-yillik', 'Eski yıllığı edin'), TRADE('eski-yillik', 'Yıllığı sat')],
    requires: {},
    rewards: { money: 40, trust: { suleyman: 8 } }
  },
  {
    id: 'e3-sinemin-reklami',
    chapter: 4,
    type: 'social',
    giver: 'sinem-kurutman',
    title: 'Sinem’in reklamı',
    brief: 'Gazeteye kantin ilanı koy: 250 ₺ baskı masrafı, karşılığında satış artar.',
    steps: [PAY(250, 'Baskı masrafını öde'), T('sinem-kurutman', 'İlanı teslim et')],
    requires: { money: 250, trust: { 'sinem-kurutman': 20 } },
    rewards: { reputation: 6, trust: { 'sinem-kurutman': 12 }, flags: { kantinIlani: true } }
  },

  /* ------------------------------------------------------------ 5. BÖLÜM */
  {
    id: 'a5-kaydi-coz',
    chapter: 5,
    type: 'main',
    giver: 'mahir',
    title: 'Kaydı çöz',
    brief: 'Mahir’in kaydında 03:10’da üç adım ve bir telsiz cızırtısı var.',
    steps: [I('l1-stair-head', 'Sahanlıkta kaydı dinle'), T('mahir', 'Bulduğunu Mahir’e anlat')],
    requires: { quests: ['a3-yoklama'] },
    rewards: { money: 220, items: { 'ses-kaydi': 1 }, trust: { mahir: 12 }, flags: { sesCozuldu: true } }
  },
  {
    id: 'b4-kemalin-sirri',
    chapter: 5,
    type: 'side',
    giver: 'kemal',
    title: 'Kemal’in sırrı',
    brief: 'Kemal geceleri çatıya çıkıp kısa dalga telsizle maç dinliyor.',
    steps: [T('kemal', 'Kemal ile konuş'), I('level-2-stair-main', 'Çatı kapağını kontrol et')],
    requires: { quests: ['a5-kaydi-coz'] },
    rewards: { money: 150, items: { 'telsiz-gunlugu': 1 }, trust: { kemal: 20 }, flags: { kemalKorundu: true } }
  },
  {
    id: 'g1-cati-kapagi',
    chapter: 5,
    type: 'secret',
    giver: null,
    title: 'Çatı kapağı',
    brief: '2. kattaki çatı kapağının vidaları sökülmüş. Gece 03:00’te oraya çık.',
    steps: [V('level-2-stair-main', 'Gece çatı kapağına çık')],
    requires: { window: ['lights-out'], quests: ['a5-kaydi-coz'] },
    rewards: { reputation: 4, flags: { catiKesfedildi: true } }
  },

  /* ------------------------------------------------------------ 6. BÖLÜM */
  {
    id: 'a6-baski-parasi',
    chapter: 6,
    type: 'main',
    giver: 'sinem-kurutman',
    title: 'Baskı parası',
    brief: 'Gazetenin ikinci sayısı matbaa parası yüzünden çıkamıyor: 250 ₺.',
    steps: [PAY(250, 'Matbaaya 250 ₺ öde'), I('b-open', 'Bodrum arşivinden kuruluş senedini bul')],
    requires: { quests: ['a5-kaydi-coz'], money: 250 },
    rewards: { money: 100, reputation: 15, items: { 'gazete-2': 1, 'kurulus-senedi': 1 }, flags: { gazeteBasildi: true } }
  },
  {
    id: 'b5-arsivden-kanit',
    chapter: 6,
    type: 'side',
    giver: 'zekeriya',
    title: 'Arşivden kanıt',
    brief: 'Zekeriya’nın anahtarıyla bodrumdaki arşiv dolabını aç.',
    steps: [T('zekeriya', 'Zekeriya ile konuş'), V('b-open', 'Arşiv dolabına git')],
    requires: { trust: { zekeriya: 40 } },
    rewards: { money: 120, items: { 'eski-yillik': 1 }, trust: { zekeriya: 10 } }
  },
  {
    id: 'e4-sinemin-guveni',
    chapter: 6,
    type: 'social',
    giver: 'sinem-kurutman',
    title: 'Sinem’in güveni',
    brief: 'Sinem’e defterin eksik sayfalarından bahset.',
    steps: [T('sinem-kurutman', 'Sinem ile konuş')],
    requires: { trusts: { 'sinem-kurutman': 45 } },
    rewards: { reputation: 6, trust: { 'sinem-kurutman': 15 }, flags: { sinemIttifak: true } }
  },
  {
    id: 'f3-hayalet-turu',
    chapter: 6,
    type: 'funny',
    giver: 'efe',
    title: 'Hayalet turu',
    brief: 'Efe sahanlıkta biletli hayalet turu düzenliyor. Tur sırasında gerçek ses duyulur.',
    steps: [T('efe', 'Tura katıl'), V('l1-stair-head', 'Sahanlığa çık')],
    requires: { quests: ['f2-kopya-salgini'] },
    rewards: { money: 35, reputation: 5, trust: { efe: 10, bayram: 5 } }
  },

  /* ------------------------------------------------------------ 7. BÖLÜM */
  {
    id: 'a7-zincir',
    chapter: 7,
    type: 'main',
    giver: 'bulent-kaya',
    title: 'Zincir',
    brief: 'Beş kanıtı birleştir: defter sayfaları, telsiz günlüğü, fatura kopyaları, gazete, kuruluş senedi.',
    steps: [
      I('b-open', 'Kanıtları bodrumda birleştir'),
      T('bulent-kaya', 'Hocaya kanıt zincirini sun')
    ],
    requires: {
      quests: ['a6-baski-parasi', 'b4-kemalin-sirri'],
      items: ['kurulus-senedi']
    },
    rewards: { money: 300, reputation: 10, trust: { 'bulent-kaya': 15 }, flags: { zincirTamam: true } }
  },
  {
    id: 'b6-hocanin-karari',
    chapter: 7,
    type: 'side',
    giver: 'bulent-kaya',
    title: 'Hocanın kararı',
    brief: 'Bülent Kaya’yı tanıklığa ikna et.',
    steps: [T('bulent-kaya', 'Hocayla son kez konuş')],
    requires: { trust: { 'bulent-kaya': 60 }, quests: ['a7-zincir'] },
    rewards: { reputation: 10, flags: { hocaTanik: true } }
  },
  {
    id: 'g2-eksik-sayfalar',
    chapter: 7,
    type: 'secret',
    giver: null,
    title: 'Eksik sayfalar kimde?',
    brief: 'Sayfaları Sinem almış: sahte yemek faturalarını fark ettiği için.',
    steps: [V('l2-g12', '12-A’ya git'), T('sinem-kurutman', 'Sinem ile yüzleş')],
    requires: { quests: ['a7-zincir'], flags: { sinemIttifak: true } },
    rewards: { items: { 'defter-sayfalari': 1, 'fatura-kopyalari': 1 }, flags: { sayfalarBulundu: true } }
  },

  /* ------------------------------------------------------------ 8. BÖLÜM */
  {
    id: 'g3-107-nin-zarfi',
    chapter: 8,
    type: 'secret',
    giver: null,
    title: '107’nin zarfı',
    brief: 'Boş odanın kapısının altında bir zarf var.',
    steps: [V('l1-room-107', '107 numaralı odaya gir')],
    requires: { quests: ['g2-eksik-sayfalar'] },
    rewards: { items: { 'zarf-107': 1 }, flags: { vasiyetBulundu: true } }
  },
  {
    id: 'c2-koridor-nobeti',
    chapter: 8,
    type: 'daily',
    giver: 'ali',
    title: 'Koridor nöbeti',
    brief: '102’nin nöbet sırası. Koridoru bir tur dolaş.',
    steps: [V('level-1-corridor', 'Koridorda nöbet turu')],
    requires: { quests: ['b1-nobet-listesi'] },
    rewards: { money: 30, trust: { ali: 5 } },
    daily: true
  },
  {
    id: 'e5-arabuluculuk',
    chapter: 8,
    type: 'social',
    giver: 'rifat',
    title: 'Rıfat’ın hakemliği',
    brief: 'Kırgın iki kişiyi barıştır; Rıfat hakemlik yapar.',
    steps: [T('rifat', 'Rıfat’tan randevu al'), T('efe', 'Efe ile konuş'), T('zekeriya', 'Zekeriya ile konuş')],
    requires: { quests: ['f2-kopya-salgini'] },
    rewards: { reputation: 8, trust: { rifat: 10, efe: 6, zekeriya: 6 } }
  },
  {
    id: 'c3-camasir',
    chapter: 8,
    type: 'daily',
    giver: 'bayram',
    title: 'Çamaşır günü',
    brief: 'Çamaşır odasındaki tek kurutucu için sıra var. Makineyi çalıştır.',
    steps: [V('l1-tennis', 'Çamaşır odasına git')],
    requires: {},
    rewards: { money: 25, trust: { bayram: 5 } },
    daily: true
  }
]);

export const QUEST_IDS = Object.freeze(QUEST_DEFINITIONS.map((quest) => quest.id));

export function questDefinition(id) {
  return QUEST_DEFINITIONS.find((quest) => quest.id === id) ?? null;
}

/** Görev veren NPC'ler → görev listesi (diyalogda teklif üretmek için). */
export function questsByGiver(npcId) {
  return QUEST_DEFINITIONS.filter((quest) => quest.giver === npcId);
}
