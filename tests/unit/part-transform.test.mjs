import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('../support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import('three');
const { partMatrix } = await import('../../src/render/scene.js');
const { buildPlan } = await import('../../src/world/plan.js');
const { assembleWorld } = await import('../../src/world/assemble.js');

/**
 * ALAN 32 (r19 bulgusu) — Parça dönüşümü
 *
 * `part.rot` dizi olmalı `[x, y, z]`. Nesne biçimi (`{x: π/2}`) r19 öncesinde
 * Euler NaN üretiyordu: çamaşır makinesi kapak camı ve çerçevesi hiç çizilmiyordu.
 * Işın izleme aracı (BVH kök sınırları NaN) bunu ortaya çıkardı.
 */

const world = assembleWorld(buildPlan());
const matrix = new THREE.Matrix4();

test('dünya verisinde rot yalnız dizi (veri sözleşmesi)', () => {
  const bad = world.parts.filter((part) => part.rot && !Array.isArray(part.rot));
  assert.equal(bad.length, 0, `dizi olmayan rot: ${bad.map((p) => p.entityId).join(', ')}`);
});

test('tüm parçalar sonlu matris üretir (NaN yok)', () => {
  let checked = 0;
  for (const part of world.parts) {
    partMatrix(part, matrix);
    for (const element of matrix.elements) {
      assert.ok(Number.isFinite(element), `sonlu olmayan matris: ${part.mat} ${part.entityId}`);
    }
    checked += 1;
  }
  assert.ok(checked > 3000, `parça ${checked}`);
});

test('rot eksenleri: x=π/2 silindiri yatırır (yerel y → dünya z)', () => {
  const upright = { c: [0, 0, 0], kind: 'cyl', r: 0.1, h: 1, yaw: 0 };
  partMatrix(upright, matrix);
  const upAxis = new THREE.Vector3(0, 1, 0).applyMatrix4(matrix).sub(new THREE.Vector3(0, 0, 0));
  assert.ok(Math.abs(upAxis.y - 1) < 1e-6);

  partMatrix({ ...upright, rot: [Math.PI / 2, 0, 0] }, matrix);
  const tilted = new THREE.Vector3(0, 0.5, 0).applyMatrix4(matrix);
  assert.ok(Math.abs(tilted.y) < 1e-6, `y=${tilted.y}`);
  assert.ok(Math.abs(Math.abs(tilted.z) - 0.5) < 1e-6, `z=${tilted.z}`);
});

test('geriye dönük güvenlik: nesne biçimi rot NaN üretmez', () => {
  const part = { c: [0, 0, 0], kind: 'cyl', r: 0.1, h: 1, yaw: 0, rot: { x: Math.PI / 2 } };
  partMatrix(part, matrix);
  assert.ok(matrix.elements.every(Number.isFinite));
  // Eksik alanlar 0 kabul edilir.
  partMatrix({ ...part, rot: { y: 0.5 } }, matrix);
  assert.ok(matrix.elements.every(Number.isFinite));
});

test('yaw ve ölçek birlikte uygulanır, silindir ölçeği (r, h, r)', () => {
  partMatrix({ c: [1, 2, 3], kind: 'cyl', r: 0.25, h: 1.5, yaw: Math.PI / 2 }, matrix);
  const position = new THREE.Vector3().setFromMatrixPosition(matrix);
  assert.deepEqual([position.x, position.y, position.z], [1, 2, 3]);
  const scale = new THREE.Vector3().setFromMatrixScale(matrix);
  assert.ok(Math.abs(scale.x - 0.25) < 1e-6 && Math.abs(scale.y - 1.5) < 1e-6 && Math.abs(scale.z - 0.25) < 1e-6);
});
