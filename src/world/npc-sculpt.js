/**
 * NPC DİJİTAL HEYKEL KATMANI (r14) — fırça tabanlı yüzey şekillendirme + normal map pişirme.
 *
 * Neden var: r12'de NPC gövdesi insan oranlarına getirildi ama yüz hâlâ "düz
 * yumurta"ya yakındı — kaş çıkıntısı, elmacık kemiği, burun kanadı, dudak
 * hacmi, kulak gibi **heykel ölçeğindeki** kütleler yoktu; dudak çizgisi,
 * göz kapağı kıvrımı, nazolabial oluk gibi ince detaylar hiç yoktu.
 *
 * Yaklaşım (gerçek dijital heykel iş akışının küçük ölçekli hâli):
 *   1. **Yüksek çözünürlüklü heykel alanı** — yüz uzayında (u, v) tanımlı
 *      analitik fırçalar: `inflate` (dışa it), `crease` (ince içe çökme),
 *      `flatten` (düzleştir). Fırçalar anatomik çıpalara oturur (kaş, elmacık,
 *      burun kanadı, filtrum, çene, kulak…).
 *   2. **İkiye ayırma** — büyük kütleler (> ~1.5 cm) doğrudan **geometriye**
 *      yazılır (silüet değişir); ince detaylar (< ~1.5 cm) **normal map**'e
 *      pişirilir. Böylece üçgen bütçesi patlamadan yüzeyde heykel detayı olur.
 *   3. **Fırça izi → teğet uzayı normal map** — parametrik UV ızgarası
 *      (u = boylam, v = enlem) heykel alanıyla aynı olduğu için kabartma
 *      kaymadan oturur; ayrı UV açma (unwrap) gerekmez.
 *
 * Saf modül: Three.js ve Node API'si yok (tarayıcıda da çalışır).
 * PNG kodlama Node tarafındadır: `tools/assets/png.mjs`.
 */

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

/** Yumuşak geçiş: 0 → 1 (kenarlarda türev sürekli, fırça izi sertleşmez). */
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Fırça maskesi: anizotropik Gauss, yüz uzayında (u, v).
 * `mirror` → fırça u = 0 düzlemine göre simetrik (|u| üzerinden).
 */
function masks(u, v, feature) {
  const du = (feature.mirror ? Math.abs(u) : u) - feature.u;
  const dv = v - feature.v;
  const ru = feature.ru;
  const rv = feature.rv;
  return Math.exp(-0.5 * ((du / ru) ** 2 + (dv / rv) ** 2));
}

/**
 * GEOMETRİ FIRÇALARI — büyük kütleler (metre cinsinden dışa itme).
 * amplitude > 0 → dışa (kabartma), < 0 → içe (çukur/oluk).
 */
export const SCULPT_MASSES = Object.freeze([
  { name: 'browRidge', u: 0.34, v: 0.3, ru: 0.26, rv: 0.085, amplitude: 0.0068, mirror: true, front: true },
  // Ağız tümseği (maksilla): dudaklar burun altından öne çıkar.
  { name: 'mouthMound', u: 0, v: -0.34, ru: 0.22, rv: 0.13, amplitude: 0.0048, mirror: false, front: true },
  // Burun yanı oyuntusu: burun sırtı çevresinden ayrışsın (kanat yuvası).
  { name: 'noseSide', u: 0.105, v: 0.0, ru: 0.05, rv: 0.18, amplitude: -0.0035, mirror: true, front: true },
  { name: 'glabella', u: 0, v: 0.3, ru: 0.11, rv: 0.06, amplitude: 0.0024, mirror: false, front: true },
  { name: 'temple', u: 0.7, v: 0.3, ru: 0.16, rv: 0.2, amplitude: -0.0034, mirror: true, front: true },
  { name: 'noseBridge', u: 0, v: 0.1, ru: 0.075, rv: 0.26, amplitude: 0.0115, mirror: false, front: true },
  { name: 'noseTip', u: 0, v: -0.18, ru: 0.09, rv: 0.08, amplitude: 0.0145, mirror: false, front: true },
  { name: 'noseWing', u: 0.105, v: -0.21, ru: 0.06, rv: 0.055, amplitude: 0.0062, mirror: true, front: true },
  { name: 'upperLip', u: 0, v: -0.42, ru: 0.155, rv: 0.05, amplitude: 0.0046, mirror: false, front: true },
  { name: 'lowerLip', u: 0, v: -0.53, ru: 0.14, rv: 0.055, amplitude: 0.005, mirror: false, front: true },
  { name: 'cheekbone', u: 0.46, v: -0.06, ru: 0.19, rv: 0.13, amplitude: 0.0048, mirror: true, front: true },
  { name: 'cheekHollow', u: 0.44, v: -0.36, ru: 0.13, rv: 0.1, amplitude: -0.0026, mirror: true, front: true },
  { name: 'chinBall', u: 0, v: -0.74, ru: 0.14, rv: 0.1, amplitude: 0.0075, mirror: false, front: true },
  { name: 'chinRound', u: 0, v: -0.96, ru: 0.42, rv: 0.1, amplitude: -0.0055, mirror: false, front: false },
  { name: 'jawline', u: 0.6, v: -0.58, ru: 0.17, rv: 0.11, amplitude: 0.0036, mirror: true, front: false },
  { name: 'foreheadPlane', u: 0, v: 0.46, ru: 0.34, rv: 0.16, amplitude: -0.0016, mirror: false, front: true },
  { name: 'earHelix', u: 0.93, v: 0.06, ru: 0.075, rv: 0.16, amplitude: 0.0085, mirror: true, front: false, side: true },
  { name: 'earLobe', u: 0.92, v: -0.09, ru: 0.04, rv: 0.045, amplitude: 0.0032, mirror: true, front: false, side: true }
]);

