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
    assert.ok((perFloor.get(floor.id) || 0) > 30, `${floor.id} mobilya`);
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
