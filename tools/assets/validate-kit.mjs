#!/usr/bin/env node
/**
 * KİT GLB DOĞRULAYICI — `public/models/kit/*.glb` dosyalarını denetler.
 *
 * Kontroller:
 *  1. GLB başlığı/sürümü/uzunluğu ve JSON+BIN bölümleri tutarlı.
 *  2. Her erişimci (accessor) tampon sınırları içinde; indeksler vertex sayısını aşmıyor.
 *  3. Harici URI / gömülü görsel yok (tek dosya, ağ beklemesiz).
 *  4. Üçgen sayısı ve sınır kutusu **çalışma zamanı geometrisiyle birebir** aynı.
 *  5. Boyutlar kanonik mobilya kutusuna sığıyor; dosya boyutu bütçesi aşılmıyor.
 *
 * Kullanım: `node tools/assets/validate-kit.mjs` (CI'da `--check` yazıcısıyla birlikte).
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KIT_BUILDERS, KIT_TYPES } from '../../src/world/kit.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';
import { KIT_DIMENSIONS, parseGlb } from './build-kit.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const kitDir = join(root, 'public', 'models', 'kit');

export const KIT_BUDGETS = Object.freeze({
  maxTrianglesPerObject: 1400,
  maxBytesPerObject: 200 * 1024,
  bboxTolerance: 1e-4
});

const COMPONENT_SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function accessorBounds(json, index) {
  const accessor = json.accessors[index];
  if (!accessor) throw new Error(`erişimci yok: ${index}`);
  const view = json.bufferViews[accessor.bufferView];
  if (!view) throw new Error(`bufferView yok: ${accessor.bufferView}`);
  const componentSize = COMPONENT_SIZES[accessor.componentType];
  const components = TYPE_COMPONENTS[accessor.type];
  if (!componentSize || !components) throw new Error(`bilinmeyen tür: ${accessor.componentType}/${accessor.type}`);
  const stride = view.byteStride || componentSize * components;
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const end = start + stride * (accessor.count - 1) + componentSize * components;
  return { start, end, viewEnd: (view.byteOffset || 0) + view.byteLength, componentSize, components };
}

/**
 * Tek bir GLB dosyasını denetler.
 * @returns {{ok: boolean, errors: string[], stats: object}}
 */
