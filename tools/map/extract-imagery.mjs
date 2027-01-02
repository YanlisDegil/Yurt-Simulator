#!/usr/bin/env node
/**
 * UYDU GÖRÜNTÜSÜNDEN AYAK İZİ ÇIKARMA (yarı otomatik)
 *
 * Kullanıcı bir uydu görüntüsü verdiğinde (Google Earth ekran görüntüsü vb.),
 * OSM verisi olmadan ilk blok planını üretmek için kullanılır. Görüntü
 * *doku olarak paketlenmez*; yalnızca **vektör ayak izi** türetilir.
 *
 * Yöntem:
 *   1. Görüntü PPM’e çevrilir (ImageMagick, `convert … ppm:-`).
 *   2. Çatı rengi maskesi: kırmızı-turuncu kiremit + gri/beton çatı ayrımı.
 *   3. Bağlı bileşen analizi (4-komşuluk, yinelemeli) → bina blobları.
 *   4. Her blob için: alan, ağırlık merkezi, ikinci momentlerden **yönlü
 *      dikdörtgen** (min alanlıya yakın), böylece caddeye göre yön korunur.
 *   5. Piksel → metre (ölçek çubuğu) → yerel dünya (UTM 36N çerçevesi).
 *
 * ⚠️ Bu çıktı **YAKLAŞIKTIR** (satellite-derived, OSM değil):
 *    `provisional: true`, `source: 'satellite-screenshot'`, `accuracyMeters`.
 *    Perspektif nedeniyle kadraj kenarlarında hata büyür (±20–40 m).
 *
 * Kullanım:
 *   node tools/map/extract-imagery.mjs <görüntü> --meters-per-pixel 1.1428 \
 *        --center-lat 38.3549361 --center-lon 34.0245278 [--write-site] [--out dosya]
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { SITE } from '../../src/data/site-context.js';
import { haversineMeters } from '../../src/data/geo.js';

/** Görüntü metrikleri için sabitler. */
export const ROOF_FILTER = Object.freeze({
  minAreaPx: 45, // ≈ 59 m² (küçük kulübe/garaj)
  maxAreaPx: 6000, // ≈ 7 800 m² (okul/kamu binaları)
  // Kiremit çatı: doygun kızıl-turuncu. Çıplak toprak daha soluk (r−g < 30),
  // asfalt/kaldırım grisi ise bu eşiğe hiç girmez → maskeye alınmaz.
  orange: { rMin: 118, rMinusG: 34, rMinusB: 55, gMinusB: -12 }
});

/** PPM (P6) okuyucu — bağımlılık yok. */
export function readPpm(buffer) {
  let index = 0;
  const tokens = [];
  while (tokens.length < 4 && index < buffer.length) {
    while (index < buffer.length && /\s/.test(String.fromCharCode(buffer[index]))) index += 1;
    let token = '';
    while (index < buffer.length && !/\s/.test(String.fromCharCode(buffer[index]))) {
      token += String.fromCharCode(buffer[index]);
      index += 1;
    }
    tokens.push(token);
  }
  index += 1; // tek boşluk
  const width = Number(tokens[1]);
  const height = Number(tokens[2]);
  return { width, height, data: buffer.subarray(index, index + width * height * 3) };
}

/** Görüntüden çatı maskesi. */
export function roofMask({ width, height, data }) {
  const mask = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < mask.length; i += 1, p += 3) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const o = ROOF_FILTER.orange;
    const isRoof = r > o.rMin && r - g > o.rMinusG && r - b > o.rMinusB && g - b > o.gMinusB;
    if (isRoof) mask[i] = 1;
  }
  return mask;
}

/**
 * YOL YÜZEYİ — asfalt/kaldırım grisi maskesi, 4 px hücreye indirgenir ve her
 * satırda yatay komşu hücreler tek şeride birleştirilir (RLE). Böylece on binlerce
 * piksel yerine birkaç bin dikdörtgen yüzey üretilir; hem plan çiziminde hem
 * yürünebilir zemin olarak kullanılır.
 *
 * ⚠️ Yaklaşıktır: gri beton alanlar (avlu, otopark) de yol sayılabilir.
 */
