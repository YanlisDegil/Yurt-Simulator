import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld, itemBounds } from '../../src/world/assemble.js';
import { MATERIAL_KEYS } from '../../src/render/material-keys.js';

const plan = buildPlan();
const world = assembleWorld(plan);
const allowed = new Set(MATERIAL_KEYS);

test('montaj: parçalar sonlu ve malzeme anahtarları kayıtlı', () => {
  // Öğrenci odaları sadeleşti (4 yatak + 2 dolap + 1 masa + 1 çöp); parça sayısı
  // bu yüzden düştü ama dünya hâlâ tam donanımlı.
  assert.ok(world.parts.length > 2400, `parça ${world.parts.length}`);
  for (const part of world.parts) {
    assert.ok(allowed.has(part.mat), `malzeme ${part.mat}`);
    for (const value of part.c) assert.ok(Number.isFinite(value), 'konum NaN');
    if (part.kind === 'box') {
      for (const value of part.s) assert.ok(Number.isFinite(value) && value > 0, 'ölçü');
    } else {
      assert.ok(part.r > 0 && part.h > 0);
    }
  }
});

test('çarpışma kutuları ve yürüme yüzeyleri geçerli', () => {
  assert.ok(world.colliders.length > 300);
  assert.ok(world.walkables.length >= 80);
  for (const c of world.colliders) {
    assert.ok(c.maxX > c.minX && c.maxZ > c.minZ && c.maxY > c.minY, c.tag);
    assert.ok(Number.isFinite(c.minY) && Number.isFinite(c.maxY));
  }
  for (const w of world.walkables) {
    assert.ok(w.maxX > w.minX && w.maxZ > w.minZ, w.tag);
    assert.ok(Number.isFinite(w.y));
  }
});

test('mobilya yerleşimi uyarısız ve tüm katlarda', () => {
  assert.equal(world.layout.warnings.length, 0, JSON.stringify(world.layout.warnings.slice(0, 3)));
  // Kullanıcı kuralı (görev 13): koridor/hol bankları, saksılar ve fazladan
  // çalışma masaları kaldırıldığı için toplam eşya sayısı 349'a indi; eşik
  // gerçek sayıya göre tutulur (uydurma değil, ölçülmüş değer).
  assert.ok(world.layout.items.length > 330, `eşya ${world.layout.items.length}`);
  const perFloor = new Map();
  for (const item of world.layout.items) {
    perFloor.set(item.floorId, (perFloor.get(item.floorId) || 0) + 1);
  }
  for (const floor of plan.floors) {
    // ALAN 06: bodrumda işlev iddia eden eşya konmaz; yalnız nötr güvenlik/oturma
    // donanımı vardır. Diğer katlarda tam mobilya beklenir.
    const minimum = floor.id === 'basement' ? 6 : 30;
    assert.ok((perFloor.get(floor.id) || 0) > minimum, `${floor.id} mobilya`);
  }
  const types = new Set(world.layout.items.map((i) => i.type));
  // Ranza kaldırıldı (kullanıcı: tek kişilik yataklar).
  assert.ok(types.has('bed') && types.has('desk') && types.has('chair') && types.has('sink'));
});

test('mobilya öğeleri odalarının içinde kalır', () => {
  for (const item of world.layout.items) {
    const floor = plan.floors.find((f) => f.id === item.floorId);
    const room = floor.rooms.find((r) => r.id === item.roomId);
    assert.ok(room, `oda bulunamadı ${item.roomId}`);
    if (item.mount) continue;
    const bounds = itemBounds(item, 0);
    const inside = room.rects.some((r) => {
      return (
        bounds.minX >= r.minX - 0.08 &&
        bounds.maxX <= r.maxX + 0.08 &&
        bounds.minZ >= r.minZ - 0.08 &&
        bounds.maxZ <= r.maxZ + 0.08
      );
    });
    assert.ok(inside, `${item.type} (${item.id}) oda dışında`);
  }
});

test('montaj deterministik', () => {
  const again = assembleWorld(buildPlan());
  assert.equal(again.parts.length, world.parts.length);
  assert.equal(again.colliders.length, world.colliders.length);
  assert.deepEqual(again.stats, world.stats);
});

test('aydınlatma ve tabelalar üretilmiş', () => {
  assert.ok(world.lights.length > 30);
  assert.ok(world.signs.length > 20);
  for (const sign of world.signs) {
    assert.ok(sign.text.length > 0);
    assert.ok(sign.normal.length === 2);
  }
});

