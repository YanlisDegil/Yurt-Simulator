import test from 'node:test';
import assert from 'node:assert/strict';

import {
  bakeAmbientOcclusion,
  buildPartSoup,
  faceSamples,
  partBox,
  partOcclusion,
  AO_SAMPLES,
  AO_DEFAULTS
} from '../../src/render/ao-bake.js';
import { buildBvh, buildTriangleSoup } from '../../src/render/raytracer.js';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { QUALITY_PROFILES } from '../../src/config.js';

/**
 * ALAN 32 — Işın izlemeli AO fırınlama
 *
 * Kararlar burada kilitli:
 *   • Örtücü geometri parçaların kendisi (çarpışma kutuları değil): mobilya
 *     çarpışma kutusu parçalarını içine aldığı için kendini örtüyordu.
 *   • AO **göreli** (sahne medyanına göre): mutlak eşleme tüm binayı eşit
 *     karartıyordu, görsel fark kalmıyordu.
 *   • Gömülü yüzler (duvarın içine bakan yüz) ortalamaya girmez.
 */

function boxPart(c, s, extra = {}) {
  return { c, s, kind: 'box', yaw: 0, ...extra };
}

test('partBox yaw farkını AABB’ye yansıtır, silindiri (r, h, r) alır', () => {
  const box = partBox(boxPart([0, 0, 0], [2, 1, 0.5]), 0);
  assert.deepEqual(box.min, [-1, -0.5, -0.25]);
  assert.deepEqual(box.max, [1, 0.5, 0.25]);
  // 90° döndürülmüş parça: x ve z yer değiştirir.
  const rotated = partBox(boxPart([0, 0, 0], [2, 1, 0.5], { yaw: Math.PI / 2 }), 0);
  assert.ok(Math.abs(rotated.max[0] - 0.25) < 1e-6);
  assert.ok(Math.abs(rotated.max[2] - 1) < 1e-6);
  const cyl = partBox({ c: [1, 2, 3], kind: 'cyl', r: 0.3, h: 1.2 }, 0);
  assert.deepEqual(cyl.min, [0.7, 1.4, 2.7]);
  assert.deepEqual(cyl.max, [1.3, 2.6, 3.3]);
  // Dolgu kenarları büyütür (dikiş sızıntısına karşı).
  const padded = partBox(boxPart([0, 0, 0], [1, 1, 1]));
  assert.ok(padded.max[0] > 0.5);
});

test('faceSamples altı yüz, dış normal ve doğru alan verir', () => {
  const faces = faceSamples({ min: [-1, -2, -3], max: [1, 2, 3] });
  assert.equal(faces.length, 6);
  const totalArea = faces.reduce((sum, f) => sum + f.area, 0);
  assert.ok(Math.abs(totalArea - 2 * (2 * 4 + 2 * 6 + 4 * 6)) < 1e-9);
  // Normaller dışa bakar: yüz merkezi + normal kutunun içinde kalmaz.
  for (const face of faces) {
    const outside = [
      face.center[0] + face.normal[0] * 0.5,
      face.center[1] + face.normal[1] * 0.5,
      face.center[2] + face.normal[2] * 0.5
    ];
    const inside =
      outside[0] > -1 && outside[0] < 1 && outside[1] > -2 && outside[1] < 2 && outside[2] > -3 && outside[2] < 3;
    assert.ok(!inside, `normal içe bakıyor: ${face.normal}`);
  }
});

test('gömülü yüzler (prob içinde duvar) ortalamaya girmez → 0,5', () => {
  // Dar kılıf: her yüzün 5 cm önünde duvar var → prob (8 cm) hemen çarpar,
  // yüz "gömülü" sayılır (duvarın içine bakan yüz gibi) ve ortalamaya girmez.
  const tight = { min: [-0.15, -0.15, -0.15], max: [0.15, 0.15, 0.15] };
  const bvhTight = buildBvh(buildTriangleSoup([tight]));
  const buried = boxPart([0, 0, 0], [0.2, 0.2, 0.2]);
  assert.equal(partOcclusion(bvhTight, buried, -1, { samples: 1 }), 0.5);

  // Geniş kılıf: 40 cm uzakta duvar → yüzler görünür, ışınlar çarpar → 1.
  const wide = { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] };
  const bvhWide = buildBvh(buildTriangleSoup([wide]));
  assert.equal(partOcclusion(bvhWide, buried, -1, { samples: 1 }), 1);
});

