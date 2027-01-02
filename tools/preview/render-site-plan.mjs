#!/usr/bin/env node
/**
 * DIŞ DÜNYA PLAN ÇİZİMİ — site verisinden üstten blok planı (yazılımsal rasterizer).
 *
 * Girdi : `src/data/site.generated.js` (OSM’den üretilmiş) VEYA verilen bir
 *         site modeli (test fikstürü). Dosya boşsa (OSM indirilemedi) hiçbir
 *         geometri çizilmez; yalnızca “VERİ YOK” levhası üretilir.
 *
 * Çıktı : PNG — yollar (asfalt + kaldırım), yaya yolları, binalar (tür + yükseklik),
 *         alanlar, çitler, kapılar, ağaçlar, ölçek çubuğu, kuzey oku, atıf.
 *
 * Kullanım:
 *   node tools/preview/render-site-plan.mjs                          # site.generated.js
 *   node tools/preview/render-site-plan.mjs --fixture out.png        # ÖRNEK VERİ
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { encodePng } from '../assets/png.mjs';
import { drawText } from './bitmap-font.mjs';
import { SITE } from '../../src/data/site-context.js';
import { SITE_DATA } from '../../src/data/site.generated.js';
import { buildExteriorWorld } from '../../src/world/exterior/index.js';
import { ingestOverpass } from '../map/ingest-osm.mjs';

const FIXTURE_FILE = 'data/osm/SAMPLE-fixture-r800.json';

function loadSite() {
  const args = process.argv.slice(2);
  const siteIndex = args.indexOf('--site');
  if (siteIndex >= 0) {
    // Hazır site modeli (ör. uydu görüntüsünden çıkarılmış komşuluk).
    const site = JSON.parse(readFileSync(resolve(args[siteIndex + 1]), 'utf8'));
    return { site, fixture: false, imagery: /satellite/.test(site?.meta?.source || '') };
  }
  const fixtureIndex = args.indexOf('--fixture');
  if (fixtureIndex >= 0) {
    const raw = JSON.parse(readFileSync(resolve(FIXTURE_FILE), 'utf8'));
    return { site: ingestOverpass(raw), fixture: true };
  }
  return { site: SITE_DATA, fixture: false };
}

// Bayrak değerlerini atlayarak ilk serbest argümanı çıktı yolu say.
const argv = process.argv.slice(2);
const VALUE_FLAGS = new Set(['--site', '--fixture']);
const positional = [];
for (let i = 0; i < argv.length; i += 1) {
  if (VALUE_FLAGS.has(argv[i])) { i += 1; continue; }
  if (argv[i].startsWith('--')) continue;
  positional.push(argv[i]);
}
const OUT = positional[0] || 'docs/onizleme/site-plani.png';

const { site, fixture, imagery } = loadSite();
const world = buildExteriorWorld(site);

/* ------------------------------------------------------------------ tuval */
const WIDTH = 1400;
const HEIGHT = 1000;
const MARGIN = 70;
const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
for (let i = 0; i < pixels.length; i += 4) {
  pixels[i] = 240; pixels[i + 1] = 238; pixels[i + 2] = 232; pixels[i + 3] = 255;
}
function put(x, y, r, g, b, a = 1) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= WIDTH || py >= HEIGHT) return;
  const i = (py * WIDTH + px) * 4;
  pixels[i] = pixels[i] * (1 - a) + r * a;
  pixels[i + 1] = pixels[i + 1] * (1 - a) + g * a;
  pixels[i + 2] = pixels[i + 2] * (1 - a) + b * a;
  pixels[i + 3] = 255;
}
const rect = (x0, y0, x1, y1, c, a = 1) => {
  for (let y = Math.round(y0); y < Math.round(y1); y += 1) {
    for (let x = Math.round(x0); x < Math.round(x1); x += 1) put(x, y, c[0], c[1], c[2], a);
  }
};
const text = (str, x, y, c, scale = 2) => drawText(rect, str, x, y, c, scale);
const hline = (x0, x1, y, c, t = 1) => rect(x0, y, x1, y + t, c);
const vline = (x, y0, y1, c, t = 1) => rect(x, y0, x + t, y1, c);

function segment(x0, y0, x1, y1, color, thickness = 2) {
  const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    rect(x - thickness / 2, y - thickness / 2, x + thickness / 2, y + thickness / 2, color);
  }
}

