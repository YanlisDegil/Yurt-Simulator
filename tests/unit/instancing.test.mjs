import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SECTOR_SIZE,
  floorIdForY,
  sectorForZ,
  partBucketKey,
  groupPartsIntoBuckets,
  globalBuckets
} from '../../src/render/instancing.js';

const floors = [
  { id: 'basement', elevation: -3.2, height: 3.2 },
  { id: 'ground', elevation: 0, height: 3.2 },
  { id: 'level-1', elevation: 3.2, height: 3.2 },
  { id: 'level-2', elevation: 6.4, height: 3.2 }
];

test('floorIdForY katları kot aralığına göre çözer', () => {
  assert.equal(floorIdForY(floors, -2.0), 'basement');
  assert.equal(floorIdForY(floors, 0.2), 'ground');
  assert.equal(floorIdForY(floors, 3.4), 'level-1');
  assert.equal(floorIdForY(floors, 7.9), 'level-2');
  assert.equal(floorIdForY(floors, 40), 'level-2', 'bina üstü → en üst kat');
  assert.equal(floorIdForY(floors, -99), 'basement', 'bina altı → bodrum');
});

test('sectorForZ negatif z için de tutarlı', () => {
  assert.equal(sectorForZ(0.5), 0);
  assert.equal(sectorForZ(-0.5), -1);
  assert.equal(sectorForZ(9.4), 1);
  assert.equal(sectorForZ(13.9, 14), 0);
  assert.equal(sectorForZ(-13.9, 14), -1);
  assert.equal(sectorForZ(Number.NaN), 0);
});

test('partBucketKey kat + sektör + malzeme içerir, sektör kapatılabilir', () => {
  const part = { kind: 'box', mat: 'wood', shadow: 'both', c: [0, 3.3, 12] };
  const withSector = partBucketKey(part, floors);
  assert.match(withSector, /^level-1\|1\|box\|wood\|both$/);
  const withoutSector = partBucketKey(part, floors, { sectors: false });
  assert.equal(withoutSector, 'level-1|box|wood|both');
  // floorId varsa y'den tahmin edilmez.
  assert.equal(partBucketKey({ ...part, floorId: 'ground' }, floors, { sectors: false }), 'ground|box|wood|both');
});

test('groupPartsIntoBuckets parçaları kat bazında ayırır (kayıp yok)', () => {
  const parts = [
    { kind: 'box', mat: 'wall', shadow: 'both', c: [0, 0.5, 0] },
    { kind: 'box', mat: 'wall', shadow: 'both', c: [0, 3.7, 0] },
    { kind: 'cyl', mat: 'metal', shadow: 'cast', c: [0, 6.9, 0] }
  ];
  const result = groupPartsIntoBuckets(parts, floors, { maxBuckets: 1000, sectorSize: 18 });
  assert.equal(result.granularity, 'sector');
  const total = [...result.buckets.values()].reduce((sum, b) => sum + b.parts.length, 0);
  assert.equal(total, parts.length);
  const floorIds = new Set([...result.buckets.values()].map((b) => b.floorId));
  assert.deepEqual([...floorIds].sort(), ['ground', 'level-1', 'level-2']);
  for (const bucket of result.buckets.values()) {
    assert.equal(new Set(bucket.parts.map((p) => p.mat)).size, 1, 'öbek tek malzeme');
    assert.equal(new Set(bucket.parts.map((p) => p.kind)).size, 1, 'öbek tek geometri');
    assert.equal(new Set(bucket.parts.map((p) => p.shadow)).size, 1, 'öbek tek gölge modu');
  }
});

test('bütçe aşılırsa sektör → kat → global sırasıyla düşer', () => {
  const parts = [];
  for (let i = 0; i < 40; i += 1) {
    parts.push({ kind: 'box', mat: `m${i % 5}`, shadow: 'both', c: [0, 0.5 + 3.2 * (i % 4), -13 + i] });
  }
  const sector = groupPartsIntoBuckets(parts, floors, { maxBuckets: 500, sectorSize: 9.4 });
  assert.equal(sector.granularity, 'sector');
  assert.equal(sector.truncated, false);

  const floorOnly = groupPartsIntoBuckets(parts, floors, { maxBuckets: sector.buckets.size - 1 });
  assert.equal(floorOnly.granularity, 'floor');
  assert.equal(floorOnly.truncated, true);
  assert.ok(floorOnly.buckets.size < sector.buckets.size);

  const global = groupPartsIntoBuckets(parts, floors, { maxBuckets: 1 });
  assert.equal(global.granularity, 'global');
  assert.equal(global.truncated, true);
  assert.equal(global.buckets.size, 5, 'tek anahtar: 5 malzeme');
});

test('sektörler kapatılırsa doğrudan kat bazı kullanılır', () => {
  const parts = [{ kind: 'box', mat: 'wall', shadow: 'both', c: [0, 0.5, 0] }];
  const result = groupPartsIntoBuckets(parts, floors, { sectors: false });
  assert.equal(result.granularity, 'floor');
  assert.equal(result.buckets.size, 1);
});

test('globalBuckets eski anahtar düzenini korur', () => {
  const parts = [
    { kind: 'box', mat: 'wall', shadow: 'both', c: [0, 0, 0] },
    { kind: 'box', mat: 'wall', shadow: 'both', c: [0, 3.7, 9] },
    { kind: 'cyl', mat: 'wall', shadow: 'both', c: [0, 0, 0] }
  ];
  const buckets = globalBuckets(parts);
  assert.deepEqual([...buckets.keys()].sort(), ['box|wall|both', 'cyl|wall|both']);
  assert.equal(buckets.get('box|wall|both').parts.length, 2);
  assert.equal(buckets.get('box|wall|both').floorId, null);
});

test('SECTOR_SIZE varsayılanı makul aralıkta', () => {
  assert.ok(SECTOR_SIZE >= 6 && SECTOR_SIZE <= 20);
});