/**
 * NORMAL MAP DETAYLARI — ince oyuklar (metre, negatif = içe).
 * Geometri bunları taşıyamaz (kenar uzunluğu ~1.6 cm); harita taşır.
 */
export const SCULPT_CREASES = Object.freeze([
  { name: 'browFurrow', u: 0, v: 0.245, ru: 0.1, rv: 0.014, amplitude: -0.0011, mirror: false },
  { name: 'upperLidCrease', u: 0.36, v: 0.15, ru: 0.15, rv: 0.022, amplitude: -0.0017, mirror: true },
  { name: 'lowerLidBag', u: 0.36, v: 0.02, ru: 0.12, rv: 0.03, amplitude: 0.0008, mirror: true },
  { name: 'nostrilCrease', u: 0.085, v: -0.245, ru: 0.032, rv: 0.02, amplitude: -0.0016, mirror: true },
  { name: 'philtrumGroove', u: 0, v: -0.33, ru: 0.026, rv: 0.06, amplitude: -0.001, mirror: false },
  { name: 'lipLine', u: 0, v: -0.475, ru: 0.17, rv: 0.016, amplitude: -0.003, mirror: false },
  { name: 'mouthCorner', u: 0.19, v: -0.465, ru: 0.045, rv: 0.032, amplitude: -0.0015, mirror: true },
  { name: 'nasolabialFold', u: 0.2, v: -0.35, ru: 0.055, rv: 0.11, amplitude: -0.0024, mirror: true },
  { name: 'mentolabial', u: 0, v: -0.65, ru: 0.15, rv: 0.03, amplitude: -0.0022, mirror: false },
  { name: 'earConcha', u: 0.93, v: 0.02, ru: 0.035, rv: 0.06, amplitude: -0.0022, mirror: true, side: true },
  { name: 'crowFeet', u: 0.56, v: 0.11, ru: 0.06, rv: 0.05, amplitude: -0.0007, mirror: true }
]);

/** Deri gözenekleri / ince kırışıklık ölçeği için sabitler. */
export const SCULPT_DETAIL = Object.freeze({
  poreAmplitude: 0.00022,
  poreFrequency: 34,
  foreheadLineAmplitude: 0.00016,
  lipStriaAmplitude: 0.00018,
  /** Teğet uzayı ölçeği: kutup yakınında sıfıra bölmeyi engelleyen alt sınır (m). */
  minArcPerUnit: 0.02
});

/** Ön yüz maskesi: fırça yüzün ön tarafında mı? (yandan gelen kabartmayı keser) */
function frontMask(feature, w) {
  if (feature.side) {
    // Kulaklar yan yüzede: |z| küçük, yüzün önünde değil.
    return 1 - smoothstep(0.25, 0.75, Math.abs(w));
  }
  if (feature.front === false) return 1;
  return smoothstep(-0.45, 0.15, w);
}

