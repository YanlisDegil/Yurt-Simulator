import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyViewport,
  needsLandscape,
  isTouchPhone,
  ORIENTATION_STATES
} from '../../src/platform/orientation.js';

test('dokunmatik olmayan cihaz masaüstü sayılır', () => {
  assert.equal(classifyViewport({ width: 400, height: 800, coarsePointer: false }), ORIENTATION_STATES.DESKTOP);
  assert.equal(needsLandscape({ width: 400, height: 800, coarsePointer: false }), false);
});

test('telefon dikeyde yatay ekran ister', () => {
  assert.equal(classifyViewport({ width: 390, height: 844, coarsePointer: true }), ORIENTATION_STATES.PORTRAIT);
  assert.equal(needsLandscape({ width: 390, height: 844, coarsePointer: true }), true);
});

test('telefon yatayda kapı istemez', () => {
  assert.equal(classifyViewport({ width: 844, height: 390, coarsePointer: true }), ORIENTATION_STATES.LANDSCAPE);
  assert.equal(needsLandscape({ width: 844, height: 390, coarsePointer: true }), false);
});

test('kare ekran yatay kabul edilir (kapı açılmaz)', () => {
  assert.equal(classifyViewport({ width: 720, height: 720, coarsePointer: true }), ORIENTATION_STATES.LANDSCAPE);
});

test('dokunmatik algılama', () => {
  assert.equal(isTouchPhone({ coarsePointer: true }), true);
  assert.equal(isTouchPhone({ coarsePointer: false, maxTouchPoints: 5 }), true);
  assert.equal(isTouchPhone({ coarsePointer: false, maxTouchPoints: 0 }), false);
});
