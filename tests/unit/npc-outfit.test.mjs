/**
 * KIYAFET VE GÖRÜNÜM (r22) — "herkes farklı ve gerçekçi olsun".
 *
 * Sınanan kurallar:
 *   1. Her NPC'nin görünüm imzası tekil (renk + saç + kıyafet kombinasyonu),
 *   2. Kıyafet değerleri geçerli kümelerden; bilinmeyen değer sessizce düşer,
 *   3. Kıyafet parçaları gerçekten geometri üretir (kol boyu, yaka, katman, aksesuar),
 *   4. Sefa'nın saçı hafif uzun (`medium`) ve `short`tan farklı geometri,
 *   5. Gövde üçgen bütçesi aşılmaz (9000) ve kullanılan renkler palet içinde.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBodySegments,
  normalizeOutfit,
  HAIR_STYLES,
  OUTFIT_ACCESSORIES,
  OUTFIT_COLLARS,
  OUTFIT_LAYERS,
  OUTFIT_PATTERNS,
  OUTFIT_SLEEVES
} from '../../src/world/npc-geometry.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';
import { PALETTE } from '../../src/render/palette.js';
import { NPC_DEFINITIONS, npcById } from '../../src/world/npc-spec.js';

const partsOf = (segments, name) => segments.find((segment) => segment.name === name)?.parts ?? [];
const trisOf = (segments) =>
  segments.reduce((sum, segment) => sum + (segment.parts.length ? buildKitGeometry(segment.parts).triCount : 0), 0);

test('normalizeOutfit: bilinmeyen değer varsayılana düşer, geçerli değer korunur', () => {
  const fallback = normalizeOutfit({ sleeve: 'tayt', collar: 'kravat', layer: 'pelerin', pattern: 'pıtırak', accessories: ['şemsiye', 'glasses'] });
  assert.equal(fallback.sleeve, 'long');
  assert.equal(fallback.collar, 'shirt');
  assert.equal(fallback.layer, null);
  assert.equal(fallback.pattern, 'plain');
  assert.deepEqual(fallback.accessories, ['glasses']);
  const kept = normalizeOutfit({ sleeve: 'short', collar: 'hoodie', layer: 'jacket', pattern: 'check', accessories: ['watch'] });
  assert.equal(kept.sleeve, 'short');
  assert.equal(kept.collar, 'hoodie');
  assert.equal(kept.layer, 'jacket');
  assert.equal(kept.pattern, 'check');
});

test('her NPC: geçerli kıyafet, palet içi renk, benzersiz görünüm imzası', () => {
  const signatures = new Map();
  for (const npc of NPC_DEFINITIONS) {
    assert.ok(npc.outfit, `${npc.id}: kıyafet tanımı yok`);
    assert.ok(OUTFIT_SLEEVES.includes(npc.outfit.sleeve), `${npc.id}: kol boyu ${npc.outfit.sleeve}`);
    assert.ok(OUTFIT_COLLARS.includes(npc.outfit.collar), `${npc.id}: yaka ${npc.outfit.collar}`);
    assert.ok(OUTFIT_LAYERS.includes(npc.outfit.layer ?? null), `${npc.id}: katman`);
    assert.ok(OUTFIT_PATTERNS.includes(npc.outfit.pattern ?? 'plain'), `${npc.id}: desen`);
    for (const accessory of npc.outfit.accessories ?? []) {
      assert.ok(OUTFIT_ACCESSORIES.includes(accessory), `${npc.id}: aksesuar ${accessory}`);
    }
    // Renk anahtarları palet içinde olmalı: yazım hatası sessizce gri olmasın.
    const colorKeys = [
      ...Object.values(npc.colors),
      npc.outfit.layerColor,
      npc.outfit.patternColor,
      npc.outfit.shoeColor,
      npc.outfit.socks
    ].filter(Boolean);
    for (const key of colorKeys) assert.ok(key in PALETTE, `${npc.id}: palet dışı renk ${key}`);

    const signature = JSON.stringify([npc.colors, npc.hairStyle, npc.outfit]);
    assert.equal(signatures.has(signature), false, `${npc.id} ile ${signatures.get(signature)} aynı görünüyor`);
    signatures.set(signature, npc.id);
  }
  assert.equal(signatures.size, NPC_DEFINITIONS.length);
});

test('kıyafet parçaları gerçekten üretiliyor: kol boyu, yaka, katman, desen, aksesuar', () => {
  const base = { height: 1.78, girth: 1, colors: {} };

  const longSleeve = buildBodySegments({ ...base, outfit: { sleeve: 'long', layer: 'jacket', layerColor: 'jacketNavy' } });
  const shortSleeve = buildBodySegments({ ...base, outfit: { sleeve: 'short' } });
  // Uzun kolda ön kol kumaş renginde; kısa kolda ten rengi görünür.
  const clothLong = partsOf(longSleeve, 'forearmLeft').find((part) => part.mat && part.mat !== 'skin' && part.shape === 'cyl');
  assert.ok(clothLong, 'uzun kol ön kolda kumaş yok');
  const skinShort = partsOf(shortSleeve, 'forearmLeft').some((part) => part.mat === 'skin' && part.shape === 'cyl');
  assert.ok(skinShort, 'kısa kolda ten görünmüyor');

  const hoodie = buildBodySegments({ ...base, outfit: { collar: 'hoodie' } });
  const shirt = buildBodySegments({ ...base, outfit: { collar: 'shirt' } });
  assert.notDeepEqual(partsOf(hoodie, 'torso'), partsOf(shirt, 'torso'), 'yaka biçimi gövdeyi değiştirmiyor');

  const layered = buildBodySegments({ ...base, outfit: { layer: 'vest', layerColor: 'vestNavy' } });
  assert.ok(
    partsOf(layered, 'torso').some((part) => part.mat === 'vestNavy'),
    'yelek katmanı gövdede yok'
  );

  const pattern = buildBodySegments({ ...base, outfit: { pattern: 'stripe', patternColor: 'teeWhite' } });
  assert.ok(partsOf(pattern, 'torso').some((part) => part.mat === 'teeWhite'), 'desen parçası yok');

  const glasses = buildBodySegments({ ...base, outfit: { accessories: ['glasses'] } });
  const plainHair = buildBodySegments({ ...base, outfit: {} });
  assert.ok(partsOf(glasses, 'hair').length > partsOf(plainHair, 'hair').length, 'gözlük saç segmentine eklenmemiş');

  const watch = buildBodySegments({ ...base, outfit: { accessories: ['watch'] } });
  assert.ok(
    partsOf(watch, 'forearmLeft').some((part) => part.mat === 'metalWatch'),
    'kol saati ön kolda yok'
  );
});

test('kıyafetli gövde üçgen bütçesini aşmıyor', () => {
  for (const npc of NPC_DEFINITIONS) {
    const segments = buildBodySegments({
      height: npc.height,
      girth: npc.girth,
      colors: npc.colors,
      hairStyle: npc.hairStyle,
      outfit: npc.outfit
    });
    const tris = trisOf(segments);
    assert.ok(tris < 9000, `${npc.id}: gövde ${tris} üçgen`);
  }
});

test('Sefa: hafif uzun saç (medium) ve kısa kollu önlük', () => {
  const sefa = npcById('sefa');
  assert.equal(sefa.hairStyle, 'medium');
  assert.ok(HAIR_STYLES.includes('medium'));
  const medium = buildBodySegments({ height: sefa.height, hairStyle: 'medium' });
  const short = buildBodySegments({ height: sefa.height, hairStyle: 'short' });
  const mediumHair = partsOf(medium, 'hair');
  assert.ok(mediumHair.length > partsOf(short, 'hair').length, 'medium saç ek hacim üretmiyor');
  // YÜZÜN önündeki parçalar göz hattının üstünde kalır (ense saçı serbest,
  // omuz hizasına inebilir — gerçek saç gibi).
  const head = { width: 0.19, height: 0.25, depth: 0.21 };
  for (const part of mediumHair) {
    if ((part.c[2] ?? 0) < head.depth * 0.15) continue;
    const lowest = part.c[1] - (part.r?.[1] ?? part.r ?? part.h ?? 0);
    assert.ok(lowest > head.height * 0.55, `saç yüzü kapatıyor: ${lowest.toFixed(3)}`);
  }
  assert.equal(sefa.outfit.sleeve, 'rolled');
  assert.ok(sefa.outfit.accessories.includes('watch'));
});
