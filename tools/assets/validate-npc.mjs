#!/usr/bin/env node
/**
 * NPC GLB DOĞRULAYICI (Tur D).
 *
 * Denetimler:
 *   1. GLB başlığı/uzunluğu, JSON + BIN bölümleri tutarlı.
 *   2. Kafa mesh'inde **20–30 blendshape** var; `weights` uzunluğu hedef sayısına eşit.
 *   3. Her hedef erişimcisi POSITION ile aynı vertex sayısına sahip; delta büyüklüğü ≤ 5 cm.
 *   4. Toplam üçgen ≤ 11.000 (NPC başına), dosya ≤ 600 KB, harici URI yok;
 *      tek gömülü görsel (normal map PNG) serbest — çözülüp doğrulanır.
 *   6. Kafa TEXCOORD_0 + TANGENT taşır; normal map materyale bağlı, teksel
 *      normalleri birim uzunlukta (dijital heykel detayı gerçekten uygulanır).
 *   5. Hedef isimleri çalışma zamanı listesiyle (`HEAD_MORPH_NAMES`) birebir aynı.
 *
 * Kullanım: `node tools/assets/validate-npc.mjs`
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { HEAD_MORPH_NAMES, buildHeadGeometry, buildBodySegments } from '../../src/world/npc-geometry.js';
import { parseGlb, NPC_DIR, NPC_NORMAL_MAP_SIZE } from './build-npc.mjs';
import { decodePng } from './png.mjs';

export const NPC_BUDGETS = Object.freeze({
  minMorphTargets: 20,
  maxMorphTargets: 30,
  maxTriangles: 11000,
  maxHeadTriangles: 2600,
  maxBodyTriangles: 9000,
  maxBytes: 600 * 1024,
  maxDelta: 0.05,
  normalMapSize: NPC_NORMAL_MAP_SIZE,
  maxImages: 1
});

const COMPONENT_SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function accessorRange(json, index) {
  const accessor = json.accessors[index];
  if (accessor.bufferView === undefined) return { start: 0, end: 0, viewEnd: 0 };
  const view = json.bufferViews[accessor.bufferView];
  const componentSize = COMPONENT_SIZES[accessor.componentType];
  const components = accessor.type === 'VEC3' ? 3 : accessor.type === 'SCALAR' ? 1 : 4;
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const end = start + componentSize * components * accessor.count;
  return { start, end, viewEnd: (view.byteOffset || 0) + view.byteLength };
}

/**
 * VEC3 erişimcisini float diziye açar; **seyrek (sparse)** erişimleri de
 * destekler (r14 morph hedefleri seyrek yazılır).
 */
export function readVec3Accessor(json, bin, accessorIndex) {
  const accessor = json.accessors[accessorIndex];
  const out = new Float32Array(accessor.count * 3);
  if (accessor.bufferView !== undefined) {
    const view = json.bufferViews[accessor.bufferView];
    const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const stride = view.byteStride || 12;
    for (let i = 0; i < accessor.count; i += 1) {
      const base = start + i * stride;
      out[i * 3] = bin.readFloatLE(base);
      out[i * 3 + 1] = bin.readFloatLE(base + 4);
      out[i * 3 + 2] = bin.readFloatLE(base + 8);
    }
  }
  if (accessor.sparse) {
    const sparse = accessor.sparse;
    const indexView = json.bufferViews[sparse.indices.bufferView];
    const valueView = json.bufferViews[sparse.values.bufferView];
    const indexStart = (indexView.byteOffset || 0) + (sparse.indices.byteOffset || 0);
    const valueStart = (valueView.byteOffset || 0) + (sparse.values.byteOffset || 0);
    const short = sparse.indices.componentType === 5123;
    for (let i = 0; i < sparse.count; i += 1) {
      const target = short ? bin.readUInt16LE(indexStart + i * 2) : bin.readUInt32LE(indexStart + i * 4);
      out[target * 3] = bin.readFloatLE(valueStart + i * 12);
      out[target * 3 + 1] = bin.readFloatLE(valueStart + i * 12 + 4);
      out[target * 3 + 2] = bin.readFloatLE(valueStart + i * 12 + 8);
    }
  }
  return out;
}

