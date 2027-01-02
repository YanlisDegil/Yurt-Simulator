#!/usr/bin/env node
/**
 * NPC GLB YAZICI — kafa (24 blendshape + normal map) + gövde segmentleri.
 *
 * Çıktı: `public/models/npc/<id>.glb` (Sefa, Semih, Kemal).
 * Her dosyada:
 *   • `head` düğümü — morph target'lı mesh (24 hedef, `weights` sıfır),
 *     TEXCOORD_0 + TANGENT taşır ve **gömülü PNG normal map** kullanır
 *     (r14 dijital heykel detayı: dudak çizgisi, göz kapağı kıvrımı,
 *     nazolabial oluk, deri gözenekleri),
 *   • `body` düğümü — gövde segmentlerinin birleşik mesh'i (hedefsiz, ayrı
 *     parmaklar/köprücük/diz kapağı heykel detayıyla),
 *   • vertex renkleri (`COLOR_0`, normalize UNSIGNED_BYTE) — doku atlası yok,
 *     tek materyal; harici dosya yok (görsel de GLB'nin içinde).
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
import { bakeSculptNormalMap } from '../../src/world/npc-sculpt.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';
import { encodePng } from './png.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
export const NPC_DIR = join(root, 'public', 'models', 'npc');

/** Normal map çözünürlüğü (GLB içine gömülür; bütçe için 256²). */
export const NPC_NORMAL_MAP_SIZE = 256;

const MATERIALS = [
  {
    name: 'NpcSkin',
    doubleSided: false,
    alphaMode: 'OPAQUE',
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.02, roughnessFactor: 0.72 },
    normalTexture: { index: 0, scale: 1 },
    extras: {
      normalMapSpace: 'tangent',
      normalMapUv: 'parametric (u = boylam + 0.5, v = enlem)'
    }
  }
];

const SAMPLERS = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 33071 }];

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

/** GLB ikili tamponu + erişimcileri üreten küçük yazıcı. */
function createWriter() {
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];

  function push(data, { stride = null, target = null } = {}) {
    const padding = pad4(offset);
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      offset += padding;
    }
    const view = { buffer: 0, byteOffset: offset, byteLength: data.length };
    if (stride) view.byteStride = stride;
    if (target) view.target = target;
    bufferViews.push(view);
    chunks.push(data);
    offset += data.length;
    return bufferViews.length - 1;
  }

  function floatView(values, type, components) {
    const bufferView = push(Buffer.from(Float32Array.from(values).buffer), { target: 34962 });
    return { bufferView, componentType: 5126, type, components };
  }

  function colorView(colors) {
    // COLOR_0: normalize UNSIGNED_BYTE, VEC3, byteStride 4 (4 bayt hizalama).
    const count = colors.length / 3;
    const data = Buffer.alloc(count * 4);
    for (let i = 0; i < count; i += 1) {
      for (let c = 0; c < 3; c += 1) {
        const value = Math.min(1, Math.max(0, colors[i * 3 + c]));
        data[i * 4 + c] = Math.round(value * 255);
      }
      data[i * 4 + 3] = 0; // dolgu
    }
    const bufferView = push(data, { stride: 4, target: 34962 });
    return { bufferView, componentType: 5121, type: 'VEC3', components: 3, normalized: true };
  }

  function indexView(indices) {
    // 65.535 vertex altında Uint16 yeterli (dosya ~yarıya iner).
    const useShort = indices.length <= 65535;
    const data = useShort
      ? Buffer.from(Uint16Array.from(indices).buffer)
      : Buffer.from(Uint32Array.from(indices).buffer);
    const bufferView = push(data, { target: 34963 });
    return { bufferView, componentType: useShort ? 5123 : 5125, count: indices.length };
  }

  function addAccessor(spec, { bounds = null, normalized = false } = {}) {
    const accessor = {
      bufferView: spec.bufferView,
      componentType: spec.componentType,
      count: spec.count ?? spec.components,
      type: spec.type
    };
    if (spec.count === undefined) accessor.count = 0;
    if (normalized) accessor.normalized = true;
    if (bounds) {
      accessor.min = bounds.min;
      accessor.max = bounds.max;
    }
    accessors.push(accessor);
    return accessors.length - 1;
  }

  /**
   * SEYREK (sparse) morph hedefi: yalnız **sıfırdan farklı** vertexler yazılır.
   * glTF çekirdek özelliğidir (eklenti gerekmez); Blender ve three.js okur.
   * 24 blendshape × vertex sayısı dosya boyutunun ana kalemiydi — bu adım
   * sayesinde kafa çözünürlüğü düşürülmeden bütçe korunuyor.
   */
  function sparseVec3(values, vertexCount) {
    const indices = [];
    const deltas = [];
    for (let v = 0; v < vertexCount; v += 1) {
      const x = values[v * 3];
      const y = values[v * 3 + 1];
      const z = values[v * 3 + 2];
      if (Math.abs(x) + Math.abs(y) + Math.abs(z) <= 1e-7) continue;
      indices.push(v);
      deltas.push(x, y, z);
    }
    const useShort = vertexCount <= 65535;
    const indexData = useShort
      ? Buffer.from(Uint16Array.from(indices).buffer)
      : Buffer.from(Uint32Array.from(indices).buffer);
    return {
      count: indices.length,
      sparse: {
        count: indices.length,
        indices: { bufferView: push(indexData), componentType: useShort ? 5123 : 5125 },
        values: { bufferView: push(Buffer.from(Float32Array.from(deltas).buffer), { target: 34962 }) }
      }
    };
  }

  return {
    push,
    sparseVec3,
    floatView,
    colorView,
    indexView,
    accessors,
    bufferViews,
    boundsOf(values) {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < values.length; i += 3) {
        for (let axis = 0; axis < 3; axis += 1) {
          min[axis] = Math.min(min[axis], values[i + axis]);
          max[axis] = Math.max(max[axis], values[i + axis]);
        }
      }
      return { min, max };
    },
    addAccessor,
    finish() {
      return Buffer.concat([...chunks, Buffer.alloc(pad4(offset))]);
    }
  };
}