/**
 * Geometri fırçalarının toplam dışa itmesi (metre).
 * @param {number} u yüz uzayı yatay (−1..1)
 * @param {number} v yüz uzayı dikey (−1..1)
 * @param {number} w derinlik (−1..1; 1 = yüzün önü)
 */
export function sculptMassOffset(u, v, w) {
  let offset = 0;
  for (const feature of SCULPT_MASSES) {
    const mask = masks(u, v, feature) * frontMask(feature, w);
    if (mask > 1e-4) offset += feature.amplitude * mask;
  }
  return offset;
}

/** Deterministik değer gürültüsü (2B, yumuşatılmış) — dış bağımlılık yok. */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/**
 * İnce detay yükseklik alanı (metre) — normal map'in kaynağı.
 * Oluklar (negatif) + deri gözenekleri + alın/dudak çizgileri.
 */
export function sculptDetailHeight(u, v, w = 1) {
  let height = 0;
  // Yüz detayı yalnız ön yarıda; ense tarafında (w < 0) oluklar yok.
  const front = smoothstep(-0.6, 0.2, w);
  const side = 1 - smoothstep(0.25, 0.75, Math.abs(w));
  for (const crease of SCULPT_CREASES) {
    const mask = masks(u, v, crease);
    if (mask <= 1e-4) continue;
    const gate = crease.side ? side : front;
    if (gate <= 1e-3) continue;
    height += crease.amplitude * mask * gate;
  }

  // Deri gözenekleri: iki oktav değer gürültüsü, yüzün tamamında çok düşük genlik.
  const f = SCULPT_DETAIL.poreFrequency;
  const pores =
    (valueNoise(u * f, v * f) - 0.5) * 0.7 + (valueNoise(u * f * 2.3 + 11.7, v * f * 2.3 + 3.9) - 0.5) * 0.3;
  height += pores * SCULPT_DETAIL.poreAmplitude * 2;

  // Alın yatay çizgileri (v ≈ 0.38–0.58): ince, seyrek.
  const foreheadBand = smoothstep(0.34, 0.42, v) * (1 - smoothstep(0.56, 0.62, v));
  if (foreheadBand > 0.01) {
    const lines = Math.sin((v * 62 + Math.sin(u * 7) * 0.9) * Math.PI);
    height += Math.max(0, lines) ** 3 * SCULPT_DETAIL.foreheadLineAmplitude * foreheadBand;
  }

  // Dudak dikey çizgileri (üst + alt dudak yüzeyi).
  const lipBand = smoothstep(0.05, 0.02, Math.abs(Math.abs(v + 0.41) - 0.055));
  if (lipBand > 0.01) {
    height += Math.sin(u * 150) * SCULPT_DETAIL.lipStriaAmplitude * lipBand * (1 - smoothstep(0.12, 0.17, Math.abs(u)));
  }

  return height;
}

/**
 * UV → yüz uzayı. UV ızgarası kafa geometrisiyle **aynı**dır:
 *   s = boylam / 2π + 0.5 (0..1), t = enlem / π (0..1; 0 = tepe, 1 = çene altı).
 * Heykel fırçaları yüz uzayında (u = x/rx, v = y/ry, w = z/rz) tanımlı
 * olduğu için harita pişirirken bu çevrim şart.
 */
export function faceSpaceFromUV(s, t) {
  // s = 0.5 → yüzün önü (+z); s = 0/1 → kafanın arkası (UV dikişi burada).
  const theta = (s - 0.5) * Math.PI * 2;
  const phi = t * Math.PI;
  const sinPhi = Math.sin(phi);
  return {
    u: sinPhi * Math.sin(theta),
    v: Math.cos(phi),
    w: sinPhi * Math.cos(theta),
    sinPhi
  };
}

/** UV noktasındaki ince detay yüksekliği (m). */
export function sculptDetailHeightAtUV(s, t) {
  const face = faceSpaceFromUV(s, t);
  return sculptDetailHeight(face.u, face.v, face.w);
}

