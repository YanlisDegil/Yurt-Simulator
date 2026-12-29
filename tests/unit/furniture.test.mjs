import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFurnitureItem, FURNITURE_TYPES } from '../../src/world/furniture.js';
import { MATERIAL_KEYS } from '../../src/render/material-keys.js';

const allowed = new Set(MATERIAL_KEYS);
const sample = { id: 'test', type: 'chair', w: 1, d: 0.6, h: 0.9, rotY: 0, opts: {} };

test('her mobilya türü geçerli parça üretir', () => {
  assert.ok(FURNITURE_TYPES.length >= 25, `tür sayısı ${FURNITURE_TYPES.length}`);
  for (const type of FURNITURE_TYPES) {
    const built = buildFurnitureItem({ ...sample, type });
    assert.ok(Array.isArray(built.parts) && built.parts.length > 0, `${type} parça`);
    assert.ok(!built.unknown, `${type} tanınmadı`);
    for (const part of built.parts) {
      assert.ok(part.kind === 'box' || part.kind === 'cyl', `${type} kind`);
      assert.ok(allowed.has(part.mat), `${type} malzeme ${part.mat}`);
      for (const value of part.c) assert.ok(Number.isFinite(value), `${type} konum`);
      if (part.kind === 'box') {
        for (const value of part.s) assert.ok(Number.isFinite(value) && value > 0, `${type} ölçü`);
      } else {
        assert.ok(part.r > 0 && part.h > 0, `${type} silindir`);
      }
    }
  }
});

test('mobilya parçaları ayak izini aşmaz (yerel koordinat)', () => {
  const items = [
    { type: 'chair', w: 0.5, d: 0.5, h: 0.95 },
    { type: 'bunk', w: 2.0, d: 1.08, h: 1.58 },
    { type: 'desk', w: 1.3, d: 0.65, h: 0.78 },
    { type: 'wardrobe', w: 1.1, d: 0.6, h: 2.0 }
  ];
  for (const item of items) {
    const built = buildFurnitureItem({ id: 'x', rotY: 0, ...item });
    for (const part of built.parts) {
      const halfX = part.kind === 'box' ? part.s[0] / 2 : part.r;
      const halfZ = part.kind === 'box' ? part.s[2] / 2 : part.r;
      // 4 cm tolerans: kulp/menteşe gibi gerçekten taşan küçük donanımlar içindir.
      assert.ok(part.c[0] + halfX <= item.w / 2 + 0.04, `${item.type} taşma X`);
      assert.ok(part.c[2] + halfZ <= item.d / 2 + 0.04, `${item.type} taşma Z`);
      assert.ok(part.c[1] - (part.kind === 'box' ? part.s[1] / 2 : part.h / 2) >= -0.02, `${item.type} zemin`);
      assert.ok(part.c[1] + (part.kind === 'box' ? part.s[1] / 2 : part.h / 2) <= item.h + 0.06, `${item.type} yükseklik`);
    }
  }
});

test('bilinmeyen tür yedek kutu döner ve işaretlenir', () => {
  const built = buildFurnitureItem({ ...sample, type: 'zzz' });
  assert.equal(built.unknown, true);
  assert.equal(built.parts.length, 1);
});
