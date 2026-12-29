/**
 * Saf matematik yardımcıları — DOM ve Three.js bağımlılığı yoktur.
 * Bu dosya tarayıcıda ve Node testlerinde aynı şekilde çalışır.
 */

export const EPSILON = 1e-6;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function inverseLerp(a, b, v) {
  if (Math.abs(b - a) < EPSILON) return 0;
  return clamp((v - a) / (b - a), 0, 1);
}

export function round(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function nearlyEqual(a, b, tolerance = 1e-4) {
  return Math.abs(a - b) <= tolerance;
}

export function approach(current, target, maxDelta) {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

/** Y ekseni etrafında dönüşte yaw açısını -PI..PI aralığına indirger. */
export function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** 0..1 aralığına normalize edilmiş sürükleme vektörü. */
export function normalize2(x, y) {
  const length = Math.hypot(x, y);
  if (length < EPSILON) return { x: 0, y: 0, length: 0 };
  return { x: x / length, y: y / length, length };
}

/** Noktadan eksen hizalı dikdörtgene en yakın nokta ve kare uzaklık. */
export function pointRectDistanceSq(px, pz, minX, minZ, maxX, maxZ) {
  const nx = clamp(px, minX, maxX);
  const nz = clamp(pz, minZ, maxZ);
  const dx = px - nx;
  const dz = pz - nz;
  return dx * dx + dz * dz;
}

export function pointInRect(px, pz, minX, minZ, maxX, maxZ, inset = 0) {
  return (
    px >= minX + inset &&
    px <= maxX - inset &&
    pz >= minZ + inset &&
    pz <= maxZ - inset
  );
}

export function rectsOverlap(a, b, tolerance = 0) {
  return (
    a.minX < b.maxX - tolerance &&
    a.maxX > b.minX + tolerance &&
    a.minZ < b.maxZ - tolerance &&
    a.maxZ > b.minZ + tolerance
  );
}

export function rectArea(rect) {
  return Math.max(0, rect.maxX - rect.minX) * Math.max(0, rect.maxZ - rect.minZ);
}

export function rectFromBounds(minX, minZ, maxX, maxZ) {
  return { minX, minZ, maxX, maxZ };
}

export function rectContainsPoint(rect, x, z, inset = 0) {
  return pointInRect(x, z, rect.minX, rect.minZ, rect.maxX, rect.maxZ, inset);
}

export function rectContainsRect(outer, inner, tolerance = 1e-4) {
  return (
    inner.minX >= outer.minX - tolerance &&
    inner.minZ >= outer.minZ - tolerance &&
    inner.maxX <= outer.maxX + tolerance &&
    inner.maxZ <= outer.maxZ + tolerance
  );
}

/** Nokta ile doğru parçası arasındaki kare uzaklık (XZ düzleminde). */
export function pointSegmentDistanceSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lengthSq = vx * vx + vz * vz;
  let t = 0;
  if (lengthSq > EPSILON) {
    t = clamp(((px - ax) * vx + (pz - az) * vz) / lengthSq, 0, 1);
  }
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

/** XZ düzleminde doğru parçası ile AABB kesişimi (Liang–Barsky). */
export function segmentIntersectsRect(ax, az, bx, bz, rect, padding = 0) {
  const minX = rect.minX - padding;
  const maxX = rect.maxX + padding;
  const minZ = rect.minZ - padding;
  const maxZ = rect.maxZ + padding;
  const dx = bx - ax;
  const dz = bz - az;

  let t0 = 0;
  let t1 = 1;
  const clip = (p, q) => {
    if (Math.abs(p) < EPSILON) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (!clip(-dx, ax - minX)) return false;
  if (!clip(dx, maxX - ax)) return false;
  if (!clip(-dz, az - minZ)) return false;
  if (!clip(dz, maxZ - az)) return false;
  return t1 >= t0;
}

/** İki eksen hizalı dikdörtgenin XZ kesişimi (yoksa null). */
export function intersectRects(a, b) {
  const minX = Math.max(a.minX, b.minX);
  const minZ = Math.max(a.minZ, b.minZ);
  const maxX = Math.min(a.maxX, b.maxX);
  const maxZ = Math.min(a.maxZ, b.maxZ);
  if (maxX - minX <= EPSILON || maxZ - minZ <= EPSILON) return null;
  return { minX, minZ, maxX, maxZ };
}

/**
 * Bir dikdörtgenden delik dikdörtgenleri çıkarır.
 * Sonuç, birbiriyle çakışmayan dikdörtgen parçalarından oluşur.
 */
export function subtractRects(outer, holes) {
  let pieces = [outer];
  for (const hole of holes) {
    const next = [];
    for (const piece of pieces) {
      const overlap = intersectRects(piece, hole);
      if (!overlap) {
        next.push(piece);
        continue;
      }
      // sol
      if (overlap.minX > piece.minX + EPSILON) {
        next.push({ minX: piece.minX, minZ: piece.minZ, maxX: overlap.minX, maxZ: piece.maxZ });
      }
      // sağ
      if (overlap.maxX < piece.maxX - EPSILON) {
        next.push({ minX: overlap.maxX, minZ: piece.minZ, maxX: piece.maxX, maxZ: piece.maxZ });
      }
      // üst (kuzey) parça: deliğin X aralığında
      if (overlap.minZ > piece.minZ + EPSILON) {
        next.push({ minX: overlap.minX, minZ: piece.minZ, maxX: overlap.maxX, maxZ: overlap.minZ });
      }
      // alt (güney) parça
      if (overlap.maxZ < piece.maxZ - EPSILON) {
        next.push({ minX: overlap.minX, minZ: overlap.maxZ, maxX: overlap.maxX, maxZ: piece.maxZ });
      }
    }
    pieces = next;
  }
  return pieces.filter((piece) => rectArea(piece) > 1e-5);
}

/** Deterministik, tekrar üretilebilir sözde rastgele sayı üreteci. */
export function seededRandom(seed = 1) {
  let state = seed >>> 0 || 1;
  return function random() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function formatNumber(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}
