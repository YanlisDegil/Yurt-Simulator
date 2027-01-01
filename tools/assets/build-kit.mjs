#!/usr/bin/env node
/**
 * KİT GLB YAZICI — `src/world/kit.js` parçalarından glTF 2.0 (.glb) üretir.
 *
 * Neden: sahnede çizilen geometri ile dağıtılan varlık **aynı kaynaktan** gelsin.
 * Blender hattı (`tools/blender/build_kit.py`) aynı parça listesini bpy ile
 * kurabilir; bu yazıcı ise Blender olmayan ortamda (CI/sandbox) deterministik
 * çıktı üretir. Doğrulayıcı (`validate-kit.mjs`) GLB ile çalışma zamanı
 * geometrisinin birebir aynı olduğunu kanıtlar.
 *
 * Kullanım:
 *   node tools/assets/build-kit.mjs            # dosyaları yaz
 *   node tools/assets/build-kit.mjs --check    # yazmadan doğrula (CI)
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KIT_BUILDERS, KIT_TYPES } from '../../src/world/kit.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const outDir = join(root, 'public', 'models', 'kit');

/** Kanonik ölçüler: yerleşimdeki gerçek mobilya ölçüleriyle aynı. */
export const KIT_DIMENSIONS = Object.freeze({
  chair: { w: 0.5, d: 0.5, h: 0.95 },
  desk: { w: 1.2, d: 0.62, h: 0.78 },
  bunk: { w: 2.0, d: 1.08, h: 1.58 },
  wardrobe: { w: 1.3, d: 0.6, h: 2.0 },
  table: { w: 1.7, d: 0.95, h: 0.78 },
  bookshelf: { w: 1.3, d: 0.34, h: 1.9 },
  bin: { w: 0.34, d: 0.34, h: 0.62 },
  plant: { w: 0.8, d: 0.8, h: 1.5 },
  bench: { w: 1.8, d: 0.45, h: 0.48 },
  waterDispenser: { w: 0.4, d: 0.4, h: 1.05 },
  washer: { w: 0.62, d: 0.62, h: 0.88 },
  dryingRack: { w: 1.4, d: 0.6, h: 1.6 }
});

const MATERIAL_DEFS = {
  solid: { name: 'KitSolid', metallicFactor: 0.0, roughnessFactor: 0.75, alphaMode: 'OPAQUE' },
  metal: { name: 'KitMetal', metallicFactor: 0.85, roughnessFactor: 0.3, alphaMode: 'OPAQUE' },
  glass: { name: 'KitGlass', metallicFactor: 0.0, roughnessFactor: 0.08, alphaMode: 'BLEND', alpha: 0.45 },
  emissive: { name: 'KitEmissive', metallicFactor: 0.0, roughnessFactor: 0.5, alphaMode: 'OPAQUE', emissive: [1, 0.94, 0.82] }
};

function pad4(length) {
  return (4 - (length % 4)) % 4;
}

/**
 * Kit nesnesini glTF 2.0 ikili tamponuna çevirir.
 * @returns {{buffer: Buffer, json: object, stats: object}}
 */
