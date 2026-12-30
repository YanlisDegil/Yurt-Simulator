#!/usr/bin/env node
/**
 * NPC GLB YAZICI (Tur D) — kafa + 24 blendshape, gövde segmentleri.
 *
 * Çıktı: `public/models/npc/<id>.glb` (Sefa, Semih, Kemal).
 * Her dosyada:
 *   • `head` düğümü — morph target'lı mesh (24 hedef, `weights` sıfır),
 *   • `body` düğümü — gövde segmentlerinin birleşik mesh'i (hedefsiz),
 *   • vertex renkleri (`COLOR_0`) — doku dosyası yok, tek materyal.
 *
 * Çalışma zamanında çizilen geometri ile **aynı** üretici kullanılır
 * (`src/world/npc-geometry.js`), bu yüzden GLB ↔ sahne eşliği test edilebilir.
 *
 * Kullanım:
 *   node tools/assets/build-npc.mjs           # yaz
 *   node tools/assets/build-npc.mjs --check   # yazmadan doğrula
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { buildHeadGeometry, buildBodySegments, HEAD_MORPH_NAMES } from '../../src/world/npc-geometry.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
export const NPC_DIR = join(root, 'public', 'models', 'npc');

const MATERIALS = [
  {
    name: 'NpcSkin',
    doubleSided: false,
    alphaMode: 'OPAQUE',
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.02, roughnessFactor: 0.72 }
  }
];

function pad4(length) {
  return (4 - (length % 4)) % 4;
}

/** Segmentleri pivotlarına göre dünya uzayına taşıyıp tek geometri yapar. */
function mergeBody(segments) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  for (const segment of segments) {
    if (!segment.parts.length) continue;
    const data = buildKitGeometry(segment.parts);
    for (const group of data.groups) {
      const offset = positions.length / 3;
      for (let i = 0; i < group.positions.length; i += 3) {
        positions.push(
          group.positions[i] + segment.pivot[0],
          group.positions[i + 1] + segment.pivot[1],
          group.positions[i + 2] + segment.pivot[2]
        );
      }
      for (let i = 0; i < group.normals.length; i += 1) normals.push(group.normals[i]);
      for (let i = 0; i < group.colors.length; i += 1) colors.push(group.colors[i]);
      for (let i = 0; i < group.indices.length; i += 1) indices.push(group.indices[i] + offset);
    }
  }
  return { positions, normals, colors, indices };
}

