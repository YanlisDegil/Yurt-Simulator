/**
 * BİNA VERİ MODELİ — tek doğruluk kaynağı.
 *
 * Her kat "hücre" (cell) dikdörtgenlerinden oluşur. Hücreler katın taban alanını
 * boşluksuz ve çakışmasız döşer. Duvarlar hücre sınırlarından otomatik üretilir;
 * kapı ve pencere açıklıkları aynı sınır verisinden türetilir. Böylece görsel mesh,
 * collider ve HUD alanı aynı kaynaktan gelir (YS-04-03 / YS-04-05).
 *
 * ÖLÇÜ DURUMU
 * - Kat yüksekliği, koridor genişliği, kapı/pencere ölçüleri: BLOKOUT VARSAYIMI.
 * - Dolaşım omurgası (uzun dar giriş koridoru, sağda yemekhane, solda servis/ıslak
 *   hacim, kuzeyde merdiven çekirdeği): kullanıcı tarifine dayanır.
 * - Müdür/personel odalarının ve bodrum işlevlerinin KESİN konumu doğrulanmadı;
 *   ilgili odalar `provisional: true` ile işaretlidir.
 *
 * Koordinatlar: metre, Y yukarı, +X doğu, +Z güney.
 */

import { BUILDING } from '../config.js';
import { FLOOR_CONTRACT, FLOOR_ORDER, floorOptions } from './floors.js';

const HALF_CORRIDOR = BUILDING.corridorWidth / 2; // 1.15
const X_WEST = -7.4;
const X_EAST = 7.4;
const Z_SOUTH = 14.0;
const Z_HALL_SOUTH = -5.8; // koridorun kuzeye bakan ucu / hol başlangıcı
const Z_HALL_NORTH = -9.2; // holün kuzey duvarı / merdiven boşluklarının güneyi
const Z_NORTH = -14.0; // kuzey cephe
const X_NORTH_BLOCK = 5.0; // kuzey blok yarım genişliği

// ZEMİN KAT GİRİŞİ (kullanıcı tarifi): dış basamaklar → sahanlık → dış kapı →
// yaklaşık 1 m'lik ince giriş holü → ikinci kapı → ana koridor.
const Z_VESTIBULE = Z_SOUTH + 1.4; // giriş holünün güney (dış) duvarı
const ENTRY_STEP_RISE = 0.14;

export const ENTRY = Object.freeze({
  vestibule: Object.freeze({ minX: -HALF_CORRIDOR, maxX: HALF_CORRIDOR, minZ: Z_SOUTH, maxZ: Z_VESTIBULE }),
  landing: Object.freeze({ minX: -1.75, maxX: 1.75, minZ: Z_VESTIBULE, maxZ: Z_VESTIBULE + 0.9, y: 0 }),
  steps: Object.freeze([
    Object.freeze({ minZ: Z_VESTIBULE + 0.9, maxZ: Z_VESTIBULE + 1.2, y: -ENTRY_STEP_RISE }),
    Object.freeze({ minZ: Z_VESTIBULE + 1.2, maxZ: Z_VESTIBULE + 1.5, y: -ENTRY_STEP_RISE * 2 })
  ]),
  yard: Object.freeze({
    minX: -9,
    maxX: 9,
    minZ: Z_VESTIBULE + 1.5,
    maxZ: Z_VESTIBULE + 6.4,
    y: -ENTRY_STEP_RISE * 3
  })
});

export const SITE = Object.freeze({
  xMin: X_WEST,
  xMax: X_EAST,
  zMin: Z_NORTH,
  zMax: Z_VESTIBULE,
  buildingZMax: Z_SOUTH,
  southBlockZ: Z_HALL_NORTH,
  northBlockHalfWidth: X_NORTH_BLOCK,
  corridorHalfWidth: HALF_CORRIDOR,
  entry: ENTRY
});

export const WELLS = Object.freeze({
  main: Object.freeze({ x1: 0, z1: Z_NORTH, x2: X_NORTH_BLOCK, z2: Z_HALL_NORTH }),
  basement: Object.freeze({ x1: -X_NORTH_BLOCK, z1: Z_NORTH, x2: 0, z2: Z_HALL_NORTH })
});

const cell = (id, x1, z1, x2, z2, roomId, kind = 'room') => ({
  id,
  rect: { minX: x1, minZ: z1, maxX: x2, maxZ: z2 },
  roomId,
  kind
});

const room = (id, floorId, name, cellId, options = {}) => ({
  id,
  floorId,
  name,
  cells: [cellId],
  kind: options.kind || 'room',
  detail: options.detail || '',
  provisional: Boolean(options.provisional),
  label: options.label || null
});

/** Bir z aralığını eşit dilimlere böler; sınırlar aynen korunur. */
function splitRange(min, max, count) {
  const step = (max - min) / count;
  const out = [];
  for (let i = 0; i < count; i += 1) out.push([min + step * i, min + step * (i + 1)]);
  return out;
}

function centerAt(span, at) {
  return span[0] + (span[1] - span[0]) * at;
}

// ---------------------------------------------------------------------------
// GİRİŞ KATI
// ---------------------------------------------------------------------------