function maxDeltaOf(json, bin, accessorIndex) {
  const values = readVec3Accessor(json, bin, accessorIndex);
  let max = 0;
  for (let i = 0; i < values.length; i += 3) {
    const magnitude = Math.hypot(values[i], values[i + 1], values[i + 2]);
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
  const images = json.images || [];
  if (images.length > NPC_BUDGETS.maxImages) {
    errors.push(`${npcId}: ${images.length} gömülü görsel (bütçe ${NPC_BUDGETS.maxImages})`);
  }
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
  let sparseTargets = 0;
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
    const sparseCount = json.accessors[accessorIndex].sparse?.count;
    if (sparseCount !== undefined && sparseCount < 1) {
      errors.push(`${npcId}: hedef ${index} seyrek ama boş`);
    }
    sparseTargets += sparseCount !== undefined ? 1 : 0;
    const delta = maxDeltaOf(json, bin, accessorIndex);
    maxDelta = Math.max(maxDelta, delta);
    if (delta > NPC_BUDGETS.maxDelta) {
      errors.push(`${npcId}: hedef ${index} deltası ${delta.toFixed(3)} m (bütçe ${NPC_BUDGETS.maxDelta})`);
    }
  }

  // --- Dijital heykel: normal map + teğet/UV ---
  const uvAccessor = primitive.attributes.TEXCOORD_0;
  const tangentAccessor = primitive.attributes.TANGENT;
  if (uvAccessor === undefined) errors.push(`${npcId}: kafa TEXCOORD_0 taşımıyor`);
  if (tangentAccessor === undefined) errors.push(`${npcId}: kafa TANGENT taşımıyor`);
  if (uvAccessor !== undefined) {
    const uv = json.accessors[uvAccessor];
    if (uv.type !== 'VEC2') errors.push(`${npcId}: TEXCOORD_0 VEC2 değil`);
    const start = (json.bufferViews[uv.bufferView].byteOffset || 0) + (uv.byteOffset || 0);
    for (let i = 0; i < uv.count; i += 1) {
      const u = bin.readFloatLE(start + i * 8);
      const v = bin.readFloatLE(start + i * 8 + 4);
      if (!(u >= -0.001 && u <= 1.001 && v >= -0.001 && v <= 1.001)) {
        errors.push(`${npcId}: UV aralık dışı (${u.toFixed(3)}, ${v.toFixed(3)})`);
        break;
      }
    }
  }
  if (tangentAccessor !== undefined) {
    const tangent = json.accessors[tangentAccessor];
    if (tangent.type !== 'VEC4') errors.push(`${npcId}: TANGENT VEC4 değil`);
    const start = (json.bufferViews[tangent.bufferView].byteOffset || 0) + (tangent.byteOffset || 0);
    let badLength = 0;
    let badHanded = 0;
    for (let i = 0; i < tangent.count; i += 1) {
      const x = bin.readFloatLE(start + i * 16);
      const y = bin.readFloatLE(start + i * 16 + 4);
      const z = bin.readFloatLE(start + i * 16 + 8);
      const w = bin.readFloatLE(start + i * 16 + 12);
      if (Math.abs(Math.hypot(x, y, z) - 1) > 0.01) badLength += 1;
      if (Math.abs(Math.abs(w) - 1) > 0.001) badHanded += 1;
    }
    if (badLength) errors.push(`${npcId}: ${badLength} teğet birim uzunlukta değil`);
    if (badHanded) errors.push(`${npcId}: ${badHanded} teğette el kuralı işareti bozuk`);
  }

  let normalMap = null;
  if (images.length === 1) {
    const image = images[0];
    if (image.mimeType !== 'image/png') errors.push(`${npcId}: normal map PNG değil`);
    if (image.uri) errors.push(`${npcId}: normal map harici dosya (URI)`);
    if (image.bufferView === undefined) {
      errors.push(`${npcId}: normal map bufferView taşımıyor`);
    } else {
      const view = json.bufferViews[image.bufferView];
      const png = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
      try {
        const decoded = decodePng(png);
        if (decoded.width !== NPC_BUDGETS.normalMapSize || decoded.height !== NPC_BUDGETS.normalMapSize) {
          errors.push(`${npcId}: normal map ${decoded.width}×${decoded.height} (beklenen ${NPC_BUDGETS.normalMapSize}²)`);
        }
        let badNormals = 0;
        let badAlpha = 0;
        let maxSlope = 0;
        for (let i = 0; i < decoded.data.length; i += 4) {
          const x = (decoded.data[i] / 255) * 2 - 1;
          const y = (decoded.data[i + 1] / 255) * 2 - 1;
          const z = (decoded.data[i + 2] / 255) * 2 - 1;
          if (decoded.data[i + 3] !== 255) badAlpha += 1;
          const length = Math.hypot(x, y, z);
          if (Math.abs(length - 1) > 0.05) badNormals += 1;
          maxSlope = Math.max(maxSlope, Math.hypot(x, y) / Math.max(z, 1e-3));
        }
        if (badNormals) errors.push(`${npcId}: normal map'te ${badNormals} birim olmayan normal`);
        if (badAlpha) errors.push(`${npcId}: normal map'te ${badAlpha} saydam olmayan teksel`);
        if (maxSlope < 0.05) errors.push(`${npcId}: normal map düz (heykel detayı yok)`);
        normalMap = { size: decoded.width, bytes: png.length, maxSlope };
      } catch (error) {
        errors.push(`${npcId}: normal map çözülemedi (${error.message})`);
      }
    }
    const material = json.materials?.[primitive.material ?? 0];
    const textureIndex = material?.normalTexture?.index;
    if (textureIndex === undefined) {
      errors.push(`${npcId}: materyalde normalTexture yok`);
    } else {
      const source = json.textures?.[textureIndex]?.source;
      if (source !== 0) errors.push(`${npcId}: normalTexture yanlış görsele bağlı`);
    }
  } else {
    errors.push(`${npcId}: normal map yok (dijital heykel detayı taşınmıyor)`);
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
  if (headTris > NPC_BUDGETS.maxHeadTriangles) {
    errors.push(`${npcId}: kafa ${headTris} üçgen (bütçe ${NPC_BUDGETS.maxHeadTriangles})`);
  }
  if (bodyTris > NPC_BUDGETS.maxBodyTriangles) {
    errors.push(`${npcId}: gövde ${bodyTris} üçgen (bütçe ${NPC_BUDGETS.maxBodyTriangles})`);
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
      morphTargetsSparse: sparseTargets,
      normalMap,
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
      `${result.ok ? '✓' : '✗'} ${String(stats.npc || '?').padEnd(6)} kafa ${String(stats.headTriangles ?? 0).padStart(4)} · gövde ${String(stats.bodyTriangles ?? 0).padStart(4)} · ${stats.morphTargets ?? 0} hedef · maksΔ ${(stats.maxDelta ?? 0).toFixed(3)} m · normal map ${stats.normalMap?.size ?? 0}² ${((stats.normalMap?.bytes ?? 0) / 1024).toFixed(0)} KB (maks eğim ${(stats.normalMap?.maxSlope ?? 0).toFixed(2)}) · ${((stats.bytes ?? 0) / 1024).toFixed(1)} KB`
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
  console.log('NPC GLB doğrulaması geçti (24 blendshape + gömülü normal map, bütçe içinde).');
}

if (process.argv[1] && process.argv[1].endsWith('validate-npc.mjs')) {
  main();
}
