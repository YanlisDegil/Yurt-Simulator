#!/usr/bin/env node
/**
 * r23 GÖRSEL KANIT — 1. kat planının üstten çizimi (yazılımsal rasterizer).
 *
 * Tarayıcı/GPU yok: plan verisi (`buildPlan`) ve mobilya yerleşimi
 * (`buildFurnitureLayout`) doğrudan okunur, hücreler/odalar/kapılar/mobilyalar
 * sıfır bağımlılıklı PNG kodlayıcıyla (`tools/assets/png.mjs`) çizilir.
 *
 * Görüntü, oyun içi görünümün birebir kanıtı değil **yerleşim kanıtıdır**:
 *   • oda sırası ve işlevleri (renk + etiket),
 *   • koridorun iki oda sırasının arasında kalması,
 *   • kapıların koridora bakan duvarda olması ve içeri açılması (yay),
 *   • mobilya izleri (yatak/dolap/masa/kabin/duş/halı).
 *
 * Kullanım:
 *   node tools/preview/render-plan-r23.mjs [çıktı.png]
 */

import { writeFileSync } from 'node:fs';

import { encodePng } from '../assets/png.mjs';
import { buildPlan } from '../../src/world/plan.js';
import { buildFurnitureLayout } from '../../src/world/furniture-layout.js';

const OUT = process.argv[2] || 'docs/onizleme/kat1-plan-r23.png';
const FLOOR_ID = 'level-1';

/* ---------------------------------------------------------------- çizim tuvali */

const WIDTH = 1180;
const HEIGHT = 1500;
const MARGIN = 90;
const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
for (let i = 0; i < pixels.length; i += 4) {
  pixels[i] = 244;
  pixels[i + 1] = 241;
  pixels[i + 2] = 235;
  pixels[i + 3] = 255;
}

function put(x, y, r, g, b, a = 1) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= WIDTH || py >= HEIGHT) return;
  const i = (py * WIDTH + px) * 4;
  pixels[i] = pixels[i] * (1 - a) + r * a;
  pixels[i + 1] = pixels[i + 1] * (1 - a) + g * a;
  pixels[i + 2] = pixels[i + 2] * (1 - a) + b * a;
  pixels[i + 3] = 255;
}

function rect(x0, y0, x1, y1, color, alpha = 1) {
  for (let y = Math.round(y0); y < Math.round(y1); y += 1) {
    for (let x = Math.round(x0); x < Math.round(x1); x += 1) put(x, y, color[0], color[1], color[2], alpha);
  }
}

function strokeRect(x0, y0, x1, y1, color, thickness = 2) {
  rect(x0, y0, x1, y0 + thickness, color);
  rect(x0, y1 - thickness, x1, y1, color);
  rect(x0, y0, x0 + thickness, y1, color);
  rect(x1 - thickness, y0, x1, y1, color);
}

function line(x0, y0, x1, y1, color, thickness = 2) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (let dx = -thickness / 2; dx <= thickness / 2; dx += 1) {
      for (let dy = -thickness / 2; dy <= thickness / 2; dy += 1) {
        put(x + dx, y + dy, color[0], color[1], color[2]);
      }
    }
  }
}

function arc(cx, cy, radius, startAngle, endAngle, color, thickness = 2) {
  const steps = 40;
  for (let i = 0; i <= steps; i += 1) {
    const angle = startAngle + ((endAngle - startAngle) * i) / steps;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    for (let dx = -thickness / 2; dx <= thickness / 2; dx += 1) {
      for (let dy = -thickness / 2; dy <= thickness / 2; dy += 1) put(x + dx, y + dy, color[0], color[1], color[2]);
    }
  }
}

/* ------------------------------------------------------------------ 5x7 yazı */

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000']
};

