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
 * Gerçek yurt planına göre 1. kat programı sabittir: koridorun sağında
 * (batı blok) ortak banyo → tenis → öğretmen odası → 101–105, solunda (doğu
 * blok) etüt salonu → 106 → 107. Sol tarafta 108 yoktur.
 * 2. kat henüz geçici (provisional) düzendedir; bir sonraki adımda yeniden
 * düzenlenecek ve testler o zaman güncellenecek.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const locator = createLocator(plan);
const level1 = plan.floorsById['level-1'];
const level2 = plan.floorsById['level-2'];
const itemsOf = (roomId) => world.layout.items.filter((i) => i.roomId === roomId);
const ordered = (floor, side) =>
  floor.rooms
    .filter((r) => r.kind !== 'corridor' && r.kind !== 'stair')
    .filter((r) => (side === 'west' ? r.bounds.maxX <= -1.15 + 1e-6 : r.bounds.minX >= 1.15 - 1e-6))
    .sort((a, b) => a.bounds.minZ - b.bounds.minZ)
    .map((r) => r.id);

test('10 — 1. kat oda numaraları 101–107, 108 yok', () => {
  const ids = level1.rooms.map((r) => r.id);
  for (let i = 101; i <= 107; i += 1) {
    assert.ok(ids.includes(`l1-room-${i}`), `1. katta ${i} yok`);
  }
  assert.ok(!ids.includes('l1-room-108'), '1. katta 108 olmamalı (etüt salonu yer kaplıyor)');
  const labels = level1.doors.map((d) => d.label).filter(Boolean);
  for (let i = 101; i <= 107; i += 1) {
    assert.ok(labels.includes(String(i)), `${i} kapı etiketi yok`);
  }
  assert.ok(!labels.includes('108'), '108 kapı etiketi var');
});

test('10 — eski oda kimlikleri göç eder, bilinmeyen kimlik çökmez', () => {
  assert.ok(Object.keys(LEGACY_ROOM_MAP).length >= 20);
  const known = new Set(plan.floors.flatMap((f) => f.rooms.map((r) => r.id)));
  assert.equal(migrateRoomId('level-1-room-101', known), 'l1-room-101');
  assert.equal(migrateRoomId('level-1-room-d', known), 'l1-room-104');
  assert.equal(migrateRoomId('level-1-room-108', known), 'l2-study');
  assert.equal(migrateRoomId('l1-wet', known), 'l1-wet-a');
  assert.equal(migrateRoomId('l1-study', known), 'l2-study');
  assert.equal(migrateRoomId('level-2-room-201', known), 'l2-room-101');
  assert.equal(migrateRoomId('l2-room-101', known), 'l2-room-101');
  assert.equal(migrateRoomId('l2-tennis', known), 'l2-study');
  assert.equal(migrateRoomId('l2-g12-2', known), 'l2-g12');
  assert.equal(migrateRoomId('oda-yok-99', known), null);

  const saved = migrateSaveLocation({ roomId: 'level-1-room-104', floorId: 'level-1' }, plan);
  assert.equal(saved.roomId, 'l1-room-104');
  assert.equal(saved.migrated, true);
  assert.equal(saved.fallback, false);

  const broken = migrateSaveLocation({ roomId: 'oda-yok-99', floorId: 'level-1' }, plan);
  assert.equal(broken.fallback, true);
  assert.equal(broken.roomId, 'level-1-corridor');
});

test('r27 — 1. kat batı sırası: çamaşır, öğretmen, 101–103, mescit (referans plan)', () => {
  // Referans planın ALT sırası: Tenis/Çamaşır → Öğretmen Odası → 101 → 102 → 103 → Mescit.
  assert.deepEqual(ordered(level1, 'west'), [
    'l1-tennis',
    'l1-teacher',
    'l1-room-101',
    'l1-room-102',
    'l1-room-103',
    'l1-mescit'
  ]);
  const labelOf = (id) => plan.doors.find((d) => d.id === `d-${id}`).label;
  assert.deepEqual(
    ['l1-tennis', 'l1-teacher', 'l1-room-101', 'l1-mescit'].map(labelOf),
    ['ÇAMAŞIR', 'ÖĞRETMEN', '101', 'MESCİT']
  );
  const laundry = level1.rooms.find((r) => r.id === 'l1-tennis');
  assert.equal(laundry.name, 'Tenis / Çamaşır Odası');
  // r25 kullanıcı kuralı: odada yalnızca masa tenisi masası var (çamaşır yok).
  const types = itemsOf('l1-tennis').map((i) => i.type);
  assert.deepEqual(types, ['tableTennis'], 'tenis odasında yalnız masa tenisi olmalı');
  const mescit = level1.rooms.find((r) => r.id === 'l1-mescit');
  assert.equal(mescit.kind, 'prayer');
  const mescitItems = itemsOf('l1-mescit').map((i) => i.type);
  assert.ok(mescitItems.includes('rug'), 'mescitte halı yok');
  assert.ok(mescitItems.includes('bookshelf'), 'mescitte kitaplık yok');
});

