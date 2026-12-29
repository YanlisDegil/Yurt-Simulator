import test from 'node:test';
import assert from 'node:assert/strict';
import { createQualityController, percentile, QUALITY_ORDER } from '../../src/game/quality-controller.js';
import { AUTO_QUALITY } from '../../src/config.js';

const frame = 1000 / 60;

/** 2 saniyelik pencereyi (ve ısınma süresini) doldurur. */
function feed(controller, count, frameMs, { active = true } = {}) {
  let decision = null;
  for (let i = 0; i < count; i += 1) decision = controller.sample(frameMs, { active }) || decision;
  return decision;
}

test('pencere zaman tabanlı: 2 saniyeden önce karar yok', () => {
  const controller = createQualityController({ start: 'high' });
  // 1.5 saniyelik yavaş örnek: pencere kapanmadığı için karar çıkmaz.
  const decision = feed(controller, Math.round(1500 / 50), 50);
  assert.equal(decision, null);
  assert.equal(controller.profileId, 'high');
});

test('menüde (active=false) ölçüm toplanmaz ve pencere sıfırlanır', () => {
  const controller = createQualityController({ start: 'high' });
  feed(controller, 20, 50, { active: false });
  assert.equal(controller.stats.samples, 0);
  assert.equal(controller.profileId, 'high');
});

test('yavaş karelerde 7 saniye sonra bir kademe düşer', () => {
  const controller = createQualityController({ start: 'high' });
  // 7 saniyeden önce: pencere kapanır ama minChangeInterval dolmadığı için karar yok.
  let decision = feed(controller, Math.round((AUTO_QUALITY.minChangeInterval * 1000) / 40) - 30, 40);
  assert.equal(decision, null);
  assert.equal(controller.profileId, 'high');
  // 7 saniyeyi geçtikten sonra ilk kapanan pencerede düşer.
  decision = feed(controller, 200, 40);
  assert.ok(decision, 'karar beklenirdi');
  assert.equal(decision.type, 'down');
  assert.equal(decision.from, 'high');
  assert.equal(controller.profileId, 'medium');
});

test('en düşük profilden aşağı inmez', () => {
  const controller = createQualityController({ start: 'low' });
  const decision = feed(controller, 400, 60);
  assert.equal(decision, null);
  assert.equal(controller.profileId, 'low');
});

test('otomatik yükseltme en fazla iki kez yapılır', () => {
  const controller = createQualityController({ start: 'low' });
  // Hızlı kareler + minChangeInterval: her yükseltme arasında 7 s bekle.
  const fast = 8;
  let ups = 0;
  for (let round = 0; round < 4; round += 1) {
    const decision = feed(controller, Math.round((AUTO_QUALITY.minChangeInterval * 1000) / fast) + 60, fast);
    if (decision && decision.type === 'up') ups += 1;
  }
  assert.equal(ups, AUTO_QUALITY.maxUpgrades);
  assert.equal(controller.upgradesUsed, AUTO_QUALITY.maxUpgrades);
  assert.equal(controller.profileId, 'high');
});

test('elle profil değişimi pencereyi ve yükseltme sayacını sıfırlar', () => {
  const controller = createQualityController({ start: 'low' });
  // 7 saniyeyi aşacak kadar hızlı kare: otomatik yükseltme tetiklenir.
  feed(controller, Math.round((AUTO_QUALITY.minChangeInterval * 1000) / 8) + 300, 8);
  assert.ok(controller.upgradesUsed > 0);
  controller.setProfile('medium', { manual: true });
  assert.equal(controller.upgradesUsed, 0);
  assert.equal(controller.stats.samples, 0);
  assert.equal(controller.profileId, 'medium');
});

test('p95 ortalamadan büyük ve tek takılmayı görünür kılar', () => {
  const controller = createQualityController({ start: 'high' });
  // Aynı 2 saniyelik pencerede %9'luk yavaş dilim: p95 bunu görünür kılmalı.
  for (let i = 0; i < 100; i += 1) controller.sample(16, { active: true });
  for (let i = 0; i < 10; i += 1) controller.sample(60, { active: true });
  assert.ok(controller.stats.p95 > controller.stats.average);
  assert.equal(percentile([10, 20, 30, 40], 0.95), 40);
  assert.equal(percentile([], 0.95), 0);
});

test('profil listesi ve varsayılanlar tutarlı', () => {
  assert.deepEqual([...QUALITY_ORDER], ['low', 'medium', 'high']);
  const controller = createQualityController();
  assert.ok(QUALITY_ORDER.includes(controller.profileId));
});
