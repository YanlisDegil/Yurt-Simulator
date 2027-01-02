#!/usr/bin/env node
/**
 * OTURMA/YATMA NOKTALARI — `src/data/room-seats.js` üreteci.
 *
 * Neden üretilir: NPC'lerin oturduğu/yattığı yer **mobilyanın kendisinden**
 * türetilmeli. Elle yazılan koordinatlar mobilya düzeni değişince sessizce
 * havada kalıyordu. Bu script planı + mobilya yerleşimini + çarpışma dünyasını
 * kurar ve her sandalye/yatak/bank için:
 *
 *   • `seat`      — gövdenin gerçekten oturduğu/yattığı nokta ve yüzey yüksekliği,
 *   • `approach`  — NPC simülasyonunun yürüdüğü **boş** yaklaşma noktası,
 *   • `face`      — yaklaşma noktasından koltuğa bakış açısı
 *
 * üretir. Yaklaşma noktası `physics.isFree` ile doğrulanır: gövde kapsülü ne
 * duvara ne mobilyaya girer, kapı süpürme alanı boş kalır.
 *
 * Kullanım:
 *   node tools/data/build-room-seats.mjs           # dosyayı yazar
 *   node tools/data/build-room-seats.mjs --check   # dosya güncel mi?
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { buildFurnitureLayout } from '../../src/world/furniture-layout.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TARGET = resolve(ROOT, 'src/data/room-seats.js');

/** Koltuk/yatak toplanan odalar. Giriş katı ve bodrum NPC rotasında yok. */
const SEAT_ROOMS = [
  'l1-room-101',
  'l1-room-102',
  'l1-room-103',
  'l1-room-104',
  'l1-room-105',
  'l1-room-106',
  'l1-room-107',
  'l2-room-101',
  'l1-study',
  'l2-study',
  'l2-g12',
  'l1-teacher',
  'l1-tennis'
];

/**
 * Koridor dinlenme noktaları (pencere önü). Koridorda mobilya, pano ve
 * söndürücü olduğu için **taranarak** bulunur: sağ/sol şerit denenir, kapı
 * süpürme alanı boş bırakılır, iki nokta arası en az 1.2 m olur.
 */
const CORRIDOR_SCANS = [
  { roomId: 'level-1-corridor', floorId: 'level-1', from: -8.6, to: 13.4, count: 12 },
  { roomId: 'level-2-corridor', floorId: 'level-2', from: -8.6, to: 5.0, count: 8 }
];

/**
 * Yemekhane sırası (r22): kahvaltıda 12 kişi koridor duvarına dizilmesin —
 * yemekhanede, tezgâhın önünde ayakta sırada beklerler. Noktalar yine
 * **taranarak** bulunur: tezgâh/trayRail'in önündeki boş şerit, 1.0 m aralık.
 */
const DINING_SCAN = { roomId: 'g-dining', floorId: 'ground', from: -4.6, to: 13.0, count: 10 };

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const layout = buildFurnitureLayout(plan);
const elevation = (floorId) => plan.floorsById[floorId]?.elevation ?? 0;
const free = (x, z, floorId) => physics.isFree(x, elevation(floorId), z, 0.28, 1.7);
const doors = plan.doors || [];
const nearDoor = (x, z, floorId) =>
  doors.some((door) => door.floorId === floorId && Math.hypot(door.center.x - x, door.center.z - z) < 0.9);

function corridorSpots() {
  const table = {};
  for (const scan of CORRIDOR_SCANS) {
    const spots = [];
    for (let z = scan.from; z <= scan.to; z += 0.3) {
      for (const x of [-0.5, 0.5, 0]) {
        if (spots.length >= scan.count) break;
        if (!free(x, z, scan.floorId) || nearDoor(x, z, scan.floorId)) continue;
        if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 1.2)) continue;
        spots.push({ x, z: roundNumber(z) });
      }
    }
    table[scan.roomId] = spots;
  }
  return table;
}