export function roadStrips({ width, height, data }, { cell = 4, metersPerPixel = 1, toWorld } = {}) {
  const cols = Math.floor(width / cell);
  const rows = Math.floor(height / cell);
  const gray = (r, g, b) => {
    const spread = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    return spread <= 20 && r >= 78 && r <= 200;
  };
  const grid = new Uint8Array(cols * rows);
  for (let ry = 0; ry < rows; ry += 1) {
    for (let rx = 0; rx < cols; rx += 1) {
      let hits = 0;
      let total = 0;
      for (let y = ry * cell; y < (ry + 1) * cell; y += 1) {
        for (let x = rx * cell; x < (rx + 1) * cell; x += 1) {
          const p = (y * width + x) * 3;
          total += 1;
          if (gray(data[p], data[p + 1], data[p + 2])) hits += 1;
        }
      }
      if (hits / total > 0.45) grid[ry * cols + rx] = 1;
    }
  }
  // Kenar boşluklarını kapat (3×3 genişletme): kesikli maske yolu tek parça
  // göstersin. Aşındırma denendi (closing) ama görüntü kenarında çerçeve
  // artefaktı ve daha parçalı sonuç verdi — tek genişletme daha okunur.
  const grown = new Uint8Array(grid.length);
  for (let ry = 0; ry < rows; ry += 1) {
    for (let rx = 0; rx < cols; rx += 1) {
      if (!grid[ry * cols + rx]) continue;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const ny = ry + dy;
          const nx = rx + dx;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          grown[ny * cols + nx] = 1;
        }
      }
    }
  }

  const strips = [];
  for (let ry = 0; ry < rows; ry += 1) {
    let start = -1;
    for (let rx = 0; rx <= cols; rx += 1) {
      const on = rx < cols && grown[ry * cols + rx] === 1;
      if (on && start < 0) start = rx;
      if (!on && start >= 0) {
        const px0 = start * cell;
        const px1 = rx * cell;
        const pz0 = ry * cell;
        const pz1 = (ry + 1) * cell;
        const a = toWorld(px0, pz0);
        const b = toWorld(px1, pz1);
        strips.push({
          kind: 'road',
          surface: 'asphalt',
          derivedFrom: 'imagery',
          provisional: true,
          polygon: [
            [a.x, a.z],
            [b.x, a.z],
            [b.x, b.z],
            [a.x, b.z]
          ]
        });
        start = -1;
      }
    }
  }
  void metersPerPixel;
  return strips;
}

/** Bağlı bileşenler (4-komşuluk, yinelemeli yığın). */
export function components(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  const blobs = [];
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;
    const pixels = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let sumX = 0;
    let sumZ = 0;
    while (stack.length) {
      const index = stack.pop();
      const x = index % width;
      const y = (index - x) / width;
      pixels.push(index);
      sumX += x;
      sumZ += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minZ) minZ = y;
      if (y > maxZ) maxZ = y;
      const neighbours = [index - 1, index + 1, index - width, index + width];
      for (const n of neighbours) {
        if (n < 0 || n >= mask.length || seen[n] || !mask[n]) continue;
        if (n === index - 1 && x === 0) continue;
        if (n === index + 1 && x === width - 1) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    blobs.push({
      area: pixels.length,
      minX,
      maxX,
      minZ,
      maxZ,
      cx: sumX / pixels.length,
      cz: sumZ / pixels.length
    });
  }
  return blobs;
}

/**
 * Blob → yönlü dikdörtgen (yaklaşık ayak izi).
 * Kovaryans matrisinin özvektörü uzun ekseni verir; caddeye göre yön korunur.
 */
export function orientedRect(blob, pixels, width) {
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  for (const index of pixels) {
    const x = index % width;
    const y = (index - x) / width;
    const dx = x - blob.cx;
    const dz = y - blob.cz;
    sxx += dx * dx;
    szz += dz * dz;
    sxz += dx * dz;
  }
  const n = pixels.length;
  sxx /= n;
  szz /= n;
  sxz /= n;
  const theta = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  let halfU = 0;
  let halfV = 0;
  for (const index of pixels) {
    const x = index % width;
    const y = (index - x) / width;
    const dx = x - blob.cx;
    const dz = y - blob.cz;
    halfU = Math.max(halfU, Math.abs(dx * cos + dz * sin));
    halfV = Math.max(halfV, Math.abs(-dx * sin + dz * cos));
  }
  return { cx: blob.cx, cz: blob.cz, halfU, halfV, theta, fill: blob.area / Math.max(1, 4 * halfU * halfV) };
}

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((SITE.origin.lat * Math.PI) / 180);