function text(str, x, y, color, scale = 2) {
  let cursor = x;
  for (const char of str.toUpperCase()) {
    const glyph = FONT[char] || FONT[' '];
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if (glyph[row][col] !== '1') continue;
        rect(
          cursor + col * scale,
          y + row * scale,
          cursor + (col + 1) * scale,
          y + (row + 1) * scale,
          color
        );
      }
    }
    cursor += 6 * scale;
  }
  return cursor;
}

/* --------------------------------------------------------------------- plan */

const plan = buildPlan();
const layout = buildFurnitureLayout(plan);
const floor = plan.floorsById[FLOOR_ID];
const site = plan.site || { xMin: -7.4, xMax: 7.4, zMin: -14, zMax: 15.4 };

const spanX = site.xMax - site.xMin;
const spanZ = site.zMax - site.zMin;
const scale = Math.min((WIDTH - MARGIN * 2) / spanX, (HEIGHT - MARGIN * 2 - 90) / spanZ);

const toX = (x) => MARGIN + (x - site.xMin) * scale;
const toZ = (z) => MARGIN + 70 + (z - site.zMin) * scale;

const COLORS = {
  room: [206, 224, 240],
  corridor: [226, 222, 212],
  wet: [188, 226, 226],
  stair: [240, 214, 176],
  hall: [232, 230, 222],
  prayer: [196, 226, 202],
  laundry: [245, 231, 190],
  teacher: [226, 214, 236],
  empty: [252, 250, 246]
};

function roomColor(room) {
  if (room.id === 'l1-room-107') return COLORS.empty;
  if (room.id === 'l1-mescit') return COLORS.prayer;
  if (room.id === 'l1-tennis') return COLORS.laundry;
  if (room.id === 'l1-teacher') return COLORS.teacher;
  if (room.kind === 'wet') return COLORS.wet;
  if (room.kind === 'stair') return COLORS.stair;
  if (room.kind === 'corridor') return COLORS.corridor;
  if (room.kind === 'hall') return COLORS.hall;
  return COLORS.room;
}

function roomLabel(room) {
  if (/^l1-room-/.test(room.id)) return room.id.split('-').pop();
  const map = {
    'l1-wet-a': 'WC',
    'l1-wet-b': 'WC',
    'l1-wet-c': 'WC',
    'l1-tennis': 'TENIS / CAMASIR',
    'l1-teacher': 'HOCA',
    'l1-mescit': 'MESCIT',
    'l1-stair-head': 'SAHANLIK'
  };
  return map[room.id] || room.label || '';
}

// Zemin dolgusu
for (const room of floor.rooms) {
  const rects = room.rects || [room.bounds];
  for (const r of rects) {
    rect(toX(r.minX), toZ(r.minZ), toX(r.maxX), toZ(r.maxZ), roomColor(room));
  }
}

// Mobilya izleri (kapı ve duvarların altında kalmasın diye önce çizilir)
const FURNITURE_COLORS = {
  bed: [140, 170, 210],
  wardrobe: [168, 150, 132],
  desk: [190, 168, 138],
  studyTable: [186, 164, 132],
  chair: [206, 186, 158],
  stall: [150, 196, 196],
  shower: [140, 186, 200],
  sink: [200, 216, 224],
  rug: [150, 196, 158],
  bookshelf: [172, 158, 138],
  tableTennis: [176, 196, 156],
  washer: [200, 206, 214],
  dryingRack: [206, 212, 218],
  bin: [176, 176, 176],
  bench: [196, 180, 152]
};

for (const item of layout.items) {
  if (item.floorId && item.floorId !== FLOOR_ID) continue;
  if (!item.floorId) {
    const inFloor = floor.rooms.some((room) => room.id === item.roomId);
    if (!inFloor) continue;
  }
  const color = FURNITURE_COLORS[item.type] || [200, 200, 200];
  const halfW = (item.w || 0.4) / 2;
  const halfD = (item.d || 0.4) / 2;
  const rotated = Math.abs(Math.sin(item.rotY || 0)) > 0.5;
  const hx = rotated ? halfD : halfW;
  const hz = rotated ? halfW : halfD;
  rect(toX(item.x - hx), toZ(item.z - hz), toX(item.x + hx), toZ(item.z + hz), color, 0.95);
}