function diningSpots() {
  const spots = [];
  for (let z = DINING_SCAN.from; z <= DINING_SCAN.to; z += 0.3) {
    for (const x of [3.0, 3.4, 3.8, 4.3]) {
      if (spots.length >= DINING_SCAN.count) break;
      if (!free(x, z, DINING_SCAN.floorId) || nearDoor(x, z, DINING_SCAN.floorId)) continue;
      if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 1.0)) continue;
      // Tezgâhın önünde sıra: kapının ağzını kapatma
      spots.push({ x, z: roundNumber(z) });
    }
  }
  return spots;
}

function approachFor(item, placed = []) {
  // r23 — sandalyeler masaya BAKAR; yaklaşma noktası sandalyenin önünden
  // (bakış yönünde) alınır. Aksi hâlde yan yana iki sandalyenin yaklaşma
  // noktaları ortada çakışıyordu (1.15 m aralık + 8 yönlü arama).
  // Yataklarda da yaklaşma noktası yatağın TAM ORTASINDAN, uzun kenara dik
  // alınır; böylece yan yana yatakların noktaları (yatak aralığı kadar) ayrık
  // kalır. İlk denenen taraf koridora/kapıya bakan taraftır.
  const clear = (x, z) => {
    for (const other of placed) {
      const gap = Math.hypot(other.x - x, other.z - z);
      const limit = item.type === 'bed' && other.kind === 'bed' ? 0.5 : 0.6;
      if (gap < limit) return false;
    }
    return true;
  };
  if (item.type === 'bed') {
    const half = (item.d ?? 0.92) / 2;
    for (const dist of [0.35, 0.5, 0.65, 0.8]) {
      for (const dir of [1, -1]) {
        const z = item.z + dir * (half + dist);
        if (free(item.x, z, item.floorId) && !nearDoor(item.x, z, item.floorId) && clear(item.x, z)) {
          return { x: item.x, z };
        }
      }
    }
  }
  if (item.type === 'chair') {
    const fx = Math.sin(item.rotY ?? 0);
    const fz = Math.cos(item.rotY ?? 0);
    for (const [dist, side] of [[0.62, 0], [0.78, 0], [0.62, 0.42], [0.62, -0.42], [0.95, 0], [0.8, 0.5], [0.8, -0.5]]) {
      const x = item.x + fx * dist - fz * side;
      const z = item.z + fz * dist + fx * side;
      if (free(x, z, item.floorId) && !nearDoor(x, z, item.floorId) && clear(x, z)) return { x, z };
    }
  }
  const candidates = [];
  for (const radius of [0.5, 0.62, 0.75, 0.9, 1.05]) {
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const length = Math.hypot(dx, dz);
      candidates.push({ x: item.x + (dx / length) * radius, z: item.z + (dz / length) * radius });
    }
  }
  for (const candidate of candidates) {
    if (
      free(candidate.x, candidate.z, item.floorId) &&
      !nearDoor(candidate.x, candidate.z, item.floorId) &&
      clear(candidate.x, candidate.z)
    ) {
      return candidate;
    }
  }
  return null;
}

function seatHeight(item) {
  if (item.type === 'bed') return 0.55; // şilte üstü
  if (item.type === 'bench') return item.h; // bank oturma yüzeyi
  return Math.max(0.4, (item.h ?? 0.95) - 0.5); // sandalye: sırtlık − 0.5
}

function buildSeats() {
  const table = {};
  const items = layout.items
    .filter((item) => SEAT_ROOMS.includes(item.roomId) && ['chair', 'bed', 'bench'].includes(item.type))
    .sort((a, b) => (a.roomId === b.roomId ? a.z - b.z || a.x - b.x : a.roomId.localeCompare(b.roomId)));

  for (const item of items) {
    const placed = (table[item.roomId] || []).map((entry) => ({ ...entry.approach, kind: entry.kind }));
    const approach = approachFor(item, placed);
    if (!approach) throw new Error(`yaklaşma noktası yok: ${item.roomId} ${item.type} (${item.x}, ${item.z})`);
    const west = item.x < 0;
    const isBed = item.type === 'bed';
    // Yatakta baş ucu kapıdan uzak (dış duvar) tarafta: gövde o eksene yatık.
    const seat = isBed
      ? { x: item.x + (west ? -0.12 : 0.12), z: item.z, y: seatHeight(item), rotY: west ? Math.PI / 2 : -Math.PI / 2 }
      : { x: item.x, z: item.z, y: seatHeight(item), rotY: item.rotY ?? 0 };
    table[item.roomId] ||= [];
    table[item.roomId].push({
      id: `${item.roomId}-${item.type}-${table[item.roomId].length + 1}`,
      kind: item.type,
      pose: isBed ? 'lie' : 'sit',
      seat: round(seat),
      approach: round({ x: approach.x, z: approach.z }),
      face: roundNumber(Math.atan2(seat.x - approach.x, seat.z - approach.z))
    });
  }
  return table;
}

