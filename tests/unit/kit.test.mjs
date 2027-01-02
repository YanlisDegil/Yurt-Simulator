import test from 'node:test';
import assert from 'node:assert/strict';

import { KIT_BUILDERS, KIT_TYPES, buildKitParts, hasKitModel } from '../../src/world/kit.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';
import { groupKitPlacements, dimensionKey, isKitType } from '../../src/render/kit-instancing.js';
import { PALETTE, rgbOf, kitGroupOf, KIT_GROUPS } from '../../src/render/palette.js';

const DIMS = {
  chair: [0.5, 0.5, 0.95],
  desk: [1.2, 0.62, 0.78],
  bunk: [2.0, 1.08, 1.58],
  wardrobe: [1.3, 0.6, 2.0],
  table: [1.7, 0.95, 0.78],
  bookshelf: [1.3, 0.34, 1.9],
  bin: [0.34, 0.34, 0.62],
  plant: [0.8, 0.8, 1.5],
  bench: [1.8, 0.45, 0.48],
  waterDispenser: [0.4, 0.4, 1.05],
  washer: [0.62, 0.62, 0.88],
  dryingRack: [1.4, 0.6, 1.6]
};

const geometryOf = (type) => {
  const [w, d, h] = DIMS[type];
  const built = KIT_BUILDERS[type]({ type, w, d, h });
  return buildKitGeometry(built.parts);
};

test('kit: 12 nesne tanımlı ve hepsi üretilebilir', () => {
  assert.deepEqual([...KIT_TYPES].sort(), Object.keys(DIMS).sort());
  for (const type of KIT_TYPES) {
    assert.equal(hasKitModel(type), true);
    assert.equal(isKitType(type), true);
    const parts = buildKitParts({ type, w: 1, d: 1, h: 1 });
    assert.ok(parts && parts.parts.length > 5, `${type}: parça yok`);
  }
  assert.equal(hasKitModel('locker'), false);
  assert.equal(buildKitParts({ type: 'locker' }), null);
});

test('kit geometrisi: sonlu, indeksli, üçgen bütçesi içinde', () => {
  let total = 0;
  for (const type of KIT_TYPES) {
    const geometry = geometryOf(type);
    assert.ok(geometry.triCount > 0, `${type}: boş geometri`);
    assert.ok(geometry.triCount <= 1400, `${type}: ${geometry.triCount} üçgen (bütçe 1400)`);
    total += geometry.triCount;
    for (const group of geometry.groups) {
      assert.equal(group.positions.length % 3, 0);
      assert.equal(group.normals.length, group.positions.length);
      assert.equal(group.colors.length, group.positions.length);
      assert.equal(group.indices.length % 3, 0);
      const vertexCount = group.positions.length / 3;
      for (const index of group.indices) {
        assert.ok(Number.isInteger(index) && index >= 0 && index < vertexCount, `${type}: indeks taşması`);
      }
      for (const value of group.positions) assert.ok(Number.isFinite(value), `${type}: NaN konum`);
      for (const value of group.colors) assert.ok(value >= 0 && value <= 1, `${type}: renk aralığı`);
    }
  }
  assert.ok(total <= 7000, `kit toplam ${total} üçgen`);
});

test('kit geometrisi ölçüleri gerçek mobilya kutusuna sığar', () => {
  for (const type of KIT_TYPES) {
    const [w, d, h] = DIMS[type];
    const geometry = geometryOf(type);
    const { min, max } = geometry.bbox;
    assert.ok(min[1] >= -0.01, `${type}: yerin altında (${min[1]})`);
    // Zemin kotu 0, tepe eşya yüksekliğini %6'dan fazla aşmamalı.
    assert.ok(max[1] <= h * 1.06, `${type}: ${max[1]} > ${h}`);
    assert.ok(max[1] >= h * 0.9, `${type}: çok kısa (${max[1]} / ${h})`);
    // Kulp/musluk gibi çıkıntılar en fazla 6 cm taşabilir.
    const overhang = Math.max(max[0] - w / 2, -w / 2 - min[0], max[2] - d / 2, -d / 2 - min[2]);
    assert.ok(overhang <= 0.06, `${type}: ayak izi ${overhang.toFixed(3)} m taşıyor`);
  }
});

test('kit malzeme grupları palette ile tutarlı', () => {
  for (const key of Object.keys(PALETTE)) {
    assert.ok(KIT_GROUPS.includes(kitGroupOf(key)), `${key}: bilinmeyen grup`);
  }
  assert.equal(kitGroupOf('glass'), 'glass');
  assert.equal(kitGroupOf('metal'), 'metal');
  assert.equal(kitGroupOf('mirror'), 'metal');
  assert.equal(kitGroupOf('lightPanel'), 'emissive');
  assert.equal(kitGroupOf('wood'), 'solid');
  const [r, g, b] = rgbOf('wood');
  assert.ok(r > g && g > b, 'ahşap sıcak ton olmalı');
  assert.deepEqual(rgbOf('bilinmeyen'), rgbOf('concrete'));
});

