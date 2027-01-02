import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { SITE } from '../../src/data/site-context.js';
import {
  SCHOOL_ANCHOR,
  CAMPUS_PARCELS,
  NEIGHBORHOOD_DATA,
  campusGeometryAvailable,
  resolvedCampusParcels,
  unresolvedCampusParcels,
  campusStatus
} from '../../src/data/campus.js';

test('sit bağlamı artık "partial" ve gerekçesi yazılı', () => {
  assert.equal(SITE.dataStatus, 'partial');
  assert.match(SITE.dataNote, /uydu görüntüsünden/);
  assert.match(SITE.dataNote, /uydurulmadı/);
});

test('okul çıpası kullanıcının verdiği koordinatla aynı', () => {
  assert.equal(SCHOOL_ANCHOR.lat, SITE.origin.lat);
  assert.equal(SCHOOL_ANCHOR.lon, SITE.origin.lon);
  assert.equal(SCHOOL_ANCHOR.osm.id, SITE.osm.wayId);
  // Çevrimdışı çapraz kontrol yapılamadı: doğrulanmış gibi işaretlenmemeli.
  assert.equal(SCHOOL_ANCHOR.coordinateVerified, false);
});

test('doğrulanmamış parselin geometrisi YOK (uydurma ayak izi yasak)', () => {
  for (const parcel of CAMPUS_PARCELS) {
    assert.ok(parcel.id, 'her parselin kimliği olmalı');
    assert.ok(parcel.name);
    assert.equal(typeof parcel.verified, 'boolean');
    if (!parcel.verified) {
      assert.equal(parcel.geometry, null, `${parcel.id} doğrulanmadı ama geometrisi var`);
      assert.ok(parcel.reason && parcel.reason.length > 10, `${parcel.id} gerekçesiz`);
    }
  }
  assert.equal(campusGeometryAvailable(), false);
  assert.equal(resolvedCampusParcels().length, 0);
  assert.ok(unresolvedCampusParcels().includes('dorm'));
  assert.ok(unresolvedCampusParcels().includes('school-main'));
});

test('pansiyonun arazi konumu bilinmiyor olarak işaretli', () => {
  const dorm = CAMPUS_PARCELS.find((parcel) => parcel.id === 'dorm');
  assert.ok(dorm, 'pansiyon kaydı olmalı');
  assert.equal(dorm.positionRelation, null, 'pansiyon okula göre konumlanmış gibi görünmemeli');
  assert.equal(dorm.verified, false);
});

test('mahalle verisi gerçekten diskte ve sayaçlar tutarlı', () => {
  assert.ok(existsSync(NEIGHBORHOOD_DATA.file), `${NEIGHBORHOOD_DATA.file} yok`);
  const site = JSON.parse(readFileSync(NEIGHBORHOOD_DATA.file, 'utf8'));
  assert.equal(site.buildings.length, NEIGHBORHOOD_DATA.counts.buildings);
  assert.equal(site.areas.length, NEIGHBORHOOD_DATA.counts.roadSurfaces);
  assert.equal(site.meta.georeference.metersPerPixel, NEIGHBORHOOD_DATA.georeference.metersPerPixel);
  assert.equal(site.meta.georeference.accuracyMeters, NEIGHBORHOOD_DATA.georeference.accuracyMeters);
  assert.equal(NEIGHBORHOOD_DATA.provisional, true);
  assert.equal(NEIGHBORHOOD_DATA.textureUse, 'none');
});

test('eksik katmanlar açıkça listelenmiş (yol/kaldırım/çit/ağaç/POI)', () => {
  const missing = NEIGHBORHOOD_DATA.missingLayers.join(' ');
  for (const layer of ['kaldırım', 'çit', 'ağaç', 'POI', 'DEM']) {
    assert.match(missing, new RegExp(layer));
  }
});

test('campusStatus tek bakışta özet verir', () => {
  const status = campusStatus();
  assert.equal(status.geometry, 'none');
  assert.ok(status.unresolved.length >= 5);
  assert.equal(status.neighborhood.buildings, 389);
  assert.ok(status.neighborhood.missingLayers >= 8);
});
