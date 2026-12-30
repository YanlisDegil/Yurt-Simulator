#!/usr/bin/env node
/**
 * NPC GLB DOĞRULAYICI (Tur D).
 *
 * Denetimler:
 *   1. GLB başlığı/uzunluğu, JSON + BIN bölümleri tutarlı.
 *   2. Kafa mesh'inde **20–30 blendshape** var; `weights` uzunluğu hedef sayısına eşit.
 *   3. Her hedef erişimcisi POSITION ile aynı vertex sayısına sahip; delta büyüklüğü ≤ 5 cm.
 *   4. Toplam üçgen ≤ 8.000 (NPC başına), dosya ≤ 400 KB, harici URI/gömülü görsel yok.
 *   5. Hedef isimleri çalışma zamanı listesiyle (`HEAD_MORPH_NAMES`) birebir aynı.
 *
 * Kullanım: `node tools/assets/validate-npc.mjs`
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { HEAD_MORPH_NAMES, buildHeadGeometry, buildBodySegments } from '../../src/world/npc-geometry.js';
import { parseGlb, NPC_DIR } from './build-npc.mjs';

export const NPC_BUDGETS = Object.freeze({
  minMorphTargets: 20,
  maxMorphTargets: 30,
  maxTriangles: 8000,
  maxBytes: 400 * 1024,
  maxDelta: 0.05
});

const COMPONENT_SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function accessorRange(json, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const componentSize = COMPONENT_SIZES[accessor.componentType];
  const components = accessor.type === 'VEC3' ? 3 : accessor.type === 'SCALAR' ? 1 : 4;
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const end = start + componentSize * components * accessor.count;
  return { start, end, viewEnd: (view.byteOffset || 0) + view.byteLength };
}

function maxDeltaOf(json, bin, accessorIndex) {
  const accessor = json.accessors[accessorIndex];
  const view = json.bufferViews[accessor.bufferView];
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  let max = 0;
  for (let i = 0; i < accessor.count; i += 1) {
    const base = start + i * 12;
    const x = bin.readFloatLE(base);
    const y = bin.readFloatLE(base + 4);
    const z = bin.readFloatLE(base + 8);
    const magnitude = Math.hypot(x, y, z);
    if (magnitude > max) max = magnitude;
  }
  return max;
}

export function validateNpcFile(npcId) {
  const definition = NPC_DEFINITIONS.find((entry) => entry.id === npcId);
  const errors = [];
  if (!definition) return { ok: false, errors: [`bilinmeyen NPC: ${npcId}`], stats: {} };
  const file = join(NPC_DIR, `${npcId}.glb`);
  if (!existsSync(file)) return { ok: false, errors: [`dosya yok: ${npcId}.glb`], stats: {} };

  const buffer = readFileSync(file);
  let parsed;
  try {
    parsed = parseGlb(buffer);
  } catch (error) {
    return { ok: false, errors: [`${npcId}: ${error.message}`], stats: {} };
  }
  const { json, bin } = parsed;

  if (json.asset?.version !== '2.0') errors.push(`${npcId}: glTF 2.0 değil`);
  if (json.images?.length) errors.push(`${npcId}: gömülü görsel var`);
  for (const bufferDef of json.buffers || []) {
    if (bufferDef.uri) errors.push(`${npcId}: harici buffer URI'si var`);
  }

  const headMesh = json.meshes?.find((mesh) => mesh.name === 'head');
  if (!headMesh) {
    errors.push(`${npcId}: 'head' mesh'i yok`);
    return { ok: false, errors, stats: {} };
  }
  const primitive = headMesh.primitives?.[0];
  if (!primitive) {
    errors.push(`${npcId}: kafa primitive yok`);
    return { ok: false, errors, stats: {} };
  }
  const targets = primitive.targets || [];
  if (targets.length < NPC_BUDGETS.minMorphTargets || targets.length > NPC_BUDGETS.maxMorphTargets) {
    errors.push(`${npcId}: ${targets.length} blendshape (bütçe ${NPC_BUDGETS.minMorphTargets}–${NPC_BUDGETS.maxMorphTargets})`);
  }
  const weights = headMesh.weights || json.nodes?.find((node) => node.name === 'head')?.weights || [];
  if (weights.length !== targets.length) {
    errors.push(`${npcId}: weights ${weights.length} ≠ hedef ${targets.length}`);
  }
  if (weights.some((value) => value !== 0)) errors.push(`${npcId}: başlangıç ağırlıkları sıfır değil`);

  const names = (headMesh.extras?.targetNames || []).join(',');
  if (names !== HEAD_MORPH_NAMES.join(',')) {
    errors.push(`${npcId}: hedef isimleri çalışma zamanıyla uyuşmuyor`);
  }

  const positionAccessor = json.accessors[primitive.attributes.POSITION];
  let maxDelta = 0;
  for (const [index, target] of targets.entries()) {
    const accessorIndex = target.POSITION;
    if (accessorIndex === undefined) {
      errors.push(`${npcId}: hedef ${index} POSITION taşımıyor`);
      continue;
    }
    const accessor = json.accessors[accessorIndex];
    if (accessor.count !== positionAccessor.count) {
      errors.push(`${npcId}: hedef ${index} vertex sayısı ${accessor.count} ≠ ${positionAccessor.count}`);
    }
    const range = accessorRange(json, accessorIndex);
    if (range.end > range.viewEnd) errors.push(`${npcId}: hedef ${index} tampon taşması`);
    const delta = maxDeltaOf(json, bin, accessorIndex);
    maxDelta = Math.max(maxDelta, delta);
    if (delta > NPC_BUDGETS.maxDelta) {
      errors.push(`${npcId}: hedef ${index} deltası ${delta.toFixed(3)} m (bütçe ${NPC_BUDGETS.maxDelta})`);
    }
  }

  // Çalışma zamanı geometrisiyle karşılaştırma
  const runtimeHead = buildHeadGeometry({ skin: definition.colors.skin, hair: definition.colors.hair });
  const runtimeBody = buildBodySegments({
    height: definition.height,
    girth: definition.girth,
    colors: definition.colors
  });
  if (runtimeBody.length < 10) errors.push(`${npcId}: gövde segmentleri eksik`);

  const headTris = primitive.indices !== undefined ? json.accessors[primitive.indices].count / 3 : 0;
  const bodyMesh = json.meshes?.find((mesh) => mesh.name === 'body');
  const bodyTris = bodyMesh
    ? json.accessors[bodyMesh.primitives[0].indices].count / 3
    : 0;
  if (headTris !== runtimeHead.triCount) {
    errors.push(`${npcId}: kafa üçgeni ${headTris} ≠ çalışma zamanı ${runtimeHead.triCount}`);
  }
  if (headTris + bodyTris > NPC_BUDGETS.maxTriangles) {
    errors.push(`${npcId}: ${headTris + bodyTris} üçgen (bütçe ${NPC_BUDGETS.maxTriangles})`);
  }
  if (buffer.length > NPC_BUDGETS.maxBytes) {
    errors.push(`${npcId}: ${(buffer.length / 1024).toFixed(1)} KB (bütçe ${NPC_BUDGETS.maxBytes / 1024} KB)`);
  }

  // Boy: gövde + kafa toplam yüksekliği tanıma yakın olmalı
  const bodyPos = bodyMesh ? json.accessors[bodyMesh.primitives[0].attributes.POSITION] : null;
  if (bodyPos) {
    const top = Math.max(bodyPos.max[1], positionAccessor.max[1] + json.nodes[1].translation[1]);
    if (Math.abs(top - definition.height) > definition.height * 0.15) {
      errors.push(`${npcId}: boy ${top.toFixed(2)} m, beklenen ${definition.height} m`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      npc: npcId,
      headTriangles: headTris,
      bodyTriangles: bodyTris,
      morphTargets: targets.length,
      maxDelta,
      bytes: buffer.length
    }
  };
}

export function validateNpcs() {
  const results = NPC_DEFINITIONS.map((definition) => validateNpcFile(definition.id));
  return {
    ok: results.every((result) => result.ok),
    errors: results.flatMap((result) => result.errors),
    results,
    totalBytes: results.reduce((sum, result) => sum + (result.stats.bytes || 0), 0),
    totalTriangles: results.reduce(
      (sum, result) => sum + (result.stats.headTriangles || 0) + (result.stats.bodyTriangles || 0),
      0
    )
  };
}

function main() {
  const report = validateNpcs();
  for (const result of report.results) {
    const stats = result.stats;
    console.log(
      `${result.ok ? '✓' : '✗'} ${String(stats.npc || '?').padEnd(6)} kafa ${String(stats.headTriangles ?? 0).padStart(4)} · gövde ${String(stats.bodyTriangles ?? 0).padStart(4)} · ${stats.morphTargets ?? 0} hedef · maksΔ ${(stats.maxDelta ?? 0).toFixed(3)} m · ${((stats.bytes ?? 0) / 1024).toFixed(1)} KB`
    );
    for (const error of result.errors) console.log(`    ! ${error}`);
  }
  console.log(
    `\nToplam: ${report.results.length} NPC · ${report.totalTriangles} üçgen · ${(report.totalBytes / 1024).toFixed(1)} KB`
  );
  if (!report.ok) {
    console.error(`${report.errors.length} hata.`);
    process.exit(1);
  }
  console.log('NPC GLB doğrulaması geçti (24 blendshape, bütçe içinde).');
}

if (process.argv[1] && process.argv[1].endsWith('validate-npc.mjs')) {
  main();
}
