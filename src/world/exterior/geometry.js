/**
 * DIŞ DÜNYA GEOMETRİSİ — saf fonksiyonlar (sahne/DOM yok).
 *
 * Site modeli (OSM’den üretilen, dünya koordinatında metre) → çizilebilir +
 * çarpışabilir + yürünebilir dış dünya. Aynı veriden:
 *   • yol şeritleri (asfalt + bordür + kaldırım),
 *   • bina prizmaları (ayak izi + kat yüksekliği + çatı),
 *   • çit/duvar segmentleri,
 *   • ağaç gövdeleri,
 *   • chunk (bölge) indeksi
 * üretilir. Renderer, fizik ve testler bu tek kaynağı kullanır.
 *
 * KURAL: Veri yoksa geometri de yok. `dataStatus: 'missing'` iken hiçbir bina
 * veya yol üretilmez (uydurma yasak).
 */

export const DEFAULT_OPTIONS = Object.freeze({
  chunkSize: 128, // m — bölgesel yükleme hücresi
  lodNear: 60, // m — ayrıntılı model
  lodMid: 180, // m — basitleştirilmiş model
  sidewalkWidth: 1.6,
  curbHeight: 0.12,
  wallThickness: 0.3,
  treeCollider: 0.6
});

// ---------------------------------------------------------------------------
// Temel geometri
// ---------------------------------------------------------------------------

export function polygonArea(polygon) {
  let sum = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const [x1, z1] = polygon[i];
    const [x2, z2] = polygon[(i + 1) % polygon.length];
    sum += x1 * z2 - x2 * z1;
  }
  return Math.abs(sum) / 2;
}

export function polygonBounds(polygon) {
  const xs = polygon.map((p) => p[0]);
  const zs = polygon.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function polylineLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return length;
}

