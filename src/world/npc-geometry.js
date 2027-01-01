/**
 * NPC KAFA GEOMETRİSİ + BLEND SHAPE'LER (Tur D).
 *
 * Gerçekçi yüz için tek yol "yüz modeli + morph target"dir. Burada kafa
 * geometrisi prosedürel üretilir; **24 blendshape** (ARKit/Apple isimlerine
 * yakın) vertex yer değiştirmesi olarak tanımlanır. Böylece:
 *   • konuşma (jawOpen), gülümseme, kaş hareketi, göz kısma gerçekten çalışır,
 *   • aynı veri GLB'ye `mesh.primitives.targets` olarak yazılır
 *     (`tools/assets/build-npc.mjs`), Blender da bu hedefleri içe alabilir,
 *   • tarayıcıda ekstra doku/dosya gerekmez; yüz ifadesi durum vektörüdür.
 *
 * Bütçe: kafa ≤ 1.200 üçgen, 24 hedef. Saf modül (Three.js yok).
 */

import { PALETTE, rgbOf } from '../render/palette.js';

export const HEAD_MORPH_NAMES = Object.freeze([
  'jawOpen',
  'jawLeft',
  'jawRight',
  'mouthSmile',
  'mouthFrown',
  'mouthPucker',
  'mouthStretch',
  'mouthLeft',
  'mouthRight',
  'upperLipUp',
  'lowerLipDown',
  'lipsPress',
  'cheekRaiseLeft',
  'cheekRaiseRight',
  'browInnerUp',
  'browDownLeft',
  'browDownRight',
  'eyeSquintLeft',
  'eyeSquintRight',
  'noseSneer',
  'chinRaise',
  'chinLower',
  'cheekPuff',
  'tongueOut'
]);

const LAT = 16;
const LON = 20;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Bölge maskeleri: 0..1 arası yumuşak ağırlık. */
function regionWeights(u, v, w) {
  const fall = (d, edge) => clamp(1 - d / edge, 0, 1);
  const mouth =
    fall(Math.abs(u), 0.5) * fall(Math.abs(v + 0.55), 0.28) * clamp(w * 2.4, 0, 1);
  const lipCorner =
    fall(Math.abs(Math.abs(u) - 0.42), 0.15) * fall(Math.abs(v + 0.5), 0.2) * clamp(w * 1.6, 0, 1);
  const jaw = fall(Math.abs(v + 0.85), 0.45) * clamp((w + 0.2) * 1.2, 0, 1);
  const brow =
    fall(Math.abs(u + (u > 0 ? -0.32 : 0.32)), 0.28) *
    fall(Math.abs(v - 0.42), 0.18) *
    clamp(w * 2.2, 0, 1);
  const eye =
    fall(Math.abs(Math.abs(u) - 0.42), 0.23) * fall(Math.abs(v - 0.18), 0.16) * clamp(w * 2, 0, 1);
  const cheek =
    fall(Math.abs(Math.abs(u) - 0.5), 0.3) * fall(Math.abs(v + 0.18), 0.3) * clamp(w * 1.4, 0, 1);
  const nose = fall(Math.abs(u), 0.16) * fall(Math.abs(v + 0.12), 0.18) * clamp(w * 2.4, 0, 1);
  const chin = fall(Math.abs(u), 0.35) * fall(Math.abs(v + 0.95), 0.22) * clamp(w * 1.8, 0, 1);
  return { mouth, lipCorner, jaw, brow, eye, cheek, nose, chin };
}

/**
 * Kafa geometrisi.
 * @param {{width?: number, height?: number, depth?: number, skin?: string, hair?: string}} options
 */
