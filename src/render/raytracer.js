/**
 * IŞIN İZLEME ÇEKİRDEĞİ — BVH + gölgeleme sorgusu (saf JS, DOM/GPU yok).
 *
 * Neden var: mobil WebGL2'de gerçek zamanlı path tracing mümkün değil. Bu turda
 * ışın izleme **iki yerde** kullanılıyor:
 *   1. `src/render/ao-bake.js` — açılışta bir kez ortam örtülmesi (AO) fırınlanır,
 *      sonuç instance renklerine çarpılır (oyun içi, kalıcı).
 *   2. `tools/preview/render-rt.mjs` — çevrimdışı yol izleyici (kanıt görüntüleri).
 *
 * Sözleşme: tüm fonksiyonlar deterministiktir (rastgelelik yok; yönler altın açı
 * dizisiyle üretilir) ve Node'da test edilir (`tests/unit/raytracer.test.mjs`).
 *
 * Veri düzeni (hız için düz diziler):
 *   positions: Float32Array(9·n) — üçgen başına a,b,c
 *   colors:    Float32Array(3·n) — çevrimdışı yol izleyici için doğrusal albedo
 */

const EPS = 1e-6;

/**
 * Eksen hizalı kutu → 12 üçgen (dış normal yönü önemsiz: yalnız örtme testi).
 * `box.owner` verilirse her üçgen için sahiplik kimliği yazılır; AO fırınlarken
 * parçanın **kendi** üçgenlerini atlamak (kendini örtmesin) için gerekir.
 */
export function boxTriangles(box, out = { positions: [], colors: [] }) {
  const minX = box.min ? box.min[0] : box.x - box.size[0] / 2;
  const maxX = box.max ? box.max[0] : box.x + box.size[0] / 2;
  const minY = box.min ? box.min[1] : box.y - box.size[1] / 2;
  const maxY = box.max ? box.max[1] : box.y + box.size[1] / 2;
  const minZ = box.min ? box.min[2] : box.z - box.size[2] / 2;
  const maxZ = box.max ? box.max[2] : box.z + box.size[2] / 2;
  const v = [
    [minX, minY, minZ], [maxX, minY, minZ], [maxX, maxY, minZ], [minX, maxY, minZ],
    [minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]
  ];
  // 6 yüz × 2 üçgen
  const faces = [
    [0, 1, 2], [0, 2, 3], // -Z
    [4, 6, 5], [4, 7, 6], // +Z
    [0, 4, 5], [0, 5, 1], // -Y
    [3, 2, 6], [3, 6, 7], // +Y
    [0, 3, 7], [0, 7, 4], // -X
    [1, 5, 6], [1, 6, 2] // +X
  ];
  const color = box.color || [0.8, 0.8, 0.8];
  const owner = box.owner ?? -1;
  const hasOwners = Array.isArray(out.owners);
  for (const [a, b, c] of faces) {
    for (const idx of [a, b, c]) out.positions.push(v[idx][0], v[idx][1], v[idx][2]);
    out.colors.push(color[0], color[1], color[2]);
    if (hasOwners) out.owners.push(owner);
  }
  return out;
}

/** Kutuları (ve isteğe bağlı dönüşü) tek üçgen havuzuna çevirir. */
export function buildTriangleSoup(boxes, { owners = false } = {}) {
  const acc = owners ? { positions: [], colors: [], owners: [] } : { positions: [], colors: [] };
  for (const box of boxes) boxTriangles(box, acc);
  return {
    positions: new Float32Array(acc.positions),
    colors: new Float32Array(acc.colors),
    owners: owners ? new Int32Array(acc.owners) : null,
    count: acc.colors.length / 3
  };
}

function triangleBounds(tri, out) {
  const p = tri;
  out[0] = Math.min(p[0], p[3], p[6]);
  out[1] = Math.min(p[1], p[4], p[7]);
  out[2] = Math.min(p[2], p[5], p[8]);
  out[3] = Math.max(p[0], p[3], p[6]);
  out[4] = Math.max(p[1], p[4], p[7]);
  out[5] = Math.max(p[2], p[5], p[8]);
  return out;
}

/**
 * Medyan bölmeli BVH. `triangles.positions` düz dizi (9 float/üçgen).
 * @returns {{nodes: Array, order: Int32Array, positions: Float32Array, count: number}}
 */