function bboxOf(points) {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

/**
 * Merkez çizgiyi şeride çevirir: her segment için dik yönde ±yarım genişlik.
 * (Kesişimlerde miter yok; mahalle ölçeğinde kabul edilebilir ve deterministik.)
 */
export function ribbonFromCenterline(center, width) {
  const half = width / 2;
  const quads = [];
  for (let i = 1; i < center.length; i += 1) {
    const [x1, z1] = center[i - 1];
    const [x2, z2] = center[i];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const nx = (-dz / len) * half;
    const nz = (dx / len) * half;
    quads.push({
      length: len,
      center: [(x1 + x2) / 2, (z1 + z2) / 2],
      rotY: Math.atan2(dx, dz),
      corners: [
        [x1 + nx, z1 + nz],
        [x2 + nx, z2 + nz],
        [x2 - nx, z2 - nz],
        [x1 - nx, z1 - nz]
      ]
    });
  }
  return quads;
}

/** Kaldırım/bordür şeritleri: yol ekseninin iki yanına paralel kaydırılmış şerit. */
export function sideStrip(center, width, side, stripWidth) {
  const offset = width / 2 + stripWidth / 2;
  const points = [];
  for (let i = 0; i < center.length; i += 1) {
    const prev = center[Math.max(0, i - 1)];
    const next = center[Math.min(center.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * offset * side;
    const nz = (dx / len) * offset * side;
    points.push([center[i][0] + nx, center[i][1] + nz]);
  }
  return points;
}

// ---------------------------------------------------------------------------
// Bina
// ---------------------------------------------------------------------------

const ROOF_PITCH = 0.35; // eğimli çatı yüksekliği / yarım açıklık

export function buildBuilding(building, options = DEFAULT_OPTIONS) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const polygon = building.polygon;
  const bounds = polygonBounds(polygon);
  const area = polygonArea(polygon);
  const height = building.height;

  // Çatı: düz çatıda parapet, eğimlide mahya yüksekliği.
  const spanZ = bounds.maxZ - bounds.minZ;
  const roofHeight = building.roof === 'gabled' ? Math.min(2.4, spanZ * ROOF_PITCH) : 0;
  const parapet = building.roof === 'gabled' ? 0 : 0.35;

  // Çarpışma: ayak izi kutusu (poligon karmaşıksa dışbükey kutu; `approximate`).
  const collider = {
    minX: bounds.minX,
    maxX: bounds.maxX,
    minZ: bounds.minZ,
    maxZ: bounds.maxZ,
    minY: 0,
    maxY: height + roofHeight + parapet,
    tag: `building:${building.id}`
  };

  return {
    id: building.id,
    kind: building.kind,
    name: building.name,
    polygon,
    bounds,
    area: Number(area.toFixed(1)),
    height,
    roofHeight,
    parapet,
    roof: building.roof,
    levels: building.levels,
    provisional: Boolean(building.provisional),
    heightSource: building.heightSource,
    windows: estimateWindows(building, height, opts),
    colliders: [collider],
    lod: { near: opts.lodNear, mid: opts.lodMid },
    approximateFootprint: polygon.length !== 4
  };
}

/**
 * Cephe penceresi ızgarası (yalnızca görsel): kat × kolon.
 * Kolon sayısı cephe uzunluğundan türetilir; oran gerçek fotoğrafla
 * doğrulanana kadar `estimated: true`.
 */
function estimateWindows(building, height, opts) {
  const levels = Math.max(1, Math.round(height / 3.1));
  const span = Math.max(
    building.polygon[1] ? Math.hypot(building.polygon[1][0] - building.polygon[0][0], building.polygon[1][1] - building.polygon[0][1]) : 6,
    4
  );
  const columns = Math.max(1, Math.round(span / 3.4));
  return { levels, columns, estimated: true, note: opts.windowNote ?? 'cephe oranı fotoğrafla doğrulanmadı' };
}

// ---------------------------------------------------------------------------
// Çit / duvar
// ---------------------------------------------------------------------------

export function buildBarrier(barrier, options = DEFAULT_OPTIONS) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const segments = [];
  for (let i = 1; i < barrier.line.length; i += 1) {
    const [x1, z1] = barrier.line[i - 1];
    const [x2, z2] = barrier.line[i];
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (length < 0.2) continue;
    const thickness = barrier.kind === 'hedge' ? 0.9 : opts.wallThickness;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const rotY = Math.atan2(x2 - x1, z2 - z1);
    const halfLen = length / 2;
    const halfThick = thickness / 2;
    // Eksen hizalı kutu (döndürülmüş kesitler için dış sınır).
    const ex = Math.abs(Math.sin(rotY)) * halfLen + Math.abs(Math.cos(rotY)) * halfThick;
    const ez = Math.abs(Math.cos(rotY)) * halfLen + Math.abs(Math.sin(rotY)) * halfThick;
    segments.push({
      x: cx,
      z: cz,
      length,
      rotY,
      thickness,
      height: barrier.height ?? 1.8,
      collider: {
        minX: cx - ex,
        maxX: cx + ex,
        minZ: cz - ez,
        maxZ: cz + ez,
        minY: 0,
        maxY: barrier.height ?? 1.8,
        tag: `barrier:${barrier.id}`
      }
    });
  }
  return { id: barrier.id, kind: barrier.kind, height: barrier.height ?? 1.8, segments };
}

// ---------------------------------------------------------------------------
// Chunk (bölgesel yükleme)
// ---------------------------------------------------------------------------

export function chunkKey(ix, iz) {
  return `${ix}:${iz}`;
}

export function chunkIndexOf(x, z, chunkSize) {
  return { ix: Math.floor(x / chunkSize), iz: Math.floor(z / chunkSize) };
}

/**
 * Öğeleri bölgelere dağıtır. Her öğe, sınırları kesen bütün hücrelere yazılır
 * (bir bina iki bölgeye taşabilir; görünürlükte ikisi de yüklenmeli).
 */
export function buildChunks(entries, chunkSize) {
  const map = new Map();
  const add = (entry, bounds) => {
    const a = chunkIndexOf(bounds.minX, bounds.minZ, chunkSize);
    const b = chunkIndexOf(bounds.maxX, bounds.maxZ, chunkSize);
    for (let ix = a.ix; ix <= b.ix; ix += 1) {
      for (let iz = a.iz; iz <= b.iz; iz += 1) {
        const key = chunkKey(ix, iz);
        if (!map.has(key)) {
          map.set(key, {
            id: key,
            ix,
            iz,
            bounds: {
              minX: ix * chunkSize,
              maxX: (ix + 1) * chunkSize,
              minZ: iz * chunkSize,
              maxZ: (iz + 1) * chunkSize
            },
            counts: { buildings: 0, roads: 0, paths: 0, areas: 0, barriers: 0, trees: 0 },
            entries: []
          });
        }
        const chunk = map.get(key);
        const bucket = entry.category === 'building' ? 'buildings'
          : entry.category === 'road' ? 'roads'
            : entry.category === 'path' ? 'paths'
              : entry.category === 'area' ? 'areas'
                : entry.category === 'barrier' ? 'barriers'
                  : 'trees';
        chunk.counts[bucket] += 1;
        chunk.entries.push(entry.id);
      }
    }
  };
  for (const entry of entries) add(entry, entry.bounds);
  return [...map.values()].sort((p, q) => (p.iz - q.iz) || (p.ix - q.ix));
}

/** Oyuncunun çevresinde yüklenmesi gereken chunk’lar (LOD/streaming). */
export function visibleChunks(chunks, x, z, radius, chunkSize) {
  const out = [];
  for (const chunk of chunks) {
    const dx = Math.max(chunk.bounds.minX - x, 0, x - chunk.bounds.maxX);
    const dz = Math.max(chunk.bounds.minZ - z, 0, z - chunk.bounds.maxZ);
    if (Math.hypot(dx, dz) <= radius) out.push(chunk);
  }
  return out;
}

/** Mesafeye göre detay seviyesi. */
export function lodFor(distance, options = DEFAULT_OPTIONS) {
  if (distance <= options.lodNear) return 'near';
  if (distance <= options.lodMid) return 'mid';
  return 'far';
}
