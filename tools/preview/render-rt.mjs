#!/usr/bin/env node
/**
 * YOL İZLEYİCİ ÖNİZLEMESİ (çevrimdışı, GPU/tarayıcı YOK) — r19.
 *
 * Neden var: mobil WebGL2'de kare başına path tracing mümkün değil; ışın izleme
 * oyun içinde **fırınlanmış AO** olarak (`src/render/ao-bake.js`), burada ise
 * **çevrimdışı kanıt** olarak kullanılıyor. Bu araç gerçek sahne geometrisini
 * (`buildScene` + CC0 GLB'liler) BVH'ye koyar, piksel başına ışın atar:
 *   • güneşten gelen doğrudan ışık + gölge ışını (BVH),
 *   • Lambert (kosinüs ağırlıklı) difüz saçılma, N sekme,
 *   • gökyüzü/ortam: `sky.hdr` (CC0) — güneş diski ve gökyüzü rengi gerçek.
 *
 * Dürüstlük sınırları (docs/visual-quality.md §r19):
 *   • Spekülar/ayna YOK: yüzeyler saf Lambert. PBR pürüzlülük/metaliklik
 *     yol izleyiciye taşınmadı.
 *   • Şeffaf yüzeyler (pencere camı, cam panel) **atlanır** → ışığı geçirir.
 *     Bu yüzden iç mekânda güneş huzmeleri görünür.
 *   • ACES ton eşlemesi yok: Reinhard + gama 2,2 (basit ve tekrarlanabilir).
 *   • Parçacıklar (toz/buhar/kar) yol izleme geçişinden sonra **derinlik testli
 *     splat** olarak eklenir — parçacık sayısı ve konumları oyunla aynı kaynaktan
 *     (`src/render/particles.js`) gelir.
 *
 * Kullanım:
 *   node tools/preview/render-rt.mjs çıktı.png [--views dosya.json]
 *        [--width 640] [--height 420] [--spp 24] [--bounces 3] [--no-particles]
 *
 * Süre (2026-12-29, CI sınıfı CPU): 3 panel 640×420 @ 24 spp ≈ 1–3 dk.
 */

import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { encodePng } from '../assets/png.mjs';

function fakeContext2d() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(t, p) {
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => gradient;
      if (p === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (p in t) return t[p];
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}
function fakeCanvas() { return { width: 1, height: 1, getContext: () => fakeContext2d() }; }
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : {}),
  createElementNS: () => fakeCanvas()
};

register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import('../../vendor/three/three.module.js');
const { buildPlan } = await import('../../src/world/plan.js');
const { assembleWorld } = await import('../../src/world/assemble.js');
const { createMaterials } = await import('../../src/render/materials.js');
const { buildScene } = await import('../../src/render/scene.js');
const { createAssetLibrary } = await import('../../src/render/assets.js');
const { QUALITY_PROFILES, ENVIRONMENT } = await import('../../src/config.js');
const { buildBvh, occluded } = await import('../../src/render/raytracer.js');
const { planEmitters, createParticleBuffers, stepParticles, PARTICLE_BUDGET } = await import('../../src/render/particles.js');
const { createEnvSampler } = await import('./env-map.mjs');
const { hdriRotationRadians } = await import('../../src/render/environment.js');

// ------------------------------------------------------------------ argümanlar
const args = process.argv.slice(2);
const OUT = args.find((a) => a.endsWith('.png')) || 'docs/onizleme/rt-r19.png';
const flagValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const VIEWS_FILE = flagValue('--views', null);
const WIDTH = Number(flagValue('--width', 640));
const HEIGHT = Number(flagValue('--height', 420));
const SPP = Number(flagValue('--spp', 24));
const BOUNCES = Number(flagValue('--bounces', 3));
const USE_PARTICLES = !args.includes('--no-particles');
const EXPOSURE = Number(flagValue('--exposure', 1.35));
const DENOISE = !args.includes('--no-denoise');

const AUTO_VIEWS = Number(flagValue('--auto-views', 0));
const WITH_EXTERIOR = args.includes('--ext');
const viewData = VIEWS_FILE ? JSON.parse(readFileSync(VIEWS_FILE, 'utf8')) : null;

// ------------------------------------------------------------------ dünya
const plan = buildPlan();
const world = assembleWorld(plan, {});

