import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  parseRoadmap,
  validateRoadmap,
  summarize,
  MODULE_COUNT,
  STATUSES,
} from '../../scripts/plan-status.mjs';

/**
 * ALAN 01 — ÜRÜN VİZYONU VE TESLİM TANIMI
 *
 * Ürün belgesi, çekirdek döngünün sekiz adımını ve üç teslim seviyesini tanımlar.
 * Yol haritası 56 alanın tamamını izler ve "tamam" denen her satırda kanıt gösterir.
 */

const roadmapMd = readFileSync(new URL('../../docs/roadmap.md', import.meta.url), 'utf8');
const visionMd = readFileSync(new URL('../../docs/product-vision.md', import.meta.url), 'utf8');

test('yol haritası 56 alanı eksiksiz ve benzersiz listeler', () => {
  const rows = parseRoadmap(roadmapMd);
  assert.equal(rows.length, MODULE_COUNT);
  assert.deepEqual(
    rows.map((r) => r.id),
    Array.from({ length: MODULE_COUNT }, (_, i) => i + 1)
  );
  assert.deepEqual(validateRoadmap(rows), []);
});

test('durum kodları sözlükte ve kanıt kuralı işliyor', () => {
  const rows = parseRoadmap(roadmapMd);
  for (const row of rows) assert.ok(STATUSES.includes(row.status), `${row.id} durumu`);
  const fake = parseRoadmap(
    ['| # | Alan | Durum | Kanıt |', '|---|---|---|---|', '| 01 | X | TAMAM | — |'].join('\n')
  );
  const problems = validateRoadmap(fake);
  assert.ok(problems.some((p) => p.includes('kanıt yok')), 'kanıtsız TAMAM reddedilmeli');
});

test('özet sayıları satırlarla tutarlı', () => {
  const rows = parseRoadmap(roadmapMd);
  const summary = summarize(rows);
  assert.equal(summary.total, MODULE_COUNT);
  assert.equal(
    summary.TAMAM + summary.KISMEN + summary.AÇIK + summary.BLOKE,
    MODULE_COUNT
  );
  assert.ok(summary.done >= 0 && summary.done <= 100);
});

test('vizyon belgesi sekiz adımlı çekirdek döngüyü tanımlar', () => {
  const steps = ['Keşfet', 'Konuş', 'Görev al', 'Tamamla', 'Ödül kazan', 'Kullan', 'Yeni düğüm', 'Kaydet'];
  for (const step of steps) {
    assert.ok(visionMd.includes(step), `döngü adımı eksik: ${step}`);
  }
});

test('üç teslim seviyesi ve dürüst kanıt ilkesi yazılı', () => {
  for (const token of ['T1 — Oynanabilir temel', 'T2 — Zenginleştirilmiş içerik', 'T3 — Son kalite cilası']) {
    assert.ok(visionMd.includes(token), `teslim seviyesi eksik: ${token}`);
  }
  for (const token of ['Idempotent ödül', 'Sahte başarı yok', 'Tek doğruluk kaynağı', 'Dürüst kanıt']) {
    assert.ok(visionMd.includes(token), `ilke eksik: ${token}`);
  }
});
