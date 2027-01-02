import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ingestOverpass } from '../../tools/map/ingest-osm.mjs';
import {
  buildExteriorWorld,
  buildChunks,
  chunkIndexOf,
  lodFor,
  polygonArea,
  queryExterior,
  ribbonFromCenterline,
  visibleChunks
} from '../../src/world/exterior/index.js';
import { SITE_DATA } from '../../src/data/site.generated.js';
import { SITE } from '../../src/data/site-context.js';

/**
 * DIŞ DÜNYA TESTLERİ (r29)
 *
 * İki şey kanıtlanır:
 *  1. **Veri yoksa geometri yok** (uydurma dünya üretilmez) — gerçek site verisi
 *     henüz indirilemediği için bu, oyunun şu anki durumudur.
 *  2. Veri varsa (fikstür) yol/bina/çit çarpışma ve yürüme yüzeyleri tutarlıdır,
 *     chunk indeksi ve LOD çalışır.
 */

const raw = JSON.parse(readFileSync('data/osm/SAMPLE-fixture-r800.json', 'utf8'));
const sample = ingestOverpass(raw);
const world = buildExteriorWorld(sample);

test('r29 — OSM verisi yokken dış dünya ÜRETİLMEZ', () => {
  const empty = buildExteriorWorld(SITE_DATA);
  assert.equal(empty.status, 'missing');
  assert.equal(empty.buildings.length, 0);
  assert.equal(empty.roads.length, 0);
  assert.equal(empty.colliders.length, 0);
  assert.equal(empty.chunks.length, 0);
  assert.match(empty.reason, /veri|boş/i);
  // OSM verisi yok; r30'da uydu görüntüsünden mahalle verisi türetildiği için
  // site durumu 'partial' (ayrıntı: src/data/campus.js, NEIGHBORHOOD_DATA).
  assert.ok(['missing', 'partial'].includes(SITE.dataStatus));
  assert.equal(SITE.dataStatus, 'partial');
  // OSM'den üretilen modül hâlâ boş: bu yol veri uydurmuyor.
  assert.equal(SITE_DATA.meta.source, null);
  assert.equal(SITE_DATA.meta.source, null);
});

test('r29 — veri varsa bina prizmaları ve çarpışmaları üretilir', () => {
  assert.equal(world.status, 'ready');
  assert.equal(world.buildings.length, sample.buildings.length);
  for (const building of world.buildings) {
    assert.ok(building.height > 2 && building.height < 60, `${building.id} yükseklik`);
    assert.equal(building.colliders.length, 1);
    const [collider] = building.colliders;
    assert.ok(collider.maxY >= building.height, 'çarpışma kutusu binayı kapsamalı');
    assert.ok(collider.maxX >= collider.minX && collider.maxZ >= collider.minZ);
    // Ayak izi alanı OSM poligonundan gelir.
    assert.ok(Math.abs(building.area - polygonArea(building.polygon)) < 0.2);
  }
  // Örnek (fikstür) kampüs: okul + pansiyon + apartmanlar + dükkân + cami + ev
  const kinds = new Set(world.buildings.map((b) => b.kind));
  for (const kind of ['school', 'dormitory', 'apartments', 'retail', 'mosque', 'house']) {
    assert.ok(kinds.has(kind), `${kind} fikstürde yok`);
  }
});

test('r29 — yollar şeritlenir, kaldırım ve yürüme yüzeyi üretilir', () => {
  const road = world.roads[0];
  assert.ok(road.ribbon.length >= 1);
  for (const quad of road.ribbon) {
    // Şerit alanı ≈ uzunluk × genişlik (döndürülmüş dörtgende bbox yanıltıcıdır).
    const area = polygonArea(quad.corners);
    assert.ok(Math.abs(area - quad.length * road.width) < 0.05 * road.width * quad.length + 0.01,
      `şerit alanı ${area.toFixed(2)} ≈ ${(quad.length * road.width).toFixed(2)} olmalı`);
  }
  assert.ok(world.roads.every((r) => r.length > 0));
  assert.ok(world.walkables.length >= world.roads.length, 'yollar yürünebilir olmalı');
  assert.ok(world.paths.every((p) => p.walkable));
});

test('r29 — çit/duvar çarpışması görünür olduğu her yerde vardır', () => {
  const barrier = world.barriers[0];
  assert.ok(barrier.segments.length >= 3, 'kapalı çit segmentlere ayrılmalı');
  for (const segment of barrier.segments) {
    assert.equal(segment.collider.maxY, barrier.height);
    assert.ok(segment.collider.maxX - segment.collider.minX > 0);
    assert.ok(segment.collider.maxZ - segment.collider.minZ > 0);
  }
  const barrierColliders = world.colliders.filter((c) => c.tag.startsWith('barrier:'));
  assert.equal(barrierColliders.length, barrier.segments.length);
});

test('r29 — chunk indeksi: öğe taşan binalar iki bölgeye yazılır, yürüyüşte yüklenir', () => {
  const chunks = buildChunks([
    { id: 'a', category: 'building', bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } },
    { id: 'b', category: 'building', bounds: { minX: 120, maxX: 140, minZ: -5, maxZ: 5 } }
  ], 128);
  // a: hücre (-1,-1),(-1,0),(0,-1),(0,0) · b: (0,-1),(0,0),(1,-1),(1,0) → 6 hücre
  assert.equal(chunks.length, 6);
  const cell = (ix, iz) => chunks.find((c) => c.ix === ix && c.iz === iz);
  assert.deepEqual(cell(0, 0).entries.sort(), ['a', 'b'], 'iki bina aynı hücreyi paylaşmalı');
  assert.deepEqual(cell(-1, -1).entries, ['a']);
  assert.deepEqual(cell(1, 0).entries, ['b']);
  assert.equal(cell(0, 0).counts.buildings, 2);

  const span = buildChunks([{ id: 'c', category: 'road', bounds: { minX: -10, maxX: 140, minZ: 0, maxZ: 2 } }], 128);
  // -10 → hücre -1, 140 → hücre 1 ⇒ üç hücreye taşar; her hücrede kayıtlı olmalı.
  assert.equal(span.length, 3, 'bölge sınırını kesen yol her hücrede olmalı');
  assert.ok(span.every((chunk) => chunk.entries.includes('c')));

  const visible = visibleChunks(world.chunks, 0, 0, 200, 128);
  assert.ok(visible.length > 0);
  assert.ok(visible.length <= world.chunks.length);
  assert.equal(chunkIndexOf(-1, -1, 128).ix, -1, 'negatif koordinat doğru hücreye düşmeli');
});

test('r29 — LOD eşikleri ve sorgu: yakın binalar ayrıntılı', () => {
  assert.equal(lodFor(10), 'near');
  assert.equal(lodFor(100), 'mid');
  assert.equal(lodFor(400), 'far');
  const near = world.buildings[0];
  const cx = (near.bounds.minX + near.bounds.maxX) / 2;
  const cz = (near.bounds.minZ + near.bounds.maxZ) / 2;
  const result = queryExterior(world, cx, cz, 60);
  assert.ok(result.lodNear.some((entry) => entry.id === near.id), 'yakındaki bina near LOD’da olmalı');
});
