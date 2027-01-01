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
// 1. Müdür odası, 2. Personel odası, 3. Yemekhane lavabosu, 4. Tuvalet.
// Tuvalet merdivene en yakın (kuzey) uçtadır; üst katların ıslak hacimleriyle
// aynı dikey hatta oturur.
const groundLeft = [
  { id: 'g-wc', z: [Z_HALL_SOUTH, 2.0], room: 'g-wc' },
  { id: 'g-wash', z: [2.0, 5.8], room: 'g-wash' },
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
    room('g-wc', 'ground', 'Tuvalet', 'g-wc', {
      kind: 'wet',
      detail: 'Koridorun kuzey ucunda, merdivene yakın ıslak hacim'
    }),
    room('g-wash', 'ground', 'Yemekhane Lavabosu', 'g-wash', {
      kind: 'wet',
      detail: 'Yemekhane öncesi el yıkama ve bulaşık alanı'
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
    { id: 'd-g-wc', type: 'single', a: 'g-corridor', b: 'g-wc', at: 0.197, width: 0.95, label: 'TUVALET', swing: 'a' },
    { id: 'd-g-wash', type: 'single', a: 'g-corridor', b: 'g-wash', at: 0.49, width: 0.95, label: 'LAVABO', swing: 'a' },
    { id: 'd-staff', type: 'single', a: 'g-corridor', b: 'g-staff', at: 0.682, width: 0.95, label: 'PERSONEL', swing: 'a' },
    { id: 'd-director', type: 'single', a: 'g-corridor', b: 'g-director', at: 0.85, width: 0.95, label: 'MÜDÜR', swing: 'a' },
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
    { id: 'd-stair-main', type: 'single', a: 'g-hall', b: 'g-stair-main', at: 0.5, width: 1.1, label: 'MERDİVEN', swing: 'a' },
    { id: 'd-stair-base', type: 'single', a: 'g-hall', b: 'g-stair-base', at: 0.5, width: 1.1, label: 'BODRUM', swing: 'a' }
  ],
  windows: [
    { id: 'w-dining-e1', cell: 'g-dining', side: 'east', at: 0.2, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-e2', cell: 'g-dining', side: 'east', at: 0.5, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-e3', cell: 'g-dining', side: 'east', at: 0.8, width: 2.2, height: 1.7, sill: 0.9 },
    { id: 'w-dining-s', cell: 'g-dining', side: 'south', at: 0.72, width: 2.0, height: 1.7, sill: 0.9 },
    { id: 'w-director-s', cell: 'g-director', side: 'south', at: 0.55, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-director-w', cell: 'g-director', side: 'west', at: 0.5, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-staff-w', cell: 'g-staff', side: 'west', at: 0.5, width: 1.5, height: 1.45, sill: 0.95 },
    { id: 'w-wc-w1', cell: 'g-wc', side: 'west', at: 0.29, width: 1.0, height: 0.7, sill: 1.75 },
    { id: 'w-wc-w2', cell: 'g-wc', side: 'west', at: 0.74, width: 1.0, height: 0.7, sill: 1.75 },
    { id: 'w-wash-w', cell: 'g-wash', side: 'west', at: 0.5, width: 1.4, height: 1.5, sill: 0.95 },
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
    doorType: entry.doorType || 'single'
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
    numberBase,
    roomCount
  } = config;

  const cells = [
    cell(`${id}-corridor`, -HALF_CORRIDOR, Z_HALL_SOUTH, HALF_CORRIDOR, Z_SOUTH, `${id}-corridor`, 'corridor'),
    cell(`${id}-hall`, X_WEST, Z_HALL_NORTH, X_EAST, Z_HALL_SOUTH, `${id}-hall`, 'hall'),
    cell(`${id}-stair-main`, WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, `${id}-stair-main`, 'stair'),
    cell(`${id}-shaft`, WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, null, 'sealed')
  ];
  const rooms = [
    room(`${id}-corridor`, id, `${shortLabel}. Kat Koridoru`, `${id}-corridor`, {
      kind: 'corridor',
      detail: 'Öğrenci odalarına dağılım'
    }),
    room(`${id}-hall`, id, `${shortLabel}. Kat Holü`, `${id}-hall`, {
      kind: 'hall',
      detail: 'Merdiven sahanlığı ve dağılım'
    }),
    room(`${id}-stair-main`, id, 'Ana Merdiven', `${id}-stair-main`, {
      kind: 'stair',
      detail: `${shortLabel}. kat merdiven çekirdeği`
    })
  ];
  const doors = [
    {
      id: `p-${id}-corridor-hall`,
      type: 'passage',
      a: `${id}-corridor`,
      b: `${id}-hall`,
      at: 0.5,
      width: 2.3,
      height: 2.55
    },
    {
      id: `d-${id}-stair`,
      type: 'single',
      a: `${id}-hall`,
      b: `${id}-stair-main`,
      at: 0.5,
      width: 1.1,
      label: 'MERDİVEN',
      swing: 'a'
    }
  ];
  const windows = [
    { id: `w-${id}-corridor-s`, cell: `${id}-corridor`, side: 'south', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-n1`, cell: `${id}-hall`, side: 'north', at: 0.081, width: 1.4, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-n2`, cell: `${id}-hall`, side: 'north', at: 0.919, width: 1.4, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-w`, cell: `${id}-hall`, side: 'west', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-e`, cell: `${id}-hall`, side: 'east', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 }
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
        a: `${id}-corridor`,
        b: `c-${spec.id}`,
        at: 0.5,
        width: spec.doorWidth,
        label: spec.doorLabel,
        swing: 'a'
      });
      // Her oda dış cepheye bir pencere alır (batı/doğu); koridora bakan yüz kapalı.
      windows.push({
        id: `w-${spec.id}`,
        cell: `c-${spec.id}`,
        side: west ? 'west' : 'east',
        at: 0.5,
        width: Math.min(1.8, Math.max(1.0, (band[1] - band[0]) * 0.45)),
        height: 1.5,
        sill: 0.95
      });
    });
  };

  addSide(leftRooms, leftBands, 'left');
  addSide(rightRooms, rightBands, 'right');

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
      swing: 'a'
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
// Sağ (batı), merdivenden güneye doğru:
//   ortak banyo/tuvalet bloğu → tenis odası → öğretmen odası → 101 → 102 → 103 →
//   104 → 105
// Sol (doğu):
//   etüt salonu (öğretmen odasının karşısında) → 106 → 107   (108 YOK)
//
// Islak hacim bloğu, zemin kattaki tuvaletle aynı dikey hat üzerinde ve merdivene
// yakın uçtadır (kullanıcı kuralı: tuvaletler katlar boyunca aynı dikey hat).

