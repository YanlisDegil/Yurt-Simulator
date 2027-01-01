/**
 * NPC TANIMLARI — Tur D.
 *
 * Master prompt kuralları:
 *   • **Sefa** tek tüccar (kantin/satış).
 *   • **Semih** etüt başkanı (etüt salonu, 19:00–21:30 programı).
 *   • **Kemal** öğrenci (oda ↔ etüt ↔ koridor).
 *
 * Bu dosya **veri**dir: görünüş, program durakları ve diyalog ağacı. Davranış
 * `src/game/npc-system.js`, çizim `src/render/npc-render.js` içinde.
 */

import { formatClock, windowAt } from '../game/clock.js';

/**
 * Öğrenci kalıbı: odasında başlar, gün içinde odası ↔ koridor ↔ etüt arasında
 * dolaşır. Duraklar `homeRoomId` çevresinde türetilir; tek tek yazılmaz.
 */
function student({
  id,
  name,
  role = 'Öğrenci',
  homeRoomId,
  x,
  z,
  height,
  girth,
  colors,
  face,
  hairStyle,
  speed = 1.05,
  floorId = 'level-1',
  studyRoomId = 'l1-study',
  corridorId = 'level-1-corridor',
  slot = 0
}) {
  // Etüt salonunda herkes aynı noktaya yığılmasın: sıra hâlinde koridor boyunca
  // dizilirler (masa sıralarının arasındaki boş şerit).
  const studyZ = -5.9 + slot * 0.5;
  return {
    id,
    name,
    role,
    tag: 'ÖĞRENCİ',
    height,
    girth,
    colors,
    face,
    hairStyle,
    floorId,
    homeRoomId,
    speed,
    stations: {
      _default: { roomId: homeRoomId, x, z, rotY: Math.PI / 2, label: 'odasında' },
      morning: { roomId: homeRoomId, x, z, rotY: Math.PI / 2, label: 'odasında' },
      breakfast: { roomId: corridorId, x: 0, z: 6.0, rotY: 0, label: 'kahvaltıya giderken' },
      school: { roomId: homeRoomId, x, z, rotY: Math.PI / 2, label: 'odasında' },
      free: { roomId: corridorId, x: 0, z: 2.0, rotY: Math.PI, label: 'koridorda' },
      'study-1': { roomId: studyRoomId, x: 4.05, z: studyZ, rotY: Math.PI, label: 'etütte' },
      break: { roomId: corridorId, x: 0, z: -1.0 + slot * 0.35, rotY: 0, label: 'koridorda' },
      'study-2': { roomId: studyRoomId, x: 4.05, z: studyZ, rotY: Math.PI, label: 'etütte' },
      evening: { roomId: homeRoomId, x, z, rotY: Math.PI / 2, label: 'odasında' },
      'lights-out': { roomId: homeRoomId, x, z, rotY: Math.PI / 2, label: 'odasında' }
    }
  };
}


