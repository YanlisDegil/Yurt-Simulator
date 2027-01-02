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
 * r14: yüzey artık **dijital heykel** katmanından geçer (`npc-sculpt.js`):
 * kaş çıkıntısı, elmacık kemiği, burun sırtı/kanadı, dudak hacmi, çene topu,
 * kulak kepçesi gibi büyük kütleler geometriye işlenir; ince oluklar (dudak
 * çizgisi, göz kapağı kıvrımı, nazolabial, gözenek) **normal map**'e pişirilir.
 * Geometri ayrıca UV + teğet taşır (normal map parametrik UV'ye oturur).
 *
 * Bütçe: kafa ≤ 2.000 üçgen, 24 hedef. Saf modül (Three.js yok).
 */

import { PALETTE, rgbOf } from '../render/palette.js';
import { applySculpt, sculptDetailHeight } from './npc-sculpt.js';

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

// Yüz çözünürlüğü: 32 × 40 → 2.480 üçgen (bütçe 2.600). r12'de 22 × 26 (1.092)
// idi ve dudak/kaş bandı iki vertex sırası arasına düşüyordu. Morph hedefleri
// GLB'de **seyrek** yazıldığı için (yalnız değişen vertexler) yüksek çözünürlük
// dosya bütçesini patlatmıyor; ince detay ayrıca 256² normal map'te.
const LAT = 32;
const LON = 40;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Bölge maskeleri: 0..1 arası yumuşak ağırlık. */
function regionWeights(u, v, w) {
  const fall = (d, edge) => clamp(1 - d / edge, 0, 1);
  // Dudak çizgisi heykel fırçalarıyla aynı yerde: v ≈ −0.41 (r12'de −0.55 idi,
  // bu yüzden renk lekesi dudak hacminin altında kalıyordu).
  const mouth =
    fall(Math.abs(u), 0.46) * fall(Math.abs(v + 0.47), 0.2) * clamp(w * 2.4, 0, 1);
  const lipCorner =
    fall(Math.abs(Math.abs(u) - 0.2), 0.14) * fall(Math.abs(v + 0.46), 0.16) * clamp(w * 1.6, 0, 1);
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
 * Kafa geometrisi: taban elipsoid → **heykel fırçaları** → normal map UV'si.
 *
 * Sıra önemlidir: fırçalar vertex normali boyunca iter, bu yüzden önce taban
 * normali hesaplanır, sonra itme uygulanır, sonra normaller **yeniden**
 * hesaplanır (yoksa ışıklandırma heykel öncesi yüzeyi gösterir).
 *
 * @param {{width?: number, height?: number, depth?: number, skin?: string, hair?: string, sculpt?: boolean}} options
 */
export function buildHeadGeometry({
  width = 0.19,
  height = 0.25,
  depth = 0.21,
  skin = 'skin',
  hair = 'hair',
  sculpt = true
} = {}) {
  const rx = width / 2;
  const ry = height / 2;
  const rz = depth / 2;
  let positions = [];
  const uvs = [];
  const ringIndex = [];

  const skinRgb = rgbOf(skin);
  const lipRgb = rgbOf('lips');
  const hairRgb = rgbOf(hair);
  const shadowRgb = [skinRgb[0] * 0.72, skinRgb[1] * 0.66, skinRgb[2] * 0.66];

  for (let lat = 0; lat <= LAT; lat += 1) {
    const phi = (lat / LAT) * Math.PI;
    const ring = [];
    for (let lon = 0; lon <= LON; lon += 1) {
      // Boylam 0 kafanın ARKASINDAN başlar (θ = π): ızgara dikişi yüzün
      // ortasından değil enseden geçer → yüzde dikiş çizgisi görünmez.
      const theta = Math.PI + (lon / LON) * Math.PI * 2;
      const sx = Math.sin(phi) * Math.sin(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.cos(theta);

      let x = sx * rx;
      let y = sy * ry;
      let z = sz * rz;

      // --- Taban kafatası: yuvarlak, ense düz, çene daralır ---
      if (z < 0) z *= 0.82;
      const jawTaper = 1 - clamp((-y / ry - 0.2) * 0.45, 0, 0.34);
      x *= jawTaper;
      if (y < 0) z *= 1 + clamp(-y / ry, 0, 1) * 0.06;
      // Göz çukuru: yüzey hafif içe çöker → göz küresi yuvaya oturur.
      const eyeSocket =
        clamp(1 - Math.abs(Math.abs(x) - rx * 0.4) / (rx * 0.16), 0, 1) *
        clamp(1 - Math.abs(y - ry * 0.1) / (ry * 0.13), 0, 1);
      if (z > 0) z -= eyeSocket * 0.006;
      // Alın hafif düz (heykel fırçası ayrıca düzleştirir)
      if (y > ry * 0.4 && z > 0) z *= 0.97;
      // Ense düzlemi: kafanın arkası fazla yumru olmasın
      if (z < -rz * 0.5) z *= 0.96;

      ring.push(positions.length / 3);
      positions.push(x, y, z);
      // UV dikişi yüzün TAM ORTASINDAN değil, kafanın ARKASINDAN geçer:
      // yarım boylam kaydırma (s = boylam/2π + 0.5). Aksi hâlde burun hattında
      // dikiş çizgisi görünür.
      uvs.push((lon / LON + 0.5) % 1, lat / LAT);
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

  // --- DİJİTAL HEYKEL: büyük kütleler (kaş, elmacık, burun, dudak, çene, kulak) ---
  const baseNormals = computeNormals(positions, indices);
  let sculptReport = { movedVertices: 0, maxOffset: 0, minOffset: 0 };
  if (sculpt) {
    const sculpted = applySculpt({ positions, normals: baseNormals }, { rx, ry, rz });
    positions = sculpted.positions;
    sculptReport = {
      movedVertices: sculpted.movedVertices,
      maxOffset: sculpted.maxOffset,
      minOffset: sculpted.minOffset
    };
  }
  const normals = computeNormals(positions, indices);

  // --- Vertex rengi: bölge maskeleri + heykel oyuklarında hafif gölge ---
  const colors = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const u = x / rx;
    const v = y / ry;
    const w = z / rz;
    const region = regionWeights(u, v, w);

    let color = skinRgb;
    let mix = 0;
    if (region.mouth > 0.3) {
      color = lipRgb;
      mix = clamp((region.mouth - 0.3) * 2.6, 0, 1);
    } else if (region.brow > 0.4) {
      color = hairRgb;
      mix = clamp((region.brow - 0.4) * 2.4, 0, 1) * 0.7;
    } else if (region.eye > 0.35) {
      color = shadowRgb;
      mix = clamp((region.eye - 0.35) * 1.4, 0, 1) * 0.42;
    } else if (region.cheek > 0.55) {
      color = shadowRgb;
      mix = 0.25;
    }

    // Heykel gölgesi: oluklarda (negatif detay) ten rengi bir tık koyulaşır —
    // normal map düşük ışıkta kaybolsa da yüz hatları okunur kalır.
    const detail = sculptDetailHeight(u, v, w);
    const creaseShade = clamp(-detail / 0.002, 0, 1) * 0.18;
    const finalColor = [
      skinRgb[0] * (1 - mix) + color[0] * mix,
      skinRgb[1] * (1 - mix) + color[1] * mix,
      skinRgb[2] * (1 - mix) + color[2] * mix
    ].map((channel) => channel * (1 - creaseShade));

    colors.push(finalColor[0], finalColor[1], finalColor[2]);
  }

  const tangents = computeTangents(positions, normals, uvs, indices);
  const morphTargets = buildMorphTargets(positions, rx, ry, rz);

  return {
    positions,
    normals,
    colors,
    uvs,
    tangents,
    indices,
    morphTargets,
    dimensions: { width, height, depth },
    sculpt: sculptReport,
    vertexCount: positions.length / 3,
    triCount: indices.length / 3
  };
}

/**
 * Teğet (VEC4): T = du yönü, w = el kuralı (bitеğet = w · (N × T)).
 * Normal map parametrik UV'ye oturduğu için teğetler UV'den türetilir.
 */
function computeTangents(positions, normals, uvs, indices) {
  const vertexCount = positions.length / 3;
  const tan = new Array(vertexCount * 3).fill(0);
  const bit = new Array(vertexCount * 3).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i];
    const i1 = indices[i + 1];
    const i2 = indices[i + 2];
    const x0 = positions[i0 * 3];
    const y0 = positions[i0 * 3 + 1];
    const z0 = positions[i0 * 3 + 2];
    const e1 = [positions[i1 * 3] - x0, positions[i1 * 3 + 1] - y0, positions[i1 * 3 + 2] - z0];
    const e2 = [positions[i2 * 3] - x0, positions[i2 * 3 + 1] - y0, positions[i2 * 3 + 2] - z0];
    const du1 = uvs[i1 * 2] - uvs[i0 * 2];
    const dv1 = uvs[i1 * 2 + 1] - uvs[i0 * 2 + 1];
    const du2 = uvs[i2 * 2] - uvs[i0 * 2];
    const dv2 = uvs[i2 * 2 + 1] - uvs[i0 * 2 + 1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue;
    const r = 1 / det;
    const tx = (e1[0] * dv2 - e2[0] * dv1) * r;
    const ty = (e1[1] * dv2 - e2[1] * dv1) * r;
    const tz = (e1[2] * dv2 - e2[2] * dv1) * r;
    const bx = (e2[0] * du1 - e1[0] * du2) * r;
    const by = (e2[1] * du1 - e1[1] * du2) * r;
    const bz = (e2[2] * du1 - e1[2] * du2) * r;
    for (const index of [i0, i1, i2]) {
      tan[index * 3] += tx;
      tan[index * 3 + 1] += ty;
      tan[index * 3 + 2] += tz;
      bit[index * 3] += bx;
      bit[index * 3 + 1] += by;
      bit[index * 3 + 2] += bz;
    }
  }
  const out = new Array(vertexCount * 4).fill(0);
  for (let v = 0; v < vertexCount; v += 1) {
    const nx = normals[v * 3];
    const ny = normals[v * 3 + 1];
    const nz = normals[v * 3 + 2];
    let tx = tan[v * 3];
    let ty = tan[v * 3 + 1];
    let tz = tan[v * 3 + 2];
    // Gram–Schmidt: teğeti normalden arındır.
    const dot = nx * tx + ny * ty + nz * tz;
    tx -= nx * dot;
    ty -= ny * dot;
    tz -= nz * dot;
    let length = Math.hypot(tx, ty, tz);
    if (length < 1e-8) {
      // Dejenere UV: herhangi bir dik vektör.
      const helper = Math.abs(nz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      tx = ny * helper[2] - nz * helper[1];
      ty = nz * helper[0] - nx * helper[2];
      tz = nx * helper[1] - ny * helper[0];
      length = Math.hypot(tx, ty, tz) || 1;
    }
    tx /= length;
    ty /= length;
    tz /= length;
    // El kuralı: bitеğet = w · (N × T)
    const cx = ny * tz - nz * ty;
    const cy = nz * tx - nx * tz;
    const cz = nx * ty - ny * tx;
    const bx = bit[v * 3];
    const by = bit[v * 3 + 1];
    const bz = bit[v * 3 + 2];
    const sign = cx * bx + cy * by + cz * bz >= 0 ? 1 : -1;
    out[v * 4] = tx;
    out[v * 4 + 1] = ty;
    out[v * 4 + 2] = tz;
    out[v * 4 + 3] = sign;
  }
  return out;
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
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (length < 1e-9) {
      // Kutup vertexleri (ızgara tepe/çene ucu): üçgen normalleri birbirini
      // götürüyor → sıfır normal kalıyordu. Radyal yön doğru cevaptır.
      const radial = Math.hypot(positions[i], positions[i + 1], positions[i + 2]) || 1;
      normals[i] = positions[i] / radial;
      normals[i + 1] = positions[i + 1] / radial;
      normals[i + 2] = positions[i + 2] / radial;
      continue;
    }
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
export const OUTFIT_SLEEVES = Object.freeze(['long', 'short', 'rolled']);
export const OUTFIT_COLLARS = Object.freeze(['shirt', 'polo', 'tee', 'hoodie', 'turtleneck']);
export const OUTFIT_LAYERS = Object.freeze([null, 'vest', 'cardigan', 'jacket', 'sweater']);
export const OUTFIT_PATTERNS = Object.freeze(['plain', 'stripe', 'check']);
export const OUTFIT_ACCESSORIES = Object.freeze([
  'glasses',
  'watch',
  'lanyard',
  'badge',
  'headphones',
  'backpack',
  'headscarf',
  'beanie',
  'earring',
  'bracelet'
]);

/**
 * KIYAFET — her karakterin ayrı silueti (r22).
 *
 * Kullanıcı: "kişilere kıyafet detaylarını ekle, herkes farklı ve gerçekçi
 * olsun." Kıyafet bir renk değil, **parça kümesi**dir: kol boyu, yaka biçimi,
 * üstüne giyilen katman (yelek/kardigan/ceket), desen ve aksesuar (gözlük, saat,
 * yaka kartı, sırt çantası, kulaklık). Burada tarif normalize edilir; bilinmeyen
 * değer sessizce varsayılana düşer (kayıt/diyalog verisi çökertmez).
 */
export function normalizeOutfit(outfit = {}) {
  const pick = (value, list, fallback) => (list.includes(value) ? value : fallback);
  const accessories = Array.isArray(outfit.accessories) ? outfit.accessories : [];
  return {
    sleeve: pick(outfit.sleeve, OUTFIT_SLEEVES, 'long'),
    collar: pick(outfit.collar, OUTFIT_COLLARS, 'shirt'),
    layer: pick(outfit.layer ?? null, OUTFIT_LAYERS, null),
    layerColor: typeof outfit.layerColor === 'string' ? outfit.layerColor : 'uniformAlt',
    pattern: pick(outfit.pattern, OUTFIT_PATTERNS, 'plain'),
    patternColor: typeof outfit.patternColor === 'string' ? outfit.patternColor : 'paper',
    accessories: accessories.filter((entry) => OUTFIT_ACCESSORIES.includes(entry)),
    shoeColor: typeof outfit.shoeColor === 'string' ? outfit.shoeColor : null,
    socks: typeof outfit.socks === 'string' ? outfit.socks : 'socksWhite'
  };
}

export function buildBodySegments({
  height = 1.78,
  girth = 1,
  colors = {},
  hairStyle = 'short',
  headSize = { width: 0.19, height: 0.25, depth: 0.21 },
  outfit = {}
} = {}) {
  const g = girth;
  const skin = colors.skin || 'skin';
  const shirt = colors.shirt || 'uniform';
  const trousers = colors.trousers || 'black';
  const shoes = colors.shoes || 'shoes';
  const hair = colors.hair || 'hair';
  const apron = colors.apron || shirt;
  const style = HAIR_STYLES.includes(hairStyle) ? hairStyle : 'short';
  const look = normalizeOutfit(outfit);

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
  // Elle verilen bölüntü (`seg`) korunur; yalnız varsayılanı olmayan organik
  // hacimler yükseltilir (parmak eklemleri gibi küçük parçalar 3×5 kalır).
  const smooth = (p) => {
    if (p.seg) return p;
    if (p.shape === 'ellipsoid') return { ...p, seg: [7, 12] };
    if (p.shape === 'sphere') return { ...p, seg: [8, 12] };
    return p;
  };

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
        // Köprücük kemiği gömlek yakasının altında kaldığı için ayrı parça
        // olarak eklenmedi: dışarı taşıp "çubuk" gibi görünüyordu (r14 denemesi).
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
        part('box', apron, [0.058 * g, chestY - hipY + 0.115, 0.108 * g], { s: [0.022, 0.15, 0.008] }),
        // --- Kıyafet katmanı (r22): yelek / kardigan / ceket / kazak -----
        ...outfitTorsoParts({
          look,
          shirt,
          skin,
          hipY,
          shoulderY,
          chestY,
          waistY,
          g
        })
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
      parts: hairParts(style, hat, hair, skin, look.accessories)
    },
    {
      name: 'armLeft',
      pivot: [-shoulderX, shoulderY, 0],
      parts: sleeveParts({ look, shirt, skin, upperArm, side: -1 })
    },
    {
      name: 'forearmLeft',
      pivot: [-shoulderX, shoulderY - upperArm, 0],
      parts: [
        ...forearmParts({ look, shirt, skin, foreArm, side: -1 }),
        ...handParts(skin, -foreArm)
      ]
    },
    {
      name: 'armRight',
      pivot: [shoulderX, shoulderY, 0],
      parts: sleeveParts({ look, shirt, skin, upperArm, side: 1 })
    },
    {
      name: 'forearmRight',
      pivot: [shoulderX, shoulderY - upperArm, 0],
      parts: [
        ...forearmParts({ look, shirt, skin, foreArm, side: 1 }),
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
        // Diz kapağı (patella) — pantolon üzerinden okunan yuvarlak çıkıntı
        part('sphere', trousers, [0, 0.004, 0.046], { r: 0.036, squash: 0.72, seg: [3, 6] }),
        part('cyl', trousers, [0, -shinLen * 0.5, 0], { r: 0.054, rTop: 0.036, h: shinLen }),
        // Baldır hacmi
        part('ellipsoid', trousers, [0, -shinLen * 0.3, -0.012], { r: [0.046, 0.075, 0.042] }),
        // Çorap bileziği (pantolon paçası ile ayakkabı arasında)
        part('cyl', look.socks, [0, -shinLen + 0.03, 0], { r: 0.034, rTop: 0.036, h: 0.06 })
      ]
    },
    {
      name: 'footLeft',
      pivot: [-hipX, ankleY, 0],
      parts: shoeParts(look.shoeColor || shoes, ankleY)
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
        part('sphere', trousers, [0, 0.004, 0.046], { r: 0.036, squash: 0.72, seg: [3, 6] }),
        part('cyl', trousers, [0, -shinLen * 0.5, 0], { r: 0.054, rTop: 0.036, h: shinLen }),
        part('ellipsoid', trousers, [0, -shinLen * 0.3, -0.012], { r: [0.046, 0.075, 0.042] }),
        part('cyl', look.socks, [0, -shinLen + 0.03, 0], { r: 0.034, rTop: 0.036, h: 0.06 })
      ]
    },
    {
      name: 'footRight',
      pivot: [hipX, ankleY, 0],
      parts: shoeParts(look.shoeColor || shoes, ankleY)
    }
  ];

  // Yumuşak hacimler: elipsoid/küre parçaları daha yüksek bölüntüyle üretilir.
  return segments.map((segment) => ({ ...segment, parts: segment.parts.map(smooth) }));
}

/**
 * EL — avuç + başparmak + **dört ayrı parmak** (r14 heykel).
 *
 * r12'de parmaklar tek kutu bloktu ("mitten" el); yakın planda robot eldiveni
 * gibi duruyordu. Artık her parmak iki boğum (proksimal + distal) ve bir
 * eklem yumrusu; serçe parmağı kısa ve hafif içe kıvrık.
 */
function handParts(skin, y) {
  const parts = [
    // Avuç: yassı elipsoid
    { shape: 'ellipsoid', mat: skin, c: [0, y - 0.03, 0.004], r: [0.029, 0.041, 0.021] },
    // Bilek kemiği çıkıntısı (avuç içi tarafı)
    { shape: 'sphere', mat: skin, c: [0, y - 0.006, -0.012], r: 0.016, seg: [3, 5] },
    // Başparmak: iki boğum
    { shape: 'cyl', mat: skin, c: [0.026, y - 0.028, 0.014], r: 0.0115, rTop: 0.0105, h: 0.026, rot: [0.3, 0, -0.55], cylSeg: 6 },
    { shape: 'sphere', mat: skin, c: [0.038, y - 0.042, 0.02], r: 0.0105, seg: [3, 5] },
    { shape: 'cyl', mat: skin, c: [0.044, y - 0.055, 0.024], r: 0.0095, rTop: 0.0078, h: 0.024, rot: [0.42, 0, -0.72], cylSeg: 6 }
  ];
  // Dört parmak: işaret → serçe. Uzunluk ve eğim insan eli oranlarında.
  const fingers = [
    { x: -0.0175, length: 0.052, radius: 0.0092, tilt: -0.1 },
    { x: -0.0058, length: 0.058, radius: 0.0094, tilt: -0.02 },
    { x: 0.0058, length: 0.054, radius: 0.009, tilt: 0.06 },
    { x: 0.0172, length: 0.043, radius: 0.008, tilt: 0.14 }
  ];
  for (const finger of fingers) {
    const knuckleY = y - 0.062;
    const proxLen = finger.length * 0.55;
    const distLen = finger.length * 0.45;
    // Eklem yumrusu (knuckle)
    parts.push({ shape: 'sphere', mat: skin, c: [finger.x, knuckleY, 0.008], r: finger.radius * 1.12, seg: [3, 5] });
    // Proksimal boğum
    parts.push({
      shape: 'cyl',
      mat: skin,
      c: [finger.x, knuckleY - proxLen * 0.5, 0.008],
      r: finger.radius,
      rTop: finger.radius * 0.94,
      h: proxLen,
      rot: [0.08, 0, finger.tilt],
      cylSeg: 6
    });
    // Orta eklem
    parts.push({ shape: 'sphere', mat: skin, c: [finger.x + finger.tilt * 0.02, knuckleY - proxLen, 0.011], r: finger.radius * 1.02, seg: [3, 5] });
    // Distal boğum (hafif içe kıvrık)
    parts.push({
      shape: 'cyl',
      mat: skin,
      c: [finger.x + finger.tilt * 0.03, knuckleY - proxLen - distLen * 0.5, 0.013],
      r: finger.radius * 0.92,
      rTop: finger.radius * 0.72,
      h: distLen,
      rot: [0.2, 0, finger.tilt * 1.3],
      cylSeg: 6
    });
  }
  return parts;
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
/* ------------------------------------------------------------------ kıyafet */

/**
 * Gövde üstü kıyafet katmanı: yaka biçimi, desen, yelek/kardigan/ceket/kazak
 * ve gövde aksesuarları (yaka kartı, sırt çantası).
 *
 * Parçalar göğüs elipsoidinin **üstüne** oturur (z yönünde +0.005…0.02 m);
 * böylece z-fighting yok, siluet kalınlaşır ve karakter iri/katmanlı görünür.
 */
function outfitTorsoParts({ look, shirt, skin, hipY, shoulderY, chestY, waistY, g }) {
  const parts = [];
  const chestLocal = chestY - hipY;
  const waistLocal = waistY - hipY;

  // 1) Yaka biçimi
  if (look.collar === 'polo') {
    parts.push({ shape: 'box', mat: shirt, c: [-0.032, chestLocal + 0.128, 0.082 * g], s: [0.052, 0.026, 0.02], rot: [0.12, 0, 0.22] });
    parts.push({ shape: 'box', mat: shirt, c: [0.032, chestLocal + 0.128, 0.082 * g], s: [0.052, 0.026, 0.02], rot: [0.12, 0, -0.22] });
    parts.push({ shape: 'box', mat: look.layerColor, c: [0, chestLocal + 0.09, 0.092 * g], s: [0.03, 0.06, 0.012] });
  } else if (look.collar === 'tee') {
    parts.push({ shape: 'cyl', mat: look.patternColor === 'paper' ? shirt : look.patternColor, c: [0, chestLocal + 0.135, -0.004], r: 0.062, rTop: 0.056, h: 0.018 });
  } else if (look.collar === 'hoodie') {
    // Kapüşon: ense arkasında yassı hacim + boyun çevresinde kalın yaka
    parts.push({ shape: 'ellipsoid', mat: shirt, c: [0, chestLocal + 0.14, -0.085], r: [0.11, 0.075, 0.055] });
    parts.push({ shape: 'cyl', mat: shirt, c: [0, chestLocal + 0.13, -0.005], r: 0.07, rTop: 0.062, h: 0.03 });
    parts.push({ shape: 'box', mat: look.patternColor, c: [-0.035, chestLocal + 0.0, 0.098 * g], s: [0.008, 0.09, 0.006] });
    parts.push({ shape: 'box', mat: look.patternColor, c: [0.035, chestLocal + 0.0, 0.098 * g], s: [0.008, 0.09, 0.006] });
  } else if (look.collar === 'turtleneck') {
    parts.push({ shape: 'cyl', mat: shirt, c: [0, chestLocal + 0.16, -0.004], r: 0.056, rTop: 0.05, h: 0.075 });
  } else {
    // Klasik gömlek yakası: iki uç + düğme patı
    parts.push({ shape: 'box', mat: shirt, c: [-0.03, chestLocal + 0.13, 0.078 * g], s: [0.058, 0.03, 0.016], rot: [0, 0, 0.28] });
    parts.push({ shape: 'box', mat: shirt, c: [0.03, chestLocal + 0.13, 0.078 * g], s: [0.058, 0.03, 0.016], rot: [0, 0, -0.28] });
  }

  // 2) Üst katman (yelek / kardigan / ceket / kazak)
  if (look.layer) {
    const layer = look.layerColor;
    if (look.layer === 'vest') {
      // Yelek: iki ön panel + sırt paneli, ortada gömlek görünür
      parts.push({ shape: 'box', mat: layer, c: [-0.072 * g, chestLocal - 0.02, 0.088 * g], s: [0.09 * g, 0.3, 0.022] });
      parts.push({ shape: 'box', mat: layer, c: [0.072 * g, chestLocal - 0.02, 0.088 * g], s: [0.09 * g, 0.3, 0.022] });
      parts.push({ shape: 'box', mat: layer, c: [0, chestLocal - 0.02, -0.092 * g], s: [0.24 * g, 0.3, 0.02] });
    } else if (look.layer === 'cardigan') {
      parts.push({ shape: 'box', mat: layer, c: [-0.082 * g, chestLocal - 0.04, 0.086 * g], s: [0.1 * g, 0.36, 0.022] });
      parts.push({ shape: 'box', mat: layer, c: [0.082 * g, chestLocal - 0.04, 0.086 * g], s: [0.1 * g, 0.36, 0.022] });
      parts.push({ shape: 'ellipsoid', mat: layer, c: [0, chestLocal - 0.035, -0.03], r: [0.16 * g, 0.19, 0.075] });
      // Düğmeler
      for (const dy of [-0.06, -0.13, -0.2]) {
        parts.push({ shape: 'sphere', mat: 'paper', c: [0.052 * g, chestLocal + dy, 0.098 * g], r: 0.008, seg: [3, 5] });
      }
    } else if (look.layer === 'jacket') {
      parts.push({ shape: 'ellipsoid', mat: layer, c: [0, chestLocal - 0.02, -0.008], r: [0.168 * g, 0.24, 0.104 * g] });
      parts.push({ shape: 'box', mat: layer, c: [-0.055 * g, chestLocal + 0.1, 0.085 * g], s: [0.1, 0.07, 0.03], rot: [0, 0, 0.5] });
      parts.push({ shape: 'box', mat: layer, c: [0.055 * g, chestLocal + 0.1, 0.085 * g], s: [0.1, 0.07, 0.03], rot: [0, 0, -0.5] });
      parts.push({ shape: 'box', mat: 'metal', c: [0, chestLocal - 0.18, 0.1 * g], s: [0.012, 0.012, 0.008] });
    } else {
      // Kazak: kalın gövde + kol ağzı hizası
      parts.push({ shape: 'ellipsoid', mat: layer, c: [0, chestLocal - 0.01, 0], r: [0.162 * g, 0.255, 0.106 * g] });
      parts.push({ shape: 'cyl', mat: layer, c: [0, waistLocal - 0.02, 0], r: 0.128 * g, rTop: 0.124 * g, h: 0.05 });
    }
  }

  // 3) Desen
  if (look.pattern === 'stripe') {
    for (const dy of [-0.09, -0.02, 0.05]) {
      parts.push({ shape: 'box', mat: look.patternColor, c: [0, chestLocal + dy, 0.099 * g], s: [0.19 * g, 0.012, 0.008] });
    }
  } else if (look.pattern === 'check') {
    for (const dx of [-0.06, 0, 0.06]) {
      parts.push({ shape: 'box', mat: look.patternColor, c: [dx * g, chestLocal - 0.02, 0.099 * g], s: [0.008, 0.24, 0.006] });
    }
    for (const dy of [-0.1, -0.02, 0.06]) {
      parts.push({ shape: 'box', mat: look.patternColor, c: [0, chestLocal + dy, 0.099 * g], s: [0.2 * g, 0.007, 0.006] });
    }
  }

  // 4) Gövde aksesuarları
  if (look.accessories.includes('lanyard')) {
    parts.push({ shape: 'box', mat: 'black', c: [-0.045, chestLocal + 0.03, 0.1 * g], s: [0.01, 0.2, 0.006], rot: [0, 0, -0.18] });
    parts.push({ shape: 'box', mat: 'black', c: [0.03, chestLocal + 0.0, 0.1 * g], s: [0.012, 0.22, 0.006], rot: [0, 0, 0.16] });
    parts.push({ shape: 'box', mat: 'paper', c: [0, chestLocal - 0.075, 0.104 * g], s: [0.06, 0.075, 0.006] });
  }
  if (look.accessories.includes('badge')) {
    parts.push({ shape: 'box', mat: 'paper', c: [0.07, chestLocal - 0.05, 0.102 * g], s: [0.05, 0.03, 0.005] });
  }
  if (look.accessories.includes('backpack')) {
    parts.push({ shape: 'box', mat: look.layerColor, c: [0, chestLocal - 0.03, -0.15], s: [0.19, 0.3, 0.1] });
    parts.push({ shape: 'box', mat: 'black', c: [-0.075, chestLocal + 0.09, 0.05], s: [0.028, 0.2, 0.02] });
    parts.push({ shape: 'box', mat: 'black', c: [0.075, chestLocal + 0.09, 0.05], s: [0.028, 0.2, 0.02] });
  }
  if (look.accessories.includes('bracelet')) {
    parts.push({ shape: 'cyl', mat: 'metalWatch', c: [0.09, -0.02, 0.02], r: 0.036, rTop: 0.036, h: 0.012 });
  }
  void shoulderY;
  void skin;
  return parts;
}

/** Üst kol: kol boyu kıyafetin kolunu belirler (uzun / kısa / sıvalı). */
function sleeveParts({ look, shirt, skin, upperArm, side }) {
  const parts = [];
  const sleeveLength = look.sleeve === 'short' ? upperArm * 0.42 : upperArm;
  const sleeveColor = look.layer === 'jacket' ? look.layerColor : shirt;
  parts.push({ shape: 'cyl', mat: sleeveColor, c: [0, -sleeveLength * 0.5, 0], r: 0.046, rTop: 0.038, h: sleeveLength });
  if (look.sleeve === 'short') {
    // Kısa kol: kolun geri kalanı ten rengi
    parts.push({ shape: 'cyl', mat: skin, c: [0, -(sleeveLength + (upperArm - sleeveLength) * 0.5), 0], r: 0.038, rTop: 0.036, h: upperArm - sleeveLength });
  }
  if (look.sleeve === 'rolled') {
    // Sıvalı kol: dirsekte kalın kat
    parts.push({ shape: 'cyl', mat: shirt, c: [0, -upperArm + 0.03, 0], r: 0.042, rTop: 0.04, h: 0.055 });
  } else {
    parts.push({ shape: 'cyl', mat: sleeveColor, c: [0, -upperArm + 0.014, 0], r: 0.039, rTop: 0.038, h: 0.026 });
  }
  if (look.layer === 'jacket') {
    parts.push({ shape: 'sphere', mat: look.layerColor, c: [0, -0.01, 0], r: 0.055, seg: [4, 8] });
  }
  void side;
  return parts;
}

/** Ön kol: uzun kolda kumaş, kısa/sıvalı kolda ten + aksesuar. */
function forearmParts({ look, shirt, skin, foreArm, side }) {
  const covered = look.sleeve === 'long';
  const cloth = covered ? (look.layer === 'jacket' ? look.layerColor : shirt) : skin;
  const parts = [
    { shape: 'sphere', mat: cloth, c: [0, 0, 0], r: 0.036 },
    { shape: 'cyl', mat: cloth, c: [0, -foreArm * 0.5, 0], r: 0.037, rTop: 0.028, h: foreArm }
  ];
  if (covered) {
    // Manşet
    parts.push({ shape: 'cyl', mat: look.patternColor, c: [0, -foreArm + 0.02, 0], r: 0.029, rTop: 0.027, h: 0.022 });
  }
  if (look.accessories.includes('watch') && side < 0) {
    parts.push({ shape: 'cyl', mat: 'metalWatch', c: [0, -foreArm + 0.05, 0], r: 0.031, rTop: 0.031, h: 0.014 });
    parts.push({ shape: 'box', mat: 'metalWatch', c: [0, -foreArm + 0.05, 0.03], s: [0.018, 0.02, 0.008] });
  }
  return parts;
}

/** Kafa aksesuarları: gözlük, kulaklık, bone, başörtüsü, küpe. */
function headAccessoryParts(accessories, headSize, hair, skin) {
  const W = headSize.width;
  const Hh = headSize.height;
  const D = headSize.depth;
  const parts = [];
  if (accessories.includes('glasses')) {
    const eyeY = Hh * 0.55;
    const eyeZ = D * 0.43;
    for (const side of [-1, 1]) {
      parts.push({ shape: 'box', mat: 'glassesFrame', c: [side * W * 0.19, eyeY, eyeZ], s: [W * 0.34, Hh * 0.16, 0.006] });
      parts.push({ shape: 'box', mat: 'glassesFrame', c: [side * W * 0.42, eyeY + Hh * 0.02, eyeZ - D * 0.16], s: [0.006, 0.008, D * 0.3] });
      parts.push({ shape: 'box', mat: 'mirror', c: [side * W * 0.19, eyeY, eyeZ + 0.004], s: [W * 0.3, Hh * 0.12, 0.002] });
    }
    parts.push({ shape: 'box', mat: 'glassesFrame', c: [0, eyeY, eyeZ], s: [W * 0.1, 0.006, 0.006] });
  }
  if (accessories.includes('headphones')) {
    parts.push({ shape: 'cyl', mat: 'black', c: [0, Hh * 0.95, -D * 0.02], r: W * 0.5, rTop: W * 0.5, h: Hh * 0.06, rot: [0, 0, Math.PI / 2] });
    for (const side of [-1, 1]) {
      parts.push({ shape: 'cyl', mat: 'hoodieGrey', c: [side * W * 0.5, Hh * 0.62, -D * 0.05], r: W * 0.16, rTop: W * 0.16, h: 0.03, rot: [0, 0, Math.PI / 2] });
    }
  }
  if (accessories.includes('beanie')) {
    parts.push({ shape: 'ellipsoid', mat: 'knitGreen', c: [0, Hh * 0.84, -D * 0.03], r: [W * 0.52, Hh * 0.24, D * 0.52] });
    parts.push({ shape: 'cyl', mat: 'knitGreen', c: [0, Hh * 0.7, -D * 0.03], r: W * 0.52, rTop: W * 0.52, h: Hh * 0.08 });
  }
  if (accessories.includes('headscarf')) {
    parts.push({ shape: 'ellipsoid', mat: 'paper', c: [0, Hh * 0.6, -D * 0.06], r: [W * 0.56, Hh * 0.42, D * 0.55] });
  }
  if (accessories.includes('earring')) {
    for (const side of [-1, 1]) {
      parts.push({ shape: 'sphere', mat: 'metal', c: [side * W * 0.5, Hh * 0.42, -D * 0.02], r: 0.008, seg: [3, 5] });
    }
  }
  void hair;
  void skin;
  return parts;
}

/**
 * Saç / kafa örtüsü. Ölçüler KAFA geometrisinden gelir.
 *
 * Kafa uzayı: y = 0 çene, y = height tepe; +z yüz tarafı; göz hattı ≈ 0.56·height.
 * Tüm saç/kep parçaları göz hattının ÜSTÜNDE başlar; böylece yüz (göz, kaş,
 * burun, ağız) hiçbir stilde kapanmaz.
 *
 * r22: `medium` stili eklendi — Sefa'nın hafif uzun, dalgalı saçı. Yüz çizgisi
 * korunur: kaküller göz hattının üstünde, ense saçı omuz hizasında biter.
 */
function hairShapeParts(style, headSize, hair, skin) {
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
    case 'medium': {
      // Hafif uzun, dalgalı saç (Sefa): kafatası + ense topuzu + omuz hizasında
      // biten iki yan tutam + göz hattının üstünde yandan ayrılan kakül.
      return [
        cap,
        { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.66, -D * 0.34], r: [W * 0.5, Hh * 0.3, D * 0.26] },
        // Ense kütlesi omuz hizasına iner (çene altı ≈ 0.55·Hh aşağı)
        { shape: 'ellipsoid', mat: hair, c: [0, Hh * 0.12, -D * 0.44], r: [W * 0.5, Hh * 0.36, D * 0.24] },
        { shape: 'ellipsoid', mat: hair, c: [-W * 0.34, Hh * 0.16, -D * 0.26], r: [W * 0.14, Hh * 0.34, D * 0.2] },
        { shape: 'ellipsoid', mat: hair, c: [W * 0.34, Hh * 0.16, -D * 0.26], r: [W * 0.14, Hh * 0.34, D * 0.2] },
        // Dalgalı uçlar: iki yanda hafif kıvrık tutamlar (asimetrik)
        { shape: 'ellipsoid', mat: hair, c: [-W * 0.42, Hh * 0.02, -D * 0.12], r: [W * 0.1, Hh * 0.16, D * 0.13], rot: [0, 0, 0.22] },
        { shape: 'ellipsoid', mat: hair, c: [W * 0.4, Hh * 0.06, -D * 0.2], r: [W * 0.1, Hh * 0.14, D * 0.12], rot: [0, 0, -0.18] },
        // Kakül: alından yana savrulan ince tabaka (göz hattının üstünde kalır)
        { shape: 'ellipsoid', mat: hair, c: [-W * 0.12, Hh * 0.78, D * 0.26], r: [W * 0.34, Hh * 0.1, D * 0.16], rot: [0, 0, 0.3] },
        { shape: 'ellipsoid', mat: hair, c: [W * 0.2, Hh * 0.8, D * 0.2], r: [W * 0.2, Hh * 0.08, D * 0.14] },
        ...sides
      ];
    }
    case 'short':
    default:
      return [cap, back, ...sides];
  }
}

/** Saç biçimi + kafa aksesuarları (gözlük, kulaklık, bone…). */
function hairParts(style, headSize, hair, skin, accessories = []) {
  const base = hairShapeParts(style, headSize, hair, skin);
  return [...base, ...headAccessoryParts(accessories, headSize, hair, skin)];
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

export const HEAD_BUDGET = Object.freeze({ maxTriangles: 2600, morphTargets: HEAD_MORPH_NAMES.length });
export const NPC_COLORS = Object.freeze(['skin', 'lips', 'hair', 'uniform', 'shirt', 'shoes']);
/** Desteklenen saç/kafa stilleri. Bilinmeyen stil 'short'a düşer. */
export const HAIR_STYLES = Object.freeze(['short', 'buzz', 'ponytail', 'bun', 'cap', 'medium']);
