/**
 * YÜZEY HARİTALARI (r18) — normal + ORM üreticisi.
 *
 * Neden bu testler: haritalar **görünmez** hatalara çok açık.
 *   • Dikişsiz olmazsa duvar/fayans tekrarında gözle görülür çizgi oluşur.
 *   • Normal haritasında z < 0 (ters yüz) yüzeyler simsiyah/parlak yanar.
 *   • ORM kanalları yanlış paketlenirse (r/g/b) pürüzlülük AO sanılır.
 *   • Deterministik olmazsa her açılışta farklı duvar dokusu çıkar (kayıt/tutarlılık).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('../support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import('../../vendor/three/three.module.js');
const {
  SURFACES,
  SURFACE_IDS,
  buildHeightField,
  buildNormalMap,
  buildOrmMap,
  buildSurfaceMaps
} = await import('../../src/render/surface-textures.js');
const { SURFACE_ASSIGNMENT, validateSurfaceAssignment, PBR_CATALOG, CATALOG_EXEMPT } = await import(
  '../../src/render/material-catalog.js'
);
const { MATERIAL_KEYS, EXTRA_MATERIAL_KEYS } = await import('../../src/render/material-keys.js');

const SIZE = 64; // testte hızlı; üretim 64/128/256

test('her yüzey kimliği için yükseklik alanı üretilir ve [0,1] aralığında', () => {
  assert.ok(SURFACE_IDS.length >= 10);
  for (const id of SURFACE_IDS) {
    assert.equal(typeof SURFACES[id].height, 'function', `${id}.height yok`);
    const height = buildHeightField(id, SIZE);
    assert.equal(height.length, SIZE * SIZE);
    let min = 1;
    let max = 0;
    let sum = 0;
    for (const h of height) {
      min = Math.min(min, h);
      max = Math.max(max, h);
      sum += h;
    }
    assert.ok(min >= 0 && max <= 1, `${id}: yükseklik aralık dışı (${min}..${max})`);
    assert.ok(max - min > 0.1, `${id}: yükseklik neredeyse düz (kontrast ${(max - min).toFixed(3)})`);
    const mean = sum / height.length;
    assert.ok(mean > 0.2 && mean < 0.85, `${id}: ortalama yükseklik ${mean.toFixed(2)}`);
  }
});

test('bilinmeyen yüzey adı anlaşılır hata verir', () => {
  assert.throws(() => buildHeightField('yok-boyle-yuzey', SIZE), /bilinmeyen yüzey/);
});

test('haritalar deterministik: aynı yüzey + boyut → bayt bayt aynı', () => {
  for (const id of ['plaster', 'tile', 'wood']) {
    const a = buildSurfaceMaps(id, SIZE);
    const b = buildSurfaceMaps(id, SIZE);
    assert.deepEqual([...a.normal.data], [...b.normal.data], `${id} normal deterministik değil`);
    assert.deepEqual([...a.orm.data], [...b.orm.data], `${id} ORM deterministik değil`);
  }
});

test('doku dikişsiz: kenar sıçraması iç komşu farkını aşmıyor', () => {
  // Dikiş ölçütü: son sütun ile ilk sütun birbirinin KOMŞUSUDUR (doku sarar).
  // Bu yüzden sıçrama, doku içindeki en büyük komşu farkından büyük olmamalı.
  const EDGE = 128; // üretimde kullanılan harita kenarı
  for (const id of SURFACE_IDS) {
    const height = buildHeightField(id, EDGE);
    let interior = 0;
    for (let y = 0; y < EDGE; y += 1) {
      for (let x = 0; x < EDGE - 1; x += 1) {
        interior = Math.max(interior, Math.abs(height[y * EDGE + x] - height[y * EDGE + x + 1]));
      }
    }
    for (let x = 0; x < EDGE; x += 1) {
      for (let y = 0; y < EDGE - 1; y += 1) {
        interior = Math.max(interior, Math.abs(height[y * EDGE + x] - height[(y + 1) * EDGE + x]));
      }
    }
    let seam = 0;
    for (let y = 0; y < EDGE; y += 1) {
      seam = Math.max(seam, Math.abs(height[y * EDGE] - height[y * EDGE + (EDGE - 1)]));
    }
    for (let x = 0; x < EDGE; x += 1) {
      seam = Math.max(seam, Math.abs(height[x] - height[(EDGE - 1) * EDGE + x]));
    }
    assert.ok(seam <= interior * 1.5 + 0.01, `${id}: dikiş ${seam.toFixed(3)} > iç fark ${interior.toFixed(3)}`);
  }
});

test('normal haritası birim vektörler ve +Z (ters yüz yok)', () => {
  for (const id of SURFACE_IDS) {
    const { normal } = buildSurfaceMaps(id, SIZE);
    assert.equal(normal.data.length, SIZE * SIZE * 4);
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const o = i * 4;
      const nx = (normal.data[o] / 255) * 2 - 1;
      const ny = (normal.data[o + 1] / 255) * 2 - 1;
      const nz = (normal.data[o + 2] / 255) * 2 - 1;
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(len - 1) < 0.02, `${id}: normal uzunluğu ${len.toFixed(3)}`);
      assert.ok(nz > 0.05, `${id}: z ekseni ters (${nz.toFixed(2)})`);
      assert.equal(normal.data[o + 3], 255);
    }
  }
});

test('ORM paketlemesi: r = AO, g = pürüzlülük, b = metaliklik', () => {
  // Fayans: derz pürüzlü (g yüksek), yüz parlak (g düşük) — iki uç da görünmeli.
  const tile = buildOrmMap('tile', SIZE);
  let minRough = 255;
  let maxRough = 0;
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const ao = tile.data[i * 4] / 255;
    const rough = tile.data[i * 4 + 1] / 255;
    const metal = tile.data[i * 4 + 2] / 255;
    assert.ok(ao >= 0.4 && ao <= 1, `AO aralık dışı: ${ao}`);
    assert.ok(rough >= 0.4 && rough <= 1.05, `pürüzlülük aralık dışı: ${rough}`);
    assert.ok(metal > 0 && metal <= 1, `metaliklik aralık dışı: ${metal}`);
    minRough = Math.min(minRough, rough);
    maxRough = Math.max(maxRough, rough);
  }
  assert.ok(maxRough - minRough > 0.25, `fayans derz/yüz kontrastı yok (${minRough}..${maxRough})`);

  // Fırçalanmış metal: metaliklik kanalı 1'in altına inmeli (fırça izleri).
  const metal = buildOrmMap('brushedMetal', SIZE);
  let minMetal = 1;
  for (let i = 0; i < SIZE * SIZE; i += 1) minMetal = Math.min(minMetal, metal.data[i * 4 + 2] / 255);
  assert.ok(minMetal < 0.99, 'metaliklik haritası sabit — fırça varyasyonu yok');
});

test('AO oyukları karartır, tepeleri karartmaz', () => {
  const height = buildHeightField('aggregate', SIZE);
  const orm = buildOrmMap('aggregate', SIZE);
  let cavitySum = 0;
  let cavityCount = 0;
  let peakSum = 0;
  let peakCount = 0;
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const ao = orm.data[i * 4] / 255;
    if (height[i] < 0.25) { cavitySum += ao; cavityCount += 1; }
    if (height[i] > 0.75) { peakSum += ao; peakCount += 1; }
  }
  assert.ok(cavityCount > 0 && peakCount > 0, 'yükseklik uçları örneklenemedi');
  const cavity = cavitySum / cavityCount;
  const peak = peakSum / peakCount;
  assert.ok(cavity < peak, `oyuk AO ${cavity.toFixed(2)} ≥ tepe AO ${peak.toFixed(2)}`);
});

test('yüzey atamaları geçerli ve malzeme anahtarlarını kapsıyor', () => {
  assert.deepEqual(validateSurfaceAssignment(SURFACE_ASSIGNMENT, SURFACE_IDS), []);
  const known = new Set([...MATERIAL_KEYS, ...EXTRA_MATERIAL_KEYS, ...Object.keys(PBR_CATALOG), ...CATALOG_EXEMPT]);
  const unknown = Object.keys(SURFACE_ASSIGNMENT).filter((key) => !known.has(key));
  assert.deepEqual(unknown, [], `bilinmeyen malzeme anahtarı: ${unknown.join(', ')}`);
  // En az 15 malzeme gerçek harita almalı; aksi hâlde "PBR" iddiası boş kalır.
  const mapped = Object.values(SURFACE_ASSIGNMENT).filter((spec) => spec.surface);
  assert.ok(mapped.length >= 15, `haritalı malzeme sayısı ${mapped.length}`);
});

test('harita belleği bütçesi: orta profilde 10 yüzey × 2 harita × 128²', () => {
  // Orta profil textureSize = 256 → harita kenarı 128.
  const surfaces = new Set(Object.values(SURFACE_ASSIGNMENT).map((spec) => spec.surface).filter(Boolean));
  const bytes = surfaces.size * 2 * 128 * 128 * 4;
  assert.ok(surfaces.size <= 11, `benzersiz yüzey sayısı ${surfaces.size}`);
  assert.ok(bytes < 2 * 1024 * 1024, `harita belleği ${(bytes / 1024 / 1024).toFixed(2)} MB (bütçe 2 MB)`);
});

test('Three.js ORM kanallarını gerçekten r/g/b olarak okuyor (kod izi)', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../../vendor/three/three.module.js', import.meta.url), 'utf8');
  assert.match(source, /texelRoughness\.g/, 'pürüzlülük .g kanalından okunmalı');
  assert.match(source, /aoMapUv: HAS_AOMAP/, 'AO haritası uv kanalına bağlanmalı');
  assert.equal(THREE.NoColorSpace, '');
});
