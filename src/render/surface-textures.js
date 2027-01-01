/**
 * YÜZEY DOKUSU ÜRETİCİSİ — normal + ORM (AO/Pürüzlülük/Metaliklik) haritaları.
 *
 * Neden ayrı modül ve neden **saf** (DOM yok, canvas yok): r18'e kadar yüzeyler
 * yalnız albedo (canvas) + tek paylaşılan `bumpMap` ile çiziliyordu; yani
 * "PBR" adı vardı, PBR **haritaları** yoktu. Bu modül haritaları piksel
 * düzeyinde üretir; böylece:
 *   • Node'da test edilebilir (deterministik, aynı tohum → aynı bayt),
 *   • GPU'suz önizleme araçları gerçek dokuyu çizebilir
 *     (`tools/preview/render-materials.mjs`),
 *   • tarayıcıda `THREE.DataTexture`'a doğrudan sarılır (canvas bağımlılığı yok).
 *
 * ÜRETİLEN HARİTALAR
 *   normal : teğet uzayı normal haritası (Sobel, yükseklikten türetilir)
 *   ORM    : glTF paketlemesi — r = AO, g = pürüzlülük çarpanı, b = metaliklik
 *            (Three.js: `aoMap` .r, `roughnessMap` .g, `metalnessMap` .b okur)
 *
 * KARAR: pürüzlülük/metaliklik haritaları **çarpan** olarak üretilir (1 civarı).
 * Malzemenin katalog değeri taban kalır; harita yalnız yüzey içi değişim ekler.
 * Böylece katalog tek doğruluk kaynağı olmaya devam eder.
 *
 * Sınır: haritalar prosedürlüdür, fotoğraf taraması değildir; dikişsiz (tileable)
 * olmaları periyodik gürültü kafesi ile garanti edilir (test: `surface-textures`).
 */

const TAU = Math.PI * 2;

/** 32-bit tamsayı hash → [0,1). Aynı girdi her zaman aynı çıktı. */
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Periyodik değer gürültüsü: eksen başına hücre sayısı ayrı verilebilir
 * (ahşap lifi, fırçalanmış metal gibi **anizotropik** yüzeyler için).
 * `periodX`/`periodY` hücrede bir tekrar ettiği için doku dikişsizdir.
 * @param {number} u 0..1
 * @param {number} v 0..1
 */
