import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../../src/world/plan.js';
import { createLocator } from '../../src/world/locate.js';

const plan = buildPlan();
const locator = createLocator(plan);

test('aynı X/Z, farklı Y → farklı kat kimliği', () => {
  const at = (y) => locator.locate(0, y, 4).floorId;
  assert.equal(at(-3.0), 'basement');
  assert.equal(at(0.2), 'ground');
  assert.equal(at(3.4), 'level-1');
  assert.equal(at(6.6), 'level-2');
  const ids = new Set([at(-3), at(0.2), at(3.4), at(6.6)]);
  assert.equal(ids.size, 4);
});

test('oda çözümlemesi Türkçe ad döndürür', () => {
  const at = locator.locate(0, 0.2, 4);
  assert.equal(at.room.id, 'g-corridor');
  assert.match(at.room.name, /[A-Za-zÇĞİÖŞÜçğıöşü]/);
  assert.equal(at.floorLabel, 'Giriş Katı');
});

test('oda merkezleri doğru odaya düşer', () => {
  for (const floor of plan.floors) {
    for (const room of floor.rooms) {
      const rect = room.rects[0];
      const cx = (rect.minX + rect.maxX) / 2;
      const cz = (rect.minZ + rect.maxZ) / 2;
      const found = locator.roomAt(cx, cz, floor.id);
      assert.ok(found, `${room.id} bulunamadı`);
      assert.equal(found.id, room.id, `${room.id} yerine ${found.id}`);
    }
  }
});

test('bina dışı konum uydurma oda döndürmez', () => {
  const at = locator.locate(50, 0.2, 50);
  assert.equal(at.floorId, null);
  assert.equal(at.room, null);
  assert.equal(locator.describe(50, 0.2, 50), 'Bina dışı');
});

test('kat etiketleri Türkçe ve benzersiz', () => {
  const labels = plan.floors.map((f) => f.label);
  assert.equal(new Set(labels).size, 4);
  for (const label of labels) assert.match(label, /[A-Za-zÇĞİÖŞÜ]/);
});
