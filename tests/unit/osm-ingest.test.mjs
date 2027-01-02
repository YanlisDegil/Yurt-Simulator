import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  BUILDING_LEVEL_GUESS,
  LEVEL_HEIGHT,
  ROAD_WIDTHS,
  classifyBuilding,
  ingestOverpass
} from '../../tools/map/ingest-osm.mjs';
import { SITE } from '../../src/data/site-context.js';
import { polygonBounds } from '../../src/world/exterior/geometry.js';

/**
 * OSM → SİTE MODELİ TESTLERİ (r29)
 *
 * Fikstür (`data/osm/SAMPLE-fixture-r800.json`) **ÖRNEK VERİ**dir: kurgusal bir
 * yerleşim. Buradaki testler Aksaray’ı doğrulamaz; dönüştürücünün kurallarını
 * (yükseklik kaynağı, tür eşlemesi, yol genişliği, dünya koordinatı) doğrular.
 */

const raw = JSON.parse(readFileSync('data/osm/SAMPLE-fixture-r800.json', 'utf8'));
const site = ingestOverpass(raw);

test('r29 — fikstür bina/yol/alan/çit/ağaç sayıları', () => {
  assert.equal(site.meta.counts.buildings, 8);
  assert.equal(site.meta.counts.roads, 3);
  assert.equal(site.meta.counts.paths, 3);
  assert.equal(site.meta.counts.areas, 4);
  assert.equal(site.meta.counts.barriers, 1);
  assert.equal(site.meta.counts.trees, 14);
  assert.ok(site.gates.length >= 1, 'OSM barrier=gate düğümü kapıya dönüşmeli');
});

test('r29 — yükseklik kaynağı: tag > levels > varsayım', () => {
  const dorm = site.buildings.find((b) => b.kind === 'dormitory');
  assert.equal(dorm.heightSource, 'tag', 'height etiketi kullanılmalı');
  assert.equal(dorm.height, 12);
  const school = site.buildings.find((b) => b.kind === 'school');
  assert.equal(school.heightSource, 'levels');
  assert.equal(school.height, 3 * LEVEL_HEIGHT);
  assert.equal(school.provisional, false);
  // Etiketsiz bina varsayılan kata düşer ve işaretlenir.
  const synthetic = ingestOverpass({
    elements: [{
      type: 'way',
      id: 1,
      geometry: [
        { lat: SITE.origin.lat, lon: SITE.origin.lon },
        { lat: SITE.origin.lat, lon: SITE.origin.lon + 0.0001 },
        { lat: SITE.origin.lat + 0.0001, lon: SITE.origin.lon + 0.0001 },
        { lat: SITE.origin.lat, lon: SITE.origin.lon }
      ],
      tags: { building: 'yes' }
    }]
  });
  const guessed = synthetic.buildings[0];
  assert.equal(guessed.heightSource, 'assumed');
  assert.equal(guessed.provisional, true, 'varsayım işaretsiz kalmamalı');
  assert.equal(guessed.height, (BUILDING_LEVEL_GUESS.unclassified ?? 2) * LEVEL_HEIGHT);
});

test('r29 — bina türü eşlemesi ve isim uydurmama', () => {
  assert.equal(classifyBuilding({ building: 'yes', amenity: 'school' }), 'school');
  assert.equal(classifyBuilding({ building: 'apartments' }), 'apartments');
  assert.equal(classifyBuilding({ building: 'mosque' }), 'mosque');
  assert.equal(classifyBuilding({ building: 'retail' }), 'retail');
  // name etiketi yoksa isim null kalır (uydurulmaz).
  const unnamed = site.buildings.filter((b) => b.name === null).length;
  assert.ok(unnamed >= site.buildings.length - 1, 'isim uydurulmamalı');
});

test('r29 — yol genişliği sınıfa göre, yaya yolları ayrı listede', () => {
  const residential = site.roads.find((r) => r.class === 'residential');
  assert.equal(residential.width, ROAD_WIDTHS.residential);
  assert.equal(residential.sidewalk, true, 'sidewalk=both okunmalı');
  assert.ok(site.paths.every((p) => p.class.includes('foot') || p.class === 'path'));
  assert.equal(site.roads.some((r) => r.class === 'footway'), false, 'yaya yolu araç yoluna karışmamalı');
});

test('r29 — koordinatlar dünya metresine çevrilir, bbox fikstür ölçeğine uyar', () => {
  const school = site.buildings.find((b) => b.kind === 'school');
  const bounds = polygonBounds(school.polygon);
  // Fikstürde okul binası 60 × 18 m olarak tanımlı.
  assert.ok(Math.abs((bounds.maxX - bounds.minX) - 60) < 0.5, `genişlik ${bounds.maxX - bounds.minX}`);
  assert.ok(Math.abs((bounds.maxZ - bounds.minZ) - 18) < 0.5, `derinlik ${bounds.maxZ - bounds.minZ}`);
  // Bütün noktalar metre mertebesinde (derece değil) olmalı.
  const xs = site.buildings.flatMap((b) => b.polygon.map((p) => p[0]));
  assert.ok(Math.max(...xs.map(Math.abs)) < 5000, 'koordinatlar metre olmalı');
});
