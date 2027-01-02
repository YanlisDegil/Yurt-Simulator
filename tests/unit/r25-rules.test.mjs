import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { WET_PROGRAM } from '../../src/world/furniture-layout.js';
import { checkWetProgram } from '../../src/world/plan-validation.js';
import { FURNITURE_TYPES, buildFurnitureItem } from '../../src/world/furniture.js';

/**
 * ALAN — r25 KULLANICI KURALLARI (ıslak hacim programı, tenis odası, klozet yasağı)
 *
 * Bu dosya kullanıcının 26 maddelik denetim listesindeki *uygulanmış* kuralları
 * kilitler. Kurallar koda gömülüdür; testler kod ile kuralın ayrışmasını engeller.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const itemsOf = (roomId) => world.layout.items.filter((item) => item.roomId === roomId);
const roomBy = (id) => plan.floors.flatMap((floor) => floor.rooms).find((room) => room.id === id);
const count = (items, type) => items.filter((item) => item.type === type).length;

test('r25 — üç ıslak hacim bloğunda program birebir aynı: 3 duş + 3 alaturka kabin + 3 lavabo', () => {
  const wetIds = ['l1-wet-a', 'l1-wet-b', 'l1-wet-c'];
  const signatures = [];
  for (const id of wetIds) {
    const items = itemsOf(id);
    assert.equal(count(items, 'shower'), 3, `${id}: duş 3 değil`);
    assert.equal(count(items, 'stall'), 3, `${id}: kabin 3 değil`);
    assert.equal(count(items, 'squatToilet'), 3, `${id}: alaturka tekne 3 değil`);
    assert.equal(count(items, 'sink'), 3, `${id}: lavabo 3 değil`);
    assert.equal(count(items, 'mirror'), 3, `${id}: ayna 3 değil`);
    assert.equal(count(items, 'toilet'), 0, `${id}: klozet var`);
    signatures.push([
      ...new Set(items.map((item) => item.type))
    ].sort().join(','));
  }
  // Üç blok aynı donanım imzasını taşır (aynı düzen kuralı).
  assert.equal(new Set(signatures).size, 1, `bloklar farklı programda: ${signatures.join(' | ')}`);
});

test('r25 — her ıslak hacimde duş sırası kuzeyde, kabin sırası güneyde, arada boş geçiş şeridi', () => {
  for (const id of ['l1-wet-a', 'l1-wet-b', 'l1-wet-c', 'l2-wet']) {
    const items = itemsOf(id);
    const showers = items.filter((item) => item.type === 'shower');
    const stalls = items.filter((item) => item.type === 'stall');
    const aisleMin = Math.max(...showers.map((item) => item.z + item.d / 2));
    const aisleMax = Math.min(...stalls.map((item) => item.z - item.d / 2));
    assert.ok(aisleMax - aisleMin >= 0.8, `${id}: geçiş şeridi ${(aisleMax - aisleMin).toFixed(2)} m`);
    // Şeritte zemin eşyası yok (lavabolar dış duvarda, kapı yayı dışında).
    const blockers = items.filter(
      (item) =>
        item.solid &&
        !item.mount &&
        !['shower', 'stall', 'squatToilet', 'sink'].includes(item.type) &&
        item.z > aisleMin - 0.05 &&
        item.z < aisleMax + 0.05
    );
    assert.deepEqual(blockers.map((item) => item.type), [], `${id}: geçiş şeridi kapalı`);
  }
});

test('r25 — ıslak hacim kapısı doğrudan geçiş şeridine açılır', () => {
  for (const id of ['l1-wet-a', 'l1-wet-b', 'l1-wet-c', 'l2-wet']) {
    const items = itemsOf(id);
    const door = plan.doors.find((entry) => entry.id === `d-${id}`);
    assert.ok(door, `${id}: kapı yok`);
    const showers = items.filter((item) => item.type === 'shower');
    const stalls = items.filter((item) => item.type === 'stall');
    const aisleMin = Math.max(...showers.map((item) => item.z + item.d / 2));
    const aisleMax = Math.min(...stalls.map((item) => item.z - item.d / 2));
    const roomBox = roomBy(id).bounds;
    const fullWidth = roomBox.minX < -1.15 && roomBox.maxX > 1.15;
    if (fullWidth) {
      // r27: tam genişlikteki blokta (Tuvalet Holü) kapı kuzey duvarında ve koridor
      // ekseninde ortalanmıştır; şerit kapının hemen önünden başlar.
      assert.ok(Math.abs(door.center.x) < 1e-6, `${id}: bitiş kapısı koridor ekseninde değil`);
      assert.ok(door.center.z <= aisleMin, `${id}: kapı geçiş şeridinin kuzeyinde değil`);
      const blockers = items.filter(
        (item) =>
          item.solid && !item.mount &&
          !['shower', 'stall', 'squatToilet', 'sink'].includes(item.type) &&
          Math.abs(item.x - door.center.x) < 1.2 &&
          item.z > door.center.z - 0.1 && item.z < door.center.z + 1.4
      );
      assert.deepEqual(blockers.map((item) => item.type), [], `${id}: kapı önü kapalı`);
    } else {
      assert.ok(
        door.center.z > aisleMin && door.center.z < aisleMax,
        `${id}: kapı şeride bakmıyor (${door.center.z.toFixed(2)} ∉ ${aisleMin.toFixed(2)}…${aisleMax.toFixed(2)})`
      );
    }
    // Kapı kanadı içeri açılır (koridora değil).
    const room = roomBy(id);
    const toward =
      Math.sign((room.bounds.minX + room.bounds.maxX) / 2 - door.center.x) * door.swingNormal.x +
      Math.sign((room.bounds.minZ + room.bounds.maxZ) / 2 - door.center.z) * door.swingNormal.z;
    assert.ok(toward > 0, `${id}: kapı koridora açılıyor`);
  }
});

test('r25 — dünyada hiçbir yerde klozet (batı tipi) yok', () => {
  assert.equal(world.layout.items.some((item) => item.type === 'toilet'), false, 'klozet üretilmiş');
  // Alaturka tekne üreteci kayıtlı ve gerçekten farklı bir geometri üretir.
  assert.ok(FURNITURE_TYPES.includes('squatToilet'), 'alaturka tekne üreteci yok');
  const flat = buildFurnitureItem({ id: 't', type: 'squatToilet', w: 0.6, d: 0.66, h: 0.26 });
  const parts = flat.parts || [];
  assert.ok(parts.length >= 8, 'alaturka tekne parçaları eksik');
  // Parçalar kutu (s) veya silindir (r/h) olabilir; yükseklik ikisinden de okunur.
  const dims = (part) =>
    part.kind === 'cyl'
      ? { w: part.r * 2, h: part.h, d: part.r * 2 }
      : { w: part.s[0], h: part.s[1], d: part.s[2] };
  const top = (part) => part.c[1] + dims(part).h / 2;
  // Gövde = seramik/karo parçalar; metal parçalar sifon tesisatıdır.
  const boxes = parts.filter((part) => part.kind === 'box' && ['ceramic', 'tile'].includes(part.mat));
  // Tekne zemine gömülüdür: gövde 0.3 m'yi geçmez; yalnız sifon borusu yükselir.
  const bodyTop = Math.max(...boxes.map(top));
  assert.ok(bodyTop <= 0.21, `tekne gövdesi çok yüksek (${bodyTop.toFixed(2)} m) — klozete benziyor`);
  const tallest = Math.max(...parts.map(top));
  assert.ok(tallest > 0.5 && tallest < 0.75, `sifon yüksekliği ${tallest.toFixed(2)} m`);
  // Oturak/kapak yok: klozet kapağı gibi geniş yatay plaka bulunmamalı.
  const seatLike = parts.filter((part) => part.kind === 'box').filter((part) => dims(part).h <= 0.03 && dims(part).w > 0.4 && dims(part).d > 0.4);
  assert.deepEqual(seatLike.map((part) => part.s), [], 'klozet kapağı benzeri parça var');
});

test('r25 — ıslak hacim programı denetleyicisi sapmayı yakalar', () => {
  const room = roomBy('l1-wet-a');
  const items = itemsOf('l1-wet-a');
  assert.deepEqual(checkWetProgram(room, items), []);
  // Duş sayısı bozulursa hata verir.
  const broken = items.filter((item, index) => !(item.type === 'shower' && index === 0));
  const problems = checkWetProgram(room, broken);
  assert.ok(problems.some((entry) => entry.code === 'wet-program-count'), 'eksik duş yakalanmadı');
  // Klozet eklenirse ayrı kodla raporlanır.
  const withCloset = [...items, { type: 'toilet', id: 'sahte-klozet', x: 0, z: 0, w: 0.5, d: 0.5, h: 1 }];
  assert.ok(
    checkWetProgram(room, withCloset).some((entry) => entry.code === 'wet-water-closet'),
    'klozet yakalanmadı'
  );
});

test('r25 — tenis odasında yalnız masa tenisi masası var, çamaşır ekipmanı yok', () => {
  const items = itemsOf('l1-tennis');
  assert.deepEqual(items.map((item) => item.type), ['tableTennis']);
  const forbidden = ['washer', 'dryingRack', 'counter', 'mopSink', 'bench', 'bin', 'rackStand', 'ballBasket'];
  const worldWide = world.layout.items.filter((item) => item.roomId === 'l1-tennis');
  for (const type of forbidden) {
    assert.equal(worldWide.some((item) => item.type === type), false, `tenis odasında ${type} kaldı`);
  }
});

test('r25 — ıslak hacim programı sabiti kod ile aynı', () => {
  assert.equal(WET_PROGRAM.showers, 3);
  assert.equal(WET_PROGRAM.squatToilets, 3);
  assert.equal(WET_PROGRAM.sinks, 3);
  for (const id of ['l1-wet-a', 'l1-wet-b', 'l1-wet-c']) {
    const items = itemsOf(id);
    assert.equal(count(items, 'shower'), WET_PROGRAM.showers, `${id}: duş`);
    assert.equal(count(items, 'squatToilet'), WET_PROGRAM.squatToilets, `${id}: tekne`);
    assert.equal(count(items, 'sink'), WET_PROGRAM.sinks, `${id}: lavabo`);
  }
});
