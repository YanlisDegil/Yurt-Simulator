import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createLocalFrame,
  fromUtm,
  haversineMeters,
  toUtm,
  worldDistance,
  zoneOf
} from '../../src/data/geo.js';
import { SITE } from '../../src/data/site-context.js';

/**
 * COĞRAFİ DÖNÜŞÜM TESTLERİ (r29)
 *
 * Kural: bütün dış dünya tek bir dönüşümden geçer. Dönüşüm yanlışsa bina ve yol
 * konumları da yanlıştır; bu yüzden projeksiyon ayrı bir test dosyasıyla kilitlenir.
 */

test('r29 — okul koordinatı UTM 36N’de beklenen bölgeye düşer', () => {
  const { east, north } = toUtm(SITE.origin.lat, SITE.origin.lon);
  // 36. dilim: 30°D…36°D → doğu değeri 500 km merkez çevresinde.
  assert.ok(east > 500000 - 250000 && east < 500000 + 250000, `doğu ${east}`);
  // Aksaray ~38.3°K → kuzey ≈ 4 245 km
  assert.ok(north > 4200000 && north < 4290000, `kuzey ${north}`);
  assert.ok(Math.abs(east - 588699) < 5, `doğu beklenen aralıkta değil: ${east.toFixed(2)}`);
  assert.ok(Math.abs(north - 4245362) < 5, `kuzey beklenen aralıkta değil: ${north.toFixed(2)}`);
});

test('r29 — UTM ↔ enlem/boylam gidiş-dönüş hatası < 1 mm', () => {
  const points = [
    [38.35203, 34.01513],
    [38.36, 34.02],
    [38.34, 34.0],
    [38.35203 + 0.02, 34.01513 - 0.02]
  ];
  for (const [lat, lon] of points) {
    const u = toUtm(lat, lon);
    const back = fromUtm(u.east, u.north);
    const d = haversineMeters({ lat, lon }, back);
    assert.ok(d < 0.001, `${lat},${lon} dönüş hatası ${d}`);
  }
});

test('r29 — dilim merkezinde ölçek 0.9996, doğu 500 000 m', () => {
  const cm = toUtm(38.35203, 33); // 36. dilimin merkezi (33°D)
  assert.ok(Math.abs(cm.east - 500000) < 0.001, `merkez doğu ${cm.east}`);
  const off = toUtm(38.35203, 34.01513);
  const metersPerDegree = (off.east - 500000) / (34.01513 - 33);
  // 38.35°K'de 1° boylam ≈ 87 km; ölçek 0.9996 ile ≈ 87.2 km
  assert.ok(metersPerDegree > 84000 && metersPerDegree < 90000, `1° boylam ${metersPerDegree.toFixed(0)} m`);
});

test('r29 — oyun eksenleri: +X doğu, +Z güney, 1 birim = 1 m', () => {
  const frame = createLocalFrame(SITE.origin);
  const north = frame.toWorld(SITE.origin.lat + 0.009, SITE.origin.lon); // ≈1 km kuzey
  const east = frame.toWorld(SITE.origin.lat, SITE.origin.lon + 0.0114); // ≈1 km doğu
  assert.ok(north.z < -900, `kuzey negatif Z olmalı (${north.z})`);
  assert.ok(east.x > 900, `doğu pozitif X olmalı (${east.x})`);
  assert.ok(Math.abs(north.x) < 30, 'kuzey noktası X’te kaymamalı');
  // Meridyen yakınsaması dışında mesafe korunur (UTM ölçeği ≈0.9996).
  const d = worldDistance({ x: 0, z: 0 }, north);
  assert.ok(Math.abs(d - 1000) < 4, `1 km kuzey ${d.toFixed(1)} m`);
});

test('r29 — ters dönüşüm dünya noktasını doğru enleme çevirir', () => {
  const frame = createLocalFrame(SITE.origin);
  const p = frame.toWorld(SITE.origin.lat + 0.001, SITE.origin.lon + 0.001);
  const back = frame.toGeo(p.x, p.z);
  assert.ok(Math.abs(back.lat - (SITE.origin.lat + 0.001)) < 1e-9);
  assert.ok(Math.abs(back.lon - (SITE.origin.lon + 0.001)) < 1e-9);
});

test('r29 — dilim hesaplayıcı Aksaray’ı 36. dilimde bulur', () => {
  assert.equal(zoneOf(SITE.origin.lon), 36);
  assert.equal(zoneOf(33), 36);
  assert.equal(zoneOf(29), 35);
});