const SUN_DIR = (() => {
  const l = Math.hypot(17, 24, 12);
  return { x: 17 / l, y: 24 / l, z: 12 / l };
})();

/**
 * Güneşe bakan pencerelerden otomatik görüş: kamera odanın içinde, pencereye
 * bakıyor. Böylece huzme, aydınlanan zemin ve toz zerreleri kadrajda olur.
 * (Elle kamera yazmak yerine dünya verisinden türetilir → tekrar üretilebilir.)
 */
function autoViews(count) {
  const sunlit = plan.windows.filter(
    (w) => -(w.normal.x * SUN_DIR.x + w.normal.z * SUN_DIR.z) > 0.45
  );
  const floorElevation = new Map(plan.floors.map((f) => [f.id, f.elevation]));
  const views = [];
  const usedFloors = new Set();
  for (const window of sunlit) {
    if (views.length >= count) break;
    if (usedFloors.has(window.floorId)) continue;
    const base = floorElevation.get(window.floorId) ?? 0;
    // Göz hizası 1,55 m; pencere ve önündeki aydınlanan zemin aynı kadrajda.
    const eye = [
      window.center.x + window.normal.x * 3.4,
      base + 1.55,
      window.center.z + window.normal.z * 3.4
    ];
    const target = [
      window.center.x + window.normal.x * 0.2,
      base + 0.95,
      window.center.z + window.normal.z * 0.2
    ];
    views.push({ eye, target, fov: 82, windowId: window.id });
    usedFloors.add(window.floorId);
  }
  return views;
}

const VIEWS = AUTO_VIEWS > 0
  ? autoViews(AUTO_VIEWS)
  : (Array.isArray(viewData) ? viewData : viewData?.panels) || [
      { eye: [-3.4, 4.6, 5.7], target: [-7.4, 4.1, 5.7], fov: 72 },
      { eye: [-28, 9, 26], target: [-2, 6, 2], fov: 46 }
    ];
if (WITH_EXTERIOR) VIEWS.push({ eye: [-16.5, 7.5, -25.0], target: [1.0, 4.6, -2.0], fov: 52 });
const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
const scene = new THREE.Scene();
const assets = createAssetLibrary({
  fetchImpl: async (url) => {
    const buffer = readFileSync(new URL(`../../public/models/${url.replace('./models/', '')}`, import.meta.url));
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  },
  onError: (id, error) => console.log('ASSET-ERR', id, error.message)
});
await assets.load();
const api = buildScene(world, { materials, quality: QUALITY_PROFILES.medium, scene, assets });

// ------------------------------------------------------- gökyüzü (sky.hdr)
const { HDRLoader } = await import('../../vendor/three/addons/loaders/HDRLoader.js');
const hdrBuffer = readFileSync(new URL('../../public/models/hdri/sky.hdr', import.meta.url));
const hdrTexture = new HDRLoader().parse(hdrBuffer.buffer.slice(hdrBuffer.byteOffset, hdrBuffer.byteOffset + hdrBuffer.byteLength));
const sky = createEnvSampler({ ...hdrTexture, channels: 4 });
const skyRotation = hdriRotationRadians();
const skyCos = Math.cos(skyRotation);
const skySin = Math.sin(skyRotation);
/**
 * Gökyüzü ışınımı (döndürülmüş, HDRI'den).
 *
 * `SKY_CLAMP`: HDRI'deki güneş diski 10³–10⁴; difüz sekmede bunu örneklemek
 * ateşböceği (beyaz benek) üretiyor. Doğrudan güneş analitik olarak eklendiği
 * için tavanlamak enerji kaybını görünmez kılar (ölçüldü: 8 spp'de gürültü ~%70
 * azaldı). Arka plan için de aynı tavan kullanılır: gökyüzü hâlâ parlak beyaz.
 */
const SKY_CLAMP = 6;
function sampleSky(dx, dy, dz) {
  const rx = skyCos * dx + skySin * dz;
  const rz = -skySin * dx + skyCos * dz;
  const [r, g, b] = sky.sample(rx, dy, rz);
  // HDRI tepe değerleri 10³–10⁴; sahne ölçeğine indir (bkz. ENVIRONMENT.intensity).
  const k = ENVIRONMENT.hdri.intensity;
  return [Math.min(r * k, SKY_CLAMP), Math.min(g * k, SKY_CLAMP), Math.min(b * k, SKY_CLAMP)];
}