export function buildHeadGeometry({ width = 0.19, height = 0.25, depth = 0.21, skin = 'skin', hair = 'hair' } = {}) {
  const rx = width / 2;
  const ry = height / 2;
  const rz = depth / 2;
  const positions = [];
  const colors = [];
  const ringIndex = [];

  const skinRgb = rgbOf(skin);
  const lipRgb = rgbOf('lips');
  const hairRgb = rgbOf(hair);
  const shadowRgb = [skinRgb[0] * 0.72, skinRgb[1] * 0.66, skinRgb[2] * 0.66];

  for (let lat = 0; lat <= LAT; lat += 1) {
    const phi = (lat / LAT) * Math.PI;
    const ring = [];
    for (let lon = 0; lon <= LON; lon += 1) {
      const theta = (lon / LON) * Math.PI * 2;
      const sx = Math.sin(phi) * Math.sin(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.cos(theta);

      let x = sx * rx;
      let y = sy * ry;
      let z = sz * rz;

      // Kafa şekli: ense düz, alın yuvarlak, çene daralır.
      if (z < 0) z *= 0.82;
      const jawTaper = 1 - clamp((-y / ry - 0.15) * 0.42, 0, 0.3);
      x *= jawTaper;
      if (y < 0) z *= 1 + clamp(-y / ry, 0, 1) * 0.06;
      // Çene çıkıntısı
      const chin = clamp((-y / ry - 0.45) * 1.6, 0, 1) * clamp(sz * 1.6, 0, 1);
      z += chin * 0.012;
      // Burun: ön orta bölge dışa
      const noseBand = clamp(1 - Math.abs(x) / (rx * 0.32), 0, 1) * clamp(1 - Math.abs(y + ry * 0.1) / (ry * 0.45), 0, 1);
      z += noseBand * (z > 0 ? 0.016 : 0);
      // Elmacık kemiği
      const cheekBone = clamp(1 - Math.abs(Math.abs(x) - rx * 0.72) / (rx * 0.3), 0, 1) * clamp(1 - Math.abs(y + ry * 0.12) / (ry * 0.35), 0, 1);
      z += cheekBone * 0.004;
      // Alın hafif düz
      if (y > ry * 0.4 && z > 0) z *= 0.97;

      const u = x / rx;
      const v = y / ry;
      const w = z / rz;
      const region = regionWeights(u, v, w);

      // Renk: dudak, kaş, göz çukuru, burun deliği
      let color = skinRgb;
      let mix = 0;
      if (region.mouth > 0.35) {
        color = lipRgb;
        mix = clamp((region.mouth - 0.35) * 2.4, 0, 1);
      } else if (region.brow > 0.45) {
        color = hairRgb;
        mix = clamp((region.brow - 0.45) * 2.6, 0, 1);
      } else if (region.eye > 0.5) {
        color = hairRgb;
        mix = clamp((region.eye - 0.5) * 2.2, 0, 1) * 0.85;
      } else if (region.cheek > 0.55) {
        color = shadowRgb;
        mix = 0.25;
      }
      const finalColor = [
        skinRgb[0] * (1 - mix) + color[0] * mix,
        skinRgb[1] * (1 - mix) + color[1] * mix,
        skinRgb[2] * (1 - mix) + color[2] * mix
      ];

      ring.push(positions.length / 3);
      positions.push(x, y, z);
      colors.push(finalColor[0], finalColor[1], finalColor[2]);
    }
    ringIndex.push(ring);
  }

  const indices = [];
  for (let lat = 0; lat < LAT; lat += 1) {
    for (let lon = 0; lon < LON; lon += 1) {
      const a = ringIndex[lat][lon];
      const b = ringIndex[lat + 1][lon];
      const c = ringIndex[lat + 1][lon + 1];
      const d = ringIndex[lat][lon + 1];
      if (lat !== 0) indices.push(a, b, d);
      if (lat !== LAT - 1) indices.push(b, c, d);
    }
  }

  const normals = computeNormals(positions, indices);
  const morphTargets = buildMorphTargets(positions, rx, ry, rz);

  return {
    positions,
    normals,
    colors,
    indices,
    morphTargets,
    dimensions: { width, height, depth },
    vertexCount: positions.length / 3,
    triCount: indices.length / 3
  };
}

function computeNormals(positions, indices) {
  const normals = new Array(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;
    const ax = positions[ib] - positions[ia];
    const ay = positions[ib + 1] - positions[ia + 1];
    const az = positions[ib + 2] - positions[ia + 2];
    const bx = positions[ic] - positions[ia];
    const by = positions[ic + 1] - positions[ia + 1];
    const bz = positions[ic + 2] - positions[ia + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    for (const base of [ia, ib, ic]) {
      normals[base] += nx;
      normals[base + 1] += ny;
      normals[base + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }
  return normals;
}

/**
 * 24 blendshape: her hedef vertex başına Δxyz taşır (morphTargetsRelative).
 * Delta büyüklükleri kafa ölçeğine göre (≤ 4 cm) sınırlıdır.
 */
export function buildMorphTargets(positions, rx, ry, rz) {
  const vertexCount = positions.length / 3;
  const scale = ry; // kafa yüksekliğinin yarısı → tutarlı oran
  const targets = HEAD_MORPH_NAMES.map((name) => ({
    name,
    deltas: new Array(positions.length).fill(0)
  }));
  const byName = new Map(targets.map((target) => [target.name, target]));

  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const base = vertex * 3;
    const x = positions[base];
    const y = positions[base + 1];
    const z = positions[base + 2];
    const u = x / rx;
    const v = y / ry;
    const w = z / rz;
    const region = regionWeights(u, v, w);
    const push = (name, dx, dy, dz) => {
      const target = byName.get(name);
      target.deltas[base] += dx;
      target.deltas[base + 1] += dy;
      target.deltas[base + 2] += dz;
    };

    if (region.jaw > 0.02) {
      const k = region.jaw;
      push('jawOpen', 0, -0.34 * scale * k, 0.12 * scale * k);
      push('jawLeft', -0.14 * scale * k, 0, 0);
      push('jawRight', 0.14 * scale * k, 0, 0);
      push('chinLower', 0, -0.1 * scale * k, 0.04 * scale * k);
      push('chinRaise', 0, 0.12 * scale * k, 0);
    }
    if (region.mouth > 0.02) {
      const k = region.mouth;
      push('upperLipUp', 0, 0.12 * scale * k, -0.02 * scale * k);
      push('lowerLipDown', 0, -0.12 * scale * k, 0.015 * scale * k);
      push('lipsPress', 0, 0, -0.12 * scale * k);
      push('mouthPucker', 0, 0, 0.16 * scale * k);
      push('tongueOut', 0, -0.03 * scale * k, 0.12 * scale * k);
      push('mouthStretch', Math.sign(u || 1) * 0.16 * scale * k, 0, 0);
    }
    if (region.lipCorner > 0.02) {
      const k = region.lipCorner;
      const side = Math.sign(u || 1);
      push('mouthSmile', side * 0.06 * scale * k, 0.15 * scale * k, -0.015 * scale * k);
      push('mouthFrown', side * 0.04 * scale * k, -0.13 * scale * k, 0);
      push('mouthLeft', -0.2 * scale * k, 0, 0);
      push('mouthRight', 0.2 * scale * k, 0, 0);
      push('cheekRaiseLeft', -0.12 * scale * k * (side < 0 ? 1 : 0.2), 0.12 * scale * k, 0.04 * scale * k);
      push('cheekRaiseRight', 0.12 * scale * k * (side > 0 ? 1 : 0.2), 0.12 * scale * k, 0.04 * scale * k);
    }
    if (region.brow > 0.02) {
      const k = region.brow;
      const side = Math.sign(u || 1);
      push('browInnerUp', 0, 0.1 * scale * k, 0.02 * scale * k);
      if (side > 0) push('browDownRight', 0, -0.2 * scale * k, 0);
      else push('browDownLeft', 0, -0.2 * scale * k, 0);
    }
    if (region.eye > 0.02) {
      const k = region.eye;
      const side = Math.sign(u || 1);
      if (side > 0) push('eyeSquintRight', 0, -0.14 * scale * k, 0.02 * scale * k);
      else push('eyeSquintLeft', 0, -0.14 * scale * k, 0.02 * scale * k);
    }
    if (region.nose > 0.02) {
      const k = region.nose;
      push('noseSneer', 0, 0.1 * scale * k, 0.015 * scale * k);
    }
    if (region.cheek > 0.02) {
      const k = region.cheek;
      push('cheekPuff', Math.sign(u || 1) * 0.1 * scale * k, 0, 0.16 * scale * k);
    }
  }

  return targets;
}

/**
 * Vücut segmentleri (iskelet yerine eklem hiyerarşisi):
 * her segment kendi pivotuna göre döner; kit parça biçimini kullanır.
 */
export function buildBodySegments({ height = 1.78, girth = 1, colors = {} } = {}) {
  const shirt = colors.shirt || 'uniform';
  const trousers = colors.trousers || 'black';
  const skin = colors.skin || 'skin';
  const shoes = colors.shoes || 'shoes';
  const hair = colors.hair || 'hair';

  const hipY = height * 0.52;
  const shoulderY = height * 0.82;
  const neckY = height * 0.86;
  const headH = height * 0.13;
  const legLen = hipY;
  const armLen = height * 0.16;

  return [
    {
      name: 'pelvis',
      pivot: [0, hipY, 0],
      parts: [
        { shape: 'box', mat: trousers, c: [0, -0.03, 0], s: [0.3 * girth, 0.16, 0.2 * girth] }
      ]
    },
    {
      name: 'torso',
      pivot: [0, hipY, 0],
      parts: [
        // Gövde: bele doğru daralan tek gövde + omuz çizgisi (kutu siluetini kırar).
        { shape: 'box', mat: shirt, c: [0, 0.13, 0], s: [0.31 * girth, 0.32, 0.2 * girth] },
        { shape: 'box', mat: shirt, c: [0, shoulderY - hipY - 0.02, 0], s: [0.4 * girth, 0.09, 0.22 * girth] },
        { shape: 'cyl', mat: skin, c: [0, shoulderY - hipY + 0.04, 0], r: 0.05, h: 0.07 },
        { shape: 'box', mat: colors.apron || shirt, c: [0, 0.04, 0.1 * girth], s: [0.2 * girth, 0.2, 0.012] }
      ]
    },
    {
      name: 'head',
      pivot: [0, shoulderY + 0.075, 0],
      height: headH,
      parts: [] // kafa ayrı geometri (morph target'lı)
    },
    {
      name: 'hair',
      pivot: [0, shoulderY + 0.075, 0],
      parts: [
        { shape: 'sphere', mat: hair, c: [0, headH * 0.42, -0.01], r: headH * 0.58, squash: 0.92 },
        { shape: 'box', mat: hair, c: [0, headH * 0.2, -0.1], s: [headH * 0.9, headH * 0.5, headH * 0.3] }
      ]
    },
    {
      name: 'armLeft',
      pivot: [-0.215 * girth, shoulderY - 0.02, 0],
      parts: [
        { shape: 'cyl', mat: shirt, c: [0, -armLen * 0.5, 0], r: 0.048, h: armLen },
        { shape: 'sphere', mat: shirt, c: [0, 0, 0], r: 0.055, squash: 0.9 }
      ]
    },
    {
      name: 'forearmLeft',
      pivot: [-0.215 * girth, shoulderY - 0.02 - armLen, 0],
      parts: [
        { shape: 'cyl', mat: skin, c: [0, -armLen * 0.45, 0], r: 0.042, h: armLen * 0.9 },
        { shape: 'box', mat: skin, c: [0, -armLen * 0.95, 0], s: [0.075, 0.1, 0.055] }
      ]
    },
    {
      name: 'armRight',
      pivot: [0.215 * girth, shoulderY - 0.02, 0],
      parts: [
        { shape: 'cyl', mat: shirt, c: [0, -armLen * 0.5, 0], r: 0.048, h: armLen },
        { shape: 'sphere', mat: shirt, c: [0, 0, 0], r: 0.055, squash: 0.9 }
      ]
    },
    {
      name: 'forearmRight',
      pivot: [0.215 * girth, shoulderY - 0.02 - armLen, 0],
      parts: [
        { shape: 'cyl', mat: skin, c: [0, -armLen * 0.45, 0], r: 0.042, h: armLen * 0.9 },
        { shape: 'box', mat: skin, c: [0, -armLen * 0.95, 0], s: [0.075, 0.1, 0.055] }
      ]
    },
    {
      name: 'thighLeft',
      pivot: [-0.085 * girth, hipY, 0],
      parts: [{ shape: 'cyl', mat: trousers, c: [0, -legLen * 0.25, 0], r: 0.075, h: legLen * 0.5 }]
    },
    {
      name: 'shinLeft',
      pivot: [-0.085 * girth, hipY - legLen * 0.5, 0],
      parts: [{ shape: 'cyl', mat: trousers, c: [0, -legLen * 0.24, 0], r: 0.062, h: legLen * 0.48 }]
    },
    {
      name: 'footLeft',
      pivot: [-0.085 * girth, 0.07, 0],
      parts: [{ shape: 'box', mat: shoes, c: [0, -0.03, 0.045], s: [0.1, 0.07, 0.24] }]
    },
    {
      name: 'thighRight',
      pivot: [0.085 * girth, hipY, 0],
      parts: [{ shape: 'cyl', mat: trousers, c: [0, -legLen * 0.25, 0], r: 0.075, h: legLen * 0.5 }]
    },
    {
      name: 'shinRight',
      pivot: [0.085 * girth, hipY - legLen * 0.5, 0],
      parts: [{ shape: 'cyl', mat: trousers, c: [0, -legLen * 0.24, 0], r: 0.062, h: legLen * 0.48 }]
    },
    {
      name: 'footRight',
      pivot: [0.085 * girth, 0.07, 0],
      parts: [{ shape: 'box', mat: shoes, c: [0, -0.03, 0.045], s: [0.1, 0.07, 0.24] }]
    }
  ];
}

/** İfade hedef ağırlıkları: duruma göre 24 kanalın bir alt kümesi. */
export function expressionWeights({ talking = false, smile = 0, brow = 0, blink = 0, squint = 0, jaw = 0, time = 0 } = {}) {
  const weights = Object.fromEntries(HEAD_MORPH_NAMES.map((name) => [name, 0]));
  const talk = talking ? (Math.sin(time * 11) * 0.5 + 0.5) * 0.55 + jaw * 0.4 : jaw * 0.25;
  weights.jawOpen = clamp(talk, 0, 1);
  weights.mouthStretch = clamp(talk * 0.4, 0, 1);
  weights.mouthSmile = clamp(smile, 0, 1);
  weights.cheekRaiseLeft = clamp(smile * 0.6, 0, 1);
  weights.cheekRaiseRight = clamp(smile * 0.6, 0, 1);
  weights.browInnerUp = clamp(brow, 0, 1);
  weights.eyeSquintLeft = clamp(squint + blink * 0.2, 0, 1);
  weights.eyeSquintRight = clamp(squint + blink * 0.2, 0, 1);
  return weights;
}

export const HEAD_BUDGET = Object.freeze({ maxTriangles: 1200, morphTargets: HEAD_MORPH_NAMES.length });
export const NPC_COLORS = Object.freeze(['skin', 'lips', 'hair', 'uniform', 'shirt', 'shoes']);
