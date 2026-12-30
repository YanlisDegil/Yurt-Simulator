import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TINT_RANGE,
  SCALE_RANGE,
  hash32,
  hash01,
  partSeed,
  isDecoratedPart,
  tintFor,
  scaleJitterFor,
  variationSummary
} from '../../src/render/variation.js';

const chair = { kind: 'box', mat: 'wood', s: [0.5, 0.05, 0.5], c: [1, 0.4, 2], entityId: 'fx-100', entityType: 'furniture' };
const wall = { kind: 'box', mat: 'wall', s: [8, 3.2, 0.2], c: [0, 1.6, -14] };

test('hash deterministik ve ardışık tohumlarda farklı', () => {
  assert.equal(hash32('a'), hash32('a'));
  assert.notEqual(hash32('a'), hash32('b'));
  const values = new Set();
  for (let i = 0; i < 50; i += 1) values.add(hash32(`fx-${i}`));
  assert.equal(values.size, 50, 'çakışma var');
  const r = hash01('fx-7');
  assert.ok(r >= 0 && r < 1);
});

test('partSeed varlık kimliğini konumdan önce kullanır', () => {
  assert.equal(partSeed(chair, 2), 'fx-100:2');
  assert.match(partSeed(wall, 0), /^wall:0\.00:1\.60:-14\.00:0$/);
});

test('mimari parçalar nötr kalır (duvarda leke yok)', () => {
  assert.equal(isDecoratedPart(wall), false);
  assert.deepEqual(tintFor(wall, 0), [1, 1, 1]);
  assert.equal(scaleJitterFor(wall, 0), 1);
});

test('mobilya tonu deterministik ve aralık içinde', () => {
  const first = tintFor(chair, 0);
  const second = tintFor(chair, 0);
  assert.deepEqual(first, second, 'aynı parça aynı tonu almalı');
  for (const value of first) {
    assert.ok(value >= TINT_RANGE[0] - 0.021 && value <= TINT_RANGE[1] + 0.001, `ton aralık dışı: ${value}`);
  }
  assert.notDeepEqual(tintFor(chair, 0), tintFor(chair, 1), 'index farkı tonu değiştirmeli');
});

test('komşu sandalyeler farklı ton alır (tekrar hissi kırılır)', () => {
  const tones = [];
  for (let i = 0; i < 24; i += 1) {
    tones.push(tintFor({ ...chair, entityId: `fx-${200 + i}` }, 0)[0]);
  }
  const unique = new Set(tones.map((t) => t.toFixed(4)));
  assert.ok(unique.size >= 20, `tek renk: ${unique.size}/24`);
  const mean = tones.reduce((a, b) => a + b, 0) / tones.length;
  assert.ok(mean > 0.94 && mean < 1.04, `ortalama ton ${mean}`);
});

test('ölçek sapması yalnız küçük dekor parçalarında', () => {
  const big = { ...chair, s: [1.7, 1.4, 0.95] };
  assert.equal(scaleJitterFor(big, 0), 1, 'büyük parça nötr');
  const small = { ...chair, kind: 'cyl', r: 0.05, h: 0.2 };
  const value = scaleJitterFor(small, 0);
  assert.ok(value >= SCALE_RANGE[0] && value <= SCALE_RANGE[1]);
  assert.equal(scaleJitterFor(small, 0), value, 'deterministik');
});

test('variationSummary gerçek sahne yükünü raporlar', () => {
  const parts = [wall, chair, { ...chair, entityId: 'fx-101' }];
  const summary = variationSummary(parts);
  assert.equal(summary.total, 3);
  assert.equal(summary.tinted, 2);
  assert.ok(summary.mean > 0.9 && summary.mean < 1.1);
  assert.deepEqual(variationSummary([wall]), { tinted: 0, total: 1, mean: 1, min: 1, max: 1 });
});
