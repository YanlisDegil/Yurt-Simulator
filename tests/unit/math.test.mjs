import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rectArea,
  rectsOverlap,
  subtractRects,
  pointInRect,
  rectContainsRect,
  segmentIntersectsRect,
  intersectRects,
  seededRandom,
  clamp,
  lerp
} from '../../src/core/math.js';

test('rectArea ve rectsOverlap temel davranışı', () => {
  assert.equal(rectArea({ minX: 0, maxX: 2, minZ: 0, maxZ: 3 }), 6);
  const a = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
  const b = { minX: 1, maxX: 3, minZ: 1, maxZ: 3 };
  assert.ok(rectsOverlap(a, b));
  assert.ok(!rectsOverlap(a, { minX: 2, maxX: 3, minZ: 0, maxZ: 2 }));
  assert.equal(intersectRects(a, { minX: 5, maxX: 6, minZ: 5, maxZ: 6 }), null);
});

test('subtractRects alanı korur ve parçalar dışarı taşmaz', () => {
  const base = { minX: 0, maxX: 4, minZ: 0, maxZ: 4 };
  const parts = subtractRects(base, [{ minX: 1, maxX: 3, minZ: 1, maxZ: 3 }]);
  const covered = parts.reduce((sum, r) => sum + rectArea(r), 0);
  assert.equal(covered, 12);
  for (const part of parts) {
    assert.ok(rectContainsRect(base, part));
    assert.ok(!rectsOverlap(part, { minX: 1, maxX: 3, minZ: 1, maxZ: 3 }));
  }
});

test('birden çok delik ve tamamen dışarıdaki delik', () => {
  const base = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
  const holes = [
    { minX: 1, maxX: 3, minZ: 1, maxZ: 3 },
    { minX: 6, maxX: 9, minZ: 6, maxZ: 9 }
  ];
  const parts = subtractRects(base, [...holes, { minX: 20, maxX: 21, minZ: 20, maxZ: 21 }]);
  const covered = parts.reduce((sum, r) => sum + rectArea(r), 0);
  assert.equal(covered, 100 - 4 - 9);
});

test('pointInRect ve segmentIntersectsRect', () => {
  assert.ok(pointInRect(0, 0, -1, -1, 1, 1));
  assert.ok(!pointInRect(2, 0, -1, -1, 1, 1));
  const rect = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  assert.ok(segmentIntersectsRect(-2, 0, 2, 0, rect));
  assert.ok(!segmentIntersectsRect(-2, 5, 2, 5, rect));
});

test('seededRandom determinist ve 0..1 aralığında', () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  const first = [a(), a(), a()];
  const second = [b(), b(), b()];
  assert.deepEqual(first, second);
  for (const value of first) assert.ok(value >= 0 && value < 1);
});

test('clamp ve lerp', () => {
  assert.equal(clamp(5, 0, 1), 1);
  assert.equal(clamp(-5, 0, 1), 0);
  assert.equal(lerp(0, 10, 0.25), 2.5);
});