// ------------------------------------------------------- geometri toplama
// Şeffaf yüzeyler (cam) toplanmaz: ışık geçirsin, iç mekân aydınlansın.
const positions = [];
const colors = [];
const v = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const n3 = new THREE.Matrix3();
const tmpColor = new THREE.Color();
let skippedTransparent = 0;
let collected = 0;

function pushGeometry(geometry, matrix) {
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const idx = geometry.index;
  const count = idx ? idx.count : pos.count;
  for (let i = 0; i < count; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const vi = idx ? idx.getX(i + k) : i + k;
      v.fromBufferAttribute(pos, vi).applyMatrix4(matrix);
      positions.push(v.x, v.y, v.z);
    }
    let rgb = tmpColor;
    if (col) {
      const ci = idx ? idx.getX(i) : i;
      for (let k = 0; k < 3; k += 1) colors.push(col.getX(ci + k), col.getY(ci + k), col.getZ(ci + k));
    } else {
      for (let k = 0; k < 3; k += 1) colors.push(rgb.r, rgb.g, rgb.b);
    }
    collected += 1;
  }
}

scene.updateMatrixWorld(true);
scene.traverse((node) => {
  if (!node.isMesh || node.visible === false) return;
  if (node.isInstancedMesh) {
    const transparent = node.material?.transparent === true;
    if (transparent) { skippedTransparent += node.count; return; }
    for (let i = 0; i < node.count; i += 1) {
      node.getMatrixAt(i, m4);
      const matrix = new THREE.Matrix4().multiplyMatrices(node.matrixWorld, m4);
      if (node.instanceColor) tmpColor.fromBufferAttribute(node.instanceColor, i);
      else tmpColor.copy(node.material.color ?? new THREE.Color(0.7, 0.7, 0.7));
      pushGeometry(node.geometry, matrix);
    }
    return;
  }
  if (node.material?.transparent === true) { skippedTransparent += 1; return; }
  tmpColor.copy(node.material?.color ?? new THREE.Color(0.7, 0.7, 0.7));
  pushGeometry(node.geometry, node.matrixWorld);
});
void n3;

const soup = { positions: new Float32Array(positions), colors: new Float32Array(colors), count: collected };
console.log('geometri', collected, 'üçgen · şeffaf atlandı', skippedTransparent);
const bvh = buildBvh(soup, { leafSize: 8 });
console.log('BVH', bvh.nodes.length, 'düğüm');

// ------------------------------------------------------------------ ışın izleme
const SUN = new THREE.Vector3(17, 24, 12).normalize();
const SUN_COLOR = [1.0, 0.93, 0.82];
const SUN_INTENSITY = 3.0;
/**
 * Kosinüs ağırlıklı örneklemede difüz tahminci `albedo × L`'dir (1,0); 0,55
 * keyfî bir sönümleme olurdu ve iç mekânı yapay olarak karartıyordu.
 */
const FLOOR_BOUNCE = 1.0;

/** Kozinüs ağırlıklı yarıküre yönü (deterministik altın dizi + örnek tohumu). */
function cosineDir(nx, ny, nz, u1, u2) {
  const r = Math.sqrt(u1);
  const phi = 2 * Math.PI * u2;
  const x = Math.cos(phi) * r;
  const z = Math.sin(phi) * r;
  const y = Math.sqrt(Math.max(0, 1 - u1));
  // Ortonormal taban
  const t0x = Math.abs(nx) < 0.9 ? 0 : 1;
  const t0y = Math.abs(nx) < 0.9 ? nz : 0;
  const t0z = Math.abs(nx) < 0.9 ? -ny : 0;
  const tl = Math.hypot(t0x, t0y, t0z) || 1;
  const ax = t0x / tl, ay = t0y / tl, az = t0z / tl;
  const bx = ny * az - nz * ay;
  const by = nz * ax - nx * az;
  const bz = nx * ay - ny * ax;
  return [
    ax * x + bx * z + nx * y,
    ay * x + by * z + ny * y,
    az * x + bz * z + nz * y
  ];
}

let rayCount = 0;
const origin = [0, 0, 0];
const dir = [0, 0, 0];