test('üstü kapalı parça açık parçadan daha kapalı ölçülür', () => {
  // 3×3 m plaka, 1,5 m yukarıda; altındaki parçanın üst yüzü örtülü.
  const slab = { min: [-1.5, 2, -1.5], max: [1.5, 2.2, 1.5] };
  const bvh = buildBvh(buildTriangleSoup([slab]));
  const shaded = partOcclusion(bvh, boxPart([0, 0.5, 0], [0.4, 0.4, 0.4]), -1, { samples: 1 });
  const open = partOcclusion(bvh, boxPart([40, 0.5, 40], [0.4, 0.4, 0.4]), -1, { samples: 1 });
  assert.ok(shaded > open, `örtülü ${shaded} vs açık ${open}`);
  assert.equal(open, 0);
});

test('örnek 0 → tüm çarpanlar 1 (düşük profil, r18 görünümü)', () => {
  const world = assembleWorld(buildPlan());
  const bake = bakeAmbientOcclusion(world, { samples: 0 });
  assert.ok(bake.parts.every((v) => v === 1));
  assert.ok(bake.kit.every((v) => v === 1));
  assert.equal(AO_SAMPLES.low, 0);
});

test('gerçek dünya: boyutlar korunur, değerler aralıkta, dağılım tekdüze değil', () => {
  const world = assembleWorld(buildPlan());
  const bake = bakeAmbientOcclusion(world, { samples: 1 });
  assert.equal(bake.parts.length, world.parts.length);
  assert.equal(bake.kit.length, world.kitPlacements.length);
  assert.ok(bake.stats.triangles > 10000, `üçgen ${bake.stats.triangles}`);
  for (const value of bake.parts) {
    assert.ok(value >= AO_DEFAULTS.min - 1e-6 && value <= AO_DEFAULTS.max + 1e-6, `değer ${value}`);
  }
  let distinct = 0;
  for (const value of bake.parts) if (Math.abs(value - 1) > 1e-6) distinct += 1;
  assert.ok(distinct > bake.parts.length * 0.1, `farklı değer ${distinct}/${bake.parts.length}`);
  // Medyan çarpanı 1'e eşlenir (göreli haritalamanın çapası).
  assert.ok(bake.stats.median > 0.2 && bake.stats.median < 0.95, `medyan oran ${bake.stats.median}`);
});

test('fırınlama deterministik ve ışın izleme gerçekten kullanılıyor', () => {
  const world = assembleWorld(buildPlan());
  const a = bakeAmbientOcclusion(world, { samples: 1 });
  const b = bakeAmbientOcclusion(world, { samples: 1 });
  assert.deepEqual([...a.parts], [...b.parts]);
  assert.deepEqual([...a.kit], [...b.kit]);
  // İsabet eden ışın sayısı > 0 → örtülme gerçekten ölçülmüş.
  assert.ok(a.stats.median > 0 && a.stats.median < 1);
  // Örtücü havuzu küçük parçaları ayıklar (BVH şişmesin).
  const soup = buildPartSoup(world.parts);
  assert.ok(soup.count < world.parts.length * 12, `üçgen ${soup.count}`);
});

test('AO örnek sayısı kalite profillerine bağlı ve artan', () => {
  assert.deepEqual(Object.keys(AO_SAMPLES).sort(), ['high', 'low', 'medium']);
  for (const id of Object.keys(AO_SAMPLES)) assert.ok(QUALITY_PROFILES[id], `profil ${id} yok`);
  assert.ok(AO_SAMPLES.low < AO_SAMPLES.medium && AO_SAMPLES.medium < AO_SAMPLES.high);
});
