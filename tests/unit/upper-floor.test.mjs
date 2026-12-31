import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createLocator } from '../../src/world/locate.js';
import { createTennisGame } from '../../src/game/tennis.js';
import { LEGACY_ROOM_MAP, migrateRoomId, migrateSaveLocation } from '../../src/data/room-migration.js';
import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { SPAWN } from '../../src/config.js';
import { SUB_AREAS } from '../../src/data/floors.js';

/**
 * ALAN 10–16 — ÜST KATLAR
 *
 * 10: 1. katta 101/102 etiketi yok, bilinmeyen odalar geçici adla, eski kayıt göçü
 * 11: 2. kat sıralaması (tenis → öğretmen → 101 → 102; solda etüt)
 * 12: oda 102 oyuncunun odası, spawn içinde, kişisel eşyalar mevcut
 * 13: tenis odası ekipmanı ve sınırlı top fiziği
 * 14: öğretmen odası genel eşyalarla, kişisel belge yok
 * 15: etüt salonu ve Semih'in durağı
 * 16: 12. sınıf kanadı: üç oda, alt bölge, beşinci kat yok
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const locator = createLocator(plan);
const level1 = plan.floorsById['level-1'];
const level2 = plan.floorsById['level-2'];
const itemsOf = (roomId) => world.layout.items.filter((i) => i.roomId === roomId);

test('10 — 1. katta 101/102 etiketi görünmez', () => {
  const labels = level1.doors.map((d) => d.label).filter(Boolean);
  assert.ok(!labels.includes('101'), '1. katta 101 kapı etiketi var');
  assert.ok(!labels.includes('102'), '1. katta 102 kapı etiketi var');
  for (const room of level1.rooms) {
    assert.ok(!/^Oda 10[12]$/.test(room.name), `1. katta ${room.name}`);
    assert.ok(!/\b10[12]\b/.test(room.name), `1. katta numara görünüyor: ${room.name}`);
  }
});

test('10 — bilinmeyen odalar "Oda A/B" geçici adıyla gösterilir', () => {
  const letters = level1.rooms.filter((r) => /^Oda [A-J]$/.test(r.name));
  assert.equal(letters.length, 10);
  for (const room of letters) {
    assert.equal(room.provisional, true, `${room.id} geçici işaretli değil`);
    assert.match(room.detail, /doğrulanmadı/);
  }
  const at = locator.locate(-4, 3.25, 2.0);
  assert.equal(at.floorId, 'level-1');
  assert.match(at.roomName, /^Oda [A-J]$/);
});

test('10 — eski oda kimlikleri göç eder, bilinmeyen kimlik çökmez', () => {
  assert.ok(Object.keys(LEGACY_ROOM_MAP).length >= 15);
  const known = new Set(plan.floors.flatMap((f) => f.rooms.map((r) => r.id)));
  assert.equal(migrateRoomId('level-1-room-101', known), 'level-1-room-a');
  assert.equal(migrateRoomId('level-2-room-201', known), 'l2-room-101');
  assert.equal(migrateRoomId('l2-room-102', known), 'l2-room-102');
  assert.equal(migrateRoomId('oda-yok-99', known), null);

  const saved = migrateSaveLocation({ roomId: 'level-1-room-104', floorId: 'level-1' }, plan);
  assert.equal(saved.roomId, 'level-1-room-d');
  assert.equal(saved.migrated, true);
  assert.equal(saved.fallback, false);

  const broken = migrateSaveLocation({ roomId: 'oda-yok-99', floorId: 'level-1' }, plan);
  assert.equal(broken.fallback, true);
  assert.equal(broken.roomId, 'level-1-corridor');
});

test('11 — 2. kat sağ blok sırası: tenis, öğretmen, 101, 102', () => {
  const right = level2.rooms
    .filter((r) => r.bounds.minX >= 1.15 - 1e-6 && r.kind !== 'corridor' && r.kind !== 'hall' && r.kind !== 'stair')
    .sort((a, b) => a.bounds.minZ - b.bounds.minZ)
    .map((r) => r.id);
  // Kullanıcı tarifi: merdivenin hemen sağı banyo bloğu, sonra tenis/öğretmen/101/102.
  assert.deepEqual(right, ['l2-wet', 'l2-tennis', 'l2-teacher', 'l2-room-101', 'l2-room-102']);
  const labels = ['l2-wet', 'l2-tennis', 'l2-teacher', 'l2-room-101', 'l2-room-102'].map(
    (id) => plan.doors.find((d) => d.id === `d-${id}`).label
  );
  assert.deepEqual(labels, ['BANYO', 'TENİS', 'ÖĞRETMEN', '101', '102']);
});

test('11 — etüt salonu sol blokta ilk mekân', () => {
  const left = level2.rooms
    .filter((r) => r.bounds.maxX <= -1.15 + 1e-6 && r.kind !== 'corridor' && r.kind !== 'stair')
    .sort((a, b) => a.bounds.minZ - b.bounds.minZ)
    .map((r) => r.id);
  assert.equal(left[0], 'l2-study');
  assert.deepEqual(left, ['l2-study', 'l2-g12-1', 'l2-g12-2', 'l2-g12-3']);
});

test('11 — 2. kat hücreleri çakışmaz ve koridor açık', () => {
  const rects = level2.cells.map((c) => c.rect);
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      assert.ok(ox <= 1e-6 || oz <= 1e-6, `${level2.cells[i].id} ∩ ${level2.cells[j].id}`);
    }
  }
});

test('12 — oda 102 oyuncunun odası ve doğuş içinde', () => {
  const room = level2.rooms.find((r) => r.id === 'l2-room-102');
  assert.ok(room, 'oda 102 yok');
  assert.equal(room.name, 'Oda 102');
  assert.ok(room.bounds.minX > 0, 'oda 102 sağ blokta değil');
  const { x, y, z } = { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] };
  assert.equal(SPAWN.floorId, 'level-2');
  assert.equal(SPAWN.roomId, 'l2-room-102');
  assert.ok(x > room.bounds.minX && x < room.bounds.maxX);
  assert.ok(z > room.bounds.minZ && z < room.bounds.maxZ);
  const at = locator.locate(x, y, z);
  assert.equal(at.room.id, 'l2-room-102');
  // Kamera kuzeye (kapıya) bakar; hemen önünde duvar yok.
  assert.equal(SPAWN.yaw, 0);
});

test('12 — oda 102 kişisel eşyalarla döşeli', () => {
  const items = itemsOf('l2-room-102');
  const types = new Set(items.map((i) => i.type));
  for (const required of ['bunk', 'pillow', 'blanket', 'wardrobe', 'desk', 'chair', 'backpack', 'books', 'notebook', 'charger', 'curtain']) {
    assert.ok(types.has(required), `102'de ${required} yok`);
  }
  // Yastık ve battaniye ranzanın üstünde (lift > 0).
  for (const item of items.filter((i) => i.type === 'pillow' || i.type === 'blanket')) {
    assert.ok(item.lift >= 0.5, `${item.type} ranza kotunda değil`);
    assert.equal(item.solid, false);
  }
});

test('13 — tenis odası ekipmanı ve mini oyun', () => {
  const types = itemsOf('l2-tennis').map((i) => i.type);
  for (const required of ['tableTennis', 'scoreBoard', 'ballBasket', 'rackStand', 'wallPad']) {
    assert.ok(types.includes(required), `tenis odasında ${required} yok`);
  }
  const room = level2.rooms.find((r) => r.id === 'l2-tennis');
  const game = createTennisGame({ room: room.bounds, seed: 7 });
  game.start();
  assert.equal(game.state.running, true);
  for (let i = 0; i < 3000; i += 1) {
    game.update(1 / 60);
    assert.ok(game.ballInRoom(), `top odadan kaçtı (tick ${i})`);
  }
  assert.ok(game.state.score.player + game.state.score.opponent > 0, 'hiç sayı oluşmadı');
  assert.ok(game.state.ball.y <= room.bounds.maxY);
  game.stop();
  assert.equal(game.state.running, false);
  const before = { ...game.state.score };
  game.reset();
  assert.deepEqual(game.state.score, { player: 0, opponent: 0 });
  assert.notDeepEqual(before, game.state.score);
  game.dispose();
  assert.equal(game.state.running, false);
});

test('14 — öğretmen odası genel eşyalarla kurulur, kişisel belge yok', () => {
  const items = itemsOf('l2-teacher');
  const types = items.map((i) => i.type);
  for (const required of ['bed', 'nightstand', 'desk', 'chair', 'wardrobe', 'wallClock']) {
    assert.ok(types.includes(required), `öğretmen odasında ${required} yok`);
  }
  assert.ok(!types.includes('nameplate'), 'öğretmen odasında isimlik (kişisel bilgi) var');
  const room = level2.rooms.find((r) => r.id === 'l2-teacher');
  assert.equal(room.provisional, true);
  assert.match(room.detail, /kişisel eşya yok/);
});

test('15 — etüt salonu donanımı ve Semih durağı', () => {
  const items = itemsOf('l2-study');
  const types = new Set(items.map((i) => i.type));
  for (const required of ['studyTable', 'chair', 'whiteboard', 'noticeboard', 'wallClock', 'waterDispenser']) {
    assert.ok(types.has(required), `etüt salonunda ${required} yok`);
  }
  const tables = items.filter((i) => i.type === 'studyTable');
  assert.ok(tables.length >= 2);
  const semih = NPC_DEFINITIONS.find((n) => n.id === 'semih');
  const station = semih.stations._default;
  const room = level2.rooms.find((r) => r.id === 'l2-study');
  assert.equal(station.roomId, 'l2-study');
  assert.ok(station.x > room.bounds.minX && station.x < room.bounds.maxX, 'Semih salonun dışında');
  assert.ok(station.z > room.bounds.minZ && station.z < room.bounds.maxZ, 'Semih salonun dışında');
});

test('16 — 12. sınıf kanadı üç oda, tuvalet ve alt bölge tanımı', () => {
  const wing = level2.rooms.filter((r) => r.id.startsWith('l2-g12-'));
  assert.equal(wing.length, 3, 'kanatta üç oda olmalı');
  for (const room of wing) {
    assert.equal(room.provisional, true);
    assert.match(room.name, /^12\. Sınıf Odası [123]$/);
  }
  assert.ok(level2.rooms.some((r) => r.id === 'l2-wet'), 'banyo bloğu yok');
  assert.equal(SUB_AREAS['grade-12-wing'].floorId, 'level-2');
  assert.equal(SUB_AREAS['grade-12-wing'].raisesFloorCount, false);
  assert.equal(plan.floors.length, 4, 'beşinci kat üretilmemeli');
});

test('16 — haritada "12. Sınıf Bölümü (geçici konum)" yazısı var', () => {
  const mapSource = readFileSync(new URL('../../src/ui/map.js', import.meta.url), 'utf8');
  const floorsSource = readFileSync(new URL('../../src/data/floors.js', import.meta.url), 'utf8');
  // Etiket veriden gelir (tek kaynak); harita `area.mapLabel` yazar.
  assert.ok(floorsSource.includes('12. Sınıf Bölümü (geçici konum)'));
  assert.ok(mapSource.includes('area.mapLabel'), 'harita alt bölge etiketini yazmıyor');
  assert.equal(SUB_AREAS['grade-12-wing'].mapLabel, '12. Sınıf Bölümü (geçici konum)');
});
