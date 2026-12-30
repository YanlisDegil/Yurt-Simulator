/**
 * PROSEDÜREL ÖRNEKLEME (Tur B) — tekrar eden eşyalar birebir aynı görünmesin.
 *
 * Aynı `InstancedMesh` içindeki her instance, kendi parçasının konumundan ve
 * varlık kimliğinden türetilen **deterministik** bir renk tonu ve (yalnız küçük
 * dekor parçalarında) hafif ölçek sapması alır. Rastgele sayı üreteci yoktur:
 * aynı sahne her yüklemede aynı görünür, testler tekrarlanabilir kalır.
 *
 * Mimari parçalar (duvar/döşeme/basamak) **nötr** kalır — duvarlarda leke
 * görüntüsü oluşmasın. Yalnız mobilya parçaları tonlanır.
 */

export const TINT_RANGE = Object.freeze([0.9, 1.07]);
export const SCALE_RANGE = Object.freeze([0.975, 1.025]);

/** 32 bit FNV-1a benzeri deterministik karıştırıcı. */
export function hash32(seed) {
  let h = 2166136261 >>> 0;
  const text = String(seed);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Son karıştırma: ardışık sayılar (0,1,2…) benzer çıktı vermesin.
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** [0,1) aralığında deterministik değer. */
export function hash01(seed) {
  return hash32(seed) / 4294967296;
}

/** Parçanın kimlik metni: varlık kimliği > malzeme + konum. */
export function partSeed(part, index = 0) {
  if (part?.entityId) return `${part.entityId}:${index}`;
  const c = part?.c || [0, 0, 0];
  return `${part?.mat || 'x'}:${c[0].toFixed(2)}:${c[1].toFixed(2)}:${c[2].toFixed(2)}:${index}`;
}

export function isDecoratedPart(part) {
  return part?.entityType === 'furniture';
}

/**
 * Instance rengi çarpanı. Mimari için nötr (1,1,1).
 * Tonlanabilir parçalarda taban renk 0.90–1.07 arasında, hafif sıcak/soğuk
 * sapma (r/b ±0.02) ile çarpılır — kumaş/ahşap yığınları tek renk görünmez.
 */
export function tintFor(part, index = 0) {
  if (!isDecoratedPart(part)) return [1, 1, 1];
  const seed = partSeed(part, index);
  const base = TINT_RANGE[0] + hash01(`${seed}:v`) * (TINT_RANGE[1] - TINT_RANGE[0]);
  const warmth = (hash01(`${seed}:w`) - 0.5) * 0.04; // ±0.02
  return [base + warmth, base, base - warmth];
}

/** Küçük dekor parçalarında hafif ölçek sapması; büyük parçalar nötr kalır. */
export function scaleJitterFor(part, index = 0) {
  if (!isDecoratedPart(part)) return 1;
  const seed = partSeed(part, index);
  const size = part.kind === 'box' ? Math.max(...(part.s || [0, 0, 0])) : Math.max(part.r || 0, part.h || 0);
  if (!(size > 0) || size > 0.8) return 1; // büyük parçalar: derz açılmasın
  return SCALE_RANGE[0] + hash01(`${seed}:s`) * (SCALE_RANGE[1] - SCALE_RANGE[0]);
}

/** Testlerde ve debug HUD'da kullanılan özet. */
export function variationSummary(parts) {
  let tinted = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  parts.forEach((part, index) => {
    if (!isDecoratedPart(part)) return;
    const [r] = tintFor(part, index);
    tinted += 1;
    sum += r;
    min = Math.min(min, r);
    max = Math.max(max, r);
  });
  return {
    tinted,
    total: parts.length,
    mean: tinted ? sum / tinted : 1,
    min: tinted ? min : 1,
    max: tinted ? max : 1
  };
}
