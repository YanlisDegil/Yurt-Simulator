import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  PBR_CATALOG,
  CATALOG_EXEMPT,
  SURFACE_ASSIGNMENT,
  missingCatalogKeys,
  validateCatalog,
  validateSurfaceAssignment
} from '../../src/render/material-catalog.js';
import { SURFACE_IDS } from '../../src/render/surface-textures.js';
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

// --- r18: PBR harita hattı ----------------------------------------------------

test('katalog yapı ve dekor renklerini kapsıyor (istisna yalnız vertex renkli kit)', () => {
  // r18: `wall`, `facade`, `ceiling` gibi anahtarlar katalog dışındaydı; renkleri
  // yalnız materials.js'te duruyordu → tek doğruluk kaynağı ilkesi bozuktu.
  assert.deepEqual([...CATALOG_EXEMPT].sort(), ['kitEmissive', 'kitGlass', 'kitMetal', 'kitSolid']);
  assert.ok(Object.keys(PBR_CATALOG).length >= 34, `katalog ${Object.keys(PBR_CATALOG).length} anahtar`);
  for (const key of ['wall', 'facade', 'ceiling', 'trim', 'stairTread', 'grass']) {
    assert.ok(PBR_CATALOG[key], `${key} katalogda yok`);
    assert.ok(Number.isFinite(PBR_CATALOG[key].color), `${key} rengi yok`);
  }
});

test('yüzey atamaları geçerli (bilinmeyen yüzey / aralık dışı değer yok)', () => {
  assert.deepEqual(validateSurfaceAssignment(SURFACE_ASSIGNMENT, SURFACE_IDS), []);
});

test('materials.js PBR haritalarını uyguluyor ve eski bump yolunu bıraktı (kod izi)', () => {
  const source = readFileSync(new URL('../../src/render/materials.js', import.meta.url), 'utf8');
  assert.match(source, /SURFACE_ASSIGNMENT/);
  assert.match(source, /buildSurfaceMaps/);
  assert.match(source, /material\.normalMap = /);
  assert.match(source, /material\.normalScale = new THREE\.Vector2/);
  assert.match(source, /material\.aoMap = /);
  // Tek ORM dokusu üç kanalı besler → ayrı ayrı doku üretilmez.
  assert.match(source, /material\.roughnessMap = maps\.ormMap/);
  assert.match(source, /material\.metalnessMap = maps\.ormMap/);
  assert.match(source, /material\.envMapIntensity = spec\.envMapIntensity/);
  // Paylaşılan tek `grain` bump dokusu kaldırıldı (yüzey başına normal harita var).
  assert.doesNotMatch(source, /bumpMap:/);
  // Renk de katalogdan uygulanır.
  assert.match(source, /material\.color\.setHex\(entry\.color\)/);
});

test('doku belleği: paylaşılan yüzey haritaları ve dispose kapsamı', () => {
  const source = readFileSync(new URL('../../src/render/materials.js', import.meta.url), 'utf8');
  // Önbellek anahtarı yüzey + tekrar; aynı yüzeyi kullanan malzemeler tek doku alır.
  assert.match(source, /const surfaceCache = new Map\(\)/);
  assert.match(source, /\$\{surfaceId\}\|\$\{repeat\}/);
  // Teardown tüm harita yuvalarını kapsar (sızıntı yok).
  assert.match(source, /'map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap'/);
});
