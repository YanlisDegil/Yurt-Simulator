#!/usr/bin/env node
/**
 * KANIT GÖRSELİ — çıkarılan ayak izleri kaynak görüntünün üzerine çizilir.
 * Görüntü oyuna girmez; yalnızca çıkarımın doğruluğunu gözle kontrol etmek için.
 *
 *   node tools/preview/render-imagery-overlay.mjs <görüntü> data/imagery/neighborhood.site.json çıktı.png
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { encodePng } from '../assets/png.mjs';
import { readPpm } from '../map/extract-imagery.mjs';
import { SITE } from '../../src/data/site-context.js';

const KM_LAT = 110.574;
const KM_LON = 111.32 * Math.cos((SITE.origin.lat * Math.PI) / 180);

const [imagePath, sitePath, outPath = 'docs/onizleme/uydu-iz-dogrulama.png'] = process.argv.slice(2);
const site = JSON.parse(readFileSync(sitePath, 'utf8'));
const ppm = readPpm(execFileSync('convert', [imagePath, '-depth', '8', 'ppm:-'], { maxBuffer: 1 << 28 }));
const { width, height, data } = ppm;
const rgba = new Uint8ClampedArray(width * height * 4);
for (let i = 0, p = 0; i < width * height; i += 1, p += 3) {
  rgba[i * 4] = data[p];
  rgba[i * 4 + 1] = data[p + 1];
  rgba[i * 4 + 2] = data[p + 2];
  rgba[i * 4 + 3] = 255;
}

const { metersPerPixel: mpp, centerLat, centerLon } = site.meta.georeference;
const centerEast = (centerLon - SITE.origin.lon) * KM_LON * 1000;
const centerNorth = (centerLat - SITE.origin.lat) * KM_LAT * 1000;
const toPx = (x, z) => [(x - centerEast) / mpp + width / 2, (-z - centerNorth) / -mpp + height / 2];
// z ekseni güney: py = (z - centerSouth)/mpp + height/2, centerSouth = -centerNorth
const toPx2 = (x, z) => [(x - centerEast) / mpp + width / 2, (z + centerNorth) / mpp + height / 2];
void toPx;

function dot(px, py, color) {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = Math.round(px) + dx;
      const y = Math.round(py) + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const i = (y * width + x) * 4;
      rgba[i] = color[0]; rgba[i + 1] = color[1]; rgba[i + 2] = color[2];
    }
  }
}
function edge(x0, y0, x1, y1, color) {
  const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  for (let s = 0; s <= steps; s += 1) {
    dot(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, color);
  }
}

for (const b of site.buildings) {
  const pts = b.polygon.map(([x, z]) => toPx2(x, z));
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    edge(x0, y0, x1, y1, [0, 255, 90]);
  }
}

// okul noktası
const [sx, sy] = toPx2(0, 0);
for (let r = 6; r <= 22; r += 1) {
  edge(sx - r, sy, sx - r + 1, sy, [255, 40, 40]);
  edge(sx + r, sy, sx + r + 1, sy, [255, 40, 40]);
  edge(sx, sy - r, sx, sy - r + 1, [255, 40, 40]);
  edge(sx, sy + r, sx, sy + r + 1, [255, 40, 40]);
}

writeFileSync(outPath, encodePng(width, height, rgba));
console.log(`yazıldı ${outPath} · ${site.buildings.length} ayak izi · okul noktası (${sx.toFixed(0)}, ${sy.toFixed(0)}) px`);
