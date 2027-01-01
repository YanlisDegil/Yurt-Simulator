import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld, itemBounds } from '../../src/world/assemble.js';
import { MATERIAL_KEYS } from '../../src/render/material-keys.js';

const plan = buildPlan();
const world = assembleWorld(plan);
const allowed = new Set(MATERIAL_KEYS);

test('montaj: parçalar sonlu ve malzeme anahtarları kayıtlı', () => {
  assert.ok(world.parts.length > 3000, `parça ${world.parts.length}`);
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
  assert.ok(world.layout.items.length > 350);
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
  assert.ok(types.has('bunk') && types.has('desk') && types.has('chair') && types.has('sink'));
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
  const posters = world.layout.items.filter((i) => i.type === 'poster');
  assert.ok(posters.length >= 12, `poster ${posters.length}`);
});

test('Tur B: oda döşemesi zengin (lamba, terlik, çanta, çalışma masası)', () => {
  const counts = {};
  for (const item of world.layout.items) counts[item.type] = (counts[item.type] || 0) + 1;
  // Oda başına iki lamba: 9 öğrenci odası (1. kat 101-105, 2. kat 101-102 + 12. sınıf)
  assert.ok(counts.deskLamp >= 14, `masa lambası ${counts.deskLamp}`);
  assert.ok(counts.slippers >= 8, `terlik ${counts.slippers}`);
  assert.ok(counts.backpack >= 8, `sırt çantası ${counts.backpack}`);
  assert.ok(counts.wallShelf >= 8, `duvar rafı ${counts.wallShelf}`);
  assert.ok(counts.waterDispenser >= 3, `su sebili ${counts.waterDispenser}`);
  // Etüt salonu 2. katta tek sıra masa alır (oda 6.25 × 4.9 m); 2 masa × 6 sandalye.
  assert.ok(counts.studyTable >= 2, `etüt masası ${counts.studyTable}`);
  assert.ok(world.layout.warnings.length === 0, 'yerleşim uyarısı var');
});

test('Tur C: kit nesneleri primitif hattan çıkarıldı, çarpışmalar aynı', () => {
  const kitTypes = new Set(['chair', 'desk', 'bunk', 'wardrobe', 'table', 'bookshelf', 'bin', 'plant', 'bench', 'waterDispenser']);
  assert.ok(world.kitPlacements.length > 200, `kit yerleşimi ${world.kitPlacements.length}`);
  for (const placement of world.kitPlacements) {
    assert.ok(kitTypes.has(placement.type), `beklenmeyen kit türü: ${placement.type}`);
    for (const key of ['x', 'z', 'elevation', 'rotY', 'w', 'd', 'h']) {
      assert.ok(Number.isFinite(placement[key]), `${placement.type}: ${key} sayı değil`);
    }
    assert.ok(placement.floorId && placement.roomId, `${placement.type}: kat/oda yok`);
  }
  const primitiveItems = world.layout.items.filter((i) => kitTypes.has(i.type));
  assert.equal(primitiveItems.length, world.kitPlacements.length + primitiveItems.filter((i) => i.mount).length);
  assert.ok(world.stats.kitItems > 200, `stats.kitItems ${world.stats.kitItems}`);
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
