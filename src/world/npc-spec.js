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
    homeRoomId: 'g-dining',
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
    homeRoomId: 'l1-study',
    speed: 1.0,
    stations: {
      // Etüt salonu 1. katta, merdivenin karşısında (kullanıcı tarifi).
      _default: { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      'study-1': { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      break: { roomId: 'l1-study', x: 2.2, z: -3.0, rotY: 0, label: 'kapının yanında' },
      'study-2': { roomId: 'l1-study', x: 4.2, z: -1.6, rotY: Math.PI / 2, label: 'etüt masasında' },
      morning: { roomId: 'l1-stair-head', x: 2.0, z: -8.6, rotY: Math.PI, label: 'merdiven sahanlığında' },
      'lights-out': { roomId: 'l1-room-106', x: 2.4, z: 8.3, rotY: Math.PI / 2, label: 'odasında' }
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
    homeRoomId: 'l1-room-101',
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