/* --------------------------------------------------------------- projeksiyon */
const all = [
  ...world.buildings.map((b) => b.bounds),
  ...world.roads.map((r) => r.bounds),
  ...world.paths.map((p) => p.bounds),
  ...world.areas.map((a) => a.bounds)
];
const box = all.length
  ? {
      minX: Math.min(...all.map((b) => b.minX)) - 40,
      maxX: Math.max(...all.map((b) => b.maxX)) + 40,
      minZ: Math.min(...all.map((b) => b.minZ)) - 40,
      maxZ: Math.max(...all.map((b) => b.maxZ)) + 40
    }
  : { minX: -200, maxX: 200, minZ: -200, maxZ: 200 };

const drawW = WIDTH - MARGIN * 2;
const drawH = HEIGHT - MARGIN * 2 - 90;
const scale = Math.min(drawW / (box.maxX - box.minX), drawH / (box.maxZ - box.minZ));
const toX = (x) => MARGIN + (x - box.minX) * scale;
const toY = (z) => MARGIN + 80 + (z - box.minZ) * scale;

/* ----------------------------------------------------------------- çizim */
const COLORS = {
  asphalt: [92, 94, 98],
  curb: [206, 202, 194],
  sidewalk: [178, 174, 166],
  path: [196, 178, 150],
  grass: [150, 190, 132],
  pitch: [126, 168, 196],
  park: [166, 200, 146],
  road: [176, 176, 174],
  forest: [110, 156, 110],
  water: [120, 160, 200],
  wall: [86, 80, 74],
  tree: [92, 138, 88],
  gate: [214, 160, 70]
};

for (const area of world.areas) {
  const color = COLORS[area.kind] || COLORS.grass;
  rect(toX(area.bounds.minX), toY(area.bounds.minZ), toX(area.bounds.maxX), toY(area.bounds.maxZ), color, 0.85);
}

for (const road of world.roads) {
  if (road.sidewalk) {
    for (const strip of [road.sidewalk.left, road.sidewalk.right]) {
      for (let i = 1; i < strip.length; i += 1) {
        segment(toX(strip[i - 1][0]), toY(strip[i - 1][1]), toX(strip[i][0]), toY(strip[i][1]), COLORS.sidewalk, Math.max(2, 1.6 * scale * 0.9));
      }
    }
  }
  for (let i = 1; i < road.center.length; i += 1) {
    segment(toX(road.center[i - 1][0]), toY(road.center[i - 1][1]), toX(road.center[i][0]), toY(road.center[i][1]), COLORS.asphalt, Math.max(2, road.width * scale));
  }
}

for (const path of world.paths) {
  for (let i = 1; i < path.center.length; i += 1) {
    segment(toX(path.center[i - 1][0]), toY(path.center[i - 1][1]), toX(path.center[i][0]), toY(path.center[i][1]), COLORS.path, Math.max(2, path.width * scale));
  }
}

for (const barrier of world.barriers) {
  for (const s of barrier.segments) {
    const x0 = toX(s.collider.minX);
    const x1 = toX(s.collider.maxX);
    const y0 = toY(s.collider.minZ);
    const y1 = toY(s.collider.maxZ);
    rect(x0, y0, Math.max(x1, x0 + 2), Math.max(y1, y0 + 2), COLORS.wall);
  }
}

const BUILDING_COLORS = {
  school: [226, 176, 92],
  dormitory: [176, 196, 214],
  apartments: [196, 178, 206],
  house: [206, 190, 170],
  retail: [230, 160, 140],
  mosque: [168, 200, 190],
  industrial: [180, 180, 180],
  shed: [190, 186, 176],
  public: [190, 204, 226],
  unclassified: [188, 186, 180]
};

for (const b of world.buildings) {
  const color = BUILDING_COLORS[b.kind] || BUILDING_COLORS.unclassified;
  const shade = Math.max(0.55, Math.min(1, 1.15 - b.height / 40));
  const tinted = color.map((c) => Math.round(c * shade));
  rect(toX(b.bounds.minX), toY(b.bounds.minZ), toX(b.bounds.maxX), toY(b.bounds.maxZ), tinted);
  // çatı çizgisi
  rect(toX(b.bounds.minX) + 1, toY(b.bounds.minZ) + 1, toX(b.bounds.maxX) - 1, toY(b.bounds.maxZ) - 1, [255, 255, 255], 0.12);
  // Görüntüden çıkarılan veride yüzlerce bina var → etiket yerine yükseklik
  // sınıfına göre kenar tonu kullanılır (okunabilirlik).
  const widthM = b.bounds.maxX - b.bounds.minX;
  if (imagery) {
    if (b.height >= 15) rect(toX(b.bounds.minX), toY(b.bounds.minZ), toX(b.bounds.maxX), toY(b.bounds.maxZ), [90, 70, 120], 0.25);
  } else if (widthM > 12) {
    text(`${b.height}M${b.provisional ? '*' : ''}`, toX(b.bounds.minX) + 3, toY(b.bounds.minZ) + 3, [40, 38, 36], 1);
  }
}

