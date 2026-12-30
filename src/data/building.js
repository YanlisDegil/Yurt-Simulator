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

export const SITE = Object.freeze({
  xMin: X_WEST,
  xMax: X_EAST,
  zMin: Z_NORTH,
  zMax: Z_SOUTH,
  southBlockZ: Z_HALL_NORTH,
  northBlockHalfWidth: X_NORTH_BLOCK,
  corridorHalfWidth: HALF_CORRIDOR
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

const groundLeft = [
  { id: 'g-lounge', z: [Z_HALL_SOUTH, -0.4], room: 'g-lounge' },
  { id: 'g-wc', z: [-0.4, 6.2], room: 'g-wc' },
  { id: 'g-staff', z: [6.2, 10.0], room: 'g-staff' },
  { id: 'g-director', z: [10.0, Z_SOUTH], room: 'g-director' }
];

const GROUND = {
  id: 'ground',
  label: FLOOR_CONTRACT.ground.label,
  shortLabel: FLOOR_CONTRACT.ground.shortLabel,
  elevation: FLOOR_CONTRACT.ground.elevation,
  height: BUILDING.floorHeight,
  description: 'Giriş koridoru, yemekhane, ıslak hacim ve yönetim alanları',
  cells: [
    cell('g-corridor', -HALF_CORRIDOR, Z_HALL_SOUTH, HALF_CORRIDOR, Z_SOUTH, 'g-corridor', 'corridor'),
    cell('g-dining', HALF_CORRIDOR, Z_HALL_SOUTH, X_EAST, Z_SOUTH, 'g-dining', 'room'),
    cell('g-hall', X_WEST, Z_HALL_NORTH, X_EAST, Z_HALL_SOUTH, 'g-hall', 'hall'),
    ...groundLeft.map((entry) => cell(entry.id, X_WEST, entry.z[0], -HALF_CORRIDOR, entry.z[1], entry.room)),
    cell('g-stair-main', WELLS.main.x1, WELLS.main.z1, WELLS.main.x2, WELLS.main.z2, 'g-stair-main', 'stair'),
    cell('g-stair-base', WELLS.basement.x1, WELLS.basement.z1, WELLS.basement.x2, WELLS.basement.z2, 'g-stair-base', 'stair')
  ],
  rooms: [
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
    room('g-lounge', 'ground', 'Ortak Alan', 'g-lounge', {
      provisional: true,
      detail: 'Geçici yerleşim — işlev doğrulanmadı'
    }),
    room('g-wc', 'ground', 'Tuvalet / Lavabo', 'g-wc', {
      detail: 'Islak hacim'
    }),
    room('g-staff', 'ground', 'Personel Odası', 'g-staff', {
      provisional: true,
      detail: 'Geçici konum — mimari referans bekliyor'
    }),
    room('g-director', 'ground', 'Müdür Odası', 'g-director', {
      provisional: true,
      detail: 'Geçici konum — mimari referans bekliyor'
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
      cell: 'g-corridor',
      side: 'south',
      at: 0.5,
      width: BUILDING.entranceDoorWidth,
      height: 2.3,
      label: 'GİRİŞ',
      exterior: true,
      glass: true
    },
    {
      id: 'd-dining',
      type: 'double',
      a: 'g-corridor',
      b: 'g-dining',
      at: 0.57,
      width: BUILDING.doubleDoorWidth,
      height: 2.2,
      label: 'YEMEKHANE'
    },
    { id: 'd-lounge', type: 'single', a: 'g-corridor', b: 'g-lounge', at: 0.5, width: 1.1, label: 'ORTAK ALAN', swing: 'a' },
    { id: 'd-wc', type: 'single', a: 'g-corridor', b: 'g-wc', at: 0.24, width: 0.95, label: 'TUVALET', swing: 'a' },
    { id: 'd-staff', type: 'single', a: 'g-corridor', b: 'g-staff', at: 0.5, width: 0.95, label: 'PERSONEL', swing: 'a' },
    { id: 'd-director', type: 'single', a: 'g-corridor', b: 'g-director', at: 0.5, width: 0.95, label: 'MÜDÜR', swing: 'a' },
    {
      id: 'p-corridor-hall',
      type: 'passage',
      a: 'g-corridor',
      b: 'g-hall',
      at: 0.5,
      width: 2.3,
      height: 2.55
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
    { id: 'w-lounge-w', cell: 'g-lounge', side: 'west', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 },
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

  leftBands.forEach((band, index) => {
    const roomId = `${id}-room-${leftRooms[index]}`;
    cells.push(cell(`c-${roomId}`, X_WEST, band[0], -HALF_CORRIDOR, band[1], roomId));
    rooms.push(
      room(roomId, id, `Öğrenci Odası ${leftRooms[index]}`, `c-${roomId}`, {
        label: String(leftRooms[index]),
        detail: 'Öğrenci yatak odası'
      })
    );
  });
  rightBands.forEach((band, index) => {
    const roomId = `${id}-room-${rightRooms[index]}`;
    cells.push(cell(`c-${roomId}`, HALF_CORRIDOR, band[0], X_EAST, band[1], roomId));
    rooms.push(
      room(roomId, id, `Öğrenci Odası ${rightRooms[index]}`, `c-${roomId}`, {
        label: String(rightRooms[index]),
        detail: 'Öğrenci yatak odası'
      })
    );
  });
  extraRooms.forEach((extra) => {
    cells.push(cell(`c-${extra.id}`, extra.x[0], extra.z[0], extra.x[1], extra.z[1], extra.id, extra.kind || 'room'));
    rooms.push(
      room(extra.id, id, extra.name, `c-${extra.id}`, {
        kind: extra.kind || 'room',
        detail: extra.detail,
        provisional: extra.provisional
      })
    );
  });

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

  leftBands.forEach((band, index) => {
    doors.push({
      id: `d-${id}-room-${leftRooms[index]}`,
      type: 'single',
      a: `${id}-corridor`,
      b: `c-${id}-room-${leftRooms[index]}`,
      at: 0.5,
      width: 0.95,
      label: String(leftRooms[index]),
      swing: 'a'
    });
  });
  rightBands.forEach((band, index) => {
    doors.push({
      id: `d-${id}-room-${rightRooms[index]}`,
      type: 'single',
      a: `${id}-corridor`,
      b: `c-${id}-room-${rightRooms[index]}`,
      at: 0.5,
      width: 0.95,
      label: String(rightRooms[index]),
      swing: 'a'
    });
  });

  extraRooms.forEach((extra) => {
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
  });

  const windows = [
    { id: `w-${id}-corridor-s`, cell: `${id}-corridor`, side: 'south', at: 0.5, width: 1.6, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-n1`, cell: `${id}-hall`, side: 'north', at: 0.081, width: 1.4, height: 1.5, sill: 0.95 },
    { id: `w-${id}-hall-n2`, cell: `${id}-hall`, side: 'north', at: 0.919, width: 1.4, height: 1.5, sill: 0.95 },
    { id: `w-${id}-stair-n`, cell: `${id}-stair-main`, side: 'north', at: 0.5, width: 1.8, height: 1.6, sill: 1.4 }
  ];

  leftBands.forEach((band, index) => {
    windows.push({
      id: `w-${id}-room-${leftRooms[index]}`,
      cell: `c-${id}-room-${leftRooms[index]}`,
      side: 'west',
      at: 0.5,
      width: 1.7,
      height: 1.5,
      sill: 0.95
    });
  });
  rightBands.forEach((band, index) => {
    windows.push({
      id: `w-${id}-room-${rightRooms[index]}`,
      cell: `c-${id}-room-${rightRooms[index]}`,
      side: 'east',
      at: 0.5,
      width: 1.7,
      height: 1.5,
      sill: 0.95
    });
  });

  extraRooms.forEach((extra) => {
    (extra.windows || []).forEach((win, index) => {
      windows.push({
        id: `w-${extra.id}-${index}`,
        cell: `c-${extra.id}`,
        side: win.side,
        at: win.at,
        width: win.width || 1.6,
        height: win.height || 1.5,
        sill: win.sill ?? 0.95
      });
    });
  });

  const holes = [
    { rect: { minX: WELLS.main.x1, minZ: WELLS.main.z1, maxX: WELLS.main.x2, maxZ: -10.38 } }
  ];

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
    holes,
    numbering: { base: numberBase, count: roomCount }
  };
}

const LEVEL1_LEFT = splitRange(Z_HALL_SOUTH, Z_SOUTH, 5);
const LEVEL1_RIGHT = splitRange(Z_HALL_SOUTH, Z_SOUTH, 5);

const LEVEL1 = studentRoomFloor({
  id: 'level-1',
  label: FLOOR_CONTRACT['level-1'].label,
  shortLabel: FLOOR_CONTRACT['level-1'].shortLabel,
  elevation: FLOOR_CONTRACT['level-1'].elevation,
  description: 'Öğrenci odaları ve kat holü',
  leftBands: LEVEL1_LEFT,
  rightBands: LEVEL1_RIGHT,
  leftRooms: [101, 102, 103, 104, 105],
  rightRooms: [106, 107, 108, 109, 110],
  numberBase: 101,
  roomCount: 10
});

const LEVEL2_LEFT_ROOMS = splitRange(-1.84, Z_SOUTH, 4);
const LEVEL2_RIGHT_ROOMS = [splitRange(Z_HALL_SOUTH, 2.12, 2)[0], splitRange(Z_HALL_SOUTH, 2.12, 2)[1]];

const LEVEL2 = studentRoomFloor({
  id: 'level-2',
  label: FLOOR_CONTRACT['level-2'].label,
  shortLabel: FLOOR_CONTRACT['level-2'].shortLabel,
  elevation: FLOOR_CONTRACT['level-2'].elevation,
  description: 'Öğrenci odaları, ortak banyo ve etüt salonu',
  leftBands: LEVEL2_LEFT_ROOMS,
  rightBands: LEVEL2_RIGHT_ROOMS,
  leftRooms: [201, 202, 203, 204],
  rightRooms: [205, 206],
  numberBase: 201,
  roomCount: 6,
  extraRooms: [
    {
      id: 'l2-bath',
      name: 'Ortak Banyo',
      x: [X_WEST, -HALF_CORRIDOR],
      z: [Z_HALL_SOUTH, -1.84],
      kind: 'wet',
      provisional: true,
      detail: 'Geçici yerleşim — sıhhi tesisat konumu doğrulanmadı',
      doorAt: 0.5,
      doorWidth: 1.0,
      doorLabel: 'BANYO',
      windows: [
        { side: 'west', at: 0.3, width: 1.0, height: 0.7, sill: 1.75 },
        { side: 'west', at: 0.7, width: 1.0, height: 0.7, sill: 1.75 }
      ]
    },
    {
      id: 'l2-study',
      name: 'Etüt Salonu',
      x: [HALF_CORRIDOR, X_EAST],
      z: [2.12, Z_SOUTH],
      kind: 'hall',
      provisional: true,
      detail: 'Geçici yerleşim — ortak çalışma alanı varsayımı',
      doorType: 'double',
      doorWidth: 1.6,
      doorAt: 0.5,
      doorLabel: 'ETÜT',
      windows: [
        { side: 'east', at: 0.22, width: 2.0, height: 1.6, sill: 0.95 },
        { side: 'east', at: 0.55, width: 2.0, height: 1.6, sill: 0.95 },
        { side: 'east', at: 0.85, width: 2.0, height: 1.6, sill: 0.95 },
        { side: 'south', at: 0.6, width: 2.0, height: 1.6, sill: 0.95 }
      ]
    }
  ]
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
    room('b-right-2', 'basement', 'Bodrum Deposu', 'b-right-2', {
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
    { id: 'd-b-right-2', type: 'single', a: 'b-corridor', b: 'b-right-2', at: 0.5, width: 1.0, label: 'DEPO', swing: 'a' }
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