test('r27 — 1. kat doğu sırası: sahanlık, tuvalet A, tuvalet B, 106–104, boş oda', () => {
  // Referans planın ÜST sırası: Tuvalet A · Merdivenler · Tuvalet B · 106 · 105 · 104 · Boş Oda.
  // Katın güney ucundaki Tuvalet C bu sıranın devamı değildir: tam genişlikte
  // bloktur ve koridorun bittiği duvarın arkasındadır (`l1-wet-c`, ayrı testte).
  assert.deepEqual(ordered(level1, 'east'), [
    'l1-stair-head',
    'l1-wet-a',
    'l1-wet-b',
    'l1-room-106',
    'l1-room-105',
    'l1-room-104',
    'l1-room-107'
  ]);
  // Sahanlıkta mobilya yok (kullanıcı kuralı).
  assert.deepEqual(itemsOf('l1-stair-head'), []);
  // Boş oda: hiç eşya yok.
  assert.deepEqual(itemsOf('l1-room-107'), []);
});

test('11 — bütün öğrenci odaları aynı büyüklükte ve aynı mobilya düzeninde', () => {
  const studentRooms = plan.floors
    .flatMap((floor) => floor.rooms)
    .filter((room) => /^l1-room-10\d$|^l2-room-10\d$/.test(room.id))
    .filter((room) => room.id !== 'l1-room-107'); // boş oda: eşyasız

  assert.ok(studentRooms.length >= 7, `öğrenci odası ${studentRooms.length}`);
  const areas = studentRooms.map((room) => (room.bounds.maxX - room.bounds.minX) * (room.bounds.maxZ - room.bounds.minZ));
  const min = Math.min(...areas);
  const max = Math.max(...areas);
  assert.ok(max - min < 0.1, `oda alanları eşit değil: ${areas.map((a) => a.toFixed(2)).join(', ')}`);
  // Odalar eski 13.9 m²'lik düzenden büyük olmalı.
  assert.ok(min > 15, `odalar büyümedi: ${min.toFixed(2)} m²`);
  for (const room of studentRooms) {
    const types = itemsOf(room.id).map((item) => item.type);
    assert.equal(types.filter((t) => t === 'bed').length, 4, `${room.id}: dört yatak yok`);
    assert.equal(types.filter((t) => t === 'bunk').length, 0, `${room.id}: ranza olmamalı`);
    assert.equal(types.filter((t) => t === 'wardrobe').length, 2, `${room.id}: iki dolap yok`);
    assert.equal(types.filter((t) => t === 'desk').length, 1, `${room.id}: tek masa yok`);
    assert.equal(types.filter((t) => t === 'bin').length, 1, `${room.id}: çöp kutusu yok`);
    for (const forbidden of ['shelf', 'wallShelf', 'poster', 'rug', 'curtain', 'noticeboard']) {
      assert.equal(types.filter((t) => t === forbidden).length, 0, `${room.id}: ${forbidden} olmamalı`);
    }
  }
});

test('11 — merdivenden çıkınca ara yatay hol yok, doğrudan dikey koridor var', () => {
  for (const floor of [level1, level2]) {
    const hall = floor.rooms.find((r) => r.id === `${floor.id}-hall`);
    assert.ok(!hall, `${floor.id}: eski yatay hol hâlâ duruyor`);
    const corridor = floor.cells.find((c) => c.id === `${floor.id}-corridor`);
    assert.ok(corridor, `${floor.id}: koridor yok`);
    // Koridor kuzeyde merdiven sahanlığına kadar uzanır (ara hol bandı yok).
    assert.ok(corridor.rect.minZ <= -9.2 + 1e-6, `${floor.id}: koridor merdivene ulaşmıyor`);
    const stairHead = floor.cells.find((c) => c.id === `c-${floor.id.replace('level-', 'l')}-stair-head`);
    assert.ok(stairHead, `${floor.id}: merdiven sahanlığı yok`);
    // Sahanlık sığdır: yatay koridor değil, yalnızca merdiven önü.
    const depth = stairHead.rect.maxZ - stairHead.rect.minZ;
    assert.ok(depth <= 1.5, `${floor.id}: sahanlık çok derin (${depth.toFixed(2)} m) — yatay hol olur`);
  }
});

