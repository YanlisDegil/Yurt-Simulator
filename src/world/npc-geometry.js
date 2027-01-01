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

// Yüz çözünürlüğü: 22 × 26 → 1.092 üçgen (bütçe 1.200). Dudak/kaş/göz
// çukuru vertex rengiyle işlendiği için çözünürlük doğrudan ifade kalitesi.
const LAT = 22;
const LON = 26;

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
  // Kaş: gözün üstünde ince yatay bant (u ekseninde 0.32, v 0.32)
  const brow =
    fall(Math.abs(Math.abs(u) - 0.34), 0.16) *
    fall(Math.abs(v - 0.34), 0.075) *
    clamp(w * 2.2, 0, 1);
  // Göz çukuru: irisin çevresinde YUMUŞAK gölge (geniş siyah maske değil)
  const eye =
    fall(Math.abs(Math.abs(u) - 0.38), 0.14) * fall(Math.abs(v - 0.1), 0.11) * clamp(w * 2, 0, 1);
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
      // Göz çukuru: yüzey hafif içe çöker → göz küresi yuvaya oturur,
      // kaş/göz çevresi gölgesi doğal okunur (düz yumurta yüz olmaz).
      if (z > 0) z -= region.eye * 0.007;

      // Renk: dudak, kaş, göz çukuru, burun deliği
      let color = skinRgb;
      let mix = 0;
      if (region.mouth > 0.35) {
        color = lipRgb;
        mix = clamp((region.mouth - 0.35) * 2.4, 0, 1);
      } else if (region.brow > 0.4) {
        color = hairRgb;
        mix = clamp((region.brow - 0.4) * 2.4, 0, 1) * 0.7;
      } else if (region.eye > 0.35) {
        // Göz çukuru gölgesi: ten renginin koyusu, tam siyah değil
        color = shadowRgb;
        mix = clamp((region.eye - 0.35) * 1.4, 0, 1) * 0.42;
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
 * GÖVDE — insan anatomisi (Tur D+, kullanıcı: "NPC'ler insana benzesin").
 *
 * Önceki sürüm kutular ve tek yarıçaplı silindirlerden oluşuyordu; gövde
 * "robot" gibi duruyordu. Bu sürüm gerçek oranlarla kurulur:
 *   • baş yüksekliği H/8, omuz hattı 0.81H, kalça 0.52H, diz 0.28H,
 *   • göğüs/kalça/baldır **elipsoid** hacimler (organik silüet),
 *   • uzuvlar **konik** (omuz→dirsek, kalça→diz incelir), eklemler küre,
 *   • boyun, eller (avuç + başparmak + parmaklar), ayakkabı (taban + burun),
 *   • giysi detayları: yaka, düğmeler, kemer, kol ağzı, önlük, etek ucu.
 *
 * Bütçe: gövde < 6.000 üçgen (test: npc-face).
 */
export function buildBodySegments({
  height = 1.78,
  girth = 1,
  colors = {},
  hairStyle = 'short',
  headSize = { width: 0.19, height: 0.25, depth: 0.21 }
} = {}) {
  const g = girth;
  const skin = colors.skin || 'skin';
  const shirt = colors.shirt || 'uniform';
  const trousers = colors.trousers || 'black';
  const shoes = colors.shoes || 'shoes';
  const hair = colors.hair || 'hair';
  const apron = colors.apron || shirt;
  const style = HAIR_STYLES.includes(hairStyle) ? hairStyle : 'short';

  // --- İskelet ölçüleri (insan oranları) ---
  const hipY = height * 0.52; // kalça eklemi
  const shoulderY = height * 0.815; // omuz hattı
  const headPivotY = height * 0.836; // boyun üstü (çene hizası)
  const headH = height * 0.128;
  const hat = headSize;
  const chestY = height * 0.7;
  const waistY = height * 0.6;
  const kneeY = height * 0.285;
  const ankleY = height * 0.055;
  const shoulderX = 0.152 * g; // omuz eklemi (deltoid merkezi)
  const hipX = 0.085 * g; // bacak ekseni
  const upperArm = shoulderY - height * 0.63; // omuz → dirsek
  const foreArm = height * 0.63 - height * 0.48; // dirsek → bilek
  const thighLen = hipY - kneeY;
  const shinLen = kneeY - ankleY;

  const part = (shape, mat, c, extra = {}) => ({ shape, mat, c, ...extra });
  // Organik hacimlerde daha yüksek bölüntü (mobilya varsayılanı 6×12 / 5×8).
  const smooth = (p) =>
    p.shape === 'ellipsoid' ? { ...p, seg: [8, 14] } : p.shape === 'sphere' ? { ...p, seg: [8, 12] } : p;

  const segments = [
    {
      name: 'pelvis',
      pivot: [0, hipY, 0],
      parts: [
        // Kalça hacmi: elipsoid + iki kalça yumrusu
        part('ellipsoid', trousers, [0, -0.02, 0], { r: [0.142 * g, 0.1, 0.092 * g] }),
        part('sphere', trousers, [-0.068 * g, -0.052, 0], { r: 0.055 }),
        part('sphere', trousers, [0.068 * g, -0.052, 0], { r: 0.055 }),
        // Kemer
        part('cyl', 'black', [0, 0.055, 0], { r: 0.138 * g, rTop: 0.136 * g, h: 0.03 }),
        part('box', 'metal', [0, 0.055, 0.095 * g], { s: [0.04, 0.03, 0.012] })
      ]
    },
    {
      name: 'torso',
      pivot: [0, hipY, 0],
      parts: [
        // Bel (dar) → göğüs kafesi (geniş): iki elipsoid üst üste binerek
        // Omurga eğrisi hissi verir.
        part('ellipsoid', shirt, [0, waistY - hipY - 0.01, 0], { r: [0.116 * g, 0.1, 0.082 * g] }),
        part('ellipsoid', shirt, [0, (waistY + chestY) * 0.5 - hipY + 0.02, 0], { r: [0.136 * g, 0.115, 0.09 * g] }),
        part('ellipsoid', shirt, [0, chestY - hipY + 0.05, 0], { r: [0.152 * g, 0.14, 0.096 * g] }),
        // Omuz başları (deltoid)
        part('ellipsoid', shirt, [-shoulderX, shoulderY - hipY - 0.022, 0], { r: [0.052, 0.058, 0.058] }),
        part('ellipsoid', shirt, [shoulderX, shoulderY - hipY - 0.022, 0], { r: [0.052, 0.058, 0.058] }),
        // Trapez: boyun → omuz geçişini dolduran yassı kas kütlesi (omuz
        // başları gövdeden kopuk görünmesin)
        part('ellipsoid', shirt, [0, shoulderY - hipY - 0.04, -0.004], { r: [0.134 * g, 0.062, 0.08 * g] }),
        // Köprücük kemiği hattı + gömlek yakası
        part('cyl', shirt, [0, shoulderY - hipY + 0.032, 0], { r: 0.052, rTop: 0.047, h: 0.05 }),
        part('box', shirt, [0, shoulderY - hipY + 0.018, 0.05 * g], { s: [0.088, 0.032, 0.018] }),
        // Boyun (ten rengi)
        part('cyl', skin, [0, shoulderY - hipY + 0.062, -0.004], { r: 0.048, rTop: 0.042, h: 0.09 }),
        // Gömlek eteği ve düğmeler
        part('box', shirt, [0, 0.032, 0], { s: [0.25 * g, 0.058, 0.17 * g] }),
        part('box', 'trim', [0, chestY - hipY + 0.02, 0.099 * g], { s: [0.012, 0.012, 0.008] }),
        part('box', 'trim', [0, waistY - hipY + 0.02, 0.09 * g], { s: [0.012, 0.012, 0.008] }),
        // Önlük (kantinci/personel): göğüs önlüğü + etek + askılar
        part('box', apron, [0, chestY - hipY - 0.02, 0.106 * g], { s: [0.14 * g, 0.26, 0.01] }),
        part('box', apron, [0, 0.01, 0.098 * g], { s: [0.185 * g, 0.26, 0.01] }),
        part('box', apron, [-0.058 * g, chestY - hipY + 0.115, 0.108 * g], { s: [0.022, 0.15, 0.008] }),
        part('box', apron, [0.058 * g, chestY - hipY + 0.115, 0.108 * g], { s: [0.022, 0.15, 0.008] })
      ]
    },
    {
      name: 'head',
      pivot: [0, headPivotY, 0],
      height: headH,
      parts: [] // kafa ayrı geometri (morph target'lı)
    },
    {
      name: 'hair',
      pivot: [0, headPivotY, 0],
      parts: hairParts(style, hat, hair, skin)
    },
    {
      name: 'armLeft',
      pivot: [-shoulderX, shoulderY, 0],
      parts: [
        part('cyl', shirt, [0, -upperArm * 0.5, 0], { r: 0.045, rTop: 0.037, h: upperArm }),
        // Kol ağzı
        part('cyl', shirt, [0, -upperArm + 0.018, 0], { r: 0.038, rTop: 0.037, h: 0.026 })
      ]
    },
    {
      name: 'forearmLeft',
      pivot: [-shoulderX, shoulderY - upperArm, 0],
      parts: [
        part('sphere', skin, [0, 0, 0], { r: 0.036 }),
        part('cyl', skin, [0, -foreArm * 0.5, 0], { r: 0.037, rTop: 0.028, h: foreArm }),
        ...handParts(skin, -foreArm)
      ]
    },
    {
      name: 'armRight',
      pivot: [shoulderX, shoulderY, 0],
      parts: [
        part('cyl', shirt, [0, -upperArm * 0.5, 0], { r: 0.045, rTop: 0.037, h: upperArm }),
        // Kol ağzı
        part('cyl', shirt, [0, -upperArm + 0.018, 0], { r: 0.038, rTop: 0.037, h: 0.026 })
      ]
    },
    {
      name: 'forearmRight',
      pivot: [shoulderX, shoulderY - upperArm, 0],
      parts: [
        part('sphere', skin, [0, 0, 0], { r: 0.036 }),
        part('cyl', skin, [0, -foreArm * 0.5, 0], { r: 0.037, rTop: 0.028, h: foreArm }),
        ...handParts(skin, -foreArm)
      ]
    },
    {
      name: 'thighLeft',
      pivot: [-hipX, hipY, 0],
      parts: [
        part('sphere', trousers, [0, -0.008, 0], { r: 0.074 }),
        part('cyl', trousers, [0, -thighLen * 0.5, 0], { r: 0.075, rTop: 0.055, h: thighLen })
      ]
    },
    {
      name: 'shinLeft',
      pivot: [-hipX, kneeY, 0],
      parts: [
        part('sphere', trousers, [0, 0, 0], { r: 0.052 }),
        part('cyl', trousers, [0, -shinLen * 0.5, 0], { r: 0.054, rTop: 0.036, h: shinLen }),
        // Baldır hacmi
        part('ellipsoid', trousers, [0, -shinLen * 0.3, -0.012], { r: [0.046, 0.075, 0.042] })
      ]
    },
    {
      name: 'footLeft',
      pivot: [-hipX, ankleY, 0],
      parts: shoeParts(shoes, ankleY)
    },
    {
      name: 'thighRight',
      pivot: [hipX, hipY, 0],
      parts: [
        part('sphere', trousers, [0, -0.008, 0], { r: 0.074 }),
        part('cyl', trousers, [0, -thighLen * 0.5, 0], { r: 0.075, rTop: 0.055, h: thighLen })
      ]
    },
    {
      name: 'shinRight',
      pivot: [hipX, kneeY, 0],
      parts: [
        part('sphere', trousers, [0, 0, 0], { r: 0.052 }),
        part('cyl', trousers, [0, -shinLen * 0.5, 0], { r: 0.054, rTop: 0.036, h: shinLen }),
        part('ellipsoid', trousers, [0, -shinLen * 0.3, -0.012], { r: [0.046, 0.075, 0.042] })
      ]
    },
    {
      name: 'footRight',
      pivot: [hipX, ankleY, 0],
      parts: shoeParts(shoes, ankleY)
    }
  ];

  // Yumuşak hacimler: elipsoid/küre parçaları daha yüksek bölüntüyle üretilir.
  return segments.map((segment) => ({ ...segment, parts: segment.parts.map(smooth) }));
}

/** El: avuç + başparmak + dört parmak bloğu (bileğin altında). */
function handParts(skin, y) {
  return [
    { shape: 'ellipsoid', mat: skin, c: [0, y - 0.028, 0.004], r: [0.028, 0.04, 0.022] },
    // Başparmak
    { shape: 'cyl', mat: skin, c: [0.024, y - 0.032, 0.016], r: 0.01, rTop: 0.008, h: 0.048, rot: [0.3, 0, -0.5] },
    // Parmaklar (tek blok + iki yiv)
    { shape: 'box', mat: skin, c: [0, y - 0.066, 0.006], s: [0.05, 0.044, 0.026] },
    { shape: 'box', mat: skin, c: [0, y - 0.082, 0.011], s: [0.044, 0.016, 0.022] }
  ];
}

/** Ayakkabı: taban + üst + burun + topuk. Taban YERE BASAR (y = 0). */
function shoeParts(shoes, ankleY = 0.1) {
  const ground = -ankleY; // ayak pivotundan yere olan mesafe
  return [
    // Taban (yere tam basar)
    { shape: 'box', mat: 'black', c: [0, ground + 0.012, 0.035], s: [0.1, 0.024, 0.255] },
    // Üst gövde (elipsoid burun ve topukla birleşir)
    { shape: 'ellipsoid', mat: shoes, c: [0, ground + 0.052, 0.03], r: [0.049, 0.05, 0.115] },
    // Burun (yuvarlak)
    { shape: 'sphere', mat: shoes, c: [0, ground + 0.035, 0.128], r: 0.042, squash: 0.75 },
    // Topuk
    { shape: 'box', mat: 'black', c: [0, ground + 0.03, -0.062], s: [0.092, 0.032, 0.062] },
    // Bağcık detayı
    { shape: 'box', mat: 'paper', c: [0, ground + 0.095, 0.022], s: [0.042, 0.008, 0.075] }
  ];
}

/**
 * Saç / kafa örtüsü. Ölçüler KAFA geometrisinden gelir.
 *
 * Kafa uzayı: y = 0 çene, y = height tepe; +z yüz tarafı; göz hattı ≈ 0.56·height.
 * Tüm saç/kep parçaları göz hattının ÜSTÜNDE başlar; böylece yüz (göz, kaş,
 * burun, ağız) hiçbir stilde kapanmaz.
 */
function hairParts(style, headSize, hair, skin) {
  const W = headSize.width;
  const Hh = headSize.height;
  const D = headSize.depth;
  // Kafatasını saran temel saç kabuğu (tepeden enseye)
  const cap = { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.83, -D * 0.04], r: [W * 0.505, Hh * 0.21, D * 0.5] };
  const back = { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.52, -D * 0.36], r: [W * 0.46, Hh * 0.28, D * 0.2] };
  // Şakak saçı: yalnız kulak hizasında, yüzün yanında ince şerit
  const sides = [
    { shape: 'ellipsoid', mat: hair, c: [-W * 0.46, Hh * 0.6, -D * 0.2], r: [W * 0.06, Hh * 0.13, D * 0.14] },
    { shape: 'ellipsoid', mat: hair, c: [W * 0.46, Hh * 0.6, -D * 0.2], r: [W * 0.06, Hh * 0.13, D * 0.14] }
  ];
  switch (style) {
    case 'buzz':
      // Kısa kesim: kafaya yapışık ince tabaka, şakaklar kazınmış
      return [
        { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.8, -D * 0.05], r: [W * 0.495, Hh * 0.2, D * 0.49] },
        { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.6, -D * 0.36], r: [W * 0.42, Hh * 0.2, D * 0.16] }
      ];
    case 'ponytail': {
      return [
        cap,
        back,
        ...sides,
        // At kuyruğu: ense arkasından aşağı sarkan konik örgü + bağ
        { shape: 'cyl', mat: hair, c: [0, Hh * 0.34, -D * 0.52], r: 0.026, rTop: 0.014, h: Hh * 0.4, rot: [0.34, 0, 0] },
        { shape: 'sphere', mat: skin, c: [0, Hh * 0.52, -D * 0.5], r: 0.02 }
      ];
    }
    case 'bun':
      return [cap, back, ...sides, { shape: 'sphere', mat: hair, c: [0, Hh * 0.78, -D * 0.44], r: W * 0.2 }];
    case 'cap':
      // Kantinci kepi: kasket + şerit + siperlik (hepsi göz hattının üstünde)
      return [
        cap,
        { shape: 'ellipsoid', mat: 'paper', c: [0, Hh * 0.86, -D * 0.04], r: [W * 0.53, Hh * 0.18, D * 0.53] },
        { shape: 'cyl', mat: 'paper', c: [0, Hh * 0.75, -D * 0.02], r: W * 0.52, rTop: W * 0.52, h: Hh * 0.08 },
        { shape: 'box', mat: 'paper', c: [0, Hh * 0.72, D * 0.44], s: [W * 0.66, Hh * 0.03, D * 0.32] },
        ...sides
      ];
    case 'short':
    default:
      return [cap, back, ...sides];
  }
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
/** Desteklenen saç/kafa stilleri. Bilinmeyen stil 'short'a düşer. */
export const HAIR_STYLES = Object.freeze(['short', 'buzz', 'ponytail', 'bun', 'cap']);