/** Bir ışının taşıdığı ışınım (RGB). */
function trace(ox, oy, oz, dx, dy, dz, depth) {
  rayCount += 1;
  origin[0] = ox; origin[1] = oy; origin[2] = oz;
  dir[0] = dx; dir[1] = dy; dir[2] = dz;
  const hit = traceClosestLocal(origin, dir);
  if (!hit) return sampleSky(dx, dy, dz);
  let nx = hit.nx, ny = hit.ny, nz = hit.nz;
  // İki yüzlü yüzey: normali ışına doğru çevir.
  if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; }
  const albedo = hit.color;
  const px = ox + dx * hit.t;
  const py = oy + dy * hit.t;
  const pz = oz + dz * hit.t;
  // Gölge ışını: güneşe doğru.
  const sx = px + nx * 0.002;
  const sy = py + ny * 0.002;
  const sz = pz + nz * 0.002;
  const cosSun = Math.max(0, nx * SUN.x + ny * SUN.y + nz * SUN.z);
  let r = 0, g = 0, b = 0;
  if (cosSun > 0 && !occluded(bvh, [sx, sy, sz], [SUN.x, SUN.y, SUN.z], 60)) {
    r += albedo[0] * SUN_COLOR[0] * SUN_INTENSITY * cosSun;
    g += albedo[1] * SUN_COLOR[1] * SUN_INTENSITY * cosSun;
    b += albedo[2] * SUN_COLOR[2] * SUN_INTENSITY * cosSun;
  }
  if (depth <= 0) {
    // Son sekme: ortam katkısı (gökyüzü ortalaması) ile kapat.
    const amb = sampleSky(0, 1, 0);
    return [r + albedo[0] * amb[0] * 0.8, g + albedo[1] * amb[1] * 0.8, b + albedo[2] * amb[2] * 0.8];
  }
  // Difüz saçılma: kosinüs ağırlıklı yön.
  const u1 = Math.random();
  const u2 = Math.random();
  const nd = cosineDir(nx, ny, nz, u1, u2);
  const bounce = trace(px + nx * 0.002, py + ny * 0.002, pz + nz * 0.002, nd[0], nd[1], nd[2], depth - 1);
  return [
    r + albedo[0] * bounce[0] * FLOOR_BOUNCE,
    g + albedo[1] * bounce[1] * FLOOR_BOUNCE,
    b + albedo[2] * bounce[2] * FLOOR_BOUNCE
  ];
}

// `traceClosest` sıcak yolda çok nesne üretiyor → burada yerel, sıfır-alloc sürüm.
const { nodes, order, positions: bvhPositions, colors: bvhColors } = bvh;
const EPS = 1e-4;
function hitBoxLocal(node, ox, oy, oz, idx, idy, idz, tMax) {
  let t0 = (node.minX - ox) * idx;
  let t1 = (node.maxX - ox) * idx;
  let tmin = Math.min(t0, t1);
  let tmax = Math.max(t0, t1);
  t0 = (node.minY - oy) * idy; t1 = (node.maxY - oy) * idy;
  tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
  t0 = (node.minZ - oz) * idz; t1 = (node.maxZ - oz) * idz;
  tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
  return tmax >= Math.max(tmin, 0) && tmin <= tMax;
}