test('11 — 1. kat hücreleri çakışmaz ve koridor açık', () => {
  for (const floor of [level1, level2]) {
    const rects = floor.cells.map((c) => c.rect);
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
        const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
        assert.ok(ox <= 1e-6 || oz <= 1e-6, `${floor.cells[i].id} ∩ ${floor.cells[j].id}`);
      }
    }
  }
});

test('12 — oda 102 oyuncunun odası ve doğuş içinde', () => {
  const room = level1.rooms.find((r) => r.id === 'l1-room-102');
  assert.ok(room, 'oda 102 yok');
  assert.equal(room.name, 'Oda 102');
  assert.ok(room.bounds.maxX < 0, 'oda 102 batı blokta değil');
  const { x, y, z } = { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] };
  assert.equal(SPAWN.floorId, 'level-1');
  assert.equal(SPAWN.roomId, 'l1-room-102');
  assert.ok(x > room.bounds.minX && x < room.bounds.maxX);
  assert.ok(z > room.bounds.minZ && z < room.bounds.maxZ);
  const at = locator.locate(x, y, z);
  assert.equal(at.room.id, 'l1-room-102');
  // Kamera odanın içine (batıya) bakar: yataklar ve dolaplar görünür.
  assert.equal(SPAWN.yaw, Math.PI / 2);
});

test('12 — oda 102 kişisel eşyalarla döşeli', () => {
  const items = itemsOf('l1-room-102');
  const types = new Set(items.map((i) => i.type));
  for (const required of ['bed', 'pillow', 'blanket', 'wardrobe', 'desk', 'books', 'notebook', 'charger']) {
    assert.ok(types.has(required), `102'de ${required} yok`);
  }
  for (const item of items.filter((i) => i.type === 'pillow' || i.type === 'blanket')) {
    assert.ok(item.lift >= 0.5, `${item.type} ranza kotunda değil`);
    assert.equal(item.solid, false);
  }
});

test('13 — tenis odasında YALNIZCA masa tenisi masası var (r25 kullanıcı kuralı)', () => {
  const items = itemsOf('l1-tennis');
  const types = items.map((i) => i.type);
  // Kullanıcı düzeltmesi: çamaşır makinesi, kurutmalık, katlama tezgâhı, paspas
  // lavabosu, bank, çöp ve raketlik KALDIRILDI. Odada tek donanım masa tenisi.
  assert.deepEqual(types, ['tableTennis'], `tenis odasında beklenmeyen eşya: ${types.join(', ')}`);
  const table = items[0];
  assert.ok(Math.abs(table.w - 2.74) < 1e-6 && Math.abs(table.d - 1.52) < 1e-6, 'masa ölçüsü standart değil');
  // Oda hâlâ oyun salonu adını taşır (çamaşır odasına çevrilmedi).
  const tennisRoom = level1.rooms.find((r) => r.id === 'l1-tennis');
  assert.equal(tennisRoom.name, 'Tenis / Çamaşır Odası');
  const room = level1.rooms.find((r) => r.id === 'l1-tennis');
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
  const items = itemsOf('l1-teacher');
  const types = items.map((i) => i.type);
  for (const required of ['bed', 'nightstand', 'desk', 'chair', 'wardrobe', 'wallClock']) {
    assert.ok(types.includes(required), `öğretmen odasında ${required} yok`);
  }
  assert.ok(!types.includes('nameplate'), 'öğretmen odasında isimlik (kişisel bilgi) var');
  const room = level1.rooms.find((r) => r.id === 'l1-teacher');
  // Öğretmen odası artık gerçek programın parçası (geçici değil).
  assert.equal(room.provisional, false);
  assert.equal(room.label, 'ÖĞRETMEN');
});

test('r23 — etüt salonu 2. katta: donanım ve Semih durağı', () => {
  const study = plan.floorsById['level-2'].rooms.find((r) => r.id === 'l2-study');
  assert.ok(study, 'etüt salonu yok');
  // Referans planda 1. katta etüt salonu YOK.
  assert.equal(
    plan.floorsById['level-1'].rooms.some((r) => r.id === 'l1-study'),
    false,
    '1. katta etüt salonu kalmamalı'
  );
  const items = itemsOf('l2-study');
  const types = items.map((i) => i.type);
  assert.ok(types.filter((t) => t === 'studyTable').length >= 8, 'etüt salonunda studyTable yok');
  assert.ok(types.includes('chair'), 'sandalyeler yok');
  assert.ok(types.includes('whiteboard'), 'tahta yok');
  assert.ok(types.includes('waterDispenser'), 'sebil yok');
  const semih = NPC_DEFINITIONS.find((d) => d.id === 'semih');
  const station = semih.stations['study-1'];
  assert.equal(station.roomId, 'l2-study');
  assert.equal(station.pose, 'sit');
});