function tileNoiseXY(u, v, periodX, periodY, seed) {
  const x = u * periodX;
  const y = v * periodY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrapX = (i) => ((i % periodX) + periodX) % periodX;
  const wrapY = (i) => ((i % periodY) + periodY) % periodY;
  const a = hash2(wrapX(x0), wrapY(y0), seed);
  const b = hash2(wrapX(x0 + 1), wrapY(y0), seed);
  const c = hash2(wrapX(x0), wrapY(y0 + 1), seed);
  const d = hash2(wrapX(x0 + 1), wrapY(y0 + 1), seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

/** Eşit periyotlu kısayol. */
function tileNoise(u, v, period, seed) {
  return tileNoiseXY(u, v, period, period, seed);
}

/** Çok oktavlı gürültü; her oktav periyodik olduğu için toplam da dikişsiz. */
function fbm(u, v, basePeriod, octaves, seed, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * tileNoise(u, v, period, seed + o * 977);
    norm += amp;
    amp *= gain;
    period *= 2;
  }
  return sum / norm;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Yüzey tanımları. `height(u,v)` 0..1 yükseklik, `roughness(h,u,v)` ve
 * `metalness(u,v)` çarpan üretir. Hepsi saf fonksiyon — tohum sabittir.
 */
export const SURFACES = Object.freeze({
  /** Duvar/sıva: ince mala izleri + gözenek. */
  plaster: {
    seed: 1101,
    height: (u, v) => {
      const coarse = fbm(u, v, 6, 4, 1101);
      const pores = tileNoise(u, v, 96, 7331);
      // Mala izleri: yatayda uzun, düşeyde ince (sinüs dalgası yerine gürültü —
      // sinüs duvarda düzenli "kaburga" gibi görünüyordu).
      const trowel = tileNoiseXY(u, v, 3, 14, 5501);
      return clamp01(0.55 * coarse + 0.25 * trowel + 0.2 * pores);
    },
    roughness: (h) => 0.94 + 0.12 * (0.5 - h),
    metalness: () => 1
  },
  /** Dış cephe sıvası: daha kaba, kum tanesi belirgin. */
  stucco: {
    seed: 2203,
    height: (u, v) => {
      const coarse = fbm(u, v, 5, 4, 2203);
      const grit = tileNoise(u, v, 128, 5011);
      return clamp01(0.7 * coarse + 0.3 * grit);
    },
    roughness: (h) => 0.96 + 0.1 * (0.5 - h),
    metalness: () => 1
  },
  /** Duvar fayansı: 5×5 derz ızgarası; derz çukur ve pürüzlü, yüzey parlak. */
  tile: {
    seed: 3307,
    tiles: 5,
    height: (u, v) => {
      const cell = 1 / 5;
      const gx = Math.min((u % cell) / cell, 1 - (u % cell) / cell);
      const gy = Math.min((v % cell) / cell, 1 - (v % cell) / cell);
      const edge = smoothstep(0.03, 0.12, Math.min(gx, gy));
      const face = 0.85 + 0.15 * tileNoise(u, v, 40, 991);
      return clamp01(0.15 + edge * (face - 0.15));
    },
    roughness: (h, u, v) => {
      const cell = 1 / 5;
      const gx = Math.min((u % cell) / cell, 1 - (u % cell) / cell);
      const gy = Math.min((v % cell) / cell, 1 - (v % cell) / cell);
      const grout = 1 - smoothstep(0.03, 0.12, Math.min(gx, gy));
      // Derz: 1.25 (çok pürüzlü), yüz: 0.7 (parlak) — çarpan olarak.
      return 0.7 + grout * 0.55;
    },
    metalness: () => 0.6
  },
  /** Ceviz/mobilya ahşabı: lif yönü v boyunca uzanan damarlar. */
  wood: {
    seed: 4409,
    height: (u, v) => {
      const warp = fbm(u, v, 4, 3, 4409);
      const rings = Math.sin((u * 12 + warp * 3.5) * TAU) * 0.5 + 0.5;
      const fiber = tileNoiseXY(u, v, 64, 8, 617);
      return clamp01(0.45 * rings + 0.35 * warp + 0.2 * fiber);
    },
    roughness: (h) => 0.9 + 0.2 * (0.5 - h),
    metalness: () => 1
  },
  /** Meşe (merdiven basamağı): daha yüksek kontrast + budak. */
  oak: {
    seed: 5501,
    height: (u, v) => {
      const warp = fbm(u, v, 3, 4, 5501);
      const rings = Math.sin((u * 16 + warp * 5) * TAU) * 0.5 + 0.5;
      const knot = smoothstep(0.62, 1, tileNoise(u, v, 3, 8123));
      return clamp01(0.5 * rings + 0.3 * warp + 0.2 * knot);
    },
    roughness: (h) => 0.85 + 0.3 * (0.5 - h),
    metalness: () => 1
  },
  /** Kumaş: 64×64 dokuma dokusu (çözgü/atkı). */
  fabric: {
    seed: 6607,
    height: (u, v) => {
      const weave = Math.sin(u * TAU * 32) * Math.sin(v * TAU * 32) * 0.5 + 0.5;
      const fuzz = tileNoise(u, v, 128, 3301);
      return clamp01(0.62 * weave + 0.38 * fuzz);
    },
    roughness: () => 1.0,
    metalness: () => 1
  },
  /** Çim: yoğun, keskin yaprak uçları. */
  grass: {
    seed: 7703,
    height: (u, v) => {
      const blades = tileNoiseXY(u, v, 48, 48, 7703);
      const clumps = fbm(u, v, 8, 3, 1901);
      return clamp01(0.65 * blades + 0.35 * clumps);
    },
    roughness: () => 1.05,
    metalness: () => 1
  },
  /** Linolyum: ince benek + haddeden geçme damarları. */
  linoleum: {
    seed: 8807,
    height: (u, v) => {
      const speck = tileNoise(u, v, 110, 8807);
      const vein = fbm(u, v, 4, 3, 2711);
      return clamp01(0.4 * speck + 0.6 * vein);
    },
    roughness: (h) => 0.88 + 0.22 * (0.5 - h),
    metalness: () => 1
  },
  /** Agrega (terrazzo/beton): çakıl taneleri çimentoda. */
  aggregate: {
    seed: 9901,
    height: (u, v) => {
      const pebble = tileNoise(u, v, 18, 9901);
      const sand = tileNoise(u, v, 64, 4211);
      return clamp01(0.7 * smoothstep(0.32, 0.85, pebble) + 0.3 * sand);
    },
    roughness: (h) => 0.85 + 0.3 * (0.5 - h),
    metalness: () => 1
  },
  /** Fırçalanmış metal: u boyunca uzun ince çizgiler, anizotropik görünüm. */
  brushedMetal: {
    seed: 1013,
    height: (u, v) => {
      // Fırça izleri u boyunca uzun, v boyunca ince (anizotropik).
      const brush = tileNoiseXY(u, v, 8, 48, 1013);
      const wave = fbm(u, v, 9, 2, 3169);
      return clamp01(0.75 * brush + 0.25 * wave);
    },
    roughness: (h) => 0.8 + 0.4 * (0.5 - h),
    metalness: (h) => 0.92 + 0.08 * h
  }
});

export const SURFACE_IDS = Object.freeze(Object.keys(SURFACES));

/** Kenar taşmasını sarmalayarak örnekleme (dikişsiz normal/AO için şart). */
function sampleWrap(data, size, x, y) {
  const xi = x < 0 ? x + size : x >= size ? x - size : x;
  const yi = y < 0 ? y + size : y >= size ? y - size : y;
  return data[yi * size + xi];
}

/** Yükseklik alanı (Float32Array, 0..1). */
export function buildHeightField(surfaceId, size) {
  const surface = SURFACES[surfaceId];
  if (!surface) throw new Error(`bilinmeyen yüzey: ${surfaceId}`);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      height[y * size + x] = surface.height((x + 0.5) / size, v);
    }
  }
  return height;
}

