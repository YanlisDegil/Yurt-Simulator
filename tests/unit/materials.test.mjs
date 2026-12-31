import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { PBR_CATALOG, CATALOG_EXEMPT, missingCatalogKeys, validateCatalog } from '../../src/render/material-catalog.js';
import { MATERIAL_KEYS, EXTRA_MATERIAL_KEYS, MATERIAL_SIDE_POLICY } from '../../src/render/material-keys.js';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';

/**
 * ALAN 27 — PBR malzemeler
 *
 * Katalog tek doğruluk kaynağıdır: renk/pürüzlülük/metaliklik/saydamlık/çift yüz
 * kararları burada tutulur, `materials.js` uygular.
 */

const world = assembleWorld(buildPlan());

test('PBR katalog değerleri 0..1 aralığında ve renkli', () => {
  assert.deepEqual(validateCatalog(), []);
  assert.ok(Object.keys(PBR_CATALOG).length >= 18);
});

test('her malzeme anahtarı katalogda veya gerekçeli istisna listesinde', () => {
  const missing = missingCatalogKeys([...MATERIAL_KEYS, ...EXTRA_MATERIAL_KEYS]);
  assert.deepEqual(missing, [], `katalogda yok: ${missing.join(', ')}`);
});

test('dünyada kullanılan her malzeme anahtarı tanımlı', () => {
  const known = new Set([...MATERIAL_KEYS, ...EXTRA_MATERIAL_KEYS, ...CATALOG_EXEMPT, ...Object.keys(PBR_CATALOG)]);
  const used = new Set(world.parts.map((part) => part.mat).filter(Boolean));
  const unknown = [...used].filter((key) => !known.has(key));
  assert.deepEqual(unknown, [], `bilinmeyen malzeme: ${unknown.join(', ')}`);
  assert.ok(used.size > 10);
});

test('cam politikası: pencere iki yüzlü, mobilya camı tek yüzlü', () => {
  assert.equal(MATERIAL_SIDE_POLICY.windowGlass, 'double');
  assert.equal(MATERIAL_SIDE_POLICY.glass, 'front');
  assert.equal(PBR_CATALOG.windowGlass.transparent, true);
  assert.equal(PBR_CATALOG.glass.transparent, true);
  // Cam, metal ve ayna için saydamlık/metaliklik makul.
  assert.ok(PBR_CATALOG.windowGlass.opacity < PBR_CATALOG.glass.opacity);
  assert.ok(PBR_CATALOG.mirror.metalness > 0.8);
});

test('materials.js kataloğu gerçekten uyguluyor (kod izi)', () => {
  const source = readFileSync(new URL('../../src/render/materials.js', import.meta.url), 'utf8');
  assert.match(source, /PBR_CATALOG/);
  assert.match(source, /MATERIAL_SIDE_POLICY/);
  assert.match(source, /validateCatalog\(\)/);
  // Katalog değişince materyal güncellenmeli.
  assert.match(source, /needsUpdate = true/);
});

test('emissive malzeme ışık paneli olarak işaretli', () => {
  assert.ok(PBR_CATALOG.lightPanel.emissive);
  const panels = world.parts.filter((part) => part.mat === 'lightPanel');
  assert.ok(panels.length > 0, 'sahnede ışık paneli yok');
});
