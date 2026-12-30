import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { PALETTE } from '../../src/render/palette.js';
import { buildShellDocument, SHELL_FILE, SHELL_MATERIALS } from '../../tools/assets/export-shell.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const plan = buildPlan();
const world = assembleWorld(plan);

test('kabuk belgesi depoda ve bayt bayt güncel', () => {
  assert.ok(existsSync(SHELL_FILE), 'shell-parts.json yok — npm run assets:build');
  const onDisk = readFileSync(SHELL_FILE, 'utf8');
  const expected = `${JSON.stringify(buildShellDocument())}\n`;
  assert.equal(onDisk, expected, 'shell-parts.json güncel değil — npm run assets:build');
  assert.ok(statSync(SHELL_FILE).size < 512 * 1024, 'belge çok büyük');
});

test('kabuk belgesi plan ile tutarlı (kat, duvar, merdiven, basamak)', () => {
  const doc = buildShellDocument();
  assert.equal(doc.schema, 'yurt-shell/1');
  assert.equal(doc.units, 'meters');
  assert.equal(doc.stats.floors, plan.floors.length);
  assert.equal(doc.walls.length, plan.walls.length);
  assert.equal(doc.stats.stairs, plan.stairs.length);
  assert.equal(doc.stats.steps, 48);
  assert.equal(doc.stats.skirtingSegments, doc.skirting.segments.length);
  assert.ok(doc.stats.skirtingSegments > 200, `süpürgelik ${doc.stats.skirtingSegments}`);

  for (const wall of doc.walls) {
    assert.ok(['x', 'z'].includes(wall.dir));
    assert.ok(wall.end > wall.start);
    assert.ok(wall.height > 2);
    for (const opening of wall.openings) {
      assert.ok(opening.end > opening.start);
      assert.ok(['door', 'passage', 'window'].includes(opening.kind));
    }
  }
  for (const stair of doc.stairs) {
    assert.equal(stair.steps.length, 16);
    assert.ok(stair.upperElevation > stair.lowerElevation);
    for (const step of stair.steps) {
      assert.ok(step.rect.maxX > step.rect.minX && step.rect.maxZ > step.rect.minZ);
      assert.ok(step.topY > stair.lowerElevation);
    }
  }
});

test('kabuk belgesi süpürgelikleri dünyadaki bordürlerle aynı sayıda', () => {
  const doc = buildShellDocument();
  const skirts = world.parts.filter(
    (part) => part.mat === 'trim' && part.kind === 'box' && Math.abs(part.s[1] - doc.skirting.height) < 1e-6
  );
  assert.equal(doc.stats.skirtingSegments, skirts.length);
  for (const segment of doc.skirting.segments) {
    assert.ok(segment.length > 0.1);
    assert.equal(segment.height, 0.09);
    assert.equal(segment.thickness, 0.018);
  }
});

test('kabuk paleti tek kaynak: tüm anahtarlar PALETTE içinde', () => {
  const doc = buildShellDocument();
  assert.deepEqual(Object.keys(doc.palette).sort(), [...SHELL_MATERIALS].sort());
  for (const key of SHELL_MATERIALS) {
    assert.equal(doc.palette[key], PALETTE[key], `${key}: palet uyuşmuyor`);
    assert.ok(key !== 'undefined');
  }
  // Zemin kaplaması malzemeleri palet içinde olmalı.
  for (const floor of doc.floors) {
    for (const slab of floor.slabs) {
      assert.ok(SHELL_MATERIALS.includes(slab.material), `kaplama paleti eksik: ${slab.material}`);
    }
  }
});

test('Blender betikleri depoda ve belgeyi okuyacak sözleşmeye sahip', () => {
  const build = readFileSync(join(root, 'tools/blender/build_shell.py'), 'utf8');
  const validate = readFileSync(join(root, 'tools/blender/validate_shell.py'), 'utf8');
  for (const source of [build, validate]) {
    assert.match(source, /import bpy/);
    assert.match(source, /shell-parts\.json/);
  }
  assert.match(build, /export_scene\.gltf/);
  assert.match(build, /stairTread/);
  assert.match(build, /skirting/);
  assert.match(validate, /MAX_TRIANGLES/);
  // Python sözdizimi: yalnızca yapısal kontrol (Blender yok, bpy import edilemez).
  for (const file of ['build_shell.py', 'validate_shell.py']) {
    const source = readFileSync(join(root, 'tools/blender', file), 'utf8');
    const opens = (source.match(/\(/g) || []).length;
    const closes = (source.match(/\)/g) || []).length;
    assert.equal(opens, closes, `${file}: parantez dengesi`);
    assert.ok(!/^\t/m.test(source), `${file}: sekme girintisi`);
  }
});

test('kabuk klasöründe beklenmeyen dosya yok', () => {
  const files = readdirSync(join(root, 'public/models/shell')).sort();
  assert.deepEqual(files, ['shell-parts.json']);
});