test('Tur B: duvara asılan eşyalar zeminde durmaz (montaj yüksekliği)', () => {
  const elevationOf = (floorId) => world.plan.floors.find((f) => f.id === floorId)?.elevation ?? 0;
  const mounted = world.parts.filter((p) => p.mount);
  assert.ok(mounted.length > 60, `montajlı parça ${mounted.length}`);
  for (const part of mounted) {
    const base = elevationOf(part.floorId);
    assert.ok(part.c[1] > base + 0.9, `montajlı parça zemine yakın: y=${part.c[1]} (kat ${part.floorId})`);
  }
  // Posterler masa hizasının üstünde, saatler baş hizasının üstünde olmalı.
  const clockParts = world.layout.items.filter((i) => i.type === 'wallClock');
  assert.ok(clockParts.length >= 3, `duvar saati ${clockParts.length}`);
  // Kullanıcı kuralı: öğrenci odalarında pano/poster YOK. Posterler yalnızca
  // ortak alanlarda bulunabilir.
  const studentRooms = new Set(
    world.plan.floors.flatMap((f) => f.rooms.map((r) => r.id)).filter((id) => /^l1-room-10\d$|^l2-room-10\d$/.test(id))
  );
  const postersInRooms = world.layout.items.filter((i) => i.type === 'poster' && studentRooms.has(i.roomId));
  assert.equal(postersInRooms.length, 0, `öğrenci odasında poster var: ${postersInRooms.length}`);
});

test('öğrenci odaları standart: 4 yatak, 2 dolap, 1 masa, 1 çöp kutusu', () => {
  const counts = {};
  for (const item of world.layout.items) counts[item.type] = (counts[item.type] || 0) + 1;
  const rooms = world.plan.floors
    .flatMap((f) => f.rooms)
    .filter((room) => /^l1-room-10\d$|^l2-room-10\d$/.test(room.id))
    // r23 — referans plan: 107 "Boş Oda" (eşyasız).
    .filter((room) => room.id !== 'l1-room-107');
  assert.ok(rooms.length >= 7, `öğrenci odası ${rooms.length}`);
  assert.deepEqual(
    world.layout.items.filter((item) => item.roomId === 'l1-room-107'),
    [],
    'boş odada eşya var'
  );
  assert.equal(counts.bunk || 0, 0, 'ranza kalmamalı (kullanıcı: tek kişilik yatak)');
  for (const room of rooms) {
    const items = world.layout.items.filter((item) => item.roomId === room.id);
    const byType = (type) => items.filter((item) => item.type === type).length;
    assert.equal(byType('bed'), 4, `${room.id}: dört yatak yok`);
    assert.equal(byType('wardrobe'), 2, `${room.id}: iki dolap yok`);
    assert.equal(byType('desk'), 1, `${room.id}: tek masa yok`);
    assert.equal(byType('bin'), 1, `${room.id}: çöp kutusu yok`);
  }
  assert.ok(counts.studyTable >= 2, `etüt masası ${counts.studyTable}`);
  assert.ok(world.layout.warnings.length === 0, 'yerleşim uyarısı var');
});

test('Tur C: kit nesneleri primitif hattan çıkarıldı, çarpışmalar aynı', () => {
  const kitTypes = new Set(['chair', 'desk', 'bed', 'wardrobe', 'table', 'bookshelf', 'bin', 'plant', 'bench', 'waterDispenser', 'washer', 'dryingRack']);
  assert.ok(world.kitPlacements.length > 150, `kit yerleşimi ${world.kitPlacements.length}`);
  for (const placement of world.kitPlacements) {
    assert.ok(kitTypes.has(placement.type), `beklenmeyen kit türü: ${placement.type}`);
    for (const key of ['x', 'z', 'elevation', 'rotY', 'w', 'd', 'h']) {
      assert.ok(Number.isFinite(placement[key]), `${placement.type}: ${key} sayı değil`);
    }
    assert.ok(placement.floorId && placement.roomId, `${placement.type}: kat/oda yok`);
  }
  // `bed` parametrik üretilir (kit parçası yok); eşitlik yalnız GLB'li türler için.
  const glbTypes = new Set([...kitTypes].filter((type) => type !== 'bed'));
  const primitiveItems = world.layout.items.filter((i) => glbTypes.has(i.type));
  assert.equal(primitiveItems.length, world.kitPlacements.length + primitiveItems.filter((i) => i.mount).length);
  assert.ok(world.stats.kitItems > 150, `stats.kitItems ${world.stats.kitItems}`);
  // Kit kapalıyken parça sayısı daha yüksek, çarpışma kutuları aynı olmalı.
  const primitiveOnly = assembleWorld(plan, { kit: false });
  assert.equal(primitiveOnly.kitPlacements.length, 0);
  assert.ok(primitiveOnly.stats.totalParts > world.stats.totalParts, 'kit parça sayısını azaltmalı');
  assert.equal(primitiveOnly.colliders.length, world.colliders.length);
});

test('Tur C: kit yerleşimleri odalarının içinde', () => {
  const rooms = new Map();
  for (const floor of world.plan.floors) {
    for (const room of floor.rooms) rooms.set(room.id, room);
  }
  for (const placement of world.kitPlacements) {
    const room = rooms.get(placement.roomId);
    assert.ok(room, `oda yok: ${placement.roomId}`);
    const { minX, maxX, minZ, maxZ } = room.bounds;
    assert.ok(placement.x >= minX - 0.01 && placement.x <= maxX + 0.01, `${placement.type}: x oda dışında`);
    assert.ok(placement.z >= minZ - 0.01 && placement.z <= maxZ + 0.01, `${placement.type}: z oda dışında`);
  }
});