function round(obj) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) out[key] = roundNumber(value);
  return out;
}

function roundNumber(value) {
  return Number(value.toFixed(3));
}

function render(table) {
  const lines = [];
  lines.push('/**');
  lines.push(' * OTURMA VE YATMA NOKTALARI — **üretilmiş dosya** (`tools/data/build-room-seats.mjs`).');
  lines.push(' *');
  lines.push(' * Her kayıt bir mobilya parçasına karşılık gelir:');
  lines.push(' *   • `seat`     — gövdenin oturduğu/yattığı nokta, yüzey yüksekliği ve yönü,');
  lines.push(' *   • `approach` — NPC simülasyonunun yürüdüğü boş yaklaşma noktası,');
  lines.push(' *   • `face`     — o noktadan koltuğa bakış açısı.');
  lines.push(' *');
  lines.push(' * Elle düzenlenmez: `node tools/data/build-room-seats.mjs` yeniden üretir,');
  lines.push(' * `--check` bayat dosyayı yakalar, `tests/unit/npc-seating.test.mjs` her kotu');
  lines.push(' * gerçek mobilyayla ve çarpışma dünyasıyla doğrular.');
  lines.push(' */');
  lines.push('');
  lines.push('export const ROOM_SEATS = Object.freeze({');
  for (const roomId of Object.keys(table).sort()) {
    lines.push(`  '${roomId}': [`);
    for (const seat of table[roomId]) {
      lines.push(
        `    { id: '${seat.id}', kind: '${seat.kind}', pose: '${seat.pose}', ` +
          `seat: { x: ${seat.seat.x}, z: ${seat.seat.z}, y: ${seat.seat.y}, rotY: ${seat.seat.rotY} }, ` +
          `approach: { x: ${seat.approach.x}, z: ${seat.approach.z} }, face: ${seat.face} },`
      );
    }
    lines.push('  ],');
  }
  lines.push('});');
  lines.push('');
  lines.push('/** Yemekhane sırası: tezgâhın önündeki boş şerit (kahvaltı, ayakta). */');
  lines.push('export const DINING_SPOTS = Object.freeze([');
  for (const spot of diningSpots()) lines.push(`  { x: ${spot.x}, z: ${spot.z} },`);
  lines.push(']);');
  lines.push('');
  lines.push('/** Koridor pencere/dinlenme noktaları (mobilyası olmayan boş şerit). */');
  lines.push('export const CORRIDOR_SPOTS = Object.freeze({');
  for (const [roomId, spots] of Object.entries(corridorSpots())) {
    lines.push(`  '${roomId}': [`);
    for (const spot of spots) lines.push(`    { x: ${spot.x}, z: ${spot.z} },`);
    lines.push('  ],');
  }
  lines.push('});');
  lines.push('');
  return lines.join('\n');
}

const content = render(buildSeats());
if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(TARGET, 'utf8');
  } catch {
    console.error('src/data/room-seats.js yok — `node tools/data/build-room-seats.mjs` çalıştırın.');
    process.exit(1);
  }
  if (current !== content) {
    console.error('src/data/room-seats.js bayat — yeniden üretin.');
    process.exit(1);
  }
  console.log('room-seats: güncel');
} else {
  writeFileSync(TARGET, content);
  const count = Object.values(buildSeats()).reduce((sum, list) => sum + list.length, 0);
  console.log(`room-seats: ${count} nokta yazıldı`);
}
