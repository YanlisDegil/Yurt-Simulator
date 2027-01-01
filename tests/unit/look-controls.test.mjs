import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_MOUSE_DELTA,
  clampMouseDelta,
  clampPitch,
  escapeAction,
  lookDelta,
  shouldPauseOnUnlock
} from '../../src/controls/look.js';

test('fare deltası sınırlanır: küçük hareket küçük dönüş, ani sıçrama kırpılır', () => {
  assert.equal(clampMouseDelta(4), 4);
  assert.equal(clampMouseDelta(4000), MAX_MOUSE_DELTA);
  assert.equal(clampMouseDelta(-4000), -MAX_MOUSE_DELTA);
  assert.equal(clampMouseDelta(Number.NaN), 0);

  const small = lookDelta({ dx: 2, dy: 1, sensitivity: 0.0022 });
  assert.ok(Math.abs(small.x) < 0.01, `küçük hareket çok büyük dönüş üretti: ${small.x}`);
  const spike = lookDelta({ dx: 8000, dy: 0, sensitivity: 0.0022 });
  assert.ok(Math.abs(spike.x) <= MAX_MOUSE_DELTA * 0.0022 + 1e-9, 'sıçrama kırpılmadı');
});

test('invertY yalnızca bir kez uygulanır', () => {
  const normal = lookDelta({ dx: 0, dy: 10, sensitivity: 0.002 });
  const inverted = lookDelta({ dx: 0, dy: 10, sensitivity: 0.002, invertY: true });
  assert.ok(Math.abs(inverted.y + normal.y) < 1e-12);
});

test('dikey bakış sınırı aşılmaz', () => {
  assert.equal(clampPitch(3.14, 1.35), 1.35);
  assert.equal(clampPitch(-3.14, 1.35), -1.35);
  assert.equal(clampPitch(0.4, 1.35), 0.4);
});

test('konuşma/harita açıkken fare kilidi kaybı oyunu duraklatmaz', () => {
  assert.equal(shouldPauseOnUnlock({ running: true }), true);
  assert.equal(shouldPauseOnUnlock({ running: true, dialogueOpen: true }), false);
  assert.equal(shouldPauseOnUnlock({ running: true, mapOpen: true }), false);
  assert.equal(shouldPauseOnUnlock({ running: false }), false);
  assert.equal(shouldPauseOnUnlock({ running: true, intentional: true }), false);
});

test('ESC konuşma açıkken yalnızca konuşmayı kapatır', () => {
  assert.equal(escapeAction({ dialogueOpen: true }), 'dialogue-close');
  assert.equal(escapeAction({ mapOpen: true }), 'map-close');
  assert.equal(escapeAction({}), 'pause');
});
