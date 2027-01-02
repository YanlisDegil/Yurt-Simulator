#!/usr/bin/env node
/**
 * TEST FİKSTÜRÜ ÜRETECİ — **ÖRNEK VERİ**
 *
 * ⚠️ Bu dosya Aksaray'ı veya okulu TANIMLAMAZ. Yalnızca OSM→site→3D zincirinin
 * çalıştığını kanıtlamak için üretilmiş, kurgusal bir yerleşim düzenidir.
 * Konumlar oyun başlangıç noktasından (SITE.origin) türetilir, gerçek bina
 * ayak izleri DEĞİLDİR. Oyuna asla yüklenmez (sadece test + örnek plan çizimi).
 *
 *   node tools/map/__fixtures__/make-sample.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createLocalFrame, fromUtm } from '../../../src/data/geo.js';
import { SITE } from '../../../src/data/site-context.js';

const frame = createLocalFrame(SITE.origin);
const { base } = frame;

/** Dünya metresi → {lat, lon} (fixture’ı gerçek projeksiyondan geçirmek için). */
const geo = (x, z) => fromUtm(base.east + x, base.north - z);

let nextId = 1000;
const elements = [];

function way(x1, z1, x2, z2, tags) {
  const corners = [[x1, z1], [x2, z1], [x2, z2], [x1, z2], [x1, z1]];
  elements.push({
    type: 'way',
    id: (nextId += 1),
    geometry: corners.map(([x, z]) => {
      const g = geo(x, z);
      return { lat: g.lat, lon: g.lon };
    }),
    tags
  });
}

function line(points, tags) {
  elements.push({
    type: 'way',
    id: (nextId += 1),
    geometry: points.map(([x, z]) => {
      const g = geo(x, z);
      return { lat: g.lat, lon: g.lon };
    }),
    tags
  });
}

function node(x, z, tags) {
  const g = geo(x, z);
  elements.push({ type: 'node', id: (nextId += 1), lat: g.lat, lon: g.lon, tags });
}

// --- Kurgusal kampüs --------------------------------------------------------
way(-30, -70, 30, -52, { building: 'school', amenity: 'school', 'building:levels': '3', name: 'Örnek Okul Binası' });
way(-10, -30, 20, -16, { building: 'dormitory', height: '12' });
way(-80, -60, -50, -30, { building: 'apartments', 'building:levels': '5' });
way(45, -60, 75, -34, { building: 'apartments', 'building:levels': '4' });
way(-80, 20, -58, 38, { building: 'retail', 'building:levels': '2' });
way(40, 24, 62, 40, { building: 'retail', 'building:levels': '2' });
way(-90, -10, -62, 6, { building: 'mosque', 'building:levels': '1' });
way(60, 60, 90, 84, { building: 'house', 'building:levels': '2' });

// --- Yollar ----------------------------------------------------------------
line([[-120, 0], [120, 0]], { highway: 'residential', name: 'Örnek Cadde', sidewalk: 'both', surface: 'asphalt' });
line([[0, -140], [0, 140]], { highway: 'residential', name: 'Örnek Sokak', sidewalk: 'both', surface: 'asphalt' });
line([[-120, 90], [120, 90]], { highway: 'unclassified', surface: 'asphalt' });

// --- Yaya yolları ----------------------------------------------------------
line([[0, -12], [0, -40]], { highway: 'footway' });
line([[-20, -16], [-20, 20]], { highway: 'footway' });
line([[30, 0], [60, 0]], { highway: 'footway' });

// --- Alanlar ---------------------------------------------------------------
line([[-40, 30], [-10, 30], [-10, 60], [-40, 60], [-40, 30]], { leisure: 'pitch', sport: 'basketball' });
line([[20, 30], [50, 30], [50, 60], [20, 60], [20, 30]], { leisure: 'pitch', sport: 'soccer' });
line([[-90, 60], [-40, 60], [-40, 110], [-90, 110], [-90, 60]], { landuse: 'grass' });
line([[30, -40], [70, -40], [70, -10], [30, -10], [30, -40]], { leisure: 'park' });

// --- Çit / duvar / kapı ----------------------------------------------------
line([[-60, -80], [60, -80], [60, 20], [-60, 20], [-60, -80]], { barrier: 'wall', height: '2.2' });
node(0, 20, { barrier: 'gate' });

// --- Ağaçlar ---------------------------------------------------------------
for (let i = 0; i < 14; i += 1) {
  const x = -100 + i * 14;
  node(x, i % 2 === 0 ? -8 : 8, { natural: 'tree' });
}

const out = {
  version: 0.6,
  generator: 'Yurt-Simulator fixture (ÖRNEK VERİ — gerçek değil)',
  osm3s: { timestamp_osm_base: null },
  elements
};

const dir = resolve('data/osm');
mkdirSync(dir, { recursive: true });
const file = resolve(dir, 'SAMPLE-fixture-r800.json');
writeFileSync(file, JSON.stringify(out, null, 1));
console.log(`yazıldı ${file} · ${elements.length} öğe (ÖRNEK VERİ)`);
