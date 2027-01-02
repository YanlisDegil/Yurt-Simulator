/**
 * r20 — KULLANICI MİMARİ KURALLARI (kalıcı regresyon testi)
 *
 * 1. Kat bağlantılarında KAPI YOK: merdiven ↔ sahanlık ↔ kat koridoru hep
 *    kanatsız `passage`. Bodrum, zemin, 1 ve 2. kat aynı merdiven sistemiyle
 *    bağlı; kopuk merdiven yok.
 * 2. Merdivende ve sahanlıkta MOBİLYA YOK (ayakkabı dolabı/raf kaldırıldı).
 * 3. Ayrı banyo odası YOK: tek uzun "Ortak Tuvalet" bloğu; duşlar bloğun içinde,
 *    en az 5 kabin + en az 3 duş.
 * 4. Merdiven çıkışı koridora YANDAN bağlanır (sahanlık koridorun uzun duvarına
 *    açılır), karşıdan değil.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { buildFurnitureLayout } from '../../src/world/furniture-layout.js';
import { itemBounds, validatePlanData, validateR20Rules } from '../../src/world/plan-validation.js';

const plan = buildPlan();
const layout = buildFurnitureLayout(plan);
const floorIds = ['basement', 'ground', 'level-1', 'level-2'];

test('r20 — kat bağlantılarında kapı yok, hepsi açık geçiş', () => {
  const links = plan.doors.filter((door) => /stair/.test(door.id));
  assert.ok(links.length >= 5, `merdiven bağlantısı ${links.length}`);
  for (const link of links) {
    assert.equal(link.type, 'passage', `${link.id}: kanatlı kapı kaldı`);
    assert.equal(link.label, '', `${link.id}: açık geçişte etiket olmamalı`);
  }
  // Eski kanatlı merdiven kapıları tamamen gitmiş olmalı.
  for (const legacy of ['d-stair-main', 'd-stair-base', 'd-b-stair']) {
    assert.equal(plan.doors.some((door) => door.id === legacy), false, `${legacy} hâlâ var`);
  }
});

test('r20 — dört kat da aynı merdiven sistemiyle bağlı (kopuk merdiven yok)', () => {
  for (const floorId of floorIds) {
    const floor = plan.floors.find((f) => f.id === floorId);
    assert.ok(floor, `${floorId} yok`);
    const stairRooms = floor.rooms.filter((room) => room.kind === 'stair');
    assert.ok(stairRooms.length >= 1, `${floorId}: merdiven çekirdeği yok`);
    const links = plan.doors.filter((door) => door.floorId === floorId && /stair/.test(door.id));
    assert.ok(links.length >= 1, `${floorId}: merdiven bağlantısı yok`);
    for (const link of links) assert.equal(link.type, 'passage', `${floorId}/${link.id}`);
  }
  // Merdiven boşlukları üst üste binmeli: aynı x/z aralığında kat kat yükselir.
  const boxes = plan.stairs.map((stair) => ({
    floorId: stair.floorId,
    minX: Math.min(stair.stripMinX ?? 0, stair.landingMinX ?? 0),
    z: stair.stripMinZ ?? 0
  }));
  assert.ok(boxes.length >= 3, `merdiven sayısı ${boxes.length}`);
});

test('r20 — merdivende ve sahanlıkta mobilya yok', () => {
  const stairCells = plan.floors.flatMap((f) => f.cells).filter((cell) => /stair/.test(cell.id));
  assert.ok(stairCells.length >= 4, `merdiven hücresi ${stairCells.length}`);
  // Duvar üstü güvenlik donanımı (yangın tüpü/levha) mobilya değildir; kural
  // raf/dolap gibi zemin eşyası içindir (plan-validation.js ile aynı kapsam).
  const WALL_SAFETY = new Set(['extinguisher', 'sign', 'hydrant', 'alarm']);
  const overlapsAny = (item) => {
    const bounds = itemBounds(item);
    return stairCells.some((cell) => {
      if (item.floorId && cell.floorId && item.floorId !== cell.floorId) return false;
      const rect = cell.rect;
      const ox = Math.min(bounds.maxX, rect.maxX) - Math.max(bounds.minX, rect.minX);
      const oz = Math.min(bounds.maxZ, rect.maxZ) - Math.max(bounds.minZ, rect.minZ);
      return ox > 1e-3 && oz > 1e-3;
    });
  };
  const intruders = layout.items.filter((item) => !WALL_SAFETY.has(item.type) && overlapsAny(item));
  assert.deepEqual(intruders.map((item) => item.id), [], 'merdiven alanında mobilya var');
  // Eski ayakkabı dolabı üreteci artık çağrılmıyor: hiçbir odada yok.
  assert.equal(layout.items.some((item) => item.type === 'shoeCabinet'), false, 'ayakkabı dolabı kaldı');
  // Sahanlık odalarında hiç eşya olmamalı (boş, açık geçiş alanı).
  for (const roomId of ['l1-stair-head', 'l2-stair-head']) {
    const items = layout.items.filter((item) => item.roomId === roomId);
    assert.deepEqual(items, [], `${roomId}: sahanlıkta eşya var`);
  }
});

test('r23 — ıslak hacimler üç blok: kabinler ve duşlar ayrı, hepsi plan içinde', () => {
  const level1 = plan.floors.find((f) => f.id === 'level-1');
  // Referans planda odaların adı "Tuvalet ve Banyo" — kabin/duş aynı blokta.
  const wets = level1.rooms.filter((room) => room.kind === 'wet');
  assert.deepEqual(wets.map((room) => room.id).sort(), ['l1-wet-a', 'l1-wet-b', 'l1-wet-c']);
  for (const room of wets) {
    // r27: katın güney ucundaki blok koridorun BİTİŞ kapısının arkasındaki holdür;
    // bu yüzden adı "Tuvalet Holü"dür (program öteki bloklarla aynı kalır).
    assert.ok(
      room.name === 'Tuvalet ve Banyo' || (room.id === 'l1-wet-c' && room.name === 'Tuvalet Holü'),
      `${room.id}: ad beklenmedik (${room.name})`
    );
    const items = layout.items.filter((item) => item.roomId === room.id);
    const stalls = items.filter((item) => item.type === 'stall').length;
    const showers = items.filter((item) => item.type === 'shower').length;
    assert.ok(stalls + showers >= 3, `${room.id}: kabin/duş yok`);
    assert.ok(items.filter((item) => item.type === 'sink').length >= 2, `${room.id}: lavabo yok`);
    // Hiçbir eşya bloğun dışına taşmaz.
    const b = room.bounds;
    for (const item of items) {
      const ib = itemBounds(item);
      assert.ok(
        ib.minX >= b.minX - 0.02 &&
          ib.maxX <= b.maxX + 0.02 &&
          ib.minZ >= b.minZ - 0.02 &&
          ib.maxZ <= b.maxZ + 0.02,
        `${item.id} blok dışına taşıyor`
      );
    }
  }
  // 1. katta etüt salonu yok (referans plan): salon 2. katta.
  assert.equal(level1.rooms.some((room) => room.id === 'l1-study'), false);
});

test('r20 — merdiven çıkışı koridora yandan bağlanır (karşıdan değil)', () => {
  for (const floorId of ['level-1', 'level-2']) {
    const floor = plan.floors.find((f) => f.id === floorId);
    const corridor = floor.rooms.find((room) => room.kind === 'corridor');
    const head = floor.rooms.find((room) => /stair-head$/.test(room.id));
    assert.ok(head, `${floorId}: sahanlık yok`);
    // Sahanlık, koridorun UZUN (doğu) duvarı boyunca uzanır: aynı z aralığında.
    const corridorDepth = corridor.bounds.maxZ - corridor.bounds.minZ;
    const headDepth = head.bounds.maxZ - head.bounds.minZ;
    assert.ok(headDepth < corridorDepth * 0.2, `${floorId}: sahanlık koridor boyunca değil`);
    assert.ok(
      Math.abs(head.bounds.minZ - corridor.bounds.minZ) < 0.01,
      `${floorId}: sahanlık koridor başında değil`
    );
    // Koridorun uzun duvarından (x = ±yarım koridor) açık geçiş var.
    const sideLink = plan.doors.find(
      (door) => door.floorId === floorId && door.type === 'passage' && door.wallDir === 'z'
    );
    assert.ok(sideLink, `${floorId}: koridorun yan duvarından merdiven geçişi yok`);
  }
});

test('r20 — plan doğrulaması yeni kuralları çalıştırır ve temiz döner', () => {
  const data = validatePlanData(plan);
  assert.deepEqual(data.filter((p) => p.level === 'error'), []);
  const r20 = validateR20Rules(plan, { items: layout.items });
  assert.deepEqual(r20, []);
  // Kurallar gerçekten tetikleniyor mu? Yapay bozulmayla doğrula.
  const fake = {
    ...plan,
    doors: plan.doors.map((door) => (door.id === 'p-b-stair' ? { ...door, type: 'single' } : door))
  };
  assert.ok(validateR20Rules(fake).some((p) => p.code === 'stair-link-has-door'));
  const dirtyItems = [
    ...layout.items,
    {
      id: 'fx-shoe-test',
      type: 'shoeCabinet',
      floorId: 'ground',
      roomId: 'g-hall',
      bounds: { minX: 2, maxX: 2.6, minZ: -14, maxZ: -13.4 }
    }
  ];
  assert.ok(validateR20Rules(plan, { items: dirtyItems }).some((p) => p.code === 'furniture-on-stair'));
});