test('r23 — koridor başı: kapısız merdiven geçişi, üç ıslak hacim bloğu, boşluk yok', () => {
  // 1) Merdivene tek bağlantı: sahanlık holünün açıklığı (kanat yok).
  for (const floor of [level1, level2]) {
    const doors = plan.doors.filter((d) => d.floorId === floor.id);
    assert.equal(
      doors.some((d) => /corridor-stair/.test(d.id ?? '')),
      false,
      `${floor.id}: koridor→merdiven ikinci açıklığı hâlâ var`
    );
    const stairLink = doors.find((d) => /stair-head/.test(d.id ?? '') && d.type === 'passage');
    assert.ok(stairLink, `${floor.id}: sahanlık → merdiven açıklığı yok`);
  }
  // 2) Referans plan (r27): 1. katta ÜÇ ıslak hacim bloğu. A ve B üst sırada
  //    (sahanlığın hemen güneyinde A, arkasında B), C ise koridorun bittiği
  //    duvarın arkasındaki tam genişlikte hol. Her blocun tek kapısı vardır.
  const wets = level1.rooms.filter((r) => r.kind === 'wet').map((r) => r.id);
  assert.deepEqual(wets.sort(), ['l1-wet-a', 'l1-wet-b', 'l1-wet-c']);
  const stairHead = level1.rooms.find((r) => r.id === 'l1-stair-head');
  for (const id of wets) {
    const door = plan.doors.find((d) => d.id === `d-${id}`);
    assert.ok(door, `${id}: kapı yok`);
    if (id === 'l1-wet-c') {
      // Bitiş kapısı: koridora DİK duvarda (kullanıcı kuralı).
      assert.equal(door.wallDir, 'x', 'tuvalet holü kapısı koridorun bitiş duvarında olmalı');
      assert.equal(door.label, 'TUVALET HOLÜ');
    } else {
      assert.equal(door.wallDir, 'z', `${id}: kapı koridorun yan duvarından olmalı`);
      assert.equal(door.label, 'TUVALET');
    }
  }
  const bounds = (id) => level1.rooms.find((r) => r.id === id).bounds;
  const corridorBounds = level1.rooms.find((r) => r.kind === 'corridor').bounds;
  assert.ok(Math.abs(bounds('l1-wet-a').minZ - stairHead.bounds.maxZ) < 1e-6, 'tuvalet A sahanlığın güneyinde değil');
  assert.ok(Math.abs(bounds('l1-wet-b').minZ - bounds('l1-wet-a').maxZ) < 1e-6, 'tuvalet B tuvalet A\'nın arkasında değil');
  // Güney uçtaki hol tam genişliktedir ve koridorun bittiği duvara yaslanır.
  assert.ok(Math.abs(bounds('l1-wet-c').minZ - corridorBounds.maxZ) < 1e-6, 'tuvalet holü koridorun sonunda değil');
  assert.ok(bounds('l1-wet-c').minX < -7 && bounds('l1-wet-c').maxX > 7, 'tuvalet holü tam genişlikte değil');
  // 3) r25 kullanıcı kuralı: üç blok AYNI program — 3 duş + 3 alaturka tuvalet
  //    kabini + 3 lavabo. Klozet (batı tipi) hiçbir blokta yok.
  for (const id of ['l1-wet-a', 'l1-wet-b', 'l1-wet-c']) {
    const fixtures = itemsOf(id).map((i) => i.type);
    const count = (type) => fixtures.filter((t) => t === type).length;
    assert.equal(count('shower'), 3, `${id}: duş kabini 3 değil`);
    assert.equal(count('stall'), 3, `${id}: kabin 3 değil`);
    assert.equal(count('squatToilet'), 3, `${id}: alaturka tuvalet 3 değil`);
    assert.equal(count('sink'), 3, `${id}: lavabo 3 değil`);
    assert.equal(count('toilet'), 0, `${id}: klozet yasak`);
  }
  // 4) Kat hücreleri katı döşer: kapalı alan = gövde + merdiven kuyusu, boşluk yok.
  const areas = level1.cells.reduce(
    (sum, cell) => sum + (cell.rect.maxX - cell.rect.minX) * (cell.rect.maxZ - cell.rect.minZ),
    0
  );
  const slab = 14.8 * 23.2 + 2 * (5 * 4.8); // gövde + merdiven kuyusu + mühürlü boşluk
  assert.ok(Math.abs(areas - slab) < 1.0, `kat alanı kapanmıyor: ${areas.toFixed(1)} / ${slab.toFixed(1)}`);
});