export function buildGlb(type) {
  const dims = KIT_DIMENSIONS[type];
  if (!dims) throw new Error(`Bilinmeyen kit türü: ${type}`);
  const built = KIT_BUILDERS[type]({ type, ...dims });
  const geometry = buildKitGeometry(built.parts);

  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const primitives = [];
  const materials = [];

  const materialIndex = new Map();
  function ensureMaterial(groupName) {
    if (materialIndex.has(groupName)) return materialIndex.get(groupName);
    const def = MATERIAL_DEFS[groupName] || MATERIAL_DEFS.solid;
    const material = {
      name: def.name,
      doubleSided: groupName === 'glass',
      alphaMode: def.alphaMode,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, def.alpha ?? 1],
        metallicFactor: def.metallicFactor,
        roughnessFactor: def.roughnessFactor
      }
    };
    if (def.emissive) {
      material.emissiveFactor = def.emissive;
    }
    materials.push(material);
    materialIndex.set(groupName, materials.length - 1);
    return materials.length - 1;
  }

  function addView(data, target) {
    const padding = pad4(offset);
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      offset += padding;
    }
    const view = { buffer: 0, byteOffset: offset, byteLength: data.length, target };
    chunks.push(data);
    offset += data.length;
    bufferViews.push(view);
    return bufferViews.length - 1;
  }

  for (const group of geometry.groups) {
    const positions = Float32Array.from(group.positions);
    const normals = Float32Array.from(group.normals);
    const colors = Float32Array.from(group.colors);
    const indices = Uint32Array.from(group.indices);

    const posView = addView(Buffer.from(positions.buffer), 34962);
    const nrmView = addView(Buffer.from(normals.buffer), 34962);
    const colView = addView(Buffer.from(colors.buffer), 34962);
    const idxView = addView(Buffer.from(indices.buffer), 34963);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = positions[i + axis];
        if (value < min[axis]) min[axis] = value;
        if (value > max[axis]) max[axis] = value;
      }
    }

    const vertexCount = positions.length / 3;
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: vertexCount,
      type: 'VEC3',
      min,
      max
    });
    const positionAccessor = accessors.length - 1;
    accessors.push({ bufferView: nrmView, componentType: 5126, count: vertexCount, type: 'VEC3' });
    const normalAccessor = accessors.length - 1;
    accessors.push({ bufferView: colView, componentType: 5126, count: vertexCount, type: 'VEC3' });
    const colorAccessor = accessors.length - 1;
    accessors.push({ bufferView: idxView, componentType: 5125, count: indices.length, type: 'SCALAR' });
    const indexAccessor = accessors.length - 1;

    primitives.push({
      attributes: { POSITION: positionAccessor, NORMAL: normalAccessor, COLOR_0: colorAccessor },
      indices: indexAccessor,
      material: ensureMaterial(group.name),
      mode: 4,
      extras: { triangles: group.indices.length / 3, group: group.name }
    });
  }

  const paddedLength = offset + pad4(offset);
  const bin = Buffer.concat([...chunks, Buffer.alloc(pad4(offset))]);
  const json = {
    asset: { version: '2.0', generator: 'Yurt Simulator kit builder (Tur C)' },
    scene: 0,
    scenes: [{ name: type, nodes: [0] }],
    nodes: [{ name: type, mesh: 0 }],
    meshes: [{ name: `${type}-mesh`, primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: paddedLength }],
    extras: {
      kitType: type,
      dimensions: dims,
      triangles: geometry.triCount,
      parts: built.parts.length,
      units: 'meters',
      up: 'Y'
    }
  };

  const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = Buffer.alloc(pad4(jsonBuffer.length), 0x20);
  const jsonChunkLength = jsonBuffer.length + jsonPad.length;
  const totalLength = 12 + 8 + jsonChunkLength + 8 + bin.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunkLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN'

  const buffer = Buffer.concat([header, jsonHeader, jsonBuffer, jsonPad, binHeader, bin]);
  return {
    buffer,
    json,
    stats: {
      type,
      triangles: geometry.triCount,
      parts: built.parts.length,
      bytes: buffer.length,
      groups: geometry.groups.map((g) => g.name)
    }
  };
}

/** GLB başlığını ve parçalarını okur (doğrulayıcı ve testler için). */
export function parseGlb(buffer) {
  if (buffer.length < 20) throw new Error('GLB çok kısa');
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('GLB sihirli sayısı yanlış');
  if (buffer.readUInt32LE(4) !== 2) throw new Error('GLB sürümü 2 değil');
  const declared = buffer.readUInt32LE(8);
  if (declared !== buffer.length) throw new Error(`GLB uzunluğu yanlış: ${declared} ≠ ${buffer.length}`);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942) bin = data;
    offset += 8 + length;
  }
  if (!json) throw new Error('JSON bölümü yok');
  if (!bin) throw new Error('BIN bölümü yok');
  return { json, bin };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  if (!checkOnly) mkdirSync(outDir, { recursive: true });
  const results = [];
  for (const type of KIT_TYPES) {
    const { buffer, stats } = buildGlb(type);
    const target = join(outDir, `${type}.glb`);
    if (checkOnly) {
      if (!existsSync(target)) throw new Error(`Eksik GLB: ${target}`);
      const existing = readFileSync(target);
      if (!existing.equals(buffer)) throw new Error(`GLB güncel değil: ${target}`);
    } else {
      writeFileSync(target, buffer);
    }
    results.push(stats);
  }
  const totalBytes = results.reduce((sum, r) => sum + r.bytes, 0);
  console.log(`${checkOnly ? 'Doğrulandı' : 'Yazıldı'}: ${results.length} GLB, ${(totalBytes / 1024).toFixed(1)} KB`);
  for (const stats of results) {
    console.log(`  ${stats.type.padEnd(15)} ${String(stats.triangles).padStart(5)} üçgen · ${String(stats.parts).padStart(3)} parça · ${(stats.bytes / 1024).toFixed(1)} KB · ${stats.groups.join('/')}`);
  }
}

if (process.argv[1] && process.argv[1].endsWith('build-kit.mjs')) {
  main();
}
