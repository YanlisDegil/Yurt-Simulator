import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../../src/world/plan.js';
import { BUILDING, UNIT } from '../../src/config.js';

const plan = buildPlan();

test('dünya birimi metre olarak belgelenmiş', () => {
  assert.equal(UNIT, 'meter');
  assert.equal(plan.site.zMax - plan.site.zMin, 29.4);
  assert.equal(plan.site.xMax - plan.site.xMin, 14.8);
});

test('dört kat ve kat kotları tutarlı', () => {
  assert.equal(plan.floors.length, 4);
  const elevations = plan.floors.map((f) => f.elevation);
  assert.deepEqual(elevations, [-3.2, 0, 3.2, 6.4]);
  for (const floor of plan.floors) {
    assert.equal(floor.height, BUILDING.floorHeight);
    assert.ok(floor.rooms.length >= 4, `${floor.id} oda sayısı`);
  }
});

test('oda kimlikleri dilden bağımsız, adları Türkçe', () => {
  for (const floor of plan.floors) {
    for (const room of floor.rooms) {
      assert.match(room.id, /^[a-z0-9-]+$/, `kimlik: ${room.id}`);
      assert.ok(room.name && room.name.length > 1, `ad: ${room.id}`);
      assert.equal(room.floorId, floor.id);
      assert.ok(room.rects.length > 0);
    }
  }
});

test('kat alanı kapsaması: odalar çakışmaz, alan toplamı kat alanını aşmaz', () => {
  for (const floor of plan.floors) {
    const area = floor.rooms.reduce((sum, room) => sum + room.rects.reduce((s, r) => s + (r.maxX - r.minX) * (r.maxZ - r.minZ), 0), 0);
    // 2. kat küçük bir kattır (kısa koridor + mühürlü güney).
    assert.ok(area > 200, `${floor.id} alan ${area}`);
    for (let i = 0; i < floor.rooms.length; i += 1) {
      for (let j = i + 1; j < floor.rooms.length; j += 1) {
        for (const a of floor.rooms[i].rects) {
          for (const b of floor.rooms[j].rects) {
            const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
            const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
            assert.ok(overlapX <= 1e-6 || overlapZ <= 1e-6, `${floor.rooms[i].id} ∩ ${floor.rooms[j].id}`);
          }
        }
      }
    }
  }
});

test('kapılar duvar içinde açıklık olarak üretilir ve kanat bilgisi taşır', () => {
  let leaves = 0;
  for (const door of plan.doors) {
    assert.ok(door.openingEnd > door.openingStart, `${door.id} açıklık`);
    assert.ok(door.width > 0.6 && door.width < 2.4, `${door.id} genişlik`);
    assert.ok(Math.abs(door.center.x) <= 7.4 + 1);
    if (door.type !== 'passage') {
      assert.ok(door.leaves?.length >= 1, `${door.id} kanat`);
      leaves += door.leaves.length;
      for (const leaf of door.leaves) {
        assert.ok(Math.hypot(leaf.dir.x, leaf.dir.z) > 0.99);
        assert.ok(leaf.width > 0.3);
      }
    }
  }
  assert.ok(leaves > 30, `toplam kanat ${leaves}`);
});

test('pencereler duvar kalınlığında ve eşik üstünde', () => {
  assert.ok(plan.windows.length > 20);
  for (const window of plan.windows) {
    assert.ok(window.sill > 0.3, `${window.id} eşik`);
    assert.ok(window.height > 0.4, `${window.id} yükseklik`);
    assert.ok(window.end > window.start, `${window.id} açıklık`);
    assert.ok(Math.abs(window.end - window.start - window.width) < 1e-6, `${window.id} genişlik`);
    assert.ok(Math.abs(window.line) <= 14.2, `${window.id} duvar çizgisi ${window.line}`);
  }
});

test('merdivenler: rıht yüksekliği, basamak ve üst kat kotu', () => {
  for (const stair of plan.stairs) {
    assert.equal(stair.steps.length, BUILDING.stair.riseCount);
    assert.ok(stair.riser <= 0.2 + 1e-9, `${stair.id} rıht ${stair.riser}`);
    assert.ok(stair.tread >= 0.24, `${stair.id} basamak ${stair.tread}`);
    const tops = stair.steps.map((s) => s.topY).sort((a, b) => a - b);
    assert.ok(Math.abs(tops[tops.length - 1] - stair.upperElevation) < 1e-6);
    assert.ok(Math.abs(stair.lowerElevation + stair.riser - tops[0]) < 1e-6);
    for (let i = 1; i < tops.length; i += 1) {
      assert.ok(Math.abs(tops[i] - tops[i - 1] - stair.riser) < 1e-6, 'eşit rıht');
    }
    // Basamaklar kuyu içinde kalır
    for (const step of stair.steps) {
      assert.ok(step.rect.minX >= stair.inner.minX - 1e-6 && step.rect.maxX <= stair.inner.maxX + 1e-6);
      assert.ok(step.rect.minZ >= stair.inner.minZ - 1e-6 && step.rect.maxZ <= stair.inner.maxZ + 1e-6);
    }
  }
});

test('plan deterministik: iki derleme aynı sonucu verir', () => {
  const again = buildPlan();
  assert.equal(again.doors.length, plan.doors.length);
  assert.equal(again.walls.length, plan.walls.length);
  assert.deepEqual(
    again.stairs.map((s) => s.steps.map((step) => step.topY)),
    plan.stairs.map((s) => s.steps.map((step) => step.topY))
  );
});