export function buildBvh(triangles, { leafSize = 6 } = {}) {
  const { positions, colors, owners } = triangles;
  const count = Math.floor(positions.length / 9);
  const order = new Int32Array(count);
  const centroids = new Float32Array(count * 3);
  const bounds = new Float32Array(count * 6);
  const tmp = new Float32Array(6);
  for (let i = 0; i < count; i += 1) {
    order[i] = i;
    const off = i * 9;
    triangleBounds(positions.subarray(off, off + 9), tmp);
    bounds.set(tmp, i * 6);
    centroids[i * 3] = (tmp[0] + tmp[3]) / 2;
    centroids[i * 3 + 1] = (tmp[1] + tmp[4]) / 2;
    centroids[i * 3 + 2] = (tmp[2] + tmp[5]) / 2;
  }
  const nodes = [];

  function build(start, end) {
    const node = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity, start, count: end - start, left: -1, right: -1 };
    for (let i = start; i < end; i += 1) {
      const t = order[i] * 6;
      node.minX = Math.min(node.minX, bounds[t]);
      node.minY = Math.min(node.minY, bounds[t + 1]);
      node.minZ = Math.min(node.minZ, bounds[t + 2]);
      node.maxX = Math.max(node.maxX, bounds[t + 3]);
      node.maxY = Math.max(node.maxY, bounds[t + 4]);
      node.maxZ = Math.max(node.maxZ, bounds[t + 5]);
    }
    const index = nodes.length;
    nodes.push(node);
    if (end - start <= leafSize) return index;

    // En uzun eksende medyan bölme
    const extentX = node.maxX - node.minX;
    const extentY = node.maxY - node.minY;
    const extentZ = node.maxZ - node.minZ;
    const axis = extentX >= extentY && extentX >= extentZ ? 0 : extentY >= extentZ ? 1 : 2;
    if (Math.max(extentX, extentY, extentZ) < EPS) return index;

    const slice = Array.from(order.subarray(start, end));
    slice.sort((a, b) => centroids[a * 3 + axis] - centroids[b * 3 + axis]);
    order.set(slice, start);
    const mid = start + (slice.length >> 1);
    if (mid === start || mid === end) return index;
    nodes[index].left = build(start, mid);
    nodes[index].right = build(mid, end);
    nodes[index].count = 0;
    return index;
  }

  if (count > 0) build(0, count);
  return { nodes, order, positions, colors, owners: owners || null, count };
}

/** Işın–AABB (slab) testi; kutu içinde başlayan ışın da geçer. */
function hitBox(node, ox, oy, oz, idx, idy, idz, tMax) {
  let t0 = (node.minX - ox) * idx;
  let t1 = (node.maxX - ox) * idx;
  let tmin = Math.min(t0, t1);
  let tmax = Math.max(t0, t1);
  t0 = (node.minY - oy) * idy;
  t1 = (node.maxY - oy) * idy;
  tmin = Math.max(tmin, Math.min(t0, t1));
  tmax = Math.min(tmax, Math.max(t0, t1));
  t0 = (node.minZ - oz) * idz;
  t1 = (node.maxZ - oz) * idz;
  tmin = Math.max(tmin, Math.min(t0, t1));
  tmax = Math.min(tmax, Math.max(t0, t1));
  return tmax >= Math.max(tmin, 0) && tmin <= tMax;
}

/** Möller–Trumbore; kesişim varsa t döner (yoksa -1). */
function hitTriangle(positions, tri, ox, oy, oz, dx, dy, dz) {
  const o = tri * 9;
  const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
  const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
  const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-9) return -1;
  const inv = 1 / det;
  const tx = ox - ax, ty = oy - ay, tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t > EPS ? t : -1;
}

/**
 * `origin`dan `dir` yönünde `maxDistance` içinde herhangi bir yüzey var mı?
 * Gölge/AO sorgusu yalnız "var/yok" bilgisi ister → ilk isabette döner.
 */
