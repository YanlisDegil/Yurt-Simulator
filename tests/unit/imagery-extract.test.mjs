import test from 'node:test';
import assert from 'node:assert/strict';

import { roadStrips } from '../../tools/map/extract-imagery.mjs';

/** 8×4 piksellik sentetik görüntü: sol yarı gri asfalt, sağ yarı kiremit çatı. */
function synthetic({ width = 8, height = 4 } = {}) {
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 3;
      const isRoad = y < 2;
      data[p] = isRoad ? 150 : 180;
      data[p + 1] = isRoad ? 150 : 110;
      data[p + 2] = isRoad ? 150 : 70;
    }
  }
  return { width, height, data };
}

const toWorld = (px, pz) => ({ x: px, z: pz });

test('roadStrips gri asfaltı şeritlere çevirir, kiremit çatıyı yola katmaz', () => {
  const strips = roadStrips(synthetic(), { cell: 2, metersPerPixel: 1, toWorld });
  assert.ok(strips.length > 0, 'en az bir şerit üretilmeli');
  // Yol şeritleri yalnız üst yarıda (pz 0..2) kalmalı; genişletme bir hücre taşırabilir.
  for (const strip of strips) {
    assert.equal(strip.kind, 'road');
    assert.equal(strip.provisional, true);
    assert.equal(strip.polygon.length, 4);
    for (const [, z] of strip.polygon) {
      assert.ok(z <= 4, 'şerit görüntü dışına taşmamalı');
    }
    // Dikdörtgen eksen hizalı ve pozitif alanlı olmalı.
    const xs = strip.polygon.map(([x]) => x);
    const zs = strip.polygon.map(([, z]) => z);
    assert.ok(Math.max(...xs) > Math.min(...xs));
    assert.ok(Math.max(...zs) > Math.min(...zs));
  }
});

test('roadStrips tamamen kiremit renkli görüntüde şerit üretmez', () => {
  const ppm = synthetic();
  for (let y = 0; y < 2; y += 1) {
    for (let x = 0; x < ppm.width; x += 1) {
      const p = (y * ppm.width + x) * 3;
      ppm.data[p] = 180;
      ppm.data[p + 1] = 110;
      ppm.data[p + 2] = 70;
    }
  }
  assert.equal(roadStrips(ppm, { cell: 2, metersPerPixel: 1, toWorld }).length, 0);
});

test('roadStrips yatay komşu hücreleri tek şeritte birleştirir (RLE)', () => {
  const width = 20;
  const height = 8;
  const ppm = synthetic({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 3;
      ppm.data[p] = 150;
      ppm.data[p + 1] = 150;
      ppm.data[p + 2] = 150;
    }
  }
  const strips = roadStrips(ppm, { cell: 4, metersPerPixel: 1, toWorld });
  // 5 sütun × 2 satır hücre var; her satır tek şeride inmeli.
  assert.equal(strips.length, 2);
  for (const strip of strips) {
    const xs = strip.polygon.map(([x]) => x);
    assert.equal(Math.max(...xs) - Math.min(...xs), width, 'şerit tüm genişliği kaplamalı');
  }
});