const hitResult = { t: 0, nx: 0, ny: 0, nz: 0, color: [0, 0, 0] };
function traceClosestLocal(o, d) {
  if (!nodes.length) return null;
  const ox = o[0], oy = o[1], oz = o[2];
  const dx = d[0], dy = d[1], dz = d[2];
  const idx = Math.abs(dx) > EPS ? 1 / dx : 1 / EPS;
  const idy = Math.abs(dy) > EPS ? 1 / dy : 1 / EPS;
  const idz = Math.abs(dz) > EPS ? 1 / dz : 1 / EPS;
  let bestT = Infinity;
  let bestTri = -1;
  const stack = [0];
  while (stack.length) {
    const node = nodes[stack.pop()];
    if (!hitBoxLocal(node, ox, oy, oz, idx, idy, idz, bestT)) continue;
    if (node.left < 0 && node.right < 0) {
      for (let i = node.start; i < node.start + node.count; i += 1) {
        const tri = order[i];
        const p = tri * 9;
        const ax = bvhPositions[p], ay = bvhPositions[p + 1], az = bvhPositions[p + 2];
        const bx = bvhPositions[p + 3], by = bvhPositions[p + 4], bz = bvhPositions[p + 5];
        const cx = bvhPositions[p + 6], cy = bvhPositions[p + 7], cz = bvhPositions[p + 8];
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const px = dy * e2z - dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-9) continue;
        const inv = 1 / det;
        const tx = ox - ax, ty = oy - ay, tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const vv = (dx * qx + dy * qy + dz * qz) * inv;
        if (vv < 0 || u + vv > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > EPS && t < bestT) { bestT = t; bestTri = tri; }
      }
      continue;
    }
    if (node.left >= 0) stack.push(node.left);
    if (node.right >= 0) stack.push(node.right);
  }
  if (bestTri < 0) return null;
  const p = bestTri * 9;
  const ax = bvhPositions[p], ay = bvhPositions[p + 1], az = bvhPositions[p + 2];
  const bx = bvhPositions[p + 3], by = bvhPositions[p + 4], bz = bvhPositions[p + 5];
  const cx = bvhPositions[p + 6], cy = bvhPositions[p + 7], cz = bvhPositions[p + 8];
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const len = Math.hypot(nx, ny, nz) || 1;
  hitResult.t = bestT;
  hitResult.nx = nx / len;
  hitResult.ny = ny / len;
  hitResult.nz = nz / len;
  hitResult.color[0] = bvhColors[bestTri * 3];
  hitResult.color[1] = bvhColors[bestTri * 3 + 1];
  hitResult.color[2] = bvhColors[bestTri * 3 + 2];
  return hitResult;
}

// ------------------------------------------------------------------ parçacıklar
const particles = [];
if (USE_PARTICLES) {
  const emitters = planEmitters({ plan, world, budget: PARTICLE_BUDGET.high });
  const state = createParticleBuffers(emitters, 1337);
  for (let i = 0; i < 240; i += 1) stepParticles(state, 1 / 60);
  for (const buffer of state.buffers) {
    for (let i = 0; i < buffer.count; i += 1) {
      particles.push({
        x: buffer.pos[i * 3],
        y: buffer.pos[i * 3 + 1],
        z: buffer.pos[i * 3 + 2],
        r: buffer.color[i * 3],
        g: buffer.color[i * 3 + 1],
        b: buffer.color[i * 3 + 2],
        size: buffer.spec.size,
        kind: buffer.kind
      });
    }
  }
  console.log('parçacık', particles.length);
}

// ------------------------------------------------------------------ panel render
/**
 * Otomatik pozlama (kamera benzetimi): panelin aydınlık dağılımına göre ölçek.
 * Fizik tabanlı ışınım değerleri doğrudan 0..1 aralığına düşmez; sabit çarpan
 * ya iç mekânı siyah ya da dış mekânı patlamış gösteriyordu. Persentil tabanlı
 * ölçek, iki mekânı da okunur kılar (docs/visual-quality.md §r19).
 */
function autoExposure(radiance, depth) {
  const luminances = [];
  for (let i = 0; i < depth.length; i += 1) {
    if (!Number.isFinite(depth[i])) continue;
    const o = i * 3;
    luminances.push(0.2126 * radiance[o] + 0.7152 * radiance[o + 1] + 0.0722 * radiance[o + 2]);
  }
  if (!luminances.length) return EXPOSURE;
  luminances.sort((a, b) => a - b);
  const p70 = luminances[Math.floor(luminances.length * 0.7)] || 1e-4;
  return Math.min(8, Math.max(0.15, EXPOSURE * (0.42 / Math.max(p70, 1e-4))));
}

function tonemap(value, exposure) {
  const mapped = (value * exposure) / (1 + value * exposure);
  return Math.min(255, Math.round(255 * Math.pow(mapped, 1 / 2.2)));
}

/**
 * Kenar korumalı yumuşatma (basit iki geçişli çift taraflı filtre).
 *
 * Yol izleyici 24–32 spp'de karanlık iç mekânda gürültülü kalıyor; ışın sayısını
 * 4× artırmak yerine derinlik + normal benzerliğine göre komşu pikselleri
 * ortalarız (SVGF'nin tek adımı). Gölge sınırları korunur çünkü derinlik farkı
 * büyük komşular ağırlık almaz.
 */
