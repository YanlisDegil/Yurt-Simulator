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
  assert.equal(migrateRoomId('level-1-room-108', known), 'l1-study');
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

test('11 — 1. kat sağ (batı) blok sırası: ortak tuvalet, çamaşır odası, 101–104', () => {
  assert.deepEqual(ordered(level1, 'west'), [
    'l1-wet',
    'l1-tennis',
    'l1-room-101',
    'l1-room-102',
    'l1-room-103',
    'l1-room-104'
  ]);
  const labels = ['l1-wet', 'l1-tennis', 'l1-teacher', 'l1-room-101', 'l1-room-105'].map(
    (id) => plan.doors.find((d) => d.id === `d-${id}`).label
  );
  // r20 (kullanıcı kuralı): AYRI BANYO ODASI YOK. Islak hacim tek ve uzun bir
  // "Ortak Tuvalet" bloğudur; duşlar bu bloğun İÇİNDEDİR. Etiket TUVALET.
  assert.deepEqual(labels, ['TUVALET', 'ÇAMAŞIR', 'ÖĞRETMEN', '101', '105']);
  const wet = level1.rooms.find((r) => r.id === 'l1-wet');
  assert.equal(wet.name, 'Ortak Tuvalet');
  assert.equal(
    level1.rooms.some((r) => /banyo/i.test(r.name)),
    false,
    'banyo adlı ayrı oda kalmamalı'
  );
  // Kullanıcı kararı: tenis odası adı ÇAMAŞIR ODASI oldu; ıslak hacim bu odadan
  // ayrı, merdivenin yanındaki tek blokta toplandı.
  const laundry = level1.rooms.find((r) => r.id === 'l1-tennis');
  assert.equal(laundry.name, 'Çamaşır Odası');
  assert.equal(level1.rooms.filter((r) => r.kind === 'wet').length, 1, '1. katta tek ıslak hacim bloğu olmalı');
});

test('11 — 1. kat sol (doğu) blokta merdiven sahanlığı, etüt salonu, öğretmen, 105–107', () => {
  assert.deepEqual(ordered(level1, 'east'), [
    'l1-stair-head',
    'l1-study',
    'l1-teacher',
    'l1-room-105',
    'l1-room-106',
    'l1-room-107'
  ]);
});