test('kit yerleşim gruplaması kat + sektör + ölçü ayrımını korur', () => {
  const floors = [
    { id: 'basement', elevation: -3.2, height: 3.2 },
    { id: 'ground', elevation: 0, height: 3.2 },
    { id: 'level-1', elevation: 3.2, height: 3.2 },
    { id: 'level-2', elevation: 6.4, height: 3.2 }
  ];
  const placements = [
    { id: 'a', type: 'chair', x: 1, z: 2, elevation: 0, w: 0.5, d: 0.5, h: 0.95, floorId: 'ground' },
    { id: 'b', type: 'chair', x: 1.2, z: 2.2, elevation: 0, w: 0.5, d: 0.5, h: 0.95, floorId: 'ground' },
    { id: 'c', type: 'chair', x: 1, z: 2, elevation: 3.2, w: 0.5, d: 0.5, h: 0.95, floorId: 'level-1' },
    { id: 'd', type: 'table', x: 1, z: 2, elevation: 0, w: 1.7, d: 0.95, h: 0.78, floorId: 'ground' },
    { id: 'e', type: 'table', x: 1, z: 2, elevation: 0, w: 2.3, d: 0.95, h: 0.82, floorId: 'ground' }
  ];
  const result = groupKitPlacements(placements, floors, { maxBuckets: 50, sectorSize: 18 });
  assert.equal(result.granularity, 'sector');
  const total = [...result.buckets.values()].reduce((sum, b) => sum + b.placements.length, 0);
  assert.equal(total, placements.length);
  assert.equal(result.variantCount, 3, 'chair 0.5, table 1.7, table 2.3');
  const keys = [...result.buckets.values()].map((b) => `${b.type}|${b.variant}|${b.floorId}`);
  assert.ok(keys.filter((k) => k.startsWith('chair')).length >= 2, 'kat ayrımı yok');
});

test('kit gruplaması bütçe aşılınca kat ve tür bazına düşer', () => {
  const floors = [{ id: 'ground', elevation: 0, height: 3.2 }];
  const placements = [];
  for (let i = 0; i < 30; i += 1) {
    placements.push({ id: `p${i}`, type: 'bin', x: i, z: i, elevation: 0, w: 0.34, d: 0.34, h: 0.62, floorId: 'ground' });
  }
  const sector = groupKitPlacements(placements, floors, { maxBuckets: 100, sectorSize: 2 });
  assert.equal(sector.granularity, 'sector');
  const merged = groupKitPlacements(placements, floors, { maxBuckets: 2, sectorSize: 2 });
  assert.ok(['floor', 'type'].includes(merged.granularity));
  assert.equal([...merged.buckets.values()].reduce((sum, b) => sum + b.placements.length, 0), 30);
  assert.equal(dimensionKey({ w: 0.344, d: 0.34, h: 0.62 }), '0.34x0.34x0.62');
});

test('kit kitaplığı deterministik (aynı ölçü → aynı geometri)', () => {
  const first = geometryOf('bookshelf');
  const second = geometryOf('bookshelf');
  assert.equal(first.triCount, second.triCount);
  assert.deepEqual(first.groups[0].positions.slice(0, 12), second.groups[0].positions.slice(0, 12));
  const [w, d, h] = DIMS.bookshelf;
  const wide = buildKitGeometry(KIT_BUILDERS.bookshelf({ type: 'bookshelf', w: w + 0.4, d, h }).parts);
  assert.ok(wide.triCount > first.triCount, 'geniş kitaplıkta daha çok kitap olmalı');
});

test('kit: elipsoid primitifi — hacim, üçgen bütçesi, ölçek duyarlılığı', () => {
  const unit = buildKitGeometry([{ shape: 'ellipsoid', mat: 'solid', c: [0, 1, 0], r: [0.2, 0.3, 0.1] }]);
  assert.ok(unit.triCount > 0, 'elipsoid boş');
  assert.ok(unit.triCount <= 200, `elipsoid ${unit.triCount} üçgen (bütçe 200)`);
  // Yarıçaplar eksenlere doğru uzanır: kutu sınırları r ile örtüşür.
  const [minX, minY, minZ] = unit.bbox.min;
  const [maxX, maxY, maxZ] = unit.bbox.max;
  assert.ok(Math.abs(minX + 0.2) < 0.02 && Math.abs(maxX - 0.2) < 0.02, `x ${minX}..${maxX}`);
  assert.ok(Math.abs(minY - 0.7) < 0.02 && Math.abs(maxY - 1.3) < 0.02, `y ${minY}..${maxY}`);
  assert.ok(Math.abs(minZ + 0.1) < 0.02 && Math.abs(maxZ - 0.1) < 0.02, `z ${minZ}..${maxZ}`);
  // Küreden farklı: basık eksende tepe noktaları ölçeklenir (kutu değil, yumuşak hacim)
  const sphere = buildKitGeometry([{ shape: 'sphere', mat: 'solid', c: [0, 1, 0], r: 0.2 }]);
  assert.ok(Math.abs(unit.bbox.max[1] - sphere.bbox.max[1]) > 0.05, 'elipsoid küreyle aynı');
  // Deterministik
  const again = buildKitGeometry([{ shape: 'ellipsoid', mat: 'solid', c: [0, 1, 0], r: [0.2, 0.3, 0.1] }]);
  assert.deepEqual(again.groups[0].positions.slice(0, 24), unit.groups[0].positions.slice(0, 24));
  assert.equal(again.triCount, unit.triCount);
});