export function buildNpcGlb(npcId) {
  const definition = NPC_DEFINITIONS.find((entry) => entry.id === npcId);
  if (!definition) throw new Error(`Bilinmeyen NPC: ${npcId}`);

  const head = buildHeadGeometry({ skin: definition.colors.skin, hair: definition.colors.hair });
  const segments = buildBodySegments({
    height: definition.height,
    girth: definition.girth,
    colors: definition.colors
  });
  const body = mergeBody(segments);

  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];

  function addFloatView(values) {
    const data = Buffer.from(Float32Array.from(values).buffer);
    const padding = pad4(offset);
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      offset += padding;
    }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target: 34962 });
    chunks.push(data);
    offset += data.length;
    return { bufferView: bufferViews.length - 1, count: values.length / 3 };
  }

  function addIndexView(indices) {
    const data = Buffer.from(Uint32Array.from(indices).buffer);
    const padding = pad4(offset);
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      offset += padding;
    }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target: 34963 });
    chunks.push(data);
    offset += data.length;
    return { bufferView: bufferViews.length - 1, count: indices.length };
  }

  function bounds(values) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < values.length; i += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], values[i + axis]);
        max[axis] = Math.max(max[axis], values[i + axis]);
      }
    }
    return { min, max };
  }

  // Kafa
  const headPosView = addFloatView(head.positions);
  const headNrmView = addFloatView(head.normals);
  const headColView = addFloatView(head.colors);
  const headIdx = addIndexView(head.indices);
  const headBounds = bounds(head.positions);

  accessors.push({
    bufferView: headPosView.bufferView,
    componentType: 5126,
    count: headPosView.count,
    type: 'VEC3',
    min: headBounds.min,
    max: headBounds.max
  });
  const headPosition = accessors.length - 1;
  accessors.push({ bufferView: headNrmView.bufferView, componentType: 5126, count: headNrmView.count, type: 'VEC3' });
  const headNormal = accessors.length - 1;
  accessors.push({ bufferView: headColView.bufferView, componentType: 5126, count: headColView.count, type: 'VEC3' });
  const headColor = accessors.length - 1;
  accessors.push({ bufferView: headIdx.bufferView, componentType: 5125, count: headIdx.count, type: 'SCALAR' });
  const headIndices = accessors.length - 1;

  const targets = head.morphTargets.map((target) => {
    const view = addFloatView(target.deltas);
    accessors.push({ bufferView: view.bufferView, componentType: 5126, count: view.count, type: 'VEC3' });
    return { POSITION: accessors.length - 1, extras: { name: target.name } };
  });

  // Gövde
  const bodyPosView = addFloatView(body.positions);
  const bodyNrmView = addFloatView(body.normals);
  const bodyColView = addFloatView(body.colors);
  const bodyIdx = addIndexView(body.indices);
  const bodyBounds = bounds(body.positions);

  accessors.push({
    bufferView: bodyPosView.bufferView,
    componentType: 5126,
    count: bodyPosView.count,
    type: 'VEC3',
    min: bodyBounds.min,
    max: bodyBounds.max
  });
  const bodyPosition = accessors.length - 1;
  accessors.push({ bufferView: bodyNrmView.bufferView, componentType: 5126, count: bodyNrmView.count, type: 'VEC3' });
  const bodyNormal = accessors.length - 1;
  accessors.push({ bufferView: bodyColView.bufferView, componentType: 5126, count: bodyColView.count, type: 'VEC3' });
  const bodyColor = accessors.length - 1;
  accessors.push({ bufferView: bodyIdx.bufferView, componentType: 5125, count: bodyIdx.count, type: 'SCALAR' });
  const bodyIndices = accessors.length - 1;

  const binary = Buffer.concat([...chunks, Buffer.alloc(pad4(offset))]);

  const json = {
    asset: { version: '2.0', generator: 'Yurt Simulator NPC builder (Tur D)' },
    scene: 0,
    scenes: [{ name: npcId, nodes: [0] }],
    nodes: [
      { name: npcId, children: [1, 2] },
      { name: 'head', mesh: 0, translation: [0, definition.height * 0.86, 0], weights: HEAD_MORPH_NAMES.map(() => 0) },
      { name: 'body', mesh: 1 }
    ],
    meshes: [
      {
        name: 'head',
        primitives: [
          {
            attributes: { POSITION: headPosition, NORMAL: headNormal, COLOR_0: headColor },
            indices: headIndices,
            material: 0,
            mode: 4,
            targets,
            extras: { triangles: head.triCount, morphTargets: HEAD_MORPH_NAMES.length }
          }
        ],
        weights: HEAD_MORPH_NAMES.map(() => 0),
        extras: { targetNames: HEAD_MORPH_NAMES }
      },
      {
        name: 'body',
        primitives: [
          {
            attributes: { POSITION: bodyPosition, NORMAL: bodyNormal, COLOR_0: bodyColor },
            indices: bodyIndices,
            material: 0,
            mode: 4,
            extras: { triangles: body.indices.length / 3 }
          }
        ]
      }
    ],
    materials: MATERIALS,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binary.length }],
    extras: {
      npcId,
      role: definition.role,
      height: definition.height,
      morphTargetNames: HEAD_MORPH_NAMES,
      units: 'meters',
      up: 'Y'
    }
  };

  const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = Buffer.alloc(pad4(jsonBuffer.length), 0x20);
  const jsonChunkLength = jsonBuffer.length + jsonPad.length;
  const totalLength = 12 + 8 + jsonChunkLength + 8 + binary.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunkLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binary.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);

  const buffer = Buffer.concat([header, jsonHeader, jsonBuffer, jsonPad, binHeader, binary]);

  return {
    buffer,
    json,
    stats: {
      npc: npcId,
      headTriangles: head.triCount,
      bodyTriangles: body.indices.length / 3,
      morphTargets: HEAD_MORPH_NAMES.length,
      bytes: buffer.length
    }
  };
}

export function parseGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('GLB sihirli sayısı yanlış');
  if (buffer.readUInt32LE(4) !== 2) throw new Error('GLB sürümü 2 değil');
  if (buffer.readUInt32LE(8) !== buffer.length) throw new Error('GLB uzunluğu tutarsız');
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
  if (!json || !bin) throw new Error('GLB bölümleri eksik');
  return { json, bin };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  if (!checkOnly) mkdirSync(NPC_DIR, { recursive: true });
  const results = [];
  for (const definition of NPC_DEFINITIONS) {
    const { buffer, stats } = buildNpcGlb(definition.id);
    const target = join(NPC_DIR, `${definition.id}.glb`);
    if (checkOnly) {
      if (!existsSync(target)) throw new Error(`Eksik dosya: ${target}`);
      if (!readFileSync(target).equals(buffer)) throw new Error(`Güncel değil: ${target}`);
    } else {
      writeFileSync(target, buffer);
    }
    results.push(stats);
  }
  const totalBytes = results.reduce((sum, stats) => sum + stats.bytes, 0);
  console.log(`${checkOnly ? 'Doğrulandı' : 'Yazıldı'}: ${results.length} NPC GLB · ${(totalBytes / 1024).toFixed(1)} KB`);
  for (const stats of results) {
    console.log(
      `  ${stats.npc.padEnd(6)} kafa ${String(stats.headTriangles).padStart(4)} + gövde ${String(stats.bodyTriangles).padStart(4)} üçgen · ${stats.morphTargets} hedef · ${(stats.bytes / 1024).toFixed(1)} KB`
    );
  }
}

if (process.argv[1] && process.argv[1].endsWith('build-npc.mjs')) {
  main();
}