export function validateKitFile(type) {
  const errors = [];
  const file = join(kitDir, `${type}.glb`);
  if (!existsSync(file)) {
    return { ok: false, errors: [`dosya yok: ${type}.glb`], stats: { type } };
  }
  const buffer = readFileSync(file);
  let parsed;
  try {
    parsed = parseGlb(buffer);
  } catch (error) {
    return { ok: false, errors: [`${type}: ${error.message}`], stats: { type } };
  }
  const { json, bin } = parsed;

  if (json.asset?.version !== '2.0') errors.push(`${type}: asset.version 2.0 değil`);
  if (!json.buffers?.length) errors.push(`${type}: buffer tanımı yok`);
  for (const bufferDef of json.buffers || []) {
    if (bufferDef.uri) errors.push(`${type}: harici buffer URI'si var (${bufferDef.uri})`);
  }
  if (json.images?.length) errors.push(`${type}: gömülü görsel var (dosya bağımsız olmalı)`);

  let triangles = 0;
  const bbox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const primitives = json.meshes?.[0]?.primitives || [];
  if (!primitives.length) errors.push(`${type}: mesh/primitive yok`);

  for (const primitive of primitives) {
    const { POSITION, NORMAL, COLOR_0 } = primitive.attributes || {};
    if (POSITION === undefined || NORMAL === undefined || COLOR_0 === undefined) {
      errors.push(`${type}: POSITION/NORMAL/COLOR_0 eksik`);
      continue;
    }
    const position = json.accessors[POSITION];
    if (primitive.mode !== 4) errors.push(`${type}: primitive mode TRIANGLES değil`);
    if (primitive.indices === undefined) {
      errors.push(`${type}: indeks erişimcisi yok`);
    } else {
      const indexAccessor = json.accessors[primitive.indices];
      triangles += indexAccessor.count / 3;
      if (indexAccessor.count % 3 !== 0) errors.push(`${type}: indeks sayısı 3'ün katı değil`);
      // İndeksler vertex sayısını aşmamalı.
      const view = json.bufferViews[indexAccessor.bufferView];
      const componentSize = COMPONENT_SIZES[indexAccessor.componentType];
      const start = (view.byteOffset || 0) + (indexAccessor.byteOffset || 0);
      for (let i = 0; i < indexAccessor.count; i += 1) {
        const offset = start + i * componentSize;
        const value =
          componentSize === 4
            ? bin.readUInt32LE(offset)
            : componentSize === 2
              ? bin.readUInt16LE(offset)
              : bin.readUInt8(offset);
        if (value >= position.count) {
          errors.push(`${type}: indeks ${value} ≥ vertex ${position.count}`);
          break;
        }
      }
    }
    for (const [min, max] of [position.min, position.max].map((v) => [v, v])) void min; // okunabilirlik
    for (let axis = 0; axis < 3; axis += 1) {
      bbox.min[axis] = Math.min(bbox.min[axis], position.min[axis]);
      bbox.max[axis] = Math.max(bbox.max[axis], position.max[axis]);
    }
    for (const [name, accessorIndex] of Object.entries(primitive.attributes)) {
      try {
        const info = accessorBounds(json, accessorIndex);
        if (info.end > info.viewEnd) {
          errors.push(`${type}: ${name} erişimcisi bufferView sınırını aşıyor`);
        }
      } catch (error) {
        errors.push(`${type}: ${error.message}`);
      }
    }
  }

  const dimensions = KIT_DIMENSIONS[type];
  const runtime = buildKitGeometry(KIT_BUILDERS[type]({ type, ...dimensions }).parts);
  if (triangles !== runtime.triCount) {
    errors.push(`${type}: GLB ${triangles} üçgen ≠ çalışma zamanı ${runtime.triCount}`);
  }
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(bbox.min[axis] - runtime.bbox.min[axis]) > KIT_BUDGETS.bboxTolerance) {
      errors.push(`${type}: min[${axis}] uyuşmuyor (${bbox.min[axis]} ≠ ${runtime.bbox.min[axis]})`);
    }
    if (Math.abs(bbox.max[axis] - runtime.bbox.max[axis]) > KIT_BUDGETS.bboxTolerance) {
      errors.push(`${type}: max[${axis}] uyuşmuyor (${bbox.max[axis]} ≠ ${runtime.bbox.max[axis]})`);
    }
  }

  if (triangles > KIT_BUDGETS.maxTrianglesPerObject) {
    errors.push(`${type}: ${triangles} üçgen (bütçe ${KIT_BUDGETS.maxTrianglesPerObject})`);
  }
  if (buffer.length > KIT_BUDGETS.maxBytesPerObject) {
    errors.push(`${type}: ${(buffer.length / 1024).toFixed(1)} KB (bütçe ${KIT_BUDGETS.maxBytesPerObject / 1024} KB)`);
  }
  if (bbox.min[1] < -0.01) errors.push(`${type}: zeminin altına iniyor (${bbox.min[1]})`);
  if (bbox.max[1] > dimensions.h * 1.06) errors.push(`${type}: yükseklik bütçesi aşıldı (${bbox.max[1]} > ${dimensions.h})`);

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      type,
      triangles,
      bytes: buffer.length,
      primitives: primitives.length,
      materials: (json.materials || []).length,
      bbox
    }
  };
}

export function validateKit() {
  const results = KIT_TYPES.map(validateKitFile);
  const missing = KIT_TYPES.filter((type) => !existsSync(join(kitDir, `${type}.glb`)));
  const errors = results.flatMap((r) => r.errors);
  return {
    ok: errors.length === 0 && missing.length === 0,
    errors,
    results,
    totalBytes: results.reduce((sum, r) => sum + (r.stats.bytes || 0), 0),
    totalTriangles: results.reduce((sum, r) => sum + (r.stats.triangles || 0), 0)
  };
}

function main() {
  const report = validateKit();
  for (const result of report.results) {
    const { type, triangles, bytes, primitives, materials } = result.stats;
    const status = result.ok ? '✓' : '✗';
    console.log(
      `${status} ${type.padEnd(15)} ${String(triangles ?? 0).padStart(5)} üçgen · ${((bytes ?? 0) / 1024).toFixed(1).padStart(5)} KB · ${primitives ?? 0} primitive · ${materials ?? 0} materyal`
    );
    for (const error of result.errors) console.log(`    ! ${error}`);
  }
  console.log(
    `\nToplam: ${report.results.length} nesne · ${report.totalTriangles} üçgen · ${(report.totalBytes / 1024).toFixed(1)} KB`
  );
  if (!report.ok) {
    console.error(`\n${report.errors.length} hata bulundu.`);
    process.exit(1);
  }
  console.log('Kit GLB doğrulaması geçti.');
}

if (process.argv[1] && process.argv[1].endsWith('validate-kit.mjs')) {
  main();
}