/**
 * Heykel detayından **teğet uzayı normal map** pişirir.
 *
 * UV ızgarası kafa geometrisiyle aynı olduğu için ayrı UV açma (unwrap)
 * gerekmez. Yükseklik alanının (s, t) yönlü türevi, o enlemdeki gerçek yay
 * uzunluğuna bölünerek eğime çevrilir (kutuplarda alt sınırla korunur).
 *
 * @param {{size?: number, strength?: number, headWidth?: number, headHeight?: number}} options
 * @returns {{width: number, height: number, data: Uint8Array, strength: number, mean: number[]}}
 */
export function bakeSculptNormalMap({
  size = 256,
  strength = SCULPT_BUDGETS.normalMapStrength,
  headWidth = 0.19,
  headHeight = 0.25
} = {}) {
  const data = new Uint8Array(size * size * 4);
  const step = 1 / size;
  const rx = headWidth / 2;
  const ry = headHeight / 2;
  const mean = [0, 0, 0];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const s = (col + 0.5) * step;
      const t = (row + 0.5) * step;
      const face = faceSpaceFromUV(s, t);

      // Teğet uzayı teğet vektörleri (s ve t yönünde) metreye çevrilir.
      const arcS = Math.max(rx * Math.PI * 2 * face.sinPhi, SCULPT_DETAIL.minArcPerUnit);
      const arcT = ry * Math.PI;

      const dhds = (sculptDetailHeightAtUV(s + step, t) - sculptDetailHeightAtUV(s - step, t)) / (2 * step);
      const dhdt = (sculptDetailHeightAtUV(s, t + step) - sculptDetailHeightAtUV(s, t - step)) / (2 * step);

      let nx = -(dhds / arcS) * strength;
      let ny = -(dhdt / arcT) * strength;
      let nz = 1;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;

      const index = (row * size + col) * 4;
      data[index] = Math.round((nx * 0.5 + 0.5) * 255);
      data[index + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[index + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[index + 3] = 255;
      mean[0] += nx;
      mean[1] += ny;
      mean[2] += nz;
    }
  }
  const pixels = size * size;
  mean[0] /= pixels;
  mean[1] /= pixels;
  mean[2] /= pixels;

  return { width: size, height: size, data, strength, mean };
}

let cachedMap = null;
/** Pişmiş normal map (tek örnek; tarayıcıda DataTexture'a verilir). */
export function sculptNormalMap() {
  if (!cachedMap) cachedMap = bakeSculptNormalMap({ size: SCULPT_BUDGETS.normalMapSize });
  return cachedMap;
}

/**
 * Vertex ızgarasına heykel uygular (geometri fırçaları).
 * @param {{positions: number[], normals: number[]}} surface
 * @param {{rx: number, ry: number, rz: number}} scale
 * @returns {{positions: number[], movedVertices: number, maxOffset: number, minOffset: number}}
 */
export function applySculpt(surface, { rx, ry, rz }) {
  const positions = surface.positions.slice();
  const normals = surface.normals;
  let movedVertices = 0;
  let maxOffset = 0;
  let minOffset = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const u = positions[i] / rx;
    const v = positions[i + 1] / ry;
    const w = positions[i + 2] / rz;
    const offset = sculptMassOffset(u, v, w);
    if (Math.abs(offset) < 1e-5) continue;
    movedVertices += 1;
    maxOffset = Math.max(maxOffset, offset);
    minOffset = Math.min(minOffset, offset);
    positions[i] += normals[i] * offset;
    positions[i + 1] += normals[i + 1] * offset;
    positions[i + 2] += normals[i + 2] * offset;
  }
  return { positions, movedVertices, maxOffset, minOffset };
}

export const SCULPT_BUDGETS = Object.freeze({
  /** Tek bir fırçanın en büyük dışa itmesi (m) — kafa ölçeğine göre sınır. */
  maxBrushAmplitude: 0.016,
  /** Toplam heykel itmesi üst sınırı (m). */
  maxTotalOffset: 0.032,
  /** Normal map çözünürlüğü (256² → ~1.5 mm/teksel). */
  normalMapSize: 256,
  /** Pişirme sırasında eğim çarpanı: oluklar yakın planda okunsun (~45°). */
  normalMapStrength: 1.3,
  /**
   * Haritadaki en büyük yükseklik (m). Oluklar üst üste binebilir (dudak
   * çizgisi + ağız köşesi): gerçek yüzde 3–4 mm'lik bir kırışıklık normaldir.
   */
  maxDetailHeight: 0.005
});