/** Sobel türevi → teğet uzayı normal haritası (RGBA8). */
export function buildNormalMap(surfaceId, size, { strength = 2.2 } = {}) {
  const height = buildHeightField(surfaceId, size);
  const data = new Uint8Array(size * size * 4);
  const scale = strength * size / 128;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const tl = sampleWrap(height, size, x - 1, y - 1);
      const t = sampleWrap(height, size, x, y - 1);
      const tr = sampleWrap(height, size, x + 1, y - 1);
      const l = sampleWrap(height, size, x - 1, y);
      const r = sampleWrap(height, size, x + 1, y);
      const bl = sampleWrap(height, size, x - 1, y + 1);
      const b = sampleWrap(height, size, x, y + 1);
      const br = sampleWrap(height, size, x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * scale;
      let ny = -dy * scale;
      // +Y doku uzayında yukarı; Three.js normal map yeşil kanalı +Y kabul eder.
      ny = -ny;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const o = (y * size + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

/**
 * ORM haritası: r = AO (yükseklik farkından oyuk karartması),
 * g = pürüzlülük çarpanı, b = metaliklik çarpanı.
 */
export function buildOrmMap(surfaceId, size, { aoStrength = 2.6 } = {}) {
  const surface = SURFACES[surfaceId];
  const height = buildHeightField(surfaceId, size);
  // 3×3 kutu ile yumuşatılmış yükseklik → oyuk/tepe ayrımı.
  const blurred = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) sum += sampleWrap(height, size, x + dx, y + dy);
      }
      blurred[y * size + x] = sum / 9;
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const i = y * size + x;
      const h = height[i];
      const cavity = h - blurred[i];
      // Alt sınır 0.45: tam siyah oyuk, PBR'de olmayan bir görünüm üretir.
      const ao = clamp01(Math.max(0.45, 1 + aoStrength * Math.min(0, cavity)));
      const rough = clamp01(surface.roughness ? surface.roughness(h, u, v) : 1);
      const metal = clamp01(surface.metalness ? surface.metalness(h, u, v) : 1);
      const o = i * 4;
      data[o] = Math.round(ao * 255);
      data[o + 1] = Math.round(rough * 255);
      data[o + 2] = Math.round(metal * 255);
      data[o + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

/**
 * Bir yüzey için hem normal hem ORM haritasını üretir (önbelleğe alınabilir).
 * @param {string} surfaceId SURFACES anahtarı
 * @param {number} size kenar (piksel)
 */
export function buildSurfaceMaps(surfaceId, size, options = {}) {
  const edge = Math.max(16, Math.round(size));
  return {
    surface: surfaceId,
    size: edge,
    normal: buildNormalMap(surfaceId, edge, options),
    orm: buildOrmMap(surfaceId, edge, options)
  };
}
