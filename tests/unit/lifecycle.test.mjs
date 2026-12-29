import test from 'node:test';
import assert from 'node:assert/strict';
import { createLifecycle, LIFECYCLE_STATES, canTransition } from '../../src/render/lifecycle.js';

test('açılış booting → ready geçer', () => {
  const life = createLifecycle();
  assert.equal(life.state, LIFECYCLE_STATES.BOOTING);
  assert.equal(life.to(LIFECYCLE_STATES.READY), true);
  assert.equal(life.state, LIFECYCLE_STATES.READY);
  assert.equal(life.isPlayable, true);
});

test('bağlam kaybı ready → lost → restoring → ready zinciri', () => {
  const life = createLifecycle(LIFECYCLE_STATES.READY);
  assert.equal(life.to(LIFECYCLE_STATES.LOST), true);
  assert.equal(life.isPlayable, false);
  assert.equal(life.to(LIFECYCLE_STATES.RESTORING), true);
  assert.equal(life.to(LIFECYCLE_STATES.READY), true);
  assert.equal(life.state, LIFECYCLE_STATES.READY);
});

test('geçersiz geçişler reddedilir (lost → ready doğrudan olmaz)', () => {
  const life = createLifecycle(LIFECYCLE_STATES.LOST);
  assert.equal(life.to(LIFECYCLE_STATES.READY), false);
  assert.equal(life.state, LIFECYCLE_STATES.LOST);
  assert.equal(canTransition('lost', 'ready'), false);
});

test('hatadan sonra yalnızca booting ile yeniden başlanır', () => {
  const life = createLifecycle(LIFECYCLE_STATES.READY);
  life.to(LIFECYCLE_STATES.FAILED);
  assert.equal(life.to(LIFECYCLE_STATES.READY), false);
  assert.equal(life.to(LIFECYCLE_STATES.BOOTING), true);
  assert.equal(life.to(LIFECYCLE_STATES.READY), true);
});

test('dinleyiciler geçişi from/to/reason ile alır, hata fırlatan dinleyici zinciri bozmaz', () => {
  const life = createLifecycle();
  const seen = [];
  const off = life.subscribe((event) => seen.push(`${event.from}->${event.to}`));
  life.subscribe(() => {
    throw new Error('bozuk dinleyici');
  });
  life.to(LIFECYCLE_STATES.READY, 'test');
  assert.deepEqual(seen, ['booting->ready']);
  off();
  life.to(LIFECYCLE_STATES.SUSPENDED);
  assert.deepEqual(seen, ['booting->ready']);
});
