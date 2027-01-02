import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { HEAD_MORPH_NAMES } from '../../src/world/npc-geometry.js';
import { buildNpcGlb, parseGlb, NPC_DIR } from '../../tools/assets/build-npc.mjs';
import { validateNpcFile, validateNpcs, NPC_BUDGETS } from '../../tools/assets/validate-npc.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const npcDir = join(root, 'public', 'models', 'npc');

test('NPC GLB dosyaları depoda ve bütçe doğrulamasından geçiyor', () => {
  for (const definition of NPC_DEFINITIONS) {
    assert.ok(existsSync(join(npcDir, `${definition.id}.glb`)), `eksik: ${definition.id}.glb`);
  }
  const report = validateNpcs();
  assert.deepEqual(report.errors, []);
  assert.equal(report.ok, true);
  // r20: bütçe KARAKTER BAŞINA tanımlı — karakter eklemek sınırı sessizce
  // büyütmez; her dosya kendi tavanını aşarsa test kırılır.
  const MAX_BYTES_PER_NPC = 420 * 1024;
  const MAX_TRIANGLES_PER_NPC = 10000;
  const count = NPC_DEFINITIONS.length;
  assert.ok(
    report.totalBytes < count * MAX_BYTES_PER_NPC,
    `toplam ${report.totalBytes} bayt (${count} × ${MAX_BYTES_PER_NPC} tavan)`
  );
  assert.ok(
    report.totalTriangles < count * MAX_TRIANGLES_PER_NPC,
    `toplam ${report.totalTriangles} üçgen (${count} × ${MAX_TRIANGLES_PER_NPC} tavan)`
  );
});

test('her NPC: 24 blendshape, isimler çalışma zamanıyla aynı, ağırlıklar sıfır', () => {
  for (const definition of NPC_DEFINITIONS) {
    const { ok, errors, stats } = validateNpcFile(definition.id);
    assert.equal(ok, true, `${definition.id}: ${errors.join('; ')}`);
    assert.ok(stats.morphTargets >= NPC_BUDGETS.minMorphTargets);
    assert.ok(stats.morphTargets <= NPC_BUDGETS.maxMorphTargets);
    assert.ok(stats.maxDelta <= NPC_BUDGETS.maxDelta);
    assert.ok(stats.headTriangles + stats.bodyTriangles <= NPC_BUDGETS.maxTriangles);

    const { json } = parseGlb(readFileSync(join(npcDir, `${definition.id}.glb`)));
    const head = json.meshes.find((mesh) => mesh.name === 'head');
    assert.deepEqual(head.extras.targetNames, [...HEAD_MORPH_NAMES]);
    const node = json.nodes.find((entry) => entry.name === 'head');
    assert.equal(node.weights.length, HEAD_MORPH_NAMES.length);
    for (const weight of node.weights) assert.equal(weight, 0);
    assert.equal(head.primitives[0].targets.length, HEAD_MORPH_NAMES.length);
    assert.equal(head.primitives[0].attributes.COLOR_0 !== undefined, true, 'vertex rengi yok');
  }
});

test('NPC GLB yazıcı deterministik ve depodaki dosya güncel', () => {
  for (const definition of NPC_DEFINITIONS) {
    const first = buildNpcGlb(definition.id).buffer;
    const second = buildNpcGlb(definition.id).buffer;
    assert.deepEqual(first, second, `${definition.id}: çıktı değişken`);
    assert.deepEqual(readFileSync(join(npcDir, `${definition.id}.glb`)), first, `${definition.id}: npm run assets:build`);
  }
});

test('NPC GLB: harici bağımlılık yok, tek materyal, boy tanıma yakın', () => {
  for (const definition of NPC_DEFINITIONS) {
    const { json, bin } = parseGlb(readFileSync(join(npcDir, `${definition.id}.glb`)));
    // r14: tek gömülü görsel — dijital heykel normal map'i (harici dosya değil).
    assert.equal(json.images.length, 1, 'normal map gömülü değil');
    assert.equal(json.images[0].mimeType, 'image/png');
    assert.equal(json.images[0].uri, undefined, 'görsel harici dosyaya bağlı');
    assert.equal(json.materials[0].normalTexture.index, 0);
    assert.equal(json.textures[0].source, 0);
    const headPrim = json.meshes[0].primitives[0];
    for (const attribute of ['TEXCOORD_0', 'TANGENT', 'NORMAL', 'COLOR_0']) {
      assert.ok(headPrim.attributes[attribute] !== undefined, `${attribute} yok`);
    }
    assert.equal(json.buffers[0].uri, undefined, 'harici buffer');
    assert.equal(json.materials.length, 1);
    for (const accessor of json.accessors) {
      // Seyrek morph hedefleri taban bufferView'ı taşımaz (yalnız sparse bloğu).
      if (accessor.bufferView === undefined) continue;
      const view = json.bufferViews[accessor.bufferView];
      assert.ok((view.byteOffset || 0) + view.byteLength <= bin.length, 'tampon taşması');
    }
    const bodyMesh = json.meshes.find((mesh) => mesh.name === 'body');
    const bodyPos = json.accessors[bodyMesh.primitives[0].attributes.POSITION];
    const headNode = json.nodes.find((entry) => entry.name === 'head');
    const top = Math.max(bodyPos.max[1], json.accessors[json.meshes[0].primitives[0].attributes.POSITION].max[1] + headNode.translation[1]);
    assert.ok(Math.abs(top - definition.height) <= definition.height * 0.15, `${definition.id}: ${top}`);
  }
});

test('NPC klasöründe beklenmeyen dosya yok', () => {
  const files = readdirSync(npcDir).sort();
  assert.deepEqual(files, NPC_DEFINITIONS.map((definition) => `${definition.id}.glb`).sort());
});