// Kullanıcı tarifi (ZEMİN KAT, koridorun SOLU — girişten merdivene doğru):
// 1. Müdür odası, 2. Personel odası, 3. Tuvalet + lavabo (TEK alan, tek kapı).
// KULLANICI DÜZELTMESİ (görev 8): "ayrı lavabo odası kaldırılacak; lavabo ve
// tuvalet aynı alanda olacak." Bu yüzden eski 'g-wash' hücresi kaldırıldı ve
// ıslak hacim z −5.8…5.8 aralığını tek parça kaplıyor. Blok merdivene en
// yakın (kuzey) uçtadır; üst katların ıslak hacimleriyle aynı dikey hatta.
const groundLeft = [
  { id: 'g-wc', z: [Z_HALL_SOUTH, 5.8], room: 'g-wc' },
  { id: 'g-staff', z: [5.8, 9.6], room: 'g-staff' },
  { id: 'g-director', z: [9.6, Z_SOUTH], room: 'g-director' }
];

const GROUND = {
  id: 'ground',
  label: FLOOR_CONTRACT.ground.label,
  shortLabel: FLOOR_CONTRACT.ground.shortLabel,
  elevation: FLOOR_CONTRACT.ground.elevation,
  height: BUILDING.floorHeight,
  description: 'Giriş koridoru, yemekhane, ıslak hacim ve yönetim alanları',
  cells: [
    cell('g-vestibule', -HALF_CORRIDOR, Z_SOUTH, HALF_CORRIDOR, Z_VESTIBULE, 'g-vestibule', 'corridor'),
    cell('g-corridor', -HALF_CORRIDOR, Z_HALL_SOUTH, HALF_CORRIDOR, Z_SOUTH, 'g-corridor', 'corridor'),
    cell('g-dining', HALF_CORRIDOR, Z_HALL_SOUTH, X_EAST, Z_SOUTH, 'g-dining', 'room'),
    cell('g-hall', X_WEST, Z_HALL_NORTH, X_EAST, Z_HALL_SOUTH, 'g-hall', 'hall'),
    ...groundLeft.map((entry) => cell(entry.id, X_WEST, entry.z[0], -HALF_CORRIDOR, entry.z[1], entry.room)),
    cell('g-stair-main', WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, 'g-stair-main', 'stair'),
    cell('g-stair-base', WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, 'g-stair-base', 'stair')
  ],
  rooms: [
    room('g-vestibule', 'ground', 'Giriş Holü', 'g-vestibule', {
      kind: 'corridor',
      detail: 'Dış kapı ile ikinci kapı arasındaki ince giriş bölümü'
    }),
    room('g-corridor', 'ground', 'Giriş Koridoru', 'g-corridor', {
      kind: 'corridor',
      detail: 'Uzun ve dar ana dolaşım aksı'
    }),
    room('g-dining', 'ground', 'Yemekhane', 'g-dining', {
      detail: 'Yemek ve toplu oturma alanı'
    }),
    room('g-hall', 'ground', 'Giriş Holü', 'g-hall', {
      kind: 'hall',
      detail: 'Merdivenlere ve katlara geçiş'
    }),
    room('g-wc', 'ground', 'Tuvalet ve Lavabo', 'g-wc', {
      kind: 'wet',
      detail: 'Koridorun kuzey ucunda tek kapılı ıslak hacim: tuvalet kabinleri, lavabolar ve bulaşık alanı bir arada'
    }),
    room('g-staff', 'ground', 'Personel Odası', 'g-staff', {
      detail: 'Masa, dolap, personel ekipmanı ve takım aletleri'
    }),
    room('g-director', 'ground', 'Müdür Odası', 'g-director', {
      detail: 'Koridorun girişindeki ilk oda'
    }),
    room('g-stair-main', 'ground', 'Ana Merdiven', 'g-stair-main', {
      kind: 'stair',
      detail: 'Giriş katı ↔ 1. kat'
    }),
    room('g-stair-base', 'ground', 'Bodrum Merdiveni', 'g-stair-base', {
      kind: 'stair',
      detail: 'Giriş katı ↔ bodrum'
    })
  ],
  doors: [
    {
      id: 'd-entrance',
      type: 'double',
      cell: 'g-vestibule',
      side: 'south',
      at: 0.5,
      width: BUILDING.entranceDoorWidth,
      height: 2.3,
      label: 'GİRİŞ',
      exterior: true,
      glass: true
    },
    {
      id: 'd-vestibule-inner',
      type: 'double',
      a: 'g-vestibule',
      b: 'g-corridor',
      at: 0.5,
      width: BUILDING.doubleDoorWidth,
      height: 2.2,
      label: 'İKİNCİ KAPI'
    },
    {
      id: 'd-dining',
      type: 'double',
      a: 'g-corridor',
      b: 'g-dining',
      at: 0.72,
      width: BUILDING.doubleDoorWidth,
      height: 2.2,
      label: 'YEMEKHANE'
    },
    { id: 'd-g-wc', type: 'single', a: 'g-corridor', b: 'g-wc', at: 0.42, width: 0.95, label: 'TUVALET & LAVABO', swing: 'b' },
    { id: 'd-staff', type: 'single', a: 'g-corridor', b: 'g-staff', at: 0.682, width: 0.95, label: 'PERSONEL', swing: 'b' },
    { id: 'd-director', type: 'single', a: 'g-corridor', b: 'g-director', at: 0.85, width: 0.95, label: 'MÜDÜR', swing: 'b' },
    {
      id: 'd-corridor-hall',
      type: 'double',
      a: 'g-corridor',
      b: 'g-hall',
      at: 0.5,
      width: 1.8,
      height: 2.3,
      label: 'MERDİVEN'
    },
    // KULLANICI KURALI (r20): kat bağlantılarında KAPI YOK. Merdivene giriş
    // doğrudan açık geçiştir (kanat, kasa, etiket yok) — `passages` altında.
  ],
  passages: [
    { id: 'p-g-hall-stair-main', a: 'g-hall', b: 'g-stair-main', at: 0.5, width: 1.7 },
    { id: 'p-g-hall-stair-base', a: 'g-hall', b: 'g-stair-base', at: 0.5, width: 1.7 }
  ],
  windows: [
    { id: 'w-dining-e1', cell: 'g-dining', side: 'east', at: 0.2, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-e2', cell: 'g-dining', side: 'east', at: 0.5, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-e3', cell: 'g-dining', side: 'east', at: 0.8, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-s', cell: 'g-dining', side: 'south', at: 0.72, width: 2.0, height: 1.7, sill: 0.9 },
    { id: 'w-director-s', cell: 'g-director', side: 'south', at: 0.55, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-director-w', cell: 'g-director', side: 'west', at: 0.5, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-staff-w', cell: 'g-staff', side: 'west', at: 0.5, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-wc-w1', cell: 'g-wc', side: 'west', at: 0.12, width: 1.0, height: 0.7, sill: 1.75 },
    { id: 'w-wc-w2', cell: 'g-wc', side: 'west', at: 0.3, width: 1.0, height: 0.7, sill: 1.75 },
    { id: 'w-wash-w', cell: 'g-wc', side: 'west', at: 0.8, width: 1.4, height: 1.5, sill: 0.95 },
    { id: 'w-vestibule-w', cell: 'g-vestibule', side: 'west', at: 0.5, width: 0.9, height: 1.3, sill: 1.3 },
    { id: 'w-hall-n1', cell: 'g-hall', side: 'north', at: 0.081, width: 1.4, height: 1.5, sill: 0.95 },
    { id: 'w-hall-n2', cell: 'g-hall', side: 'north', at: 0.919, width: 1.4, height: 1.5, sill: 0.95 },
    { id: 'w-stair-main-n', cell: 'g-stair-main', side: 'north', at: 0.5, width: 1.8, height: 1.6, sill: 1.4 },
    { id: 'w-stair-base-n', cell: 'g-stair-base', side: 'north', at: 0.5, width: 1.8, height: 1.6, sill: 1.4 }
  ],
  holes: [{ rect: { minX: WELLS.basement.x1, minZ: WELLS.basement.z1, maxX: WELLS.basement.x2, maxZ: -10.38 } }]
};

// ---------------------------------------------------------------------------
// ÜST KATLAR
// ---------------------------------------------------------------------------

function normalizeRoomSpec(entry, floorId, side) {
  if (typeof entry === 'string' || typeof entry === 'number') {
    const token = String(entry);
    const isLetter = /^[a-z]$/i.test(token);
    return {
      id: `${floorId}-room-${token}`,
      name: isLetter ? `Oda ${token.toUpperCase()}` : `Öğrenci Odası ${token.toUpperCase()}`,
      label: token.toUpperCase(),
      kind: 'room',
      detail: isLetter ? 'Geçici ad — oda numarası doğrulanmadı' : 'Öğrenci yatak odası',
      provisional: isLetter,
      doorLabel: token.toUpperCase(),
      doorWidth: 0.95,
      doorType: 'single'
    };
  }
  return {
    id: entry.id || `${floorId}-room-${entry.suffix}`,
    name: entry.name,
    label: entry.label ?? entry.name,
    kind: entry.kind || 'room',
    detail: entry.detail || '',
    provisional: Boolean(entry.provisional),
    doorLabel: entry.doorLabel ?? entry.label ?? '',
    doorWidth: entry.doorWidth ?? 0.95,
    doorAt: entry.doorAt,
    doorType: entry.doorType || 'single',
    // Kapı hangi hücreden açılacak? (r25: koridor kısaldığında oda, koridorun
    // sonundaki holün kapısından girilir.)
    doorFrom: entry.doorFrom || null
  };
}

function studentRoomFloor(config) {
  const {
    id,
    label,
    shortLabel,
    elevation,
    description,
    leftBands,
    rightBands,
    leftRooms,
    rightRooms,
    extraRooms = [],
    sealed = [],
    corridorEnd = Z_SOUTH,
    numberBase,
    roomCount,
    passages = []
  } = config;

  // KULLANICI KURALI (görev listesi 1): merdivenden çıkınca doğrudan uzun, dikey
  // koridora ulaşılır. Ara bir YATAY HOL/koridor bandı yoktur; koridor kuzeye,
  // merdiven boşluğunun kapısına kadar uzar. Islak hacim bloğu merdivenin sağında
  // (batı kanadında) ayrı bir hücredir ve koridordan tek kapıyla girilir.
  const corridorStartZ = Z_HALL_NORTH;

  const cells = [
    cell(`${id}-corridor`, -HALF_CORRIDOR, corridorStartZ, HALF_CORRIDOR, corridorEnd, `${id}-corridor`, 'corridor'),
    cell(`${id}-stair-main`, WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, `${id}-stair-main`, 'stair'),
    cell(`${id}-shaft`, WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, null, 'sealed')
  ];
  const rooms = [
    room(`${id}-corridor`, id, `${shortLabel}. Kat Koridoru`, `${id}-corridor`, {
      kind: 'corridor',
      detail: 'Merdiven çıkışından doğrudan başlayan uzun dikey koridor'
    }),
    room(`${id}-stair-main`, id, 'Ana Merdiven', `${id}-stair-main`, {
      kind: 'stair',
      detail: `${shortLabel}. kat merdiven çekirdeği`
    })
  ];
  const doors = passages.map((entry) => ({
    id: entry.id,
    type: 'passage',
    a: entry.a,
    b: entry.b,
    at: entry.at ?? 0.5,
    width: entry.width ?? 1.1,
    height: 2.45
  }));
  const windows = [
    ...(corridorEnd === Z_SOUTH
      ? [{ id: `w-${id}-corridor-s`, cell: `${id}-corridor`, side: 'south', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 }]
      : [])
  ];

  const addSide = (specs, bands, side) => {
    specs.forEach((entry, index) => {
      const band = bands[index];
      if (!band) return;
      const spec = normalizeRoomSpec(entry, id, side);
      const west = side === 'left';
      cells.push(
        cell(
          `c-${spec.id}`,
          west ? X_WEST : HALF_CORRIDOR,
          band[0],
          west ? -HALF_CORRIDOR : X_EAST,
          band[1],
          spec.id,
          spec.kind
        )
      );
      rooms.push(room(spec.id, id, spec.name, `c-${spec.id}`, {
        kind: spec.kind,
        detail: spec.detail,
        provisional: spec.provisional,
        label: spec.label
      }));
      doors.push({
        id: `d-${spec.id}`,
        type: spec.doorType,
        a: spec.doorFrom || `${id}-corridor`,
        b: `c-${spec.id}`,
        at: spec.doorAt ?? 0.5,
        width: spec.doorWidth,
        label: spec.doorLabel,
        // Kapılar ODAYA doğru (içe) açılır — kullanıcı kuralı.
        swing: 'b'
      });
      // Her oda dış cepheye bir pencere alır (batı/doğu); koridora bakan yüz kapalı.
      // Islak hacimde denizlik yüksek (mahremiyet); odada normal.
      const wetRoom = spec.kind === 'wet';
      windows.push({
        id: `w-${spec.id}`,
        cell: `c-${spec.id}`,
        side: west ? 'west' : 'east',
        at: 0.5,
        width: Math.min(1.8, Math.max(1.0, (band[1] - band[0]) * 0.45)),
        height: wetRoom ? 0.9 : 1.5,
        sill: wetRoom ? 1.65 : 0.95
      });
    });
  };

  addSide(leftRooms, leftBands, 'left');
  addSide(rightRooms, rightBands, 'right');

  // Kullanılmayan/mühürlü alanlar (kat programı binanın tamamını doldurmuyorsa).
  sealed.forEach((block, index) => {
    cells.push(cell(`${id}-sealed-${index + 1}`, block.minX, block.minZ, block.maxX, block.maxZ, null, 'sealed'));
  });

  extraRooms.forEach((extra) => {
    cells.push(cell(`c-${extra.id}`, extra.x[0], extra.z[0], extra.x[1], extra.z[1], extra.id, extra.kind || 'room'));
    rooms.push(
      room(extra.id, id, extra.name, `c-${extra.id}`, {
        kind: extra.kind || 'room',
        detail: extra.detail,
        provisional: extra.provisional,
        label: extra.label || null
      })
    );
    doors.push({
      id: `d-${extra.id}`,
      type: extra.doorType || 'single',
      a: `${id}-corridor`,
      b: `c-${extra.id}`,
      at: extra.doorAt ?? 0.5,
      width: extra.doorWidth || 0.95,
      label: extra.doorLabel || '',
      swing: 'b'
    });
    for (const win of extra.windows || []) {
      windows.push({ id: `w-${extra.id}-${win.side}-${Math.round((win.at || 0) * 100)}`, cell: `c-${extra.id}`, ...win });
    }
  });

  return {
    id,
    label,
    shortLabel,
    elevation,
    height: BUILDING.floorHeight,
    description,
    cells,
    rooms,
    doors,
    windows,
    // Merdiven kuyusu boşluğu: üst kat döşemesi, aşağıdan gelen merdivenin
    // tepesinde kör duvar oluşturmaz (ALAN 11).
    holes: [{ rect: { minX: WELLS.main.x1, minZ: WELLS.main.z1, maxX: WELLS.main.x2, maxZ: -10.38 } }],
    numbering: { base: numberBase, count: roomCount }
  };
}

// ---------------------------------------------------------------------------
// 1. KAT — kullanıcı tarifi (gerçek yurt)
// ---------------------------------------------------------------------------
//
// Merdivenden çıkınca bakış yönü zemin katın tersidir (güneye bakılır); bu yüzden
// "sağ taraf" BATI, "sol taraf" DOĞU olur.
//
// Islak hacimler zemin kattaki tuvaletle aynı dikey hat üzerinde, merdivene en
// yakın uçta toplanır (kullanıcı kuralı: tuvaletler katlar boyunca aynı hat).

// r23 — KULLANICI REFERANS PLANI (1. kat görseli): kat birebir bu düzene göre
// kurulur. Koridorun iki yanında altı bantlık eşit ızgara; merdiven çekirdeği
// kuzeyde (mevcut yapı korunur), sahanlığın iki yanında ıslak hacimler.
//
//   BATI (görselin alt sırası, kuzeyden güneye):
//     Tuvalet ve Banyo A (lavabo + WC kabinleri) · Tenis/Çamaşır · Öğretmen Odası
//     · 101 · 102 · 103 · Mescit
//   DOĞU (görselin üst sırası, kuzeyden güneye):
//     Merdiven sahanlığı · Tuvalet ve Banyo B (lavabo + duş) · 106 · 105 · 104
//     · Boş Oda (107) · Tuvalet ve Banyo C (duş + lavabo)
//
// Not: referans görselde 1. katta ETÜT SALONU yok; etüt salonu 2. katta
// (`l2-study`) kalır ve genişletilir. Görevli her katın ıslak hacmi merdivene
// en yakın uçta toplanır (zemin kat tuvaletiyle aynı dikey hat kuralı).
const L1_EAST_START = -7.9; // sahanlığın güney sınırı
// Bant genişlikleri referans görselin oranlarına göre (eşit ızgara DEĞİL):
// çamaşır odası ve uçtaki ıslak hacim daha geniş, öğretmen odası daha dar.
// Öğrenci odaları ise TEK TİP: hepsi 3.25 m derinlik (6.25 × 3.25 ≈ 20.3 m²).
const L1_STUDENT_DEPTH = 3.25;

// r27 — KULLANICI REFERANS PLANI BİREBİR (1. kat görseli, 29.12.2026).
//
// Görselde koridor katın uzun eksenini boydan boya geçer; iki yanında iki sıra
// vardır ve koridorun GÜNEY UCU ıslak hacim bloğunun kapısıyla biter (görselin
// doğu ucu: "Tuvalet ve Banyo"). Diziliş (görselin sol ucu = kuzey):
//   üst sıra  : Tuvalet A · Merdivenler · Tuvalet B · 106 · 105 · 104 · Boş Oda · Tuvalet C
//   alt sıra  : Tenis/Çamaşır · Öğretmen Odası · 101 · 102 · 103 · Mescit
// Yani 1. katta ıslak hacim A, merdivenin yanında ÜST sıradadır (eski düzende
// yanlışlıkla alt sıradaydı) ve katın güney ucundaki blok (Tuvalet C) koridorun
// bittiği duvarın arkasındadır — "koridorun sonunda kapı" kuralı bu blokla
// kapanır. Mescit koridorun batı duvarındadır (görselde alt sıranın ucunda).
const L1_CORRIDOR_END = 10.65; // koridorun bittiği duvar (bitiş kapısı burada)
const L1_WET_HALL_DEPTH = Z_SOUTH - L1_CORRIDOR_END; // 3.35 m — güney uçtaki blok

const LEVEL1_LEFT_BANDS = [
  [Z_HALL_NORTH, -4.8], // Tenis / Çamaşır Odası (4.4 m) — görselin alt sırasının ucu
  [-4.8, -1.9], // Öğretmen Odası (2.9 m)
  [-1.9, -1.9 + L1_STUDENT_DEPTH], // 101
  [-1.9 + L1_STUDENT_DEPTH, -1.9 + 2 * L1_STUDENT_DEPTH], // 102
  [-1.9 + 2 * L1_STUDENT_DEPTH, -1.9 + 3 * L1_STUDENT_DEPTH], // 103
  [-1.9 + 3 * L1_STUDENT_DEPTH, L1_CORRIDOR_END] // Mescit (2.8 m) — alt sıranın ucu
];

const LEVEL1_RIGHT_BANDS = [
  [L1_EAST_START, -4.7], // Tuvalet ve Banyo A (3.2 m) — merdivenin hemen yanında
  [-4.7, -1.1], // Tuvalet ve Banyo B (3.6 m)
  [-1.1, -1.1 + L1_STUDENT_DEPTH], // 106
  [-1.1 + L1_STUDENT_DEPTH, -1.1 + 2 * L1_STUDENT_DEPTH], // 105
  [-1.1 + 2 * L1_STUDENT_DEPTH, -1.1 + 3 * L1_STUDENT_DEPTH], // 104
  [-1.1 + 3 * L1_STUDENT_DEPTH, L1_CORRIDOR_END] // Boş Oda (107, 2.0 m)
];

const LEVEL1 = studentRoomFloor({
  id: 'level-1',
  label: FLOOR_CONTRACT['level-1'].label,
  shortLabel: FLOOR_CONTRACT['level-1'].shortLabel,
  elevation: FLOOR_CONTRACT['level-1'].elevation,
  description:
    'Referans plan: koridor boydan boya; üst sırada iki ıslak hacim + 104–106 + boş oda, alt sırada çamaşır odası, öğretmen odası, 101–103 ve mescit, güney uçta tuvalet holü',
  leftBands: LEVEL1_LEFT_BANDS,
  rightBands: LEVEL1_RIGHT_BANDS,
  leftRooms: [
    {
      id: 'l1-tennis',
      name: 'Tenis / Çamaşır Odası',
      label: 'ÇAMAŞIR',
      detail: 'Masa tenisi ve çamaşır makineleri bir arada; yıkama-kurutma ve ütü alanı',
      doorType: 'double',
      doorWidth: 1.5,
      doorLabel: 'ÇAMAŞIR'
    },
    {
      id: 'l1-teacher',
      name: 'Öğretmen Odası',
      label: 'ÖĞRETMEN',
      detail: 'Nöbetçi öğretmen odası',
      doorLabel: 'ÖĞRETMEN'
    },
    { id: 'l1-room-101', name: 'Oda 101', label: '101', detail: 'Öğrenci odası', doorLabel: '101' },
    { id: 'l1-room-102', name: 'Oda 102', label: '102', detail: 'Oyuncunun odası', doorLabel: '102' },
    { id: 'l1-room-103', name: 'Oda 103', label: '103', detail: 'Öğrenci odası', doorLabel: '103' },
    {
      id: 'l1-mescit',
      name: 'Mescit',
      label: 'MESCİT',
      kind: 'prayer',
      detail: 'Yeşil halı, kitaplık ve ayakkabılık; alt sıranın güney ucunda',
      doorType: 'single',
      doorWidth: 1.0,
      doorLabel: 'MESCİT'
    }
  ],
  rightRooms: [
    {
      id: 'l1-wet-a',
      name: 'Tuvalet ve Banyo',
      label: 'TUVALET',
      kind: 'wet',
      detail: 'Duş sırası (kuzey), alaturka tuvalet kabinleri (güney) ve lavabo sırası (dış cephe); merdivenin yanında',
      doorType: 'single',
      doorWidth: 1.1,
      doorAt: 0.5,
      doorLabel: 'TUVALET'
    },
    {
      id: 'l1-wet-b',
      name: 'Tuvalet ve Banyo',
      label: 'TUVALET',
      kind: 'wet',
      detail: 'Duş sırası (kuzey), alaturka tuvalet kabinleri (güney) ve lavabo sırası (dış cephe)',
      doorType: 'single',
      doorWidth: 1.1,
      doorAt: 0.5,
      doorLabel: 'TUVALET'
    },
    { id: 'l1-room-106', name: 'Oda 106', label: '106', detail: 'Öğrenci odası', doorLabel: '106' },
    { id: 'l1-room-105', name: 'Oda 105', label: '105', detail: 'Öğrenci odası', doorLabel: '105' },
    { id: 'l1-room-104', name: 'Oda 104', label: '104', detail: 'Öğrenci odası', doorLabel: '104' },
    {
      id: 'l1-room-107',
      name: 'Boş Oda',
      label: '107',
      detail: 'Boş oda — eşya yok, kilitli değil',
      doorLabel: '107'
    }
  ],
  sealed: [],
  // Merdiven çıkışı: doğrudan koridora (ara hol yok); sahanlıkta mobilya yok.
  //
  // GÜNEY UÇ — "Tuvalet Holü" (r27): koridorun bittiği duvarın arkasındaki tam
  // genişlikte ıslak hacim bloğu. Referans planda koridorun ucu "Tuvalet ve Banyo"
  // bloğuna açılır; program öteki bloklarla aynıdır (3 duş + 3 alaturka kabin +
  // 3 lavabo). Kapı bitiş duvarında, koridorun ekseninde ORTALANMIŞTIR.
  extraRooms: [
    {
      id: 'l1-wet-c',
      name: 'Tuvalet Holü',
      label: 'TUVALET HOLÜ',
      kind: 'wet',
      detail:
        'Koridorun sonundaki kapının arkasındaki ıslak hacim holü: 3 duş + 3 alaturka kabin + 3 lavabo, ortada geçiş alanı',
      doorType: 'single',
      doorWidth: 1.1,
      doorAt: 0.5,
      doorLabel: 'TUVALET HOLÜ',
      x: [X_WEST, X_EAST],
      z: [L1_CORRIDOR_END, Z_SOUTH],
      windows: [{ side: 'south', at: 0.5, width: 1.8, height: 0.9, sill: 1.65 }]
    },
    {
      id: 'l1-stair-head',
      name: 'Merdiven Çıkışı',
      kind: 'hall',
      detail: 'Açık sahanlık — mobilyasız; merdiven yan duvardan doğrudan koridora açılır',
      x: [HALF_CORRIDOR, X_EAST],
      z: [Z_HALL_NORTH, L1_EAST_START],
      doorType: 'passage',
      doorWidth: 1.15,
      doorLabel: '',
      windows: [{ side: 'east', at: 0.5, width: 1.1, height: 1.45, sill: 1.05 }]
    }
  ],
  // r27 — KORİDORUN SONU KAPIYLA BİTER (kullanıcı kuralı).
  //
  // Koridor z 10.65'te bitiyor; bitiş duvarında, koridorun ekseninde ortalanmış
  // kapı var ve kapının arkasında gerçek bir ıslak hacim holü (Tuvalet Holü)
  // bulunuyor. Bitiş duvarında pencere yok.
  corridorEnd: L1_CORRIDOR_END,
  passages: [
    {
      id: 'p-level-1-stair-head',
      a: 'c-l1-stair-head',
      b: 'level-1-stair-main',
      at: 0.5,
      width: 2.2, // merdiven boşluğundan sahanlığa açık geçiş (kanat yok)
    }
  ],
  numberBase: 101,
  roomCount: 7
});

// ---------------------------------------------------------------------------
// 2. KAT — kullanıcı tarifi (gerçek yurt)
// ---------------------------------------------------------------------------
//
// Merdiven hattı aynıdır. Islak hacim bloğu 1. kattaki blokla AYNI dikey hat
// üzerindedir (batı, koridorun sağı, merdivene yakın uç) ve düzeni 1. katla
// birebir aynıdır (`layoutWetBlock`).
//
// Tuvalet bloğundan sonra KISA bir koridor başlar: sağda (batı) etüt salonu,
// ardından sağda bir oda; solda (doğu) bir oda; koridor burada BİTER. Kat küçük
// ve sadedir — bu yüzden koridorun güneyi kullanılmayan (mühürlü) alandır.
//
// ÖLÇÜ DURUMU: koridorun bitiş kotu (6.2 m) ve oda derinlikleri kullanıcı
// tarifindeki sıradan türetilmiş GEÇİCİ ölçülerdir; gerçek kat daha küçükse
// döşeme güneyde kesilecek (iskelet değişikliği).

const L2_ROOM_DEPTH = 3.25; // 1. katla aynı oda derinliği (tek tip oda)
const L2_CORRIDOR_END = 2.2 + L2_ROOM_DEPTH; // 5.45
const L2_DEPOT_END = L2_CORRIDOR_END + 2.75; // 8.2 — koridor sonundaki deponun derinliği

const LEVEL2_LEFT_BANDS = [
  [Z_HALL_SOUTH, 2.2], // etüt salonu (8 m; banyo bloğu merdivenin yanına taşındı)
  [2.2, L2_CORRIDOR_END] // oda (2.775 m) — numara bekliyor
];

const LEVEL2 = studentRoomFloor({
  id: 'level-2',
  label: FLOOR_CONTRACT['level-2'].label,
  shortLabel: FLOOR_CONTRACT['level-2'].shortLabel,
  elevation: FLOOR_CONTRACT['level-2'].elevation,
  description: 'Ortak tuvalet (koridor başı), etüt salonu, bir oda ve 12. sınıf bölümü — kısa koridor',
  leftBands: LEVEL2_LEFT_BANDS,
  rightBands: [],
  corridorEnd: L2_CORRIDOR_END,
  // r25: koridorun bittiği duvarda kapı var (kullanıcı kuralı) → kapının
  // arkasında gerçek bir alan olarak küçük depo; kalan alan mühürlü.
  sealed: [
    { minX: X_WEST, minZ: L2_DEPOT_END, maxX: X_EAST, maxZ: Z_SOUTH },
    { minX: X_WEST, minZ: L2_CORRIDOR_END, maxX: -HALF_CORRIDOR, maxZ: L2_DEPOT_END },
    { minX: HALF_CORRIDOR, minZ: L2_CORRIDOR_END, maxX: X_EAST, maxZ: L2_DEPOT_END }
  ],
  leftRooms: [
    {
      id: 'l2-study',
      name: 'Etüt Salonu',
      label: 'ETÜT',
      kind: 'hall',
      detail: 'Duvar kenarlarında tek kişilik çalışma masaları',
      provisional: true,
      doorType: 'double',
      doorWidth: 1.6,
      doorLabel: 'ETÜT'
    },
    {
      id: 'l2-room-101',
      name: 'Öğrenci Odası',
      label: null,
      detail: 'Numara bekliyor — 2. kat numaralandırması doğrulanmadı',
      provisional: true,
      doorLabel: ''
    }
  ],
  rightRooms: [],
  extraRooms: [
    {
      id: 'l2-depot',
      name: 'Depo',
      kind: 'room',
      detail: 'Koridorun bittiği duvardaki kapının arkasındaki depo — kat malzemesi',
      doorType: 'single',
      doorWidth: 1.1,
      doorAt: 0.5,
      doorLabel: 'DEPO',
      x: [-HALF_CORRIDOR, HALF_CORRIDOR],
      z: [L2_CORRIDOR_END, L2_DEPOT_END],
      windows: []
    },
    {
      id: 'l2-stair-head',
      name: 'Merdiven Sahanlığı',
      kind: 'hall',
      detail: 'Merdiven çıkışı — koridora doğrudan açılır',
      x: [HALF_CORRIDOR, X_EAST],
      z: [Z_HALL_NORTH, -7.9],
      doorType: 'passage',
      doorWidth: 1.15,
      doorLabel: '',
      windows: [{ side: 'east', at: 0.5, width: 1.1, height: 1.45, sill: 1.05 }]
    },
    {
      id: 'l2-g12',
      name: '12. Sınıf Odası',
      label: '12-A',
      detail: '12. sınıf bölümü (geçici konum) — solda tek oda',
      provisional: true,
      x: [HALF_CORRIDOR, X_EAST],
      z: [-7.9, L2_CORRIDOR_END],
      doorType: 'double',
      doorWidth: 1.4,
      doorLabel: '12-A',
      windows: [
        { side: 'east', at: 0.25, width: 1.6, height: 1.5, sill: 0.95 },
        { side: 'east', at: 0.7, width: 1.6, height: 1.5, sill: 0.95 }
      ]
    },
    {
      id: 'l2-wet',
      name: 'Ortak Tuvalet',
      label: 'TUVALET',
      kind: 'wet',
      detail: '1. katla aynı düzen ve aynı dikey hat: 5 tuvalet kabini, 3 duş kabini, lavabolar',
      provisional: true,
      x: [X_WEST, -HALF_CORRIDOR],
      z: [Z_HALL_NORTH, Z_HALL_SOUTH],
      doorType: 'single',
      doorWidth: 1.1,
      doorLabel: 'TUVALET',
      // r25: geçiş şeridi kapıya hizalanır (WET_PROGRAM ile aynı kural).
      doorAt: 0.456,
      windows: [{ side: 'west', at: 0.5, width: 1.4, height: 1.2, sill: 1.5 }]
    }
  ],
  passages: [
    {
      id: 'p-level-2-stair-head',
      a: 'c-l2-stair-head',
      b: 'level-2-stair-main',
      at: 0.5,
      width: 2.2
    },
    // r13: 1. kattaki düzeltmenin aynısı — çift merdiven kapısı yok.
  ],
  numberBase: 201,
  roomCount: 1
});

// ---------------------------------------------------------------------------
// BODRUM
// ---------------------------------------------------------------------------

const BASEMENT = {
  id: 'basement',
  label: FLOOR_CONTRACT.basement.label,
  shortLabel: FLOOR_CONTRACT.basement.shortLabel,
  elevation: FLOOR_CONTRACT.basement.elevation,
  height: BUILDING.floorHeight,
  description: 'Bodrum holü, kısa koridor ve bölünmemiş açık alan',
  // KULLANICI KURALI: bodrumda oda uydurulmaz. Yalnız zemin kattan inen merdiven,
  // iniş holü, kısa bir dolaşım koridoru ve bölünmemiş açık alan (temel geometri).
  cells: [
    cell('b-corridor', -HALF_CORRIDOR, Z_HALL_SOUTH, HALF_CORRIDOR, 4.0, 'b-corridor', 'corridor'),
    cell('b-hall', X_WEST, Z_HALL_NORTH, X_EAST, Z_HALL_SOUTH, 'b-hall', 'hall'),
    // Tek açık alan: batı, doğu ve güney hücreleri AYNI odaya bağlıdır (bölme yok).
    cell('b-open-w', X_WEST, Z_HALL_SOUTH, -HALF_CORRIDOR, Z_SOUTH, 'b-open'),
    cell('b-open-e', HALF_CORRIDOR, Z_HALL_SOUTH, X_EAST, Z_SOUTH, 'b-open'),
    cell('b-open-s', -HALF_CORRIDOR, 4.0, HALF_CORRIDOR, Z_SOUTH, 'b-open'),
    cell('b-stair', WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, 'b-stair', 'stair'),
    cell('b-shaft', WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, null, 'sealed')
  ],
  rooms: [
    room('b-hall', 'basement', 'Bodrum Holü', 'b-hall', { kind: 'hall', detail: 'Merdiven inişi' }),
    room('b-corridor', 'basement', 'Bodrum Koridoru', 'b-corridor', { kind: 'corridor', detail: 'Bodrum dolaşımı' }),
    {
      ...room('b-open', 'basement', 'Bodrum', 'b-open-w', {
        provisional: true,
        detail: 'Bölünmemiş açık alan — işlev ve yerleşim doğrulanmadı'
      }),
      cells: ['b-open-w', 'b-open-e', 'b-open-s']
    },
    room('b-stair', 'basement', 'Bodrum Merdiveni', 'b-stair', { kind: 'stair', detail: 'Bodrum ↔ giriş katı' })
  ],
  doors: [
    {
      id: 'p-b-stair',
      type: 'passage',
      a: 'b-hall',
      b: 'b-stair',
      at: 0.5,
      width: 1.7,
      height: 2.45
    },
    {
      id: 'p-b-corridor-hall',
      type: 'passage',
      a: 'b-corridor',
      b: 'b-hall',
      at: 0.5,
      width: 2.3,
      height: 2.55
    },
    // Tek geniş geçiş: koridorun güney ucundan açık alana.
    { id: 'd-b-open', type: 'double', a: 'b-corridor', b: 'b-open-s', at: 0.5, width: 1.8, label: 'BODRUM', swing: 'b' }
  ],
  windows: [],
  holes: []
};

// ---------------------------------------------------------------------------
// MERDİVEN BAĞLANTILARI
// ---------------------------------------------------------------------------

export const STAIRS = Object.freeze([
  {
    id: 'stair-main-ground-1',
    well: 'main',
    lowerFloor: 'ground',
    upperFloor: 'level-1',
    upperWellCell: 'level-1-stair-main',
    label: 'Ana Merdiven · Giriş → 1. Kat',
    provisional: true
  },
  {
    id: 'stair-main-1-2',
    well: 'main',
    lowerFloor: 'level-1',
    upperFloor: 'level-2',
    upperWellCell: 'level-2-stair-main',
    label: 'Ana Merdiven · 1. → 2. Kat',
    provisional: true
  },
  {
    id: 'stair-basement',
    well: 'basement',
    lowerFloor: 'basement',
    upperFloor: 'ground',
    upperWellCell: 'g-stair-base',
    label: 'Bodrum Merdiveni · Bodrum → Giriş',
    provisional: true
  }
]);

export const FLOORS = [BASEMENT, GROUND, LEVEL1, LEVEL2];

export const BUILDING_DATA = {
  meta: {
    id: BUILDING.id,
    name: BUILDING.name,
    unit: 'meter',
    upAxis: 'Y',
    northAxis: '-Z',
    floorHeight: BUILDING.floorHeight,
    slabThickness: BUILDING.slabThickness,
    provisional: true,
    note: 'Ölçüler mimari plan/fotoğraf ile doğrulanana kadar blokout varsayımıdır.'
  },
  site: SITE,
  wells: WELLS,
  floors: FLOORS,
  stairs: STAIRS,
  spans: {
    hallNorth: [X_WEST, X_EAST],
    hallSouth: Z_HALL_SOUTH,
    hallNorthZ: Z_HALL_NORTH,
    corridorHalfWidth: HALF_CORRIDOR
  }
};

export default BUILDING_DATA;