// Batı (sağ) bandı: ıslak hacim bloğu merdivene en yakın uçtadır ve zemin kat
// tuvaletiyle aynı dikey hattı paylaşır. Öğrenci odaları eşit genişliktedir.
const L1_ROOM_START = 2.9;
const LEVEL1_LEFT_BANDS = [
  [Z_HALL_SOUTH, -2.2], // ortak banyo + tuvalet bloğu (3.6 m)
  [-2.2, 0.2], // tenis odası (2.4 m)
  [0.2, L1_ROOM_START], // öğretmen odası (2.7 m)
  ...splitRange(L1_ROOM_START, Z_SOUTH, 5) // 101, 102, 103, 104, 105 (2.22 m)
];

const LEVEL1_RIGHT_BANDS = [
  [Z_HALL_SOUTH, 4.0], // etüt salonu (geniş; öğretmen odasının karşısında)
  [4.0, 9.0], // 106
  [9.0, Z_SOUTH] // 107
];

const LEVEL1 = studentRoomFloor({
  id: 'level-1',
  label: FLOOR_CONTRACT['level-1'].label,
  shortLabel: FLOOR_CONTRACT['level-1'].shortLabel,
  elevation: FLOOR_CONTRACT['level-1'].elevation,
  description: 'Ortak banyo, tenis ve öğretmen odası, etüt salonu ve 101–107 odaları',
  leftBands: LEVEL1_LEFT_BANDS,
  rightBands: LEVEL1_RIGHT_BANDS,
  leftRooms: [
    {
      id: 'l1-wet',
      name: 'Ortak Banyo ve Tuvaletler',
      label: 'BANYO',
      kind: 'wet',
      detail: 'Girişte çamaşır makinesi; sağda 3 banyo + 3 tuvalet, solda 3 lavabo',
      doorLabel: 'BANYO',
      doorWidth: 1.1
    },
    {
      id: 'l1-tennis',
      name: 'Tenis Odası',
      label: 'TENİS',
      detail: 'Masa tenisi — merdivenden sonra sağdaki ilk oda',
      doorType: 'double',
      doorWidth: 1.5,
      doorLabel: 'TENİS'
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
    { id: 'l1-room-104', name: 'Oda 104', label: '104', detail: 'Öğrenci odası', doorLabel: '104' },
    { id: 'l1-room-105', name: 'Oda 105', label: '105', detail: 'Öğrenci odası', doorLabel: '105' }
  ],
  rightRooms: [
    {
      id: 'l1-study',
      name: 'Etüt Salonu',
      label: 'ETÜT',
      kind: 'hall',
      detail: 'Duvar kenarlarında tek kişilik çalışma masaları',
      doorType: 'double',
      doorWidth: 1.6,
      doorLabel: 'ETÜT'
    },
    { id: 'l1-room-106', name: 'Oda 106', label: '106', detail: 'Öğrenci odası', doorLabel: '106' },
    { id: 'l1-room-107', name: 'Oda 107', label: '107', detail: 'Öğrenci odası', doorLabel: '107' }
  ],
  numberBase: 101,
  roomCount: 7
});

// ---------------------------------------------------------------------------
// 2. KAT (ALAN 11–16)
// ---------------------------------------------------------------------------
//
// Kullanıcı bilgisine göre sağ (doğu) blokta merdiven sahanlığından güneye doğru
// sıra: TENİS → ÖĞRETMEN ODASI → 101 → 102. Sol (batı) blokta ilk mekân ETÜT
// SALONU, devamında 12. sınıf kanadı (üç oda) ve kanat tuvaleti. Oda 102 oyuncunun
// odasıdır ve sağ bloğun güney ucundadır.
//
// "3. Kat" ifadesi beşinci kat üretmez; 12. sınıf alanı `grade-12-wing` alt bölgesidir.

/**
 * 2. KAT — tek ince koridor, sağlı sollu odalar (kullanıcı tarifi).
 *
 * Merdiven koridorun kuzey başında. Merdivenin hemen sağında bütün ıslak hacimler
 * tek blokta toplanır (lavabolar + WC kabinleri + duşlar aynı kapının arkasında).
 * Sol tarafta merdivenden çıkınca ilk oda etüt salonudur. Öğrenci odası sayısı:
 * 1. kat 10, 2. kat 5 (tuvaletler hariç).
 */
const LEVEL2_RIGHT_BANDS = [
  [Z_HALL_SOUTH, -1.2], // ıslak hacim bloğu (merdivenin sağı)
  [-1.2, 3.0], // tenis
  [3.0, 7.1], // öğretmen odası
  [7.1, 10.55], // 101
  [10.55, Z_SOUTH] // 102 (oyuncunun odası)
];
const LEVEL2_LEFT_BANDS = [
  [Z_HALL_SOUTH, -0.9], // etüt salonu — ilk sol oda
  [-0.9, 5.0],
  [5.0, 9.5],
  [9.5, Z_SOUTH]
];

const LEVEL2 = studentRoomFloor({
  id: 'level-2',
  label: FLOOR_CONTRACT['level-2'].label,
  shortLabel: FLOOR_CONTRACT['level-2'].shortLabel,
  elevation: FLOOR_CONTRACT['level-2'].elevation,
  description: 'Banyo bloğu, tenis ve öğretmen odası, odalar 101–102, etüt salonu ve 12. sınıf odaları',
  leftBands: LEVEL2_LEFT_BANDS,
  rightBands: LEVEL2_RIGHT_BANDS,
  leftRooms: [
    {
      id: 'l2-study',
      name: 'Etüt Salonu',
      label: 'ETÜT',
      kind: 'hall',
      detail: 'Semih’in yoklama ve çalışma merkezi; merdivenin karşısında',
      provisional: true,
      doorType: 'double',
      doorWidth: 1.6,
      doorLabel: 'ETÜT'
    },
    {
      id: 'l2-g12-1',
      name: '12. Sınıf Odası 1',
      label: '12-A',
      detail: '12. sınıf kanadı — geçici konum',
      provisional: true,
      doorLabel: '12-A'
    },
    {
      id: 'l2-g12-2',
      name: '12. Sınıf Odası 2',
      label: '12-B',
      detail: '12. sınıf kanadı — geçici konum',
      provisional: true,
      doorLabel: '12-B'
    },
    {
      id: 'l2-g12-3',
      name: '12. Sınıf Odası 3',
      label: '12-C',
      detail: '12. sınıf kanadı — geçici konum',
      provisional: true,
      doorLabel: '12-C'
    },
  ],
  rightRooms: [
    {
      id: 'l2-wet',
      name: 'Banyo ve Lavabolar',
      label: 'BANYO',
      kind: 'wet',
      detail: 'Lavabolar, WC kabinleri ve duşlar tek blokta — merdivenin sağında',
      provisional: true,
      doorLabel: 'BANYO',
      doorWidth: 1.2
    },
    {
      id: 'l2-tennis',
      name: 'Tenis Odası',
      label: 'TENİS',
      detail: 'Masa tenisi — ölçüler geçici',
      provisional: true,
      doorType: 'double',
      doorWidth: 1.5,
      doorLabel: 'TENİS'
    },
    {
      id: 'l2-teacher',
      name: 'Öğretmen Odası',
      label: 'ÖĞRETMEN',
      detail: 'Nöbetçi öğretmen odası — kişisel eşya yok',
      provisional: true,
      doorLabel: 'ÖĞRETMEN'
    },
    // 101/102 artık 1. katta (kullanıcı tarifi). Bu iki oda 2. kat yeniden
    // düzenlenene kadar NUMARASIZ geçici odalardır; numara uydurulmaz.
    {
      id: 'l2-room-101',
      name: 'Öğrenci Odası',
      label: null,
      detail: 'Numara bekliyor — 2. kat yerleşimi yeniden düzenlenecek',
      provisional: true,
      doorLabel: ''
    },
    {
      id: 'l2-room-102',
      name: 'Öğrenci Odası',
      label: null,
      detail: 'Numara bekliyor — 2. kat yerleşimi yeniden düzenlenecek',
      provisional: true,
      doorLabel: ''
    }
  ],
  numberBase: 101,
  roomCount: 2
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
  description: 'Bodrum holü ve işlevi doğrulanmamış geçici alanlar',
  cells: [
    cell('b-corridor', -HALF_CORRIDOR, Z_HALL_SOUTH, HALF_CORRIDOR, 8.0, 'b-corridor', 'corridor'),
    cell('b-hall', X_WEST, Z_HALL_NORTH, X_EAST, Z_HALL_SOUTH, 'b-hall', 'hall'),
    cell('b-left-1', X_WEST, Z_HALL_SOUTH, -HALF_CORRIDOR, 1.0, 'b-left-1'),
    cell('b-left-2', X_WEST, 1.0, -HALF_CORRIDOR, 8.0, 'b-left-2'),
    cell('b-right-1', HALF_CORRIDOR, Z_HALL_SOUTH, X_EAST, 1.0, 'b-right-1'),
    cell('b-right-2', HALF_CORRIDOR, 1.0, X_EAST, 8.0, 'b-right-2'),
    cell('b-stair', WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, 'b-stair', 'stair'),
    cell('b-shaft', WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, null, 'sealed')
  ],
  rooms: [
    room('b-hall', 'basement', 'Bodrum Holü', 'b-hall', { kind: 'hall', detail: 'Merdiven inişi ve dağılım' }),
    room('b-corridor', 'basement', 'Bodrum Koridoru', 'b-corridor', { kind: 'corridor', detail: 'Bodrum dolaşımı' }),
    room('b-left-1', 'basement', 'Bodrum Alanı 1', 'b-left-1', {
      provisional: true,
      detail: 'Geçici blok — işlev doğrulanmadı'
    }),
    room('b-left-2', 'basement', 'Bodrum Alanı 2', 'b-left-2', {
      provisional: true,
      detail: 'Geçici blok — işlev doğrulanmadı'
    }),
    room('b-right-1', 'basement', 'Bodrum Alanı 3', 'b-right-1', {
      provisional: true,
      detail: 'Geçici blok — işlev doğrulanmadı'
    }),
    room('b-right-2', 'basement', 'Bodrum Alanı 4', 'b-right-2', {
      provisional: true,
      detail: 'Geçici blok — işlev doğrulanmadı'
    }),
    room('b-stair', 'basement', 'Bodrum Merdiveni', 'b-stair', { kind: 'stair', detail: 'Bodrum ↔ giriş katı' })
  ],
  doors: [
    {
      id: 'p-b-corridor-hall',
      type: 'passage',
      a: 'b-corridor',
      b: 'b-hall',
      at: 0.5,
      width: 2.3,
      height: 2.55
    },
    { id: 'd-b-stair', type: 'single', a: 'b-hall', b: 'b-stair', at: 0.5, width: 1.1, label: 'MERDİVEN', swing: 'a' },
    { id: 'd-b-left-1', type: 'single', a: 'b-corridor', b: 'b-left-1', at: 0.5, width: 1.0, label: 'B1', swing: 'a' },
    { id: 'd-b-left-2', type: 'single', a: 'b-corridor', b: 'b-left-2', at: 0.5, width: 1.0, label: 'B2', swing: 'a' },
    { id: 'd-b-right-1', type: 'single', a: 'b-corridor', b: 'b-right-1', at: 0.5, width: 1.0, label: 'B3', swing: 'a' },
    { id: 'd-b-right-2', type: 'single', a: 'b-corridor', b: 'b-right-2', at: 0.5, width: 1.0, label: 'B4', swing: 'a' }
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