/** Tüm duraklar aynı katta kalır: yürüyüş yolu koridordan geçer. */
export const NPC_DEFINITIONS = Object.freeze([
  {
    id: 'sefa',
    name: 'Sefa',
    role: 'Kantinci',
    tag: 'TÜCCAR',
    height: 1.79,
    girth: 1.06,
    colors: {
      skin: 'skinAlt',
      hair: 'hair',
      shirt: 'accent',
      trousers: 'black',
      shoes: 'shoes',
      apron: 'paper'
    },
    face: { brow: 1.1, smile: 0.35, eye: 1.0 },
    hairStyle: 'cap',
    floorId: 'ground',
    // KULLANICI YERLEŞİMİ (r20): 103 numaralı odada kalır (Sefa, Kemal, Semih,
    // Muhammet Talha). Gündüz kantinde çalışır — `stations` ground katta kalır.
    homeRoomId: 'l1-room-103',
    speed: 1.15,
    /** program kimliği → durak */
    stations: {
      // ALAN 08: tezgâhın servis tarafı (kuzey), masa sıralarının dışında.
      // Önceki koordinat (5.6, 1.6) bir masanın tam içine düşüyordu.
      _default: { roomId: 'g-dining', x: 5.2, z: -6.2, rotY: 0, label: 'tezgâhın arkasında' },
      break: { roomId: 'g-dining', x: 3.1, z: 3.0, rotY: Math.PI, label: 'tezgâhın önünde' },
      evening: { roomId: 'g-dining', x: 3.1, z: 3.0, rotY: Math.PI, label: 'tezgâhın önünde' },
      'lights-out': { roomId: 'g-dining', x: 5.2, z: -6.2, rotY: 0, label: 'kasada' }
    }
  },
  {
    id: 'semih',
    name: 'Semih',
    role: 'Etüt Başkanı',
    tag: 'BAŞKAN',
    height: 1.83,
    girth: 0.98,
    colors: {
      skin: 'skin',
      hair: 'hairWarm',
      shirt: 'shirt',
      trousers: 'uniform',
      shoes: 'shoes',
      apron: 'uniformAlt'
    },
    face: { brow: 0.85, smile: 0.15, eye: 1.05 },
    hairStyle: 'buzz',
    floorId: 'level-1',
    // 103 numaralı oda (kullanıcı yerleşimi); gündüz etüt salonunda görevli.
    homeRoomId: 'l1-room-103',
    speed: 1.0,
    stations: {
      // Etüt salonu 1. katta, merdivenin karşısında (kullanıcı tarifi).
      _default: { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      'study-1': { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      break: { roomId: 'l1-study', x: 2.2, z: -3.0, rotY: 0, label: 'kapının yanında' },
      'study-2': { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      morning: { roomId: 'l1-stair-head', x: 2.0, z: -8.6, rotY: Math.PI, label: 'merdiven sahanlığında' },
      'lights-out': { roomId: 'l1-room-103', x: -2.2, z: 8.4, rotY: Math.PI / 2, label: 'odasında (103)' }
    }
  },
  {
    id: 'kemal',
    name: 'Kemal',
    role: 'Öğrenci',
    tag: 'ÖĞRENCİ',
    height: 1.72,
    girth: 0.92,
    colors: {
      skin: 'skinPale',
      hair: 'hair',
      shirt: 'uniformAlt',
      trousers: 'black',
      shoes: 'shoes',
      apron: 'shirt'
    },
    face: { brow: 1.0, smile: 0.5, eye: 1.0 },
    hairStyle: 'ponytail',
    floorId: 'level-1',
    // KULLANICI YERLEŞİMİ (r20): Kemal 101'den 103'e taşındı.
    homeRoomId: 'l1-room-103',
    speed: 1.25,
    stations: {
      _default: { roomId: 'l1-room-101', x: -5.4, z: 2.37, rotY: Math.PI, label: 'odasında' },
      free: { roomId: 'level-1-corridor', x: 0, z: 3.2, rotY: Math.PI, label: 'koridorda' },
      'study-1': { roomId: 'l1-study', x: 3.2, z: -0.4, rotY: Math.PI, label: 'etütte' },
      'study-2': { roomId: 'l1-study', x: 1.65, z: -2.6, rotY: Math.PI / 2, label: 'etütte' },
      break: { roomId: 'level-1-corridor', x: 0, z: 1.2, rotY: 0, label: 'koridorda' },
      evening: { roomId: 'l1-room-101', x: -5.4, z: 2.37, rotY: Math.PI, label: 'odasında' },
      'lights-out': { roomId: 'l1-room-101', x: -5.4, z: 2.37, rotY: Math.PI, label: 'odasında' }
    }
  },

  // ---------------------------------------------------------------- r20: oda yerleşimi
  //
  // KULLANICI YERLEŞİMİ (kesin):
  //   102 → oyuncu + Ali + Hasan            101 → Ömer, Bayram, Süleyman, Mahir
  //   103 → Sefa, Kemal, Semih, Muhammet Talha   106 → Doğukan, Zekeriya, Efe, Rıfat
  //   107 → BOŞ (kasıtlı)                    öğretmen odası → Bülent Kaya
  //   2. kat 12-A → Sinem Kurutman
  //
  // Oda numaraları ve kimlerin hangi odada kaldığı **veridir**; `homeRoomId`
  // tek doğruluk kaynağıdır (tests/unit/npc-placement.test.mjs bunu doğrular).
  student({
    id: 'ali',
    name: 'Ali',
    role: 'Oda Arkadaşı',
    homeRoomId: 'l1-room-102',
    x: -4.6, z: 5.6,
    height: 1.76, girth: 1.0,
    colors: { skin: 'skin', hair: 'hair', shirt: 'fabricBlue', trousers: 'uniform', shoes: 'shoes', apron: 'uniformAlt' },
    face: { brow: 0.95, smile: 0.6, eye: 1.0 },
    hairStyle: 'short',
    slot: 0,
    speed: 1.1
  }),
  student({
    id: 'hasan',
    name: 'Hasan',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-102',
    x: -3.4, z: 5.6,
    height: 1.81, girth: 1.08,
    colors: { skin: 'skinAlt', hair: 'hair', shirt: 'shirt', trousers: 'black', shoes: 'shoes', apron: 'accent' },
    face: { brow: 1.15, smile: 0.25, eye: 1.0 },
    hairStyle: 'buzz',
    slot: 1,
    speed: 0.95
  }),
  student({
    id: 'muhammet-talha',
    name: 'Muhammet Talha',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-103',
    x: -4.0, z: 8.95,
    height: 1.74, girth: 0.94,
    colors: { skin: 'skinPale', hair: 'hairWarm', shirt: 'uniform', trousers: 'black', shoes: 'shoes', apron: 'paper' },
    face: { brow: 0.9, smile: 0.45, eye: 1.05 },
    hairStyle: 'short',
    slot: 2,
    speed: 1.15
  }),
  student({
    id: 'omer',
    name: 'Ömer',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-101',
    x: -5.9, z: 2.35,
    height: 1.85, girth: 1.02,
    colors: { skin: 'skin', hair: 'hair', shirt: 'uniformAlt', trousers: 'uniform', shoes: 'shoes', apron: 'shirt' },
    face: { brow: 1.05, smile: 0.4, eye: 0.95 },
    hairStyle: 'short',
    slot: 3,
    speed: 1.0
  }),
  student({
    id: 'bayram',
    name: 'Bayram',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-101',
    x: -5.0, z: 2.35,
    height: 1.7, girth: 0.9,
    colors: { skin: 'skinAlt', hair: 'hairWarm', shirt: 'paper', trousers: 'black', shoes: 'shoes', apron: 'uniform' },
    face: { brow: 0.85, smile: 0.7, eye: 1.1 },
    hairStyle: 'buzz',
    slot: 4,
    speed: 1.2
  }),
  student({
    id: 'suleyman',
    name: 'Süleyman',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-101',
    x: -4.1, z: 2.35,
    height: 1.79, girth: 1.12,
    colors: { skin: 'skinPale', hair: 'hair', shirt: 'uniform', trousers: 'black', shoes: 'shoes', apron: 'fabricBlue' },
    face: { brow: 1.1, smile: 0.3, eye: 1.0 },
    hairStyle: 'short',
    slot: 5,
    speed: 0.9
  }),
  student({
    id: 'mahir',
    name: 'Mahir',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-101',
    x: -3.2, z: 2.35,
    height: 1.68, girth: 0.88,
    colors: { skin: 'skin', hair: 'hairWarm', shirt: 'accent', trousers: 'uniform', shoes: 'shoes', apron: 'paper' },
    face: { brow: 0.95, smile: 0.55, eye: 1.0 },
    hairStyle: 'ponytail',
    slot: 6,
    speed: 1.25
  }),
  student({
    id: 'dogukan',
    name: 'Doğukan',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-106',
    x: 2.1, z: 8.95,
    height: 1.77, girth: 0.96,
    colors: { skin: 'skinPale', hair: 'hair', shirt: 'shirt', trousers: 'black', shoes: 'shoes', apron: 'fabricBlue' },
    face: { brow: 1.0, smile: 0.5, eye: 1.0 },
    hairStyle: 'short',
    slot: 7,
    speed: 1.1
  }),
  student({
    id: 'zekeriya',
    name: 'Zekeriya',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-106',
    x: 3.1, z: 8.95,
    height: 1.83, girth: 1.05,
    colors: { skin: 'skinAlt', hair: 'hair', shirt: 'uniform', trousers: 'uniformAlt', shoes: 'shoes', apron: 'black' },
    face: { brow: 1.2, smile: 0.2, eye: 0.95 },
    hairStyle: 'buzz',
    slot: 8,
    speed: 0.95
  }),
  student({
    id: 'efe',
    name: 'Efe',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-106',
    x: 4.1, z: 8.95,
    height: 1.72, girth: 0.91,
    colors: { skin: 'skin', hair: 'hairWarm', shirt: 'fabricBlue', trousers: 'black', shoes: 'shoes', apron: 'paper' },
    face: { brow: 0.9, smile: 0.65, eye: 1.05 },
    hairStyle: 'short',
    slot: 9,
    speed: 1.2
  }),
  student({
    id: 'rifat',
    name: 'Rıfat',
    role: 'Öğrenci',
    homeRoomId: 'l1-room-106',
    x: 5.1, z: 8.95,
    height: 1.75, girth: 0.99,
    colors: { skin: 'skinPale', hair: 'hair', shirt: 'paper', trousers: 'uniform', shoes: 'shoes', apron: 'accent' },
    face: { brow: 1.0, smile: 0.45, eye: 1.0 },
    hairStyle: 'bun',
    slot: 10,
    speed: 1.05
  }),
  /**
   * BÜLENT KAYA — nöbetçi öğretmen (r20).
   *
   * Öğrenci kalıbıyla üretilmez: öğretmen odasında kalır, gündüz koridorda nöbet
   * tutar, etütte gözetmenlik yapar. Görev/diyalog tonu öğrencilerden farklıdır.
   */
  {
    id: 'bulent-kaya',
    name: 'Bülent Kaya',
    role: 'Nöbetçi Öğretmen',
    tag: 'HOCA',
    teacher: true,
    height: 1.84,
    girth: 1.0,
    colors: {
      skin: 'skin',
      hair: 'hair',
      shirt: 'shirt',
      trousers: 'black',
      shoes: 'shoes',
      apron: 'uniformAlt'
    },
    face: { brow: 1.2, smile: 0.15, eye: 1.0 },
    hairStyle: 'short',
    floorId: 'level-1',
    homeRoomId: 'l1-teacher',
    speed: 0.9,
    stations: {
      _default: { roomId: 'l1-teacher', x: 1.8, z: 2.2, rotY: -Math.PI / 2, label: 'öğretmen odasında' },
      morning: { roomId: 'level-1-corridor', x: 0, z: -2.4, rotY: Math.PI, label: 'koridorda nöbette' },
      breakfast: { roomId: 'level-1-corridor', x: 0, z: 6.0, rotY: 0, label: 'kahvaltıya inerken' },
      school: { roomId: 'l1-teacher', x: 1.8, z: 2.2, rotY: -Math.PI / 2, label: 'öğretmen odasında' },
      free: { roomId: 'level-1-corridor', x: 0, z: 4.0, rotY: 0, label: 'koridorda nöbette' },
      'study-1': { roomId: 'l1-study', x: 2.0, z: -3.0, rotY: 0, label: 'etütte gözetmen' },
      break: { roomId: 'l1-teacher', x: 1.8, z: 2.2, rotY: -Math.PI / 2, label: 'öğretmen odasında' },
      'study-2': { roomId: 'l1-study', x: 2.0, z: -3.0, rotY: 0, label: 'etütte gözetmen' },
      evening: { roomId: 'l1-teacher', x: 1.8, z: 2.2, rotY: -Math.PI / 2, label: 'öğretmen odasında' },
      'lights-out': { roomId: 'l1-teacher', x: 1.8, z: 2.2, rotY: -Math.PI / 2, label: 'öğretmen odasında' }
    }
  },
  /**
   * SİNEM KURUTMAN — 12-A öğrencisi, yurt gazetesi/nöbet çizelgesi işleri (r20).
   * 2. katta kalır; görev ve hikâye bağlantısı `docs/hikaye-tasarimi.md`'de.
   */
  {
    id: 'sinem-kurutman',
    name: 'Sinem Kurutman',
    role: '12-A Öğrencisi',
    tag: 'ÖĞRENCİ',
    height: 1.7,
    girth: 0.88,
    colors: {
      skin: 'skinPale',
      hair: 'hairWarm',
      shirt: 'fabricBlue',
      trousers: 'black',
      shoes: 'shoes',
      apron: 'paper'
    },
    face: { brow: 0.9, smile: 0.55, eye: 1.1 },
    hairStyle: 'ponytail',
    floorId: 'level-2',
    homeRoomId: 'l2-g12',
    speed: 1.1,
    stations: {
      _default: { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da masasında' },
      morning: { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da' },
      breakfast: { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da' },
      school: { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da' },
      free: { roomId: 'l2-study', x: -4.4, z: -2.9, rotY: Math.PI, label: 'etüt salonunda' },
      'study-1': { roomId: 'l2-study', x: -4.4, z: -2.9, rotY: Math.PI, label: 'etütte' },
      break: { roomId: 'l2-study', x: -3.5, z: -0.9, rotY: 0, label: 'etüt kapısında' },
      'study-2': { roomId: 'l2-study', x: -4.4, z: -2.9, rotY: Math.PI, label: 'etütte' },
      evening: { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da' },
      'lights-out': { roomId: 'l2-g12', x: 2.0, z: 3.0, rotY: -Math.PI / 2, label: '12-A’da' }
    }
  }
]);

export const NPC_IDS = Object.freeze(NPC_DEFINITIONS.map((npc) => npc.id));

export function npcById(id) {
  return NPC_DEFINITIONS.find((npc) => npc.id === id) || null;
}

/** Program penceresine göre durak seçimi (özel → _default). */
export function stationFor(npc, phaseId) {
  return npc.stations[phaseId] || npc.stations._default;
}

/**
 * DİYALOG AĞACI.
 * Her düğüm: `text` (fonksiyon veya metin), `choices` [{ text, next, effect }].
 * `next: null` → diyalog kapanır. Metinler saate göre değişebilir.
 */
export const DIALOGUES = Object.freeze({
  sefa: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'break') return 'Teneffüs! Simit sıcak, çay demli. Ne alalım?';
        if (phase === 'evening') return 'Etüt bitti, kantin açık. Bir şeyler ister misin?';
        return 'Hoş geldin. Kantin açık ama etüt saati, acele et.';
      },
      choices: [
        { text: 'Bir simit + çay', next: 'satis', effect: 'buy' },
        { text: 'Bugün etüt nasıl geçiyor?', next: 'durum' },
        { text: 'Sonra uğrarım', next: null }
      ]
    },
    satis: {
      text: () => 'Simit 5 lira, çay 4 lira. Toplam 9 lira — afiyet olsun kardeşim.',
      choices: [
        { text: 'Etütte görüşürüz', next: null },
        { text: 'Semih nerede?', next: 'semih' }
      ]
    },
    durum: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'study-1' || phase === 'study-2') {
          return 'Etüt var, kimse inmiyor. Ben de tezgâhı topluyorum. 20:15 teneffüsünde kalabalık olur.';
        }
        if (phase === 'break') return 'On beş dakika teneffüs — çay yetiştirmeye çalışıyorum.';
        return 'Etüt 19:00’da başlar, 20:15’te on beş dakika teneffüs, sonra 21:30’a kadar ikinci etüt.';
      },
      choices: [
        { text: 'Sağ ol Sefa', next: null },
        { text: 'Bir simit + çay', next: 'satis', effect: 'buy' }
      ]
    },
    semih: {
      text: () => 'Etüt salonunda, 2. katta. Bu saatte masasında olur; yoksa hole bak.',
      choices: [{ text: 'Teşekkürler', next: null }]
    }
  },

  semih: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'study-1') return 'Birinci etüt başladı. Sessizlik lütfen — 20:00’de bitiyor.';
        if (phase === 'break') return 'Teneffüs 20:15’e kadar. Çayını al, 20:15’te ikinci etüt başlıyor.';
        if (phase === 'study-2') return 'İkinci etüt 21:30’a kadar sürecek. Eksik konun var mı?';
        if (phase === 'morning') return 'Sabah yoklaması bende. Kahvaltıya yetiş.';
        return 'Etüt 19:00’da başlıyor. Masalar hazır, defterini getir.';
      },
      choices: [
        { text: 'Etüt programı nedir?', next: 'program' },
        { text: 'Yoklama alıyor musun?', next: 'yoklama' },
        { text: 'Görüşürüz', next: null }
      ]
    },
    program: {
      text: () => 'Birinci etüt 19:00–20:00, teneffüs 20:00–20:15, ikinci etüt 20:15–21:30. 21:30’da ışıklar.',
      choices: [
        { text: 'Kimler katılıyor?', next: 'katilim' },
        { text: 'Anladım', next: null }
      ]
    },
    katilim: {
      text: () => 'Bütün katlar iniyor. Kemal genelde geç kalıyor; onu görürsen haber ver.',
      choices: [{ text: 'Tamam', next: null }]
    },
    yoklama: {
      text: () => 'Evet, etüt başında yoklama alıyorum. Katılmayanı müdür yardımcısına bildiriyorum.',
      choices: [{ text: 'Anlaşıldı', next: null }]
    }
  },

  kemal: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'study-1' || phase === 'study-2') return 'Off, etütteyim. Matematik bitmiyor ki… Sen de mi etütçüsün?';
        if (phase === 'break') return 'Teneffüs! Hemen aşağı kantinci Sefa’ya koşuyorum, simit alır mısın?';
        if (phase === 'evening') return 'Odamda müzik dinliyorum. Yarın sınav var, biliyorum…';
        return 'Boş boş koridorda dolanıyorum. Etüt 19:00’da başlıyor, değil mi?';
      },
      choices: [
        { text: 'Etüde gidiyor musun?', next: 'etut' },
        { text: 'Kantinci nerede?', next: 'kantin' },
        { text: 'Kolay gelsin', next: null }
      ]
    },
    etut: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'break') return 'Teneffüs bitmeden gireceğim. Semih başkan yoklama alıyor, yakalanmayayım.';
        if (phase === 'study-1' || phase === 'study-2') return 'Girdim işte, masadayım. Ama karnım aç…';
        return 'Gideceğim ama önce odadan defteri almam lazım.';
      },
      choices: [
        { text: 'Semih başkana söyleme', next: null },
        { text: 'Hadi, birlikte gidelim', next: null }
      ]
    },
    kantin: {
      text: () => 'Kantin girişte, yemekhanenin içinde. Sefa tezgâhın arkasında durur; teneffüste kalabalık olur.',
      choices: [{ text: 'Sağ ol', next: null }]
    }
  },

  // ---------------------------------------------------- r20: 102 (oyuncu odası)
  ali: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Işıklar kapandı ama ben hâlâ ders çalışıyorum. Telefonu kapat, uyuyalım.';
        if (phase === 'morning') return 'Günaydın. Lavaboyu sen mi tutuyorsun, ben mi gideyim?';
        if (phase === 'evening') return 'Bugün matematikten 40 soru çözdüm, 12’si yanlış. Sen kaç soru çözdün?';
        return 'Oda 102’nin düzeni benden sorulur: yatağın altı, dolabın üstü, her şey yerli yerinde.';
      },
      choices: [
        { text: 'Oda kuralları neler?', next: 'kurallar' },
        { text: 'Çalışma programını gördüm mü?', next: 'program' },
        { text: 'Hasan nerede?', next: 'hasan' },
        { text: 'Sonra konuşuruz', next: null }
      ]
    },
    kurallar: {
      text: () => 'Bir: gece 23:30’da ışık kapanır, tartışma yok. İki: çöpü nöbet sırasına göre atıyoruz. Üç: kimsenin yatağına oturulmaz.',
      choices: [
        { text: 'Nöbet sırası kimde?', next: 'nobet' },
        { text: 'Adil kurallar', next: null }
      ]
    },
    nobet: {
      text: () => 'Bu hafta bende. Ama kantinden simit alırsan pazartesi senin yerine ben atarım — anlaştık mı?',
      choices: [{ text: 'Anlaştık', next: null }]
    },
    program: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'study-1' || phase === 'study-2') return 'Etütteyim: 19:00–20:00 birinci, 20:15–21:30 ikinci. Orada konuşmak yasak, biliyorsun.';
        return 'Ders 08:30’da başlıyor. Etüt 19:00 ve 20:15. Arada teneffüste koridorda olurum.';
      },
      choices: [{ text: 'Not aldım', next: null }]
    },
    hasan: {
      text: () => 'Hasan mı? Ya yatağında uyuyordur ya da koridorda volta atıyordur. Yürümeyi sever, oturmaz.',
      choices: [{ text: 'Sağ ol', next: null }]
    }
  },

  hasan: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'morning') return 'Sabah sabah koridor boş. Ben yürüyorum, sen de yürü.';
        if (phase === 'break') return 'On beş dakika. On beş dakikada koridoru iki kere tavaf edebiliyorum.';
        if (phase === 'evening') return 'Oturmak insanı yoruyor. Kalk, birlikte bir tur atalım.';
        return 'Ben Hasan. 102’de kalıyorum. Fazla konuşmam, çok yürürüm.';
      },
      choices: [
        { text: 'Neden hep ayaktasın?', next: 'yuruyus' },
        { text: 'Koridorda ne var?', next: 'koridor' },
        { text: 'Görüşürüz Hasan', next: null }
      ]
    },
    yuruyus: {
      text: () => 'Çünkü ders 8 saat, etüt 3 saat. Günde 11 saat oturuyorum. Kalan 13 saatte ayakta durmak benim hakkım.',
      choices: [
        { text: 'Kaç adım atıyorsun?', next: 'adim' },
        { text: 'Mantıklı', next: null }
      ]
    },
    adim: {
      text: () => 'Dün 14 bin. Rekor 21 bin — nöbetteydim, kimse yerime oturtamadı.',
      choices: [{ text: 'Vay be', next: null }]
    },
    koridor: {
      text: () => 'Koridorun sonunda merdiven var. Sahanlık boş, kimse oturmuyor. Ben orada durur, aşağı inenleri sayarım.',
      choices: [{ text: 'Sen saymaya devam et', next: null }]
    }
  },

  // ---------------------------------------------------- 103
  'muhammet-talha': {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Herkes uyudu, ben hâlâ kelime listesi okuyorum. Yarın sınav var.';
        if (phase === 'free') return 'Serbest saat! Sefa kantinde, oraya gidiyorum. Geliyor musun?';
        return '103’te kalıyorum. Sefa’nın yanında, Kemal’in üst ranzasında.';
      },
      choices: [
        { text: '103’te kimler var?', next: 'oda' },
        { text: 'Sefa nasıl biri?', next: 'sefa' },
        { text: 'Kolay gelsin', next: null }
      ]
    },
    oda: {
      text: () => 'Ben, Sefa, Kemal, bir de Semih. Semih etüt başkanı, sabah erken kalkar. Kemal geç yatar. Ben ortadayım, herkesin sesini duyuyorum.',
      choices: [
        { text: 'Gürültü çok mu?', next: 'gurultu' },
        { text: 'Anladım', next: null }
      ]
    },
    gurultu: {
      text: () => 'Kemal horluyor, Sefa sayı sayarak uyuyor, Semih “sessizlik” diye bağırıyor. Ben kulak tıkacı aldım. Hayatımın en iyi 20 lirası.',
      choices: [{ text: 'Gülmemek elde değil', next: null }]
    },
    sefa: {
      text: () => 'Sefa kantinci ama aslında tüccar. Fiyatı sabit der, sonra pazarlık yapar. Ona güven ama hesabını kontrol et.',
      choices: [{ text: 'Not aldım', next: null }]
    }
  },

  // ---------------------------------------------------- 101
  omer: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'morning') return '101’in kapısı hep açık. Sabah erken kalkan benim, sıcak su da benim.';
        if (phase === 'study-1' || phase === 'study-2') return 'Etütteyim ama aklım koridorda. Çıkınca konuşalım.';
        return '101’in en uzunu benim. Dolabın üst rafı bana ait, kimse uzanamıyor zaten.';
      },
      choices: [
        { text: '101’de kaç kişisiniz?', next: 'oda' },
        { text: 'Sıcak su ne zaman var?', next: 'su' },
        { text: 'Sonra', next: null }
      ]
    },
    oda: {
      text: () => 'Dört kişiyiz: ben, Bayram, Süleyman, Mahir. Bayram erken yatar, Süleyman horlar, Mahir gece müzik dinler.',
      choices: [{ text: 'Kalabalık', next: null }]
    },
    su: {
      text: () => 'Sabah 06:30–07:30 arası sıcak. Sonra ılık. Akşam 21:00’den sonra yine sıcak, ama sıra olur.',
      choices: [{ text: 'Erken kalkacağım', next: null }]
    }
  },

  bayram: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Ben uyuyorum, kapıyı yavaş kapat. Yarın erken kalkacağım.';
        if (phase === 'breakfast') return 'Kahvaltıya geç kalırsan yumurta kalmaz. Ben hep ilk gidenim.';
        return 'Bayram benim. 101’de kalıyorum, sabahçıyım.';
      },
      choices: [
        { text: 'Neden hep erken yatıyorsun?', next: 'uyku' },
        { text: 'Kahvaltıda ne var?', next: 'kahvalti' },
        { text: 'İyi geceler', next: null }
      ]
    },
    uyku: {
      text: () => 'Çünkü günde 7 saat uyumazsam ders dinleyemiyorum. 22:00’de yatarım, 6’da kalkarım. Vücut saati diyorlar.',
      choices: [{ text: 'Saygı duyarım', next: null }]
    },
    kahvalti: {
      text: () => 'Yumurta, peynir, zeytin, ekmek. Süt biterse Sefa’dan alırsın ama kantin 08:00’de açılıyor, geç kalma.',
      choices: [{ text: 'Sağ ol', next: null }]
    }
  },

  suleyman: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'evening') return 'Akşam yemeğinden sonra çay içmeden uyuyamam. Sefa’da var mı, biliyor musun?';
        return 'Süleyman. 101’de kalıyorum. Benim ranza üst, düşmemek için kenara yastık koyuyorum.';
      },
      choices: [
        { text: 'Ranzadan düştün mü?', next: 'ranza' },
        { text: 'Çay nerede?', next: 'cay' },
        { text: 'Görüşürüz', next: null }
      ]
    },
    ranza: {
      text: () => 'Bir kere. Gece su içmeye kalktım, ayağım boşluğa gitti. O günden beri yastıkla bariyer kuruyorum.',
      choices: [{ text: 'Geçmiş olsun', next: null }]
    },
    cay: {
      text: () => 'Kantinde 4 lira. Kendi bardağımı götürürsem 3 lira — Sefa “bardak masrafı” diyor, ben “pazarlık” diyorum.',
      choices: [{ text: 'İyi pazarlık', next: null }]
    }
  },

  mahir: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Kulaklığım var, kimseyi rahatsız etmiyorum. Söz, 5 dakikaya kapatıyorum.';
        if (phase === 'free') return 'Serbest saatte müzik açıyorum. İstersen gel, ama sesi fazla açmam.';
        return 'Mahir. 101’deyim. Müzikle uğraşıyorum, yurt koridorunda akustiği en iyi yer merdiven sahanlığı.';
      },
      choices: [
        { text: 'Ne tür müzik?', next: 'muzik' },
        { text: 'Sahanlıkta neden?', next: 'sahanlik' },
        { text: 'Sonra dinlerim', next: null }
      ]
    },
    muzik: {
      text: () => 'Eski Türk rock’ı ağırlıklı, biraz da caz. Gitarı öğretmen odasının yanındaki dolapta tutuyorum, Bülent hoca izin verdi.',
      choices: [{ text: 'Bülent hoca izin verdi mi?', next: 'bulent' }]
    },
    sahanlik: {
      text: () => 'Merdivenin çıkışında sahanlık var ya — duvarlar boş, yankı güzel. Kimse geçmez, ben de orada çalarım.',
      choices: [{ text: 'Mantıklı', next: null }]
    },
    bulent: {
      text: () => 'Şartı var: 22:00’den sonra çalmak yok, sınav haftası hiç yok. Kurallara uyuyorum, o da bana göz yumuyor.',
      choices: [{ text: 'Adil bir hoca', next: null }]
    }
  },

  // ---------------------------------------------------- 106
  dogukan: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'morning') return '106’da sabah koşusu yapan tek kişi benim. Merdivenlerden aşağı yukarı 10 tur.';
        return 'Doğukan. 106’dayım. Bu odanın penceresi koridora bakıyor, manzara yok ama hava var.';
      },
      choices: [
        { text: 'Merdivenlerde koşmak tehlikeli değil mi?', next: 'kosu' },
        { text: '106’da kimler var?', next: 'oda' },
        { text: 'Kolay gelsin', next: null }
      ]
    },
    kosu: {
      text: () => 'Bülent hoca kızdı bir kere: “Sahanlıkta koşan öğrenci, koridorda uçan öğrenci olur” dedi. Artık yavaş iniyorum.',
      choices: [{ text: 'Haklı adam', next: null }]
    },
    oda: {
      text: () => 'Ben, Zekeriya, Efe, Rıfat. Zekeriya en sessizi, Efe en gürültücüsü, Rıfat da ikisinin arasında hakem.',
      choices: [{ text: 'İyi denge', next: null }]
    }
  },

  zekeriya: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Ben zaten yatıyordum. Işık kapanınca kitap okumak yasak, biliyorum.';
        return 'Zekeriya. 106’da kalıyorum. Fazla konuşmam, çok okurum.';
      },
      choices: [
        { text: 'Ne okuyorsun?', next: 'kitap' },
        { text: '106’nın en sessizi misin?', next: 'sessiz' },
        { text: 'Rahatsız etmeyeyim', next: null }
      ]
    },
    kitap: {
      text: () => 'Şu ara deneme kitapları. Roman okuyunca “etütte değil” diyorlar, o yüzden romanı gece yatağın altında saklıyorum.',
      choices: [{ text: 'Gizli roman', next: null }]
    },
    sessiz: {
      text: () => 'Efe konuşunca ben susarım. Bu bir anlaşma. O anlatır, ben dinlerim, Rıfat ikimize de hak verir.',
      choices: [{ text: 'İyi anlaşma', next: null }]
    }
  },

  efe: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'break') return 'Teneffüs 15 dakika, benim anlatacak 3 olayım var. Sıkıştırıyorum.';
        if (phase === 'study-1' || phase === 'study-2') return 'Etütteyim, konuşamam. Ama anlatacaklarım var, sonra buluşalım.';
        return 'Efe. 106’dayım. Yurdun en iyi hikâye anlatıcısıyım — abartmıyorum, sadece süslüyorum.';
      },
      choices: [
        { text: 'Bir hikâye anlat', next: 'hikaye' },
        { text: 'Abartıyor musun?', next: 'abarti' },
        { text: 'Başka zaman', next: null }
      ]
    },
    hikaye: {
      text: () => 'Dün gece koridorda bir ses duydum: tak, tak, tak. Kimse yok. Meğer Zekeriya’nın ranzası gıcırdıyormuş. Ama ilk 10 saniye korkunçtu.',
      choices: [
        { text: 'Sonrası?', next: 'devam' },
        { text: 'Klasik yurt', next: null }
      ]
    },
    devam: {
      text: () => 'Sonrası şu: ben koridorda beklerken Bülent hoca çıktı, “ne arıyorsun” dedi. “Ses” dedim. “Ses değil, ranza” dedi ve beni yatağa yolladı.',
      choices: [{ text: 'Gülünç', next: null }]
    },
    abarti: {
      text: () => 'Ben abartmam, sadece olayları hak ettiği büyüklükte anlatırım. Aradaki fark önemli.',
      choices: [{ text: 'Tabii', next: null }]
    }
  },

  rifat: {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'evening') return 'Akşam serbest saatinde 106’da tavla oynuyoruz. Ortak olmak ister misin?';
        return 'Rıfat. 106’da kalıyorum. Odanın hakemi benim diyebilirim.';
      },
      choices: [
        { text: 'Neyin hakemisin?', next: 'hakem' },
        { text: 'Tavla oynar mısın?', next: 'tavla' },
        { text: 'Sonra', next: null }
      ]
    },
    hakem: {
      text: () => 'Efe ile Zekeriya arasında. Efe “konuşalım” diyor, Zekeriya “sus” diyor. Ben ortayı buluyorum: 10 dakika konuşma, sonra sessizlik.',
      choices: [{ text: 'Adil', next: null }]
    },
    tavla: {
      text: () => 'Oynarım ama zar hilem yok, sadece şansım iyi. Kaybedersem bir sonraki teneffüste rövanş isterim, o kadar.',
      choices: [{ text: 'Anlaştık', next: null }]
    }
  },

  // ---------------------------------------------------- öğretmen
  'bulent-kaya': {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'lights-out') return 'Işıklar kapandı, koridor boş olmalı. Yatağa. Yarın erken kalkacağız.';
        if (phase === 'morning') return 'Günaydın. Nöbetçi öğretmenim: Bülent Kaya. Koridorda olacağım, bir sorun olursa çağır.';
        if (phase === 'study-1' || phase === 'study-2') return 'Etüt saatinde koridorda dolaşmak yok. Masana dön, ben de geliyorum.';
        if (phase === 'free') return 'Serbest saat. Merdivenlerde koşmak yasak, sahanlıkta oturmak serbest — ama gürültü yapmak yasak.';
        return 'Bülent Kaya. Bu katta nöbetçiyim. Bir derdin varsa söyle, çözmeye çalışırım.';
      },
      choices: [
        { text: 'Nöbet göreviniz nedir?', next: 'nobet' },
        { text: 'Bir sorunum var', next: 'sorun' },
        { text: 'Etüt kuralları neler?', next: 'etut' },
        { text: 'İyi günler hocam', next: null }
      ]
    },
    nobet: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'study-1' || phase === 'study-2') return 'Şu an etüt gözetmeniyim: yoklama, sessizlik, eksik defter kontrolü. Üçü de bende.';
        return 'Gündüz koridorda nöbet, akşam etüt gözetmenliği, gece ışıklar söndükten sonra kat kontrolü. Kayıt defterine her turu yazıyorum.';
      },
      choices: [
        { text: 'Kayıt defteri ne işe yarıyor?', next: 'defter' },
        { text: 'Anlaşıldı hocam', next: null }
      ]
    },
    defter: {
      text: () => 'Kim ne zaman girdi çıktı, kim geç kaldı, hangi odada sorun var — hepsi burada. Bir gün bu defter birine lazım olacak, inan bana.',
      choices: [{ text: 'Merak ettim', next: null }]
    },
    sorun: {
      text: () => 'Anlat. Ama önce şunu bil: ben ceza veren değil, çözen tarafım. Odada mı sorun var, kantinde mi, yoksa merdivende mi?',
      choices: [
        { text: 'Odada sorun var', next: 'odaSorunu' },
        { text: 'Şimdilik yok', next: null }
      ]
    },
    odaSorunu: {
      text: () => 'Oda sorunları iki türlü çözülür: konuşarak ya da nöbet çizelgesini değiştirerek. Önce konuşmayı denerim, olmazsa çizelgeye bakarım.',
      choices: [{ text: 'Peki hocam', next: null }]
    },
    etut: {
      text: () => 'Etüt 19:00–20:00 ve 20:15–21:30. Arada 15 dakika teneffüs. Telefon sessizde, masada sadece ders malzemesi. Bu kadar basit.',
      choices: [{ text: 'Net kurallar', next: null }]
    }
  },

  // ---------------------------------------------------- 2. kat / 12-A
  'sinem-kurutman': {
    start: {
      text: ({ clock }) => {
        const phase = windowAt(clock).id;
        if (phase === 'morning') return 'Günaydın. Yurt gazetesinin son sayısı masamda — imla hatalarını arıyorum, yardım eder misin?';
        if (phase === 'study-1' || phase === 'study-2') return 'Etütteyim. Gazete işini teneffüse bıraktım, yoksa Bülent hoca kızıyor.';
        if (phase === 'evening') return 'Akşam serbest: gazete sayfasını bitirmem lazım. Bir köşe yazısı yazmak ister misin?';
        return 'Sinem Kurutman, 12-A. Yurt gazetesini çıkarıyorum ve nöbet çizelgesini tutuyorum.';
      },
      choices: [
        { text: 'Yurt gazetesi mi?', next: 'gazete' },
        { text: 'Nöbet çizelgesi nasıl işliyor?', next: 'cizelge' },
        { text: 'Bir konuda yardım lazım', next: 'yardim' },
        { text: 'Sonra konuşuruz', next: null }
      ]
    },
    gazete: {
      text: () => 'Ayda iki sayı. Haber, röportaj, bir de “koridor dedikodusu” köşesi — isim vermeden yazıyorum, herkes kimin kim olduğunu biliyor.',
      choices: [
        { text: 'Dedikodu köşesi mi?', next: 'dedikodu' },
        { text: 'Güzel iş', next: null }
      ]
    },
    dedikodu: {
      text: () => 'Bu ayın konusu: 103’te gece 23:30’dan sonra fısıltı sesleri. Semih “ben değilim” diyor, Kemal gülüyor. Bakalım kim çıkacak.',
      choices: [{ text: 'Takip edeceğim', next: null }]
    },
    cizelge: {
      text: () => 'Her oda sırayla koridor nöbeti tutar. Çizelge öğretmen odasının panosunda. Bülent hoca onaylamadan değişmiyor.',
      choices: [
        { text: '102 ne zaman?', next: 'oda102' },
        { text: 'Anladım', next: null }
      ]
    },
    oda102: {
      text: () => '102 bu hafta çarşamba. Ali nöbeti üstlenmiş, Hasan’a “koridorda yürüme” demiş — Hasan için imkânsız bir istek.',
      choices: [{ text: 'Kesinlikle', next: null }]
    },
    yardim: {
      text: () => 'Yardım ederim ama karşılıksız değil: bana bir haber lazım, sen de kaynak olursun. Kaynak olmak, yurtta en değerli şeydir.',
      choices: [
        { text: 'Ne haberi?', next: 'haber' },
        { text: 'Şimdilik olmasın', next: null }
      ]
    },
    haber: {
      text: () => 'Merdiven sahanlığında gece olanlar. Kim iniyor, kim çıkıyor, neden? Cevabı bulursan gazeteye manşet olur.',
      choices: [{ text: 'Bakacağım', next: null }]
    }
  }
});


/** Diyalog düğümünü çözer (metin fonksiyonsa saat ile çağırır). */
export function resolveDialogueNode(npcId, nodeId, context = { clock: 0 }) {
  const tree = DIALOGUES[npcId];
  if (!tree) return null;
  const node = tree[nodeId || 'start'];
  if (!node) return null;
  const safeContext = { clock: 0, ...context };
  const text = typeof node.text === 'function' ? node.text(safeContext) : node.text;
  return {
    id: nodeId || 'start',
    speaker: npcById(npcId)?.name || npcId,
    text,
    choices: (node.choices || []).map((choice, index) => ({
      index,
      key: String(index + 1),
      text: choice.text,
      next: choice.next ?? null,
      effect: choice.effect || null
    }))
  };
}

/** Saat metni ile birlikte NPC durum etiketi (HUD/prompt için). */
export function describeNpc(npc, clockMinutes) {
  const station = stationFor(npc, windowAt(clockMinutes).id);
  return {
    id: npc.id,
    name: npc.name,
    role: npc.role,
    tag: npc.tag,
    place: station.label,
    clock: formatClock(clockMinutes)
  };
}