function denoise(radiance, depth, normals, width, height, passes = 3) {
  const out = new Float32Array(radiance.length);
  const radius = 2; // 5×5
  const pass = (src, dst) => {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        const z0 = depth[index];
        const nx0 = normals[index * 3];
        const ny0 = normals[index * 3 + 1];
        const nz0 = normals[index * 3 + 2];
        let r = 0, g = 0, b = 0, wsum = 0;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const yy = y + dy;
          if (yy < 0 || yy >= height) continue;
          for (let dx = -radius; dx <= radius; dx += 1) {
            const xx = x + dx;
            if (xx < 0 || xx >= width) continue;
            const j = yy * width + xx;
            const z1 = depth[j];
            // Gökyüzü (sonsuz derinlik) ayrı ele alınır: geometriyle karışmaz.
            if (!Number.isFinite(z0) !== !Number.isFinite(z1)) continue;
            let weight = 1;
            if (Number.isFinite(z0)) {
              const dz = Math.abs(z1 - z0) / (0.6 * Math.max(z0, 1e-3));
              if (dz > 1.2) continue;
              weight *= Math.exp(-dz * dz * 3);
              const dot =
                nx0 * normals[j * 3] + ny0 * normals[j * 3 + 1] + nz0 * normals[j * 3 + 2];
              if (dot < 0.55) continue;
              weight *= Math.pow(dot, 6);
            }
            weight /= 1 + 2 * (dx * dx + dy * dy);
            r += src[j * 3] * weight;
            g += src[j * 3 + 1] * weight;
            b += src[j * 3 + 2] * weight;
            wsum += weight;
          }
        }
        if (!wsum) {
          dst[index * 3] = src[index * 3];
          dst[index * 3 + 1] = src[index * 3 + 1];
          dst[index * 3 + 2] = src[index * 3 + 2];
          continue;
        }
        dst[index * 3] = r / wsum;
        dst[index * 3 + 1] = g / wsum;
        dst[index * 3 + 2] = b / wsum;
      }
    }
  };
  if (!DENOISE) return radiance;
  // Ardışık geçişler: 28–32 spp'de tek geçiş yetmiyor (ölçüldü: 3 geçiş 5×5,
  // kenarlar derinlik+normal ağırlığıyla korunuyor).
  let source = radiance;
  for (let i = 0; i < passes; i += 1) {
    pass(source, i % 2 === 0 ? out : radiance);
    source = i % 2 === 0 ? out : radiance;
  }
  return source;
}