// Duvar çerçeveleri + oda etiketleri
for (const room of floor.rooms) {
  const rects = room.rects || [room.bounds];
  for (const r of rects) {
    strokeRect(toX(r.minX), toZ(r.minZ), toX(r.maxX), toZ(r.maxZ), [92, 88, 82], 2);
  }
  const b = room.bounds;
  const label = roomLabel(room);
  if (!label) continue;
  const labelScale = label.length > 8 ? 1 : 2;
  const textWidth = label.length * 6 * labelScale - labelScale;
  const cx = (toX(b.minX) + toX(b.maxX)) / 2 - textWidth / 2;
  const cy = (toZ(b.minZ) + toZ(b.maxZ)) / 2 - 7 * labelScale;
  text(label, cx, cy, [44, 42, 40], labelScale);
}

// Kapılar: kanat çizgisi + içeri açılan yay
for (const door of plan.doors.filter((d) => d.floorId === FLOOR_ID)) {
  const isOnXWall = door.wallDir === 'x';
  const cx = toX(door.center.x);
  const cz = toZ(door.center.z);
  const half = ((door.openingEnd - door.openingStart) / 2) * scale;
  if (isOnXWall) {
    line(cx - half, cz, cx + half, cz, [250, 250, 250], 3);
  } else {
    line(cx, cz - half, cx, cz + half, [250, 250, 250], 3);
  }
  const swing = door.swingNormal || { x: 0, z: 1 };
  const radius = Math.min(half, 26);
  const baseAngle = Math.atan2(swing.z, swing.x);
  arc(cx, cz, radius, baseAngle - Math.PI / 4, baseAngle + Math.PI / 4, [176, 72, 60], 1);
}

// Yön ve başlık
text('1. KAT - r23 REFERANS DUZENI', MARGIN, 26, [32, 30, 28], 3);
text('KORIDOR ORTADA, ODALAR IKI SIRADA', MARGIN, 60, [96, 92, 86], 1);

// Kuzey oku
line(WIDTH - MARGIN - 10, 70, WIDTH - MARGIN - 10, 30, [70, 66, 60], 2);
line(WIDTH - MARGIN - 10, 30, WIDTH - MARGIN - 16, 40, [70, 66, 60], 2);
line(WIDTH - MARGIN - 10, 30, WIDTH - MARGIN - 4, 40, [70, 66, 60], 2);
text('K', WIDTH - MARGIN - 14, 74, [70, 66, 60], 2);

// Gösterge şeridi (alt)
const legendY = HEIGHT - 46;
const legend = [
  ['ODA', COLORS.room],
  ['WC', COLORS.wet],
  ['TENIS / CAMASIR', COLORS.laundry],
  ['MESCIT', COLORS.prayer],
  ['HOCA', COLORS.teacher],
  ['BOS ODA', COLORS.empty],
  ['KORIDOR', COLORS.corridor],
  ['MERDIVEN', COLORS.stair]
];
let legendX = MARGIN;
for (const [label, color] of legend) {
  rect(legendX, legendY, legendX + 20, legendY + 20, color);
  strokeRect(legendX, legendY, legendX + 20, legendY + 20, [92, 88, 82], 1);
  legendX = text(label, legendX + 26, legendY + 3, [60, 58, 54], 1) + 18;
}

writeFileSync(OUT, encodePng(WIDTH, HEIGHT, pixels));
console.log(`Yazıldı: ${OUT} · ${WIDTH}×${HEIGHT} · ${floor.rooms.length} oda · ${layout.items.filter((i) => i.roomId && floor.rooms.some((r) => r.id === i.roomId)).length} mobilya`);