export function occluded(bvh, origin, dir, maxDistance = Infinity, skipOwner = -1) {
  const { nodes, order, positions, owners } = bvh;
  if (!nodes.length) return false;
  const ox = origin[0], oy = origin[1], oz = origin[2];
  const dx = dir[0], dy = dir[1], dz = dir[2];
  const idx = Math.abs(dx) > EPS ? 1 / dx : 1 / EPS;
  const idy = Math.abs(dy) > EPS ? 1 / dy : 1 / EPS;
  const idz = Math.abs(dz) > EPS ? 1 / dz : 1 / EPS;
  const stack = [0];
  while (stack.length) {
    const nodeIndex = stack.pop();
    const node = nodes[nodeIndex];
    if (!hitBox(node, ox, oy, oz, idx, idy, idz, maxDistance)) continue;
    if (node.left < 0 && node.right < 0) {
      for (let i = node.start; i < node.start + node.count; i += 1) {
        const tri = order[i];
        if (skipOwner >= 0 && owners && owners[tri] === skipOwner) continue;
        const t = hitTriangle(positions, tri, ox, oy, oz, dx, dy, dz);
        if (t > EPS && t < maxDistance) return true;
      }
      continue;
    }
    if (node.left >= 0) stack.push(node.left);
    if (node.right >= 0) stack.push(node.right);
  }
  return false;
}

/**
 * Yol izleyici için en yakın isabet (mesafe + yüzey normali + renk).
 * @returns {null | {t:number, normal:[number,number,number], color:[number,number,number]}}
 */
export function traceClosest(bvh, origin, dir, maxDistance = Infinity) {
  const { nodes, order, positions, colors } = bvh;
  if (!nodes.length) return null;
  const ox = origin[0], oy = origin[1], oz = origin[2];
  const dx = dir[0], dy = dir[1], dz = dir[2];
  const idx = Math.abs(dx) > EPS ? 1 / dx : 1 / EPS;
  const idy = Math.abs(dy) > EPS ? 1 / dy : 1 / EPS;
  const idz = Math.abs(dz) > EPS ? 1 / dz : 1 / EPS;
  let best = null;
  let bestT = maxDistance;
  const stack = [0];
  while (stack.length) {
    const nodeIndex = stack.pop();
    const node = nodes[nodeIndex];
    if (!hitBox(node, ox, oy, oz, idx, idy, idz, bestT)) continue;
    if (node.left < 0 && node.right < 0) {
      for (let i = node.start; i < node.start + node.count; i += 1) {
        const tri = order[i];
        const t = hitTriangle(positions, tri, ox, oy, oz, dx, dy, dz);
        if (t > EPS && t < bestT) {
          bestT = t;
          const o = tri * 9;
          const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
          const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
          const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];
          const e1 = [bx - ax, by - ay, bz - az];
          const e2 = [cx - ax, cy - ay, cz - az];
          const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const len = Math.hypot(n[0], n[1], n[2]) || 1;
          best = {
            t,
            normal: [n[0] / len, n[1] / len, n[2] / len],
            color: colors ? [colors[tri * 3], colors[tri * 3 + 1], colors[tri * 3 + 2]] : [0.8, 0.8, 0.8]
          };
        }
      }
      continue;
    }
    if (node.left >= 0) stack.push(node.left);
    if (node.right >= 0) stack.push(node.right);
  }
  return best;
}

/** Kozmetik dağılım: i. yön (altın açı küresi) — deterministik AO örnekleri. */
export function goldenDirection(i, count) {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const phi = i * 2.399963229728653;
  return [Math.cos(phi) * r, y, Math.sin(phi) * r];
}

/** Yarıküre örnekleri (normal çevresinde) — kosinüs ağırlıklı AO için. */
export function hemisphereDirection(i, count, normal) {
  const d = goldenDirection(i, count);
  // Yönü normalin etrafına taşı (ortonormal taban).
  const [nx, ny, nz] = normal;
  const t0 = Math.abs(nx) < 0.9 ? [0, nz, -ny] : [-nz, 0, nx];
  const tl = Math.hypot(t0[0], t0[1], t0[2]) || 1;
  const t = [t0[0] / tl, t0[1] / tl, t0[2] / tl];
  const b = [ny * t[2] - nz * t[1], nz * t[0] - nx * t[2], nx * t[1] - ny * t[0]];
  const z = Math.abs(d[1]);
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  const phi = Math.atan2(d[2], d[0]);
  const cx = Math.cos(phi) * r;
  const cy = Math.sin(phi) * r;
  return [
    t[0] * cx + b[0] * cy + nx * z,
    t[1] * cx + b[1] * cy + ny * z,
    t[2] * cx + b[2] * cy + nz * z
  ];
}