for (const tree of world.trees) {
  const x = toX(tree.x);
  const y = toY(tree.z);
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      if (dx * dx + dy * dy <= 9) put(x + dx, y + dy, COLORS.tree[0], COLORS.tree[1], COLORS.tree[2]);
    }
  }
}

for (const gate of world.gates) {
  const x = toX(gate.x);
  const y = toY(gate.z);
  rect(x - 4, y - 4, x + 4, y + 4, COLORS.gate);
}

for (const poi of world.pois) {
  const x = toX(poi.x);
  const y = toY(poi.z);
  rect(x - 2, y - 2, x + 2, y + 2, [180, 60, 60]);
  if (poi.name) text(poi.name.slice(0, 18), x + 5, y - 3, [50, 40, 40], 1);
}

/* --------------------------------------------------------------- başlık/bilgi */
text('DIS DUNYA SITE PLANI', MARGIN, 24, [32, 30, 28], 3);
const subtitle = fixture
  ? 'ORNEK VERI - GERCEK DEGIL (test fiksturu)'
  : imagery
    ? 'UYDU GORUNTUSUNDEN TURETILDI - YAKLASIK - OSM DEGIL'
    : `OSM: ${world.status === 'ready' ? 'veri var' : 'VERI YOK'}`;
text(subtitle, MARGIN, 58, fixture ? [168, 60, 40] : imagery ? [150, 90, 30] : [90, 86, 80], 2);

if (world.status !== 'ready') {
  text('HARITA VERISI INDIRILEMEDI - GEOMETRI URETILMEDI', MARGIN, HEIGHT / 2 - 20, [150, 60, 40], 3);
  text('node tools/map/fetch-overpass.mjs 800', MARGIN, HEIGHT / 2 + 20, [90, 86, 80], 2);
}

// ölçek çubuğu (50 m)
const barMeters = 50;
const barPx = barMeters * scale;
hline(MARGIN, MARGIN + barPx, HEIGHT - 60, [60, 58, 54], 4);
vline(MARGIN, HEIGHT - 66, HEIGHT - 54, [60, 58, 54], 3);
vline(MARGIN + barPx, HEIGHT - 66, HEIGHT - 54, [60, 58, 54], 3);
text('50 M', MARGIN + 6, HEIGHT - 50, [70, 66, 60], 1);

// kuzey oku
const nx = WIDTH - MARGIN - 20;
hline(nx - 8, nx + 8, HEIGHT - 70, [70, 66, 60], 2);
segment(nx, HEIGHT - 90, nx, HEIGHT - 60, [70, 66, 60], 2);
text('K', nx - 3, HEIGHT - 46, [70, 66, 60], 1);

// atıf — kaynağa göre (OSM verisi ile uydu türetimi karıştırılmaz)
const attribution = imagery
  ? 'UYDU GORUNTUSUNDEN TURETILMIS YAKLASIK AYAK IZLERI - OSM VERISI DEGIL'
  : SITE.attribution.text.replace('©', '');
text(attribution, MARGIN, HEIGHT - 26, imagery ? [150, 90, 30] : [110, 106, 100], 1);

// özet
const summary = world.status === 'ready'
  ? `BINA ${world.counts.buildings} - YOL ${world.totals.roadMeters}M - AGAС ${world.counts.trees} - CIT ${world.counts.barriers}`
  : 'BINA 0 - YOL 0M';
text(summary.replace('GAС', 'GAC'), WIDTH - MARGIN - summary.length * 6, HEIGHT - 26, [110, 106, 100], 1);

writeFileSync(resolve(OUT), encodePng(WIDTH, HEIGHT, pixels));
console.log(`yazıldı ${OUT} · ${WIDTH}x${HEIGHT} · ${fixture ? 'ÖRNEK VERİ' : `durum ${world.status}`}`);