test('11 — bütün öğrenci odaları aynı büyüklükte ve aynı mobilya düzeninde', () => {
  const studentRooms = plan.floors
    .flatMap((floor) => floor.rooms)
    .filter((room) => /^l1-room-10\d$|^l2-room-10\d$/.test(room.id));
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

test('13 — çamaşır odası ekipmanı (eski tenis odası) ve mini oyun', () => {
  const types = itemsOf('l1-tennis').map((i) => i.type);
  // Görev 3: oda ÇAMAŞIR ODASI oldu — makineler, kurutmalık, katlama tezgâhı,
  // temizlik lavabosu şart. Tenis ekipmanı (raketlik + top sepeti) kalabilir.
  for (const required of ['washer', 'dryingRack', 'counter', 'mopSink', 'rackStand', 'ballBasket']) {
    assert.ok(types.includes(required), `çamaşır odasında ${required} yok`);
  }
  assert.ok(types.filter((t) => t === 'washer').length >= 2, 'çamaşır makinesi az');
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

test('15 — etüt salonu donanımı ve Semih durağı', () => {
  const items = itemsOf('l1-study');
  const types = new Set(items.map((i) => i.type));
  for (const required of ['studyTable', 'chair', 'whiteboard', 'noticeboard', 'wallClock', 'waterDispenser']) {
    assert.ok(types.has(required), `etüt salonunda ${required} yok`);
  }
  const tables = items.filter((i) => i.type === 'studyTable');
  assert.ok(tables.length >= 4, `etüt masası ${tables.length}`);
  const semih = NPC_DEFINITIONS.find((n) => n.id === 'semih');
  const station = semih.stations._default;
  const room = level1.rooms.find((r) => r.id === 'l1-study');
  assert.equal(station.roomId, 'l1-study');
  assert.ok(station.x > room.bounds.minX && station.x < room.bounds.maxX, 'Semih salonun dışında');
  assert.ok(station.z > room.bounds.minZ && station.z < room.bounds.maxZ, 'Semih salonun dışında');
});

test('16 — 12. sınıf bölümü solda tek oda, alt bölge tanımı', () => {
  const wing = level2.rooms.filter((r) => r.id.startsWith('l2-g12'));
  assert.equal(wing.length, 1, 'bölümde tek oda olmalı (kullanıcı tarifi: solda bir oda)');
  for (const room of wing) {
    assert.equal(room.provisional, true);
    assert.equal(room.name, '12. Sınıf Odası');
  }
  assert.ok(level2.rooms.some((r) => r.id === 'l2-wet'), 'banyo bloğu yok');
  assert.equal(SUB_AREAS['grade-12-wing'].floorId, 'level-2');
  assert.equal(SUB_AREAS['grade-12-wing'].raisesFloorCount, false);
  assert.deepEqual([...SUB_AREAS['grade-12-wing'].roomIds], ['l2-g12']);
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

test('11 — her odanın kapı karşısı duvarında pencere var (gün ışığı)', () => {
  // Görev 11: "kapının karşısındaki duvarda pencere olsun, ışık alsın; geometri
  // kapatmasın." Bodrum hariç bütün odalarda kapı duvarının KARŞISINDA en az
  // bir pencere bulunur; pencere duvara gömülüdür, dolaşımı kapatmaz.
  const oppo = { west: 'east', east: 'west', north: 'south', south: 'north' };
  const problems = [];
  for (const floor of plan.floors) {
    if (floor.id === 'basement') continue;
    for (const room of floor.rooms) {
      if (room.kind === 'corridor' || room.kind === 'stair') continue;
      const b = room.bounds;
      const doors = floor.doors.filter((d) => {
        const c = d.center;
        const nearX = Math.min(Math.abs(c.x - b.minX), Math.abs(c.x - b.maxX)) < 0.4;
        const nearZ = Math.min(Math.abs(c.z - b.minZ), Math.abs(c.z - b.maxZ)) < 0.4;
        const inZ = c.z > b.minZ - 0.4 && c.z < b.maxZ + 0.4;
        const inX = c.x > b.minX - 0.4 && c.x < b.maxX + 0.4;
        return (nearX && inZ) || (nearZ && inX);
      });
      if (!doors.length) continue;
      const walls = doors.map((d) => {
        if (Math.abs(d.line - b.minX) < 0.4) return 'west';
        if (Math.abs(d.line - b.maxX) < 0.4) return 'east';
        if (Math.abs(d.line - b.minZ) < 0.4) return 'north';
        return 'south';
      });
      const wanted = new Set(walls.map((w) => oppo[w]));
      const sides = floor.windows.filter((w) => room.cells.includes(w.cellId)).map((w) => w.side);
      if (!sides.some((side) => wanted.has(side))) {
        problems.push(`${room.id}: kapı ${walls.join('/')}, pencere ${sides.join(',') || 'yok'}`);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join('; '));
});

test('r20 — koridor başı: kapısız merdiven geçişi, tek uzun ortak tuvalet, arada boşluk yok', () => {
  for (const floor of [level1, level2]) {
    const doors = plan.doors.filter((d) => d.floorId === floor.id);
    // 1) Koridorun kuzey duvarındaki ikinci merdiven açıklığı KALDIRILDI.
    assert.equal(doors.some((d) => /corridor-stair/.test(d.id ?? '')), false,
      `${floor.id}: koridor→merdiven ikinci açıklığı hâlâ var`);
    // Duvarda koridor genişliğinde açıklık kalmadı: koridorun kuzey duvarı sağlam.
    const corridor = floor.rooms.find((r) => r.kind === 'corridor');
    const b = corridor.bounds;
    const northOpenings = doors.filter((d) => d.wallDir === 'x' && Math.abs(d.line - b.minZ) < 0.01);
    for (const opening of northOpenings) {
      const overlapsCorridor = opening.openingStart < b.maxX - 0.02 && opening.openingEnd > b.minX + 0.02;
      assert.equal(overlapsCorridor, false, `${floor.id}: koridorun kuzey duvarında açıklık var (${opening.id})`);
    }
    // 2) Merdivene tek bağlantı: sahanlık holünün açıklığı (SAĞDAKİ kapı) duruyor.
    const stairLink = doors.find((d) => /stair-head/.test(d.id ?? '') && d.type === 'passage' && d.wallDir === 'x');
    assert.ok(stairLink, `${floor.id}: sahanlık → merdiven açıklığı yok`);
    // 3) Banyo+tuvalet tek blok, kapısı koridor BAŞINDA (güney oda sırasında değil).
    const wet = floor.rooms.filter((r) => r.kind === 'wet');
    assert.equal(wet.length, 1, `${floor.id}: tek ıslak hacim olmalı`);
    const wetDoor = doors.find((d) => d.id === `d-${wet[0].id}`);
    assert.ok(wetDoor, `${floor.id}: banyo kapısı yok`);
    assert.ok(wetDoor.center.z < b.minZ + 3.6, `${floor.id}: banyo kapısı koridor başında değil`);
    assert.equal(wetDoor.wallDir, 'z', `${floor.id}: banyo kapısı koridorun yan duvarından olmalı`);
    assert.equal(wetDoor.label, 'TUVALET');
  }
  // 4) Kabukta tek merdiven açıklığı kaldı: z=-9.2 duvarında koridor aralığında boşluk yok.
  const parts = world.parts.filter((p) => p.mat === 'wall' && Math.abs((p.c?.[2] ?? 0) + 9.2) < 0.01 && p.c[1] > 3 && p.c[1] < 6.6);
  const covered = parts.some((p) => Math.abs(p.c[0] - -1.51) < 1.2 && p.s[0] > 5);
  assert.equal(covered, true, 'koridorun kuzey duvarı tek parça değil');
});