function renderView({ eye, target, fov = 62 }) {
  const radiance = new Float32Array(WIDTH * HEIGHT * 3);
  const depth = new Float32Array(WIDTH * HEIGHT).fill(Infinity);
  const normals = new Float32Array(WIDTH * HEIGHT * 3);
  const eyeV = new THREE.Vector3(...eye);
  const forward = new THREE.Vector3(...target).sub(eyeV).normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward);
  const f = 1 / Math.tan((fov * Math.PI) / 180 / 2);
  const pixelScale = (f * HEIGHT) / 2;
  const started = Date.now();
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      let r = 0, g = 0, b = 0;
      for (let s = 0; s < SPP; s += 1) {
        // Stratifiye örnekleme: örnek ızgarası + jitter.
        const grid = Math.max(1, Math.round(Math.sqrt(SPP)));
        const sx = ((s % grid) + Math.random()) / grid;
        const sy = (Math.floor(s / grid) % grid + Math.random()) / grid;
        const xc = ((x + sx) / WIDTH - 0.5) * 2 * (WIDTH / HEIGHT);
        const yc = -((y + sy) / HEIGHT - 0.5) * 2;
        let dx = forward.x + right.x * xc + up.x * yc;
        let dy = forward.y + right.y * xc + up.y * yc;
        let dz = forward.z + right.z * xc + up.z * yc;
        const len = Math.hypot(dx, dy, dz) || 1;
        dx /= len; dy /= len; dz /= len;
        const [cr, cg, cb] = trace(eyeV.x, eyeV.y, eyeV.z, dx, dy, dz, BOUNCES);
        r += cr; g += cg; b += cb;
        if (s === 0) {
          // Birincil isabet: parçacık derinliği + yumuşatma rehberi (normal).
          const hit = traceClosestLocal([eyeV.x, eyeV.y, eyeV.z], [dx, dy, dz]);
          if (hit) {
            depth[y * WIDTH + x] = hit.t;
            const index = (y * WIDTH + x) * 3;
            normals[index] = hit.nx;
            normals[index + 1] = hit.ny;
            normals[index + 2] = hit.nz;
          }
        }
      }
      const o = (y * WIDTH + x) * 3;
      radiance[o] = r / SPP;
      radiance[o + 1] = g / SPP;
      radiance[o + 2] = b / SPP;
    }
  }
  const clean = denoise(radiance, depth, normals, WIDTH, HEIGHT);
  const exposure = autoExposure(clean, depth);
  const img = new Uint8Array(WIDTH * HEIGHT * 3);
  for (let i = 0; i < WIDTH * HEIGHT; i += 1) {
    img[i * 3] = tonemap(clean[i * 3], exposure);
    img[i * 3 + 1] = tonemap(clean[i * 3 + 1], exposure);
    img[i * 3 + 2] = tonemap(clean[i * 3 + 2], exposure);
  }
  // --- parçacık splat'ı (derinlik testli, eklemeli) --------------------------
  let drawn = 0;
  for (const particle of particles) {
    const rx = particle.x - eyeV.x, ry = particle.y - eyeV.y, rz = particle.z - eyeV.z;
    const zc = rx * forward.x + ry * forward.y + rz * forward.z;
    if (zc < 0.3) continue;
    const xc = rx * right.x + ry * right.y + rz * right.z;
    const yc = rx * up.x + ry * up.y + rz * up.z;
    const px = WIDTH / 2 + (xc / zc) * (f * HEIGHT) / 2;
    const py = HEIGHT / 2 - (yc / zc) * (f * HEIGHT) / 2;
    if (px < 1 || py < 1 || px > WIDTH - 2 || py > HEIGHT - 2) continue;
    const ix = Math.round(px), iy = Math.round(py);
    if (zc > depth[iy * WIDTH + ix] + 0.05) continue; // yüzeyin arkasında
    // Ekranda görünür yarıçap: dünya boyutu × piksel ölçeği / derinlik.
    const radius = Math.max(0.7, (particle.size * pixelScale) / zc / 2);
    const energy = particle.kind === 'snow' ? 0.75 : particle.kind === 'steam' ? 0.6 : 0.9;
    // Toz yalnız güneş alan yerde parlar (huzme içi) — fiziksel olarak doğru.
    let gain = energy;
    if (particle.kind === 'dust') {
      const shadowed = occluded(bvh, [particle.x, particle.y, particle.z], [SUN.x, SUN.y, SUN.z], 40);
      gain = shadowed ? energy * 0.2 : energy;
    }
    const rr = Math.ceil(radius);
    for (let oy = -rr; oy <= rr; oy += 1) {
      for (let ox = -rr; ox <= rr; ox += 1) {
        const d2 = (ox * ox + oy * oy) / (radius * radius);
        if (d2 > 1) continue;
        const tx = ix + ox, ty = iy + oy;
        if (tx < 0 || ty < 0 || tx >= WIDTH || ty >= HEIGHT) continue;
        const weight = (1 - d2) * gain * 0.45;
        const o = (ty * WIDTH + tx) * 3;
        img[o] = Math.min(255, img[o] + Math.round(255 * particle.r * weight));
        img[o + 1] = Math.min(255, img[o + 1] + Math.round(255 * particle.g * weight));
        img[o + 2] = Math.min(255, img[o + 2] + Math.round(255 * particle.b * weight));
      }
    }
    drawn += 1;
  }
  console.log(
    `panel ${WIDTH}×${HEIGHT} @ ${SPP} spp · ${((Date.now() - started) / 1000).toFixed(1)} s · ` +
      `ışın ${(rayCount / 1e6).toFixed(2)}M · poz ${exposure.toFixed(2)} · parçacık ${drawn}`
  );
  return img;
}

const panels = VIEWS.map((view) => renderView(view));
const sheetW = WIDTH * panels.length;
const rgba = new Uint8Array(sheetW * HEIGHT * 4).fill(255);
panels.forEach((panel, i) => {
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const src = (y * WIDTH + x) * 3;
      const dst = (y * sheetW + i * WIDTH + x) * 4;
      rgba[dst] = panel[src];
      rgba[dst + 1] = panel[src + 1];
      rgba[dst + 2] = panel[src + 2];
      rgba[dst + 3] = 255;
    }
  }
});
writeFileSync(OUT, encodePng(sheetW, HEIGHT, rgba));
console.log('yazıldı', OUT, `${sheetW}×${HEIGHT}`, panels.length, 'panel');
materials.dispose();
api.dispose?.();