export function buildNpcGlb(npcId) {
  const definition = NPC_DEFINITIONS.find((entry) => entry.id === npcId);
  if (!definition) throw new Error(`Bilinmeyen NPC: ${npcId}`);

  const head = buildHeadGeometry({
    skin: definition.colors.skin,
    hair: definition.colors.hair
  });
  const segments = buildBodySegments({
    height: definition.height,
    girth: definition.girth,
    colors: definition.colors,
    outfit: definition.outfit || {}
  });
  const body = mergeBody(segments);
  const writer = createWriter();

  // --- Kafa ---
  const headPos = writer.floatView(head.positions, 'VEC3', 3);
  const headPosition = writer.addAccessor(
    { ...headPos, count: head.vertexCount },
    { bounds: writer.boundsOf(head.positions) }
  );
  const headNormal = writer.addAccessor({ ...writer.floatView(head.normals, 'VEC3', 3), count: head.vertexCount });
  const headColor = writer.addAccessor({ ...writer.colorView(head.colors), count: head.vertexCount }, { normalized: true });
  const headUv = writer.addAccessor({ ...writer.floatView(head.uvs, 'VEC2', 2), count: head.vertexCount });
  const headTangent = writer.addAccessor({ ...writer.floatView(head.tangents, 'VEC4', 4), count: head.vertexCount });
  const headIndex = writer.indexView(head.indices);
  const headIndices = writer.addAccessor(headIndex);

  const targets = head.morphTargets.map((target) => {
    const sparse = writer.sparseVec3(target.deltas, head.vertexCount);
    writer.accessors.push({
      componentType: 5126,
      count: head.vertexCount,
      type: 'VEC3',
      sparse: sparse.sparse
    });
    return {
      POSITION: writer.accessors.length - 1,
      extras: { name: target.name, sparseVertices: sparse.count }
    };
  });

  // --- Gövde ---
  const bodyVertices = body.positions.length / 3;
  const bodyPos = writer.floatView(body.positions, 'VEC3', 3);
  const bodyPosition = writer.addAccessor({ ...bodyPos, count: bodyVertices }, { bounds: writer.boundsOf(body.positions) });
  const bodyNormal = writer.addAccessor({ ...writer.floatView(body.normals, 'VEC3', 3), count: bodyVertices });
  const bodyColor = writer.addAccessor({ ...writer.colorView(body.colors), count: bodyVertices }, { normalized: true });
  const bodyIndex = writer.indexView(body.indices);
  const bodyIndices = writer.addAccessor(bodyIndex);

  // --- Normal map (gömülü PNG) ---
  const map = bakeSculptNormalMap({
    size: NPC_NORMAL_MAP_SIZE,
    headWidth: head.dimensions.width,
    headHeight: head.dimensions.height
  });
  const png = encodePng(map.width, map.height, map.data);
  const imageView = writer.push(png);

  const binary = writer.finish();

  const json = {
    asset: { version: '2.0', generator: 'Yurt Simulator NPC builder (r14 dijital heykel)' },
    scene: 0,
    scenes: [{ name: npcId, nodes: [0] }],
    nodes: [
      { name: npcId, children: [1, 2] },
      {
        name: 'head',
        mesh: 0,
        translation: [0, definition.height * 0.86, 0],
        weights: HEAD_MORPH_NAMES.map(() => 0)
      },
      { name: 'body', mesh: 1 }
    ],
    meshes: [
      {
        name: 'head',
        primitives: [
          {
            attributes: {
              POSITION: headPosition,
              NORMAL: headNormal,
              COLOR_0: headColor,
              TEXCOORD_0: headUv,
              TANGENT: headTangent
            },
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
    textures: [{ source: 0, sampler: 0 }],
    images: [{ name: 'npc-normal-map', mimeType: 'image/png', bufferView: imageView }],
    samplers: SAMPLERS,
    accessors: writer.accessors,
    bufferViews: writer.bufferViews,
    buffers: [{ byteLength: binary.length }],
    extras: {
      npcId,
      role: definition.role,
      height: definition.height,
      morphTargetNames: HEAD_MORPH_NAMES,
      units: 'meters',
      up: 'Y',
      sculpt: {
        masses: head.sculpt,
        normalMap: { size: map.width, bytes: png.length, space: 'tangent' }
      }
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
      normalMapBytes: png.length,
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
      `  ${stats.npc.padEnd(6)} kafa ${String(stats.headTriangles).padStart(4)} + gövde ${String(stats.bodyTriangles).padStart(4)} üçgen · ${stats.morphTargets} hedef · normal map ${(stats.normalMapBytes / 1024).toFixed(0)} KB · ${(stats.bytes / 1024).toFixed(1)} KB`
    );
  }
}

if (process.argv[1] && process.argv[1].endsWith('build-npc.mjs')) {
  main();
}
