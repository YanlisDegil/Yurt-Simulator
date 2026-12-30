import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { KIT_TYPES } from '../../src/world/kit.js';
import { buildGlb, parseGlb, KIT_DIMENSIONS } from '../../tools/assets/build-kit.mjs';
import { validateKit, validateKitFile, KIT_BUDGETS } from '../../tools/assets/validate-kit.mjs';
import { buildKitPartsDocument } from '../../tools/assets/export-kit-parts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const kitDir = join(root, 'public', 'models', 'kit');

test('kit GLB dosyaları depoda ve doğrulamadan geçiyor', () => {
  for (const type of KIT_TYPES) {
    assert.ok(existsSync(join(kitDir, `${type}.glb`)), `eksik: ${type}.glb`);
  }
  const report = validateKit();
  assert.deepEqual(report.errors, []);
  assert.equal(report.ok, true);
  assert.ok(report.totalBytes < 600 * 1024, `toplam ${report.totalBytes} bayt`);
});

test('her GLB çalışma zamanı geometrisiyle birebir aynı', () => {
  for (const type of KIT_TYPES) {
    const { ok, errors, stats } = validateKitFile(type);
    assert.equal(ok, true, `${type}: ${errors.join('; ')}`);
    assert.ok(stats.triangles > 0);
    assert.ok(stats.triangles <= KIT_BUDGETS.maxTrianglesPerObject);
    assert.equal(stats.bbox.min[1] >= -0.01, true, `${type}: zemin altı`);
  }
});

test('GLB yazıcı deterministik (bayt bayt aynı)', () => {
  for (const type of KIT_TYPES) {
    const first = buildGlb(type).buffer;
    const second = buildGlb(type).buffer;
    assert.deepEqual(first, second, `${type}: çıktı değişken`);
    const onDisk = readFileSync(join(kitDir, `${type}.glb`));
    assert.deepEqual(onDisk, first, `${type}: depodaki dosya güncel değil (npm run assets:build)`);
  }
});

test('GLB yapısı: 2.0, tek sahne, geçerli erişimciler, materyal grupları', () => {
  const { json, bin } = parseGlb(readFileSync(join(kitDir, 'waterDispenser.glb')));
  assert.equal(json.asset.version, '2.0');
  assert.equal(json.scenes.length, 1);
  assert.ok(json.materials.length >= 2, 'cam/metal grupları olmalı');
  const primitives = json.meshes[0].primitives;
  assert.equal(primitives.length, json.materials.length);
  for (const primitive of primitives) {
    for (const [name, index] of Object.entries(primitive.attributes)) {
      const accessor = json.accessors[index];
      const view = json.bufferViews[accessor.bufferView];
      assert.ok((view.byteOffset || 0) + view.byteLength <= bin.length, `${name} tampon taşması`);
      assert.equal(accessor.componentType, 5126, `${name} float olmalı`);
    }
  }
  const glassPrimitive = primitives.find((p) => json.materials[p.material].name === 'KitGlass');
  assert.ok(glassPrimitive, 'cam grubu yok');
  assert.equal(json.materials[glassPrimitive.material].alphaMode, 'BLEND');
});

test('kit parça JSON belgesi (Blender girdisi) güncel ve eksiksiz', () => {
  const file = join(kitDir, 'kit-parts.json');
  assert.ok(existsSync(file), 'kit-parts.json yok');
  const onDisk = JSON.parse(readFileSync(file, 'utf8'));
  const expected = buildKitPartsDocument();
  assert.equal(onDisk.schema, 'yurt-kit/1');
  assert.deepEqual(onDisk.objects.map((o) => o.type), [...KIT_TYPES]);
  assert.deepEqual(onDisk, expected, 'npm run assets:build ile yeniden üretin');
  for (const object of onDisk.objects) {
    assert.equal(object.partCount, object.parts.length);
    for (const part of object.parts) {
      assert.ok(['box', 'cyl', 'sphere'].includes(part.shape), `bilinmeyen şekil: ${part.shape}`);
      assert.ok(part.mat in onDisk.palette, `palet dışı malzeme: ${part.mat}`);
      assert.equal(part.c.length, 3);
    }
  }
});

test('Blender betikleri depoda ve bpy sözleşmesini kullanıyor', () => {
  const build = readFileSync(join(root, 'tools/blender/build_kit.py'), 'utf8');
  const validate = readFileSync(join(root, 'tools/blender/validate.py'), 'utf8');
  assert.match(build, /import bpy/);
  assert.match(build, /kit-parts\.json/);
  assert.match(build, /export_scene\.gltf/);
  assert.match(validate, /import_scene\.gltf/);
  assert.match(validate, /MAX_TRIANGLES/);
  const pycache = join(root, 'tools/blender/__pycache__');
  assert.equal(existsSync(pycache), false, '__pycache__ depoya girmemeli');
});

test('kit GLB klasöründe beklenmeyen dosya yok', () => {
  const files = readdirSync(kitDir).sort();
  const expected = [...KIT_TYPES.map((t) => `${t}.glb`), 'kit-parts.json'].sort();
  assert.deepEqual(files, expected);
});

test('kanonik ölçüler gerçek yerleşim ölçüleriyle uyumlu', () => {
  const expected = {
    chair: [0.5, 0.5, 0.95],
    desk: [1.2, 0.62, 0.78],
    bunk: [2.0, 1.08, 1.58],
    wardrobe: [1.3, 0.6, 2.0],
    table: [1.7, 0.95, 0.78],
    bookshelf: [1.3, 0.34, 1.9],
    bin: [0.34, 0.34, 0.62],
    plant: [0.8, 0.8, 1.5],
    bench: [1.8, 0.45, 0.48],
    waterDispenser: [0.4, 0.4, 1.05]
  };
  for (const [type, [w, d, h]] of Object.entries(expected)) {
    assert.deepEqual(KIT_DIMENSIONS[type], { w, d, h }, `${type} ölçüsü`);
  }
});