export function extract(sitePlan, options = {}) {
  const {
    imagePath,
    metersPerPixel,
    centerLat,
    centerLon,
    minAreaM2 = 40,
    maxAreaM2 = 9000,
    minSideMeters = 4.5,
    maxSideMeters = 70,
    minFill = 0.5
  } = options;

  const ppm = readPpm(execFileSync('convert', [imagePath, '-depth', '8', 'ppm:-'], { maxBuffer: 1 << 28 }));
  const { width, height } = ppm;
  const mask = roofMask(ppm);
  const blobs = components(mask, width, height);
  const mpp = metersPerPixel;

  // Görüntü merkezi → okul orijinli dünya koordinatı (yaklaşık georeferans).
  const centerEast = (centerLon - SITE.origin.lon) * KM_PER_DEG_LON * 1000;
  const centerNorth = (centerLat - SITE.origin.lat) * KM_PER_DEG_LAT * 1000;
  const toWorld = (px, py) => ({
    x: Number((centerEast + (px - width / 2) * mpp).toFixed(1)),
    z: Number((-centerNorth + (py - height / 2) * mpp).toFixed(1))
  });

  const buildings = [];
  let skipped = 0;
  for (const blob of blobs) {
    const areaM2 = blob.area * mpp * mpp;
    if (areaM2 < minAreaM2 || areaM2 > maxAreaM2) {
      skipped += 1;
      continue;
    }
    const pixels = [];
    // piksel listesini yeniden topla (bellek için yalnız bu blob)
    for (let index = 0; index < mask.length; index += 1) {
      if (!mask[index]) continue;
      const x = index % width;
      const y = (index - x) / width;
      if (x >= blob.minX && x <= blob.maxX && y >= blob.minZ && y <= blob.maxZ) pixels.push(index);
    }
    const rect = orientedRect(blob, pixels.filter((index) => {
      const x = index % width;
      const y = (index - x) / width;
      return Math.abs(x - blob.cx) + Math.abs(y - blob.cz) < 400;
    }), width);

    const wMeters = Math.max(2, rect.halfU * 2 * mpp);
    const dMeters = Math.max(2, rect.halfV * 2 * mpp);
    // Gürültü (çıplak toprak lekesi, yol şeridi) eleme: kısa kenar, uzun kenar
    // ve dikdörtgen doluluk oranı bina olmayan blobları ayırır.
    const minSideMeters = options.minSideMeters ?? 4.5;
    const maxSideMeters = options.maxSideMeters ?? 70;
    const minFill = options.minFill ?? 0.5;
    if (Math.min(wMeters, dMeters) < minSideMeters) { skipped += 1; continue; }
    if (Math.max(wMeters, dMeters) > maxSideMeters) { skipped += 1; continue; }
    if (rect.fill < minFill) { skipped += 1; continue; }
    // Dönme açısı: görüntü ekseni (x→doğu, y→güney) dünya ekseniyle aynı.
    const rotY = Math.round(rect.theta * 1000) / 1000;
    const world = toWorld(rect.cx, rect.cz);
    const corners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1]
    ].map(([su, sv]) => {
      const u = su * rect.halfU * mpp;
      const v = sv * rect.halfV * mpp;
      const dx = u * Math.cos(rect.theta) - v * Math.sin(rect.theta);
      const dz = u * Math.sin(rect.theta) + v * Math.cos(rect.theta);
      return [Number((world.x + dx).toFixed(1)), Number((world.z + dz).toFixed(1))];
    });

    const kind = wMeters * dMeters > 600 ? 'apartments' : wMeters * dMeters > 220 ? 'residential' : 'house';
    const levels = Math.max(2, Math.min(6, Math.round(Math.sqrt(areaM2) / 6) + 1));
    buildings.push({
      id: `img-${buildings.length + 1}`,
      osmType: 'imagery',
      osmId: null,
      name: null,
      kind,
      polygon: corners,
      height: Number((levels * 3.1).toFixed(1)),
      levels,
      heightSource: 'assumed',
      provisional: true,
      roof: 'gabled',
      tags: { source: 'satellite-screenshot' },
      metrics: {
        widthMeters: Number(wMeters.toFixed(1)),
        depthMeters: Number(dMeters.toFixed(1)),
        areaM2: Number(areaM2.toFixed(0)),
        fill: Number(rect.fill.toFixed(2)),
        rotRad: rotY
      }
    });
  }

  const meta = {
    site: SITE.id,
    source: 'satellite-screenshot (kullanıcı sağladı)',
    generatedAt: new Date().toISOString().slice(0, 10),
    license: {
      text: 'Görüntüden türetilmiş YAKLAŞIK vektör ayak izleri — OSM verisi DEĞİL',
      note: 'Görüntü doku olarak paketlenmez; yalnızca geometri.'
    },
    georeference: {
      centerLat,
      centerLon,
      metersPerPixel,
      pixels: { width, height },
      accuracyMeters: 30,
      note: 'Perspektif nedeniyle kadraj kenarlarında hata büyür (±30 m); okul kadrajın batı kenarında'
    },
    counts: {
      buildings: buildings.length,
      roads: 0,
      paths: 0,
      areas: 0,
      barriers: 0,
      gates: 0,
      trees: 0,
      pois: 0
    },
    skippedBlobs: skipped
  };

  const strips = options.roads === false
    ? []
    : roadStrips(ppm, { cell: options.roadCell ?? 4, metersPerPixel: mpp, toWorld });

  meta.counts.areas = strips.length;
  meta.counts.roadStrips = strips.length;
  meta.roadsNote = 'Yol yüzeyi gri maske + RLE şeritlerden türetildi (yaklaşık; kaldırım/avlu da yol sayılabilir)';

  void sitePlan;
  return {
    meta,
    buildings,
    roads: [],
    paths: [],
    areas: strips.map((strip, index) => ({ ...strip, id: `road-${index + 1}` })),
    barriers: [],
    gates: [],
    trees: [],
    pois: []
  };
}

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function main() {
  const imagePath = process.argv[2];
  if (!imagePath) {
    console.error('kullanım: node tools/map/extract-imagery.mjs <görüntü> --meters-per-pixel 1.1428 --center-lat .. --center-lon .. [--write-site]');
    process.exit(1);
  }
  const site = extract(imagePath, {
    imagePath,
    metersPerPixel: Number(arg('meters-per-pixel', 1.1428)),
    centerLat: Number(arg('center-lat', 38.3549361)),
    centerLon: Number(arg('center-lon', 34.0245278)),
    minAreaM2: Number(arg('min-area', 40)),
    maxAreaM2: Number(arg('max-area', 9000)),
    minSideMeters: Number(arg('min-side', 4.5)),
    maxSideMeters: Number(arg('max-side', 70)),
    minFill: Number(arg('min-fill', 0.5)),
    roads: !process.argv.includes('--no-roads')
  });

  const out = resolve(arg('out', 'data/imagery/neighborhood.site.json'));
  mkdirSync(resolve('data/imagery'), { recursive: true });
  writeFileSync(out, JSON.stringify(site, null, 1));
  console.log(`yazıldı ${out}`);
  console.log(`bina ${site.meta.counts.buildings} · atlanan blob ${site.meta.skippedBlobs} · ${site.meta.georeference.pixels.width}×${site.meta.georeference.pixels.height} px @ ${site.meta.georeference.metersPerPixel} m/px`);
  const centers = site.buildings.map((b) => b.metrics.areaM2);
  const avg = centers.reduce((a, b) => a + b, 0) / Math.max(1, centers.length);
  console.log(`ortalama ayak izi ${avg.toFixed(0)} m² · alan ${(centers.reduce((a, b) => a + b, 0) / 1e4).toFixed(2)} ha`);

  // Okul kadrajda mı? (okul orijini = 0,0)
  const nearest = site.buildings
    .map((b) => {
      const [x, z] = b.polygon[0];
      return { id: b.id, d: Math.hypot(x, z) };
    })
    .sort((p, q) => p.d - q.d)[0];
  console.log(`okul noktasına en yakın bina ${nearest?.id} · ${nearest?.d.toFixed(0)} m`);
  console.log(`jeodezik kontrol: merkez ↔ okul ${haversineMeters({ lat: site.meta.georeference.centerLat, lon: site.meta.georeference.centerLon }, SITE.origin).toFixed(0)} m`);

  if (process.argv.includes('--write-site')) {
    const target = resolve('src/data/site.generated.js');
    writeFileSync(target, `/**
 * OTOMATİK ÜRETİLDİ — \`tools/map/extract-imagery.mjs\`
 * Kaynak: kullanıcı sağladığı uydu görüntüsü (vektör ayak izi türetimi).
 * ⚠️ YAKLAŞIK veri — OSM değil. Her bina \`provisional: true\`.
 * Görüntü doku olarak paketlenmedi; yalnızca geometri.
 */

export const SITE_DATA = ${JSON.stringify(site)};

export default SITE_DATA;
`);
    console.log(`yazıldı ${target}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
